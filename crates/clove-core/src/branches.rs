//! Local branches no worktree has checked out: left behind by removed
//! worktrees, agents' scaffolding, slices folded into other PRs. Each is
//! judged on content (see [`crate::absorbed`]), never on PR state, so a
//! squash merge counts. Only branches deleting loses nothing from are listed
//! (exact, likely, empty); one holding work the base lacks isn't a cleanup
//! candidate and never shows. Nothing here deletes on its own: the cleanup
//! views and `clove prune --branches` list them, and the user picks.

use crate::absorbed::{self, Absorption, Grade};
use crate::events::{Event, Reporter};
use crate::git;
use crate::history::{By, Kind, Removed};
use crate::repo::{Clove, read_json, write_json};
use crate::util::now_unix;
use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashSet};

/// One local branch outside every worktree whose change the base already has.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct BranchCheck {
    pub branch: String,
    /// Short commit.
    pub head: String,
    pub grade: Grade,
    /// The proof that held.
    pub proof: String,
    /// Newest of its tip's commit date and its reflog (unix seconds).
    pub touched_at: u64,
    /// Its upstream, if it has one ("origin/feat-x").
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub upstream: Option<String>,
}

impl BranchCheck {
    /// Whether cleanup ticks it without being asked: exact proofs only.
    pub fn preselected(&self) -> bool {
        self.grade == Grade::Exact
    }
}

