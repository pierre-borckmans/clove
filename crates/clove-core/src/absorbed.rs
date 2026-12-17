//! Whether a commit's change is already in the base, judged on content alone.
//!
//! Squash merges leave no ancestry, and once later commits rewrite the same
//! lines a merge stops being a no-op. So the proof is what the base's history
//! holds: the exact file versions the branch made, or failing that, every
//! changed line. What none of it covers is the residual: the branch's real
//! change against the base.

use crate::git;
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::Path;
use std::process::Stdio;

/// How sure clove is that deleting loses nothing, from the proof that held.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Grade {
    /// Merging changes nothing, or the base's history has every file exactly
    /// as the branch left it.
    Exact,
    /// Every changed line shows up in the base's changes since the branch
    /// started, but not as whole files.
    Likely,
    /// Some of the change is nowhere in the base: see the residual.
    Partial,
    /// No commits of its own: fresh work or a fast-forwarded branch.
    Empty,
}

impl Grade {
    pub fn word(self) -> &'static str {
        match self {
            Grade::Exact => "exact",
            Grade::Likely => "likely",
            Grade::Partial => "partial",
            Grade::Empty => "empty",
        }
    }
}

/// A file whose change the base lacks, in lines.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ResidualFile {
    pub path: String,
    pub added: u32,
    pub removed: u32,
    /// A binary file, or one too busy in the base's history to read through.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub unread: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct Absorption {
    pub grade: Grade,
    /// The proof that held, or what is missing: "origin/main has every file
    /// it changed, as it left them (3 files)".
    pub proof: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub residual: Vec<ResidualFile>,
}

/// Over this many changed files, the history is read without a pathspec.
const MAX_PATHSPEC: usize = 400;
/// The base's patches read for the line check, at most.
const MAX_PATCH_BYTES: usize = 64 << 20;
/// A changed line with fewer letters and digits than this (`}`, `end`,
/// `return`) proves nothing on its own.
const MIN_SIGNAL: usize = 6;

/// Judges `tip` against `base`: is its change, since the two diverged,
/// already in `base`?
pub fn judge(root: &Path, base: &str, tip: &str) -> Result<Absorption> {
    let mb =
        git::out(root, &["merge-base", base, tip]).with_context(|| format!("merge-base {base} {tip}"))?;
    let mb = mb.trim();
    let tip_full = git::out(root, &["rev-parse", &format!("{tip}^{{commit}}")])?;
    if tip_full.trim() == mb {
        return Ok(Absorption {
            grade: Grade::Empty,
            proof: format!("no commits that {base} lacks"),
            residual: vec![],
        });
    }
    if merge_is_noop(root, base, tip) {
        return Ok(Absorption {
            grade: Grade::Exact,
            proof: format!("merging it into {base} changes nothing"),
            residual: vec![],
        });
    }
    let mine = changed_blobs(root, mb, tip)?;
    if mine.is_empty() {
        return Ok(Absorption {
            grade: Grade::Exact,
            proof: format!("its commits change nothing against {base}"),
            residual: vec![],
        });
    }
    let paths: Vec<&str> = mine.keys().map(String::as_str).collect();
    let history = base_blobs(root, mb, base, &paths)?;
    let left: Vec<&str> = mine
        .iter()
        .filter(|(p, blob)| !history.get(*p).is_some_and(|h| h.contains(*blob)))
        .map(|(p, _)| p.as_str())
        .collect();
    if left.is_empty() {
        return Ok(Absorption {
            grade: Grade::Exact,
            proof: format!(
                "{base} has every file it changed, as it left them ({} file{})",
                mine.len(),
                plural(mine.len())
            ),
            residual: vec![],
        });
    }
    let residual = line_residual(root, mb, base, tip, &left)?;
    if residual.is_empty() {
        return Ok(Absorption {
            grade: Grade::Likely,
            proof: format!(
                "every line it changes shows up in {base}'s changes since ({} of {} file{} edited again there)",
                left.len(),
                mine.len(),
                plural(mine.len())
            ),
            residual: vec![],
        });
    }
    let (added, removed) = residual
        .iter()
        .fold((0, 0), |(a, r), f| (a + f.added, r + f.removed));
    Ok(Absorption {
        grade: Grade::Partial,
        proof: format!(
            "{base} lacks +{added} −{removed} in {} file{}",
            residual.len(),
            plural(residual.len())
        ),
        residual,
    })
}

fn plural(n: usize) -> &'static str {
    if n == 1 { "" } else { "s" }
}