/// What deleting branches did.
#[derive(Debug, Clone, Default, Serialize)]
pub struct BranchRemoval {
    pub removed: Vec<String>,
    /// "kept feat-x: origin/main lacks +3 −1 in 1 file".
    pub kept: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct BranchCache {
    checked_at: u64,
    entries: Vec<Cached>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
struct Cached {
    /// Full tip commit the check judged.
    tip: String,
    /// Full base commit it judged against.
    base: String,
    /// When (unix seconds).
    #[serde(default)]
    judged_at: u64,
    check: BranchCheck,
}

/// Branches judged side by side: git is the bottleneck, not the CPU.
const WORKERS: usize = 4;

/// In the background, a partial branch is judged again at most this often
/// as the base moves: a big one reads megabytes of patches each time, and
/// its work lands rarely.
pub(crate) const BACKGROUND_PARTIAL_SECS: u64 = 3600;

/// One `for-each-ref` row.
struct Local {
    branch: String,
    tip: String,
    committed: u64,
    upstream: Option<String>,
}

impl Clove {
    fn branch_cache_path(&self) -> std::path::PathBuf {
        self.state.join("branches.json")
    }

    /// The last check, branches since deleted or checked out left out. For a
    /// view to show at once while a fresh one runs.
    pub fn branch_checks_cached(&self) -> Option<(u64, Vec<BranchCheck>)> {
        let c: BranchCache = read_json(&self.branch_cache_path()).ok().flatten()?;
        let live: HashSet<String> = self
            .stray_branches()
            .ok()?
            .into_iter()
            .map(|l| l.branch)
            .collect();
        let checks = c
            .entries
            .into_iter()
            .map(|e| e.check)
            .filter(|b| b.grade != Grade::Partial && live.contains(&b.branch))
            .collect();
        Some((c.checked_at, checks))
    }

    /// Judges every local branch no worktree has checked out against the
    /// base. A verdict is reused while the branch's tip is unchanged and
    /// either the base is too or the verdict can't change as the base moves
    /// on (exact, likely and empty only get truer). Saved for the views.
    /// Returns the ones deleting loses nothing from: partial ones are left out.
    pub fn branch_checks(&self) -> Result<Vec<BranchCheck>> {
        self.branch_checks_within(0)
    }

    /// [`Clove::branch_checks`] for the service: partial verdicts younger
    /// than [`BACKGROUND_PARTIAL_SECS`] stand even though the base moved.
    pub fn branch_checks_background(&self) -> Result<Vec<BranchCheck>> {
        self.branch_checks_within(BACKGROUND_PARTIAL_SECS)
    }

    fn branch_checks_within(&self, partial_secs: u64) -> Result<Vec<BranchCheck>> {
        let now = now_unix();
        let base = &self.config.base;
        let base_oid = git::out(&self.root, &["rev-parse", &format!("{base}^{{commit}}")])?
            .trim()
            .to_string();
        let before = read_json::<BranchCache>(&self.branch_cache_path()).ok().flatten();
        let old: BTreeMap<String, Cached> = before
            .as_ref()
            .map(|c| {
                c.entries
                    .iter()
                    .map(|e| (e.check.branch.clone(), e.clone()))
                    .collect()
            })
            .unwrap_or_default();
        let locals = self.stray_branches()?;
        let entries: Vec<Option<Cached>> = crate::util::par_map(&locals, WORKERS, |l| {
            if let Some(c) = old.get(&l.branch).filter(|c| c.tip == l.tip)
                && (c.base == base_oid
                    || c.check.grade != Grade::Partial
                    || now.saturating_sub(c.judged_at) < partial_secs)
            {
                let mut c = c.clone();
                c.check.touched_at = self.touched_at(l);
                return Some(c);
            }
            let a = absorbed::judge(&self.root, base, &l.tip).ok()?;
            Some(Cached {
                tip: l.tip.clone(),
                base: base_oid.clone(),
                judged_at: now,
                check: self.branch_check(l, a),
            })
        });
        let entries: Vec<Cached> = entries.into_iter().flatten().collect();
        // Partial ones stay in the cache, so the background limit holds, but
        // aren't offered: deleting them would lose work.
        let checks = entries
            .iter()
            .map(|e| e.check.clone())
            .filter(|c| c.grade != Grade::Partial)
            .collect();
        // The app lists again on every state change it sees: an unchanged
        // answer must not be one.
        if before.is_none_or(|b| b.entries != entries) {
            let _ = write_json(
                &self.branch_cache_path(),
                &BranchCache {
                    checked_at: now_unix(),
                    entries,
                },
            );
        }
        Ok(checks)
    }

    fn branch_check(&self, l: &Local, a: Absorption) -> BranchCheck {
        BranchCheck {
            branch: l.branch.clone(),
            head: l.tip.chars().take(12).collect(),
            grade: a.grade,
            proof: a.proof,
            touched_at: self.touched_at(l),
            upstream: l.upstream.clone(),
        }
    }

    fn touched_at(&self, l: &Local) -> u64 {
        let reflog = std::fs::metadata(self.common_dir.join("logs/refs/heads").join(&l.branch))
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map_or(0, |d| d.as_secs());
        l.committed.max(reflog)
    }

    /// Local branches that no worktree (main checkout, clone, golden image,
    /// plain worktree) has checked out, minus the base's own branch.
    fn stray_branches(&self) -> Result<Vec<Local>> {
        let out = git::out(
            &self.root,
            &[
                "for-each-ref",
                "--format=%(refname:short)%00%(objectname)%00%(committerdate:unix)%00%(upstream:short)",
                "refs/heads",
            ],
        )?;
        let wt = git::out(&self.root, &["worktree", "list", "--porcelain"])?;
        let mut held: HashSet<String> = wt
            .lines()
            .filter_map(|l| l.strip_prefix("branch refs/heads/"))
            .map(str::to_string)
            .collect();
        if let Some((_, b)) = git::split_remote_ref(&self.root, &self.config.base) {
            held.insert(b);
        } else {
            held.insert(self.config.base.clone());
        }
        Ok(out
            .lines()
            .filter_map(|line| {
                let mut f = line.split('\0');
                let branch = f.next()?.to_string();
                let tip = f.next()?.to_string();
                let committed = f.next()?.parse().unwrap_or(0);
                let upstream = f.next().filter(|u| !u.is_empty()).map(str::to_string);
                Some(Local {
                    branch,
                    tip,
                    committed,
                    upstream,
                })
            })
            .filter(|l| !held.contains(&l.branch))
            .collect())
    }

    /// Deletes `names`, each judged again first: one that turned partial,
    /// got checked out or moved is kept, with why. Each deletion lands in
    /// the history with the command that brings it back.
    pub fn remove_branches(&self, names: &[String], r: &dyn Reporter) -> Result<BranchRemoval> {
        let base = &self.config.base;
        let locals = self.stray_branches()?;
        let mut out = BranchRemoval::default();
        for name in names {
            let Some(l) = locals.iter().find(|l| &l.branch == name) else {
                let why = if git::ref_exists(&self.root, &format!("refs/heads/{name}")) {
                    "checked out in a worktree"
                } else {
                    "no such branch"
                };
                out.kept.push(format!("kept {name}: {why}"));
                continue;
            };
            let a = match absorbed::judge(&self.root, base, &l.tip) {
                Ok(a) => a,
                Err(e) => {
                    out.kept.push(format!("kept {name}: couldn't judge it: {e:#}"));
                    continue;
                }
            };
            if a.grade == Grade::Partial {
                out.kept.push(format!("kept {name}: {}", a.proof));
                continue;
            }
            // Deleting by its exact commit: if it moved since, git refuses.
            let refname = format!("refs/heads/{name}");
            if let Err(e) = git::run_ok(&self.root, &["update-ref", "-d", &refname, &l.tip]) {
                out.kept.push(format!("kept {name}: {}", crate::user_message(&e)));
                continue;
            }
            self.record_removal(Removed {
                at: 0,
                kind: Kind::Branch,
                name: name.clone(),
                path: self.root.clone(),
                branch: Some(name.clone()),
                head: Some(l.tip.chars().take(12).collect()),
                by: By::Prune,
                reason: Some(format!("{}: {}", a.grade.word(), a.proof)),
                branch_deleted: true,
                trash: None,
                pr: None,
                made_by: vec![],
            });
            out.removed.push(name.clone());
        }
        for k in &out.kept {
            r.event(Event::Warn { message: k.clone() });
        }
        // The cache drops what went on the next check; drop it now for views.
        if !out.removed.is_empty()
            && let Some(mut c) = read_json::<BranchCache>(&self.branch_cache_path()).ok().flatten()
        {
            c.entries.retain(|e| !out.removed.contains(&e.check.branch));
            let _ = write_json(&self.branch_cache_path(), &c);
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_exact_is_preselected() {
        let mk = |grade| BranchCheck {
            branch: "b".into(),
            head: "abc".into(),
            grade,
            proof: String::new(),
            touched_at: 0,
            upstream: None,
        };
        assert!(mk(Grade::Exact).preselected());
        assert!(!mk(Grade::Likely).preselected());
        assert!(!mk(Grade::Empty).preselected());
    }
}