/// A merge of `tip` into `base` would change nothing.
pub(crate) fn merge_is_noop(root: &Path, base: &str, tip: &str) -> bool {
    let tree = git::out(root, &["merge-tree", "--write-tree", base, tip]);
    let base_tree = git::out(root, &["rev-parse", &format!("{base}^{{tree}}")]);
    matches!((tree, base_tree), (Ok(t), Ok(b)) if t.lines().next() == Some(b.trim()))
}

/// Path to the blob `tip` has there ("" when it deleted the file).
fn changed_blobs(root: &Path, from: &str, tip: &str) -> Result<HashMap<String, String>> {
    let out = git::out(
        root,
        &["diff", "--raw", "-z", "--no-abbrev", "--no-renames", from, tip],
    )?;
    let mut map = HashMap::new();
    for (status, blob, path) in parse_raw(&out) {
        map.insert(path, if status == 'D' { String::new() } else { blob });
    }
    Ok(map)
}

/// Every version of `paths` the base's commits since `from` wrote.
fn base_blobs(
    root: &Path,
    from: &str,
    base: &str,
    paths: &[&str],
) -> Result<HashMap<String, HashSet<String>>> {
    let range = format!("{from}..{base}");
    let mut args = vec![
        "log",
        "--raw",
        "-z",
        "--no-abbrev",
        "--no-renames",
        "--format=",
        &range,
    ];
    let wanted: HashSet<&str> = paths.iter().copied().collect();
    let literal: Vec<String>;
    if paths.len() <= MAX_PATHSPEC {
        literal = paths.iter().map(|p| format!(":(literal){p}")).collect();
        args.push("--");
        args.extend(literal.iter().map(String::as_str));
    }
    let out = git::out(root, &args)?;
    let mut map: HashMap<String, HashSet<String>> = HashMap::new();
    for (status, blob, path) in parse_raw(&out) {
        if wanted.contains(path.as_str()) {
            let v = if status == 'D' { String::new() } else { blob };
            map.entry(path).or_default().insert(v);
        }
    }
    Ok(map)
}

/// `--raw -z` records: (status letter, post-image blob, path).
fn parse_raw(out: &str) -> Vec<(char, String, String)> {
    let mut recs = vec![];
    let mut it = out.split('\0');
    while let Some(tok) = it.next() {
        let tok = tok.trim_start_matches('\n');
        let Some(meta) = tok.strip_prefix(':') else {
            continue;
        };
        let Some(path) = it.next() else { break };
        let f: Vec<&str> = meta.split(' ').collect();
        if f.len() < 5 {
            continue;
        }
        let status = f[4].chars().next().unwrap_or('M');
        recs.push((status, f[3].to_string(), path.to_string()));
    }
    recs
}

/// Changed lines by path: (added, removed), trimmed, blank ones dropped.
type Lines = HashMap<String, (HashSet<String>, HashSet<String>)>;

/// Hunks of `tip`'s change to `left` whose lines the base's patches since
/// `from` don't all have, summed per file.
fn line_residual(root: &Path, from: &str, base: &str, tip: &str, left: &[&str]) -> Result<Vec<ResidualFile>> {
    let range = format!("{from}..{base}");
    let mut args: Vec<String> = [
        "-c",
        "core.quotePath=false",
        "log",
        "-p",
        "-U0",
        "--no-renames",
        "--no-prefix",
        "--no-color",
        "--format=",
        &range,
        "--",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    args.extend(left.iter().map(|p| format!(":(literal){p}")));
    let patches = read_capped(root, &args, MAX_PATCH_BYTES)?;
    let theirs = match &patches {
        Some(p) => patch_lines(p),
        None => Lines::new(),
    };
    let mut args: Vec<String> = [
        "-c",
        "core.quotePath=false",
        "diff",
        "-U0",
        "--no-renames",
        "--no-prefix",
        "--no-color",
        from,
        tip,
        "--",
    ]
    .iter()
    .map(|s| s.to_string())
    .collect();
    args.extend(left.iter().map(|p| format!(":(literal){p}")));
    let mine = git::out(root, &args.iter().map(String::as_str).collect::<Vec<_>>())?;
    let hunks = patch_hunks(&mine);
    let mut out = vec![];
    for path in left {
        let file_hunks = hunks.get(*path);
        let Some(file_hunks) = file_hunks.filter(|h| !h.is_empty() && patches.is_some()) else {
            out.push(ResidualFile {
                path: path.to_string(),
                added: 0,
                removed: 0,
                unread: true,
            });
            continue;
        };
        let empty = (HashSet::new(), HashSet::new());
        let (has_add, has_rm) = theirs.get(*path).unwrap_or(&empty);
        let (mut added, mut removed) = (0u32, 0u32);
        for h in file_hunks {
            let found =
                h.added.iter().all(|l| has_add.contains(l)) && h.removed.iter().all(|l| has_rm.contains(l));
            let signal = h.added.iter().chain(&h.removed).any(|l| signal(l));
            if !(found && signal) {
                added += h.added.len() as u32;
                removed += h.removed.len() as u32;
            }
        }
        if added + removed > 0 {
            out.push(ResidualFile {
                path: path.to_string(),
                added,
                removed,
                unread: false,
            });
        }
    }
    Ok(out)
}

fn signal(line: &str) -> bool {
    line.chars().filter(|c| c.is_alphanumeric()).count() >= MIN_SIGNAL
}

/// `git <args>` stdout, or None past `cap` bytes (the process is killed).
fn read_capped(root: &Path, args: &[String], cap: usize) -> Result<Option<String>> {
    let mut child = git::cmd(root)
        .args(args)
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .context("git log -p")?;
    let mut buf = Vec::new();
    let mut stdout = child.stdout.take().context("git log stdout")?;
    let n = stdout.by_ref().take(cap as u64 + 1).read_to_end(&mut buf)?;
    if n > cap {
        let _ = child.kill();
        let _ = child.wait();
        return Ok(None);
    }
    drop(stdout);
    let _ = child.wait();
    Ok(Some(String::from_utf8_lossy(&buf).into_owned()))
}

/// Each file's header in a `--no-prefix` patch: the path it changes.
fn patch_path(old: &Option<String>, new_line: &str) -> Option<String> {
    let new = new_line.strip_prefix("+++ ")?;
    if new == "/dev/null" {
        old.clone()
    } else {
        Some(new.to_string())
    }
}

fn patch_lines(patch: &str) -> Lines {
    let mut lines = Lines::new();
    let mut old: Option<String> = None;
    let mut cur: Option<String> = None;
    for l in patch.lines() {
        if l.starts_with("diff --git ") {
            cur = None;
        } else if let Some(o) = l.strip_prefix("--- ")
            && cur.is_none()
        {
            old = (o != "/dev/null").then(|| o.to_string());
        } else if l.starts_with("+++ ") && cur.is_none() {
            cur = patch_path(&old, l);
        } else if let Some(c) = &cur {
            let (add, rm) = lines.entry(c.clone()).or_default();
            if let Some(s) = l.strip_prefix('+') {
                keep(add, s);
            } else if let Some(s) = l.strip_prefix('-') {
                keep(rm, s);
            }
        }
    }
    lines
}

fn keep(set: &mut HashSet<String>, s: &str) {
    let s = s.trim();
    if !s.is_empty() {
        set.insert(s.to_string());
    }
}

#[derive(Debug, Default)]
struct Hunk {
    added: Vec<String>,
    removed: Vec<String>,
}

fn patch_hunks(patch: &str) -> HashMap<String, Vec<Hunk>> {
    let mut out: HashMap<String, Vec<Hunk>> = HashMap::new();
    let mut old: Option<String> = None;
    let mut cur: Option<String> = None;
    let mut in_hunk = false;
    for l in patch.lines() {
        if l.starts_with("diff --git ") {
            cur = None;
            in_hunk = false;
        } else if !in_hunk && let Some(o) = l.strip_prefix("--- ") {
            old = (o != "/dev/null").then(|| o.to_string());
        } else if !in_hunk && l.starts_with("+++ ") {
            cur = patch_path(&old, l);
        } else if l.starts_with("@@") {
            if let Some(c) = &cur {
                out.entry(c.clone()).or_default().push(Hunk::default());
                in_hunk = true;
            }
        } else if in_hunk
            && let Some(h) = cur
                .as_ref()
                .and_then(|c| out.get_mut(c))
                .and_then(|v| v.last_mut())
        {
            let line = |s: &str| Some(s.trim().to_string()).filter(|s| !s.is_empty());
            if let Some(s) = l.strip_prefix('+').and_then(line) {
                h.added.push(s);
            } else if let Some(s) = l.strip_prefix('-').and_then(line) {
                h.removed.push(s);
            }
        }
    }
    out
}

/// A commit holding `worktree`'s uncommitted edits (untracked files too, not
/// ignored ones) on top of its HEAD, made without touching its index. None
/// when it has none.
pub fn snapshot(worktree: &Path) -> Result<Option<String>> {
    let status = git::out(worktree, &["status", "--porcelain", "--untracked-files=all"])?;
    if status.trim().is_empty() {
        return Ok(None);
    }
    let index = git::out(worktree, &["rev-parse", "--git-path", "index"])?;
    let index = worktree.join(index.trim());
    let tmp = tempfile::NamedTempFile::new().context("temporary index")?;
    // Starting from the real index keeps git's stat cache: only edited files
    // are read again.
    if index.exists() {
        std::fs::copy(&index, tmp.path()).context("copy the index")?;
    }
    let with_index = |args: &[&str]| -> Result<String> {
        let o = git::cmd(worktree)
            .env("GIT_INDEX_FILE", tmp.path())
            .args(args)
            .output()
            .context("git")?;
        anyhow::ensure!(
            o.status.success(),
            "git {}: {}",
            args.join(" "),
            String::from_utf8_lossy(&o.stderr).trim()
        );
        Ok(String::from_utf8_lossy(&o.stdout).trim().to_string())
    };
    with_index(&["add", "-A"])?;
    let tree = with_index(&["write-tree"])?;
    let head = git::out(worktree, &["rev-parse", "HEAD"])?;
    // An identity only for this throwaway commit: the user may have none set.
    let commit = with_index(&[
        "-c",
        "user.name=clove",
        "-c",
        "user.email=clove@localhost",
        "commit-tree",
        &tree,
        "-p",
        head.trim(),
        "-m",
        "clove: uncommitted edits",
    ])?;
    Ok(Some(commit))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn git(dir: &Path, args: &[&str]) -> String {
        let o = Command::new("git")
            .arg("-C")
            .arg(dir)
            .args(args)
            .env("GIT_AUTHOR_NAME", "t")
            .env("GIT_AUTHOR_EMAIL", "t@t")
            .env("GIT_COMMITTER_NAME", "t")
            .env("GIT_COMMITTER_EMAIL", "t@t")
            .output()
            .unwrap();
        assert!(
            o.status.success(),
            "git {args:?}: {}",
            String::from_utf8_lossy(&o.stderr)
        );
        String::from_utf8_lossy(&o.stdout).trim().to_string()
    }

    fn write(dir: &Path, f: &str, s: &str) {
        std::fs::write(dir.join(f), s).unwrap();
    }

    fn commit(dir: &Path, msg: &str) {
        git(dir, &["add", "-A"]);
        git(dir, &["commit", "-qm", msg]);
    }

    /// A repo on main with two files.
    fn repo() -> tempfile::TempDir {
        let d = tempfile::tempdir().unwrap();
        let p = d.path();
        git(p, &["init", "-q", "-b", "main"]);
        write(p, "a.txt", "alpha line one\nalpha line two\nalpha line three\n");
        write(p, "b.txt", "bravo line one\nbravo line two\n");
        commit(p, "init");
        d
    }

    /// Squash-merges `branch` into main: one commit with its tree's changes.
    fn squash(p: &Path, branch: &str) {
        git(p, &["checkout", "-q", "main"]);
        git(p, &["merge", "-q", "--squash", branch]);
        git(p, &["commit", "-qm", &format!("squash {branch}")]);
    }

    #[test]
    fn a_branch_with_no_commits_of_its_own_is_empty() {
        let d = repo();
        let p = d.path();
        git(p, &["branch", "fresh"]);
        assert_eq!(judge(p, "main", "fresh").unwrap().grade, Grade::Empty);
    }

    #[test]
    fn a_fresh_squash_merge_is_a_no_op_merge() {
        let d = repo();
        let p = d.path();
        git(p, &["checkout", "-qb", "feat"]);
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line TWO changed here\nalpha line three\n",
        );
        commit(p, "one");
        write(p, "c.txt", "charlie new file contents\n");
        commit(p, "two");
        squash(p, "feat");
        let a = judge(p, "main", "feat").unwrap();
        assert_eq!(a.grade, Grade::Exact, "{a:?}");
        assert!(a.proof.contains("changes nothing"), "{}", a.proof);
    }

    #[test]
    fn a_squash_whose_files_main_edited_again_is_found_in_history() {
        let d = repo();
        let p = d.path();
        git(p, &["checkout", "-qb", "feat"]);
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line TWO changed here\nalpha line three\n",
        );
        commit(p, "feat");
        squash(p, "feat");
        // main rewrites the same line afterwards: the merge would conflict.
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line two rewritten by someone else\nalpha line three\n",
        );
        commit(p, "later");
        assert!(!merge_is_noop(p, "main", "feat"));
        let a = judge(p, "main", "feat").unwrap();
        assert_eq!(a.grade, Grade::Exact, "{a:?}");
        assert!(a.proof.contains("as it left them"), "{}", a.proof);
    }

    #[test]
    fn a_squash_mixed_with_other_work_in_the_same_file_is_likely() {
        let d = repo();
        let p = d.path();
        git(p, &["checkout", "-qb", "feat"]);
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line TWO from the branch\nalpha line three\n",
        );
        commit(p, "feat");
        // main lands the same line plus a change of its own in one commit,
        // so no main version of a.txt equals the branch's.
        git(p, &["checkout", "-q", "main"]);
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line TWO from the branch\nalpha line three\nanother thing entirely\n",
        );
        commit(p, "squash plus more");
        // And rewrites that line again later, so merging conflicts.
        write(
            p,
            "a.txt",
            "alpha line one\nalpha line two, third take\nalpha line three\nanother thing entirely\n",
        );
        commit(p, "later");
        assert!(!merge_is_noop(p, "main", "feat"));
        let a = judge(p, "main", "feat").unwrap();
        assert_eq!(a.grade, Grade::Likely, "{a:?}");
    }

    #[test]
    fn work_main_never_got_is_the_residual() {
        let d = repo();
        let p = d.path();
        git(p, &["checkout", "-qb", "feat"]);
        write(
            p,
            "b.txt",
            "bravo line one\nbravo line two\nbravo brand new behaviour\n",
        );
        commit(p, "feat");
        git(p, &["checkout", "-q", "main"]);
        write(
            p,
            "a.txt",
            "alpha line one\nunrelated change on main\nalpha line three\n",
        );
        commit(p, "main moves");
        let a = judge(p, "main", "feat").unwrap();
        assert_eq!(a.grade, Grade::Partial, "{a:?}");
        assert_eq!(
            a.residual,
            vec![ResidualFile {
                path: "b.txt".into(),
                added: 1,
                removed: 0,
                unread: false
            }]
        );
    }

    #[test]
    fn trivial_lines_alone_prove_nothing() {
        let d = repo();
        let p = d.path();
        // main adds a `}` somewhere; the branch adds one elsewhere.
        write(p, "c.txt", "fn a() {\n}\n");
        commit(p, "c");
        git(p, &["checkout", "-qb", "feat"]);
        write(p, "b.txt", "bravo line one\n}\nbravo line two\n");
        commit(p, "feat");
        git(p, &["checkout", "-q", "main"]);
        write(p, "b.txt", "bravo line one\nbravo line two\n}\nmore on main\n");
        commit(p, "main");
        assert_eq!(judge(p, "main", "feat").unwrap().grade, Grade::Partial);
    }

    #[test]
    fn a_deleted_file_counts_once_main_deletes_it_too() {
        let d = repo();
        let p = d.path();
        git(p, &["checkout", "-qb", "feat"]);
        git(p, &["rm", "-q", "b.txt"]);
        commit(p, "drop b");
        squash(p, "feat");
        write(p, "a.txt", "alpha rewritten\n");
        commit(p, "later");
        assert_eq!(judge(p, "main", "feat").unwrap().grade, Grade::Exact);
    }

    #[test]
    fn a_snapshot_holds_uncommitted_and_untracked_edits_and_leaves_the_index() {
        let d = repo();
        let p = d.path();
        assert_eq!(snapshot(p).unwrap(), None);
        write(p, "a.txt", "edited\n");
        write(p, "new.txt", "untracked\n");
        let before = git(p, &["status", "--porcelain"]);
        let c = snapshot(p).unwrap().unwrap();
        assert_eq!(git(p, &["show", &format!("{c}:new.txt")]), "untracked");
        assert_eq!(git(p, &["show", &format!("{c}:a.txt")]), "edited");
        assert_eq!(git(p, &["status", "--porcelain"]), before);
    }

    #[test]
    fn raw_records_parse_paths_with_spaces() {
        let s = ":100644 100644 aaa bbb M\0a b.txt\0\n:100644 000000 ccc 000 D\0gone.txt\0";
        assert_eq!(
            parse_raw(s),
            vec![
                ('M', "bbb".into(), "a b.txt".into()),
                ('D', "000".into(), "gone.txt".into())
            ]
        );
    }
}
