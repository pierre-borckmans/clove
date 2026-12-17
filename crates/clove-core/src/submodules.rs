//! Submodules checked out in a worktree keep their repository in the
//! worktree's admin dir (`.git/worktrees/<admin>/modules/...`), and that
//! repository's `core.worktree` names the worktree's path. A clone carries the
//! golden image's `.git` files, so its submodules would resolve to the golden
//! image's repositories and to its mount. Moving each repository into its
//! submodule folder makes the image self-contained: every clone gets its own.

use crate::git;
use anyhow::{Context, Result};
use std::path::{Path, PathBuf};

/// Moves the git dir of every checked-out submodule under `wt` (recursively)
/// into `<submodule>/.git`. Returns the submodules it moved.
pub(crate) fn embed_gitdirs(wt: &Path) -> Result<Vec<PathBuf>> {
    if !wt.join(".gitmodules").is_file() {
        return Ok(vec![]);
    }
    let out = git::out(
        wt,
        &[
            "submodule",
            "foreach",
            "--quiet",
            "--recursive",
            r#"printf '%s\n' "$displaypath""#,
        ],
    )?;
    let mut moved = vec![];
    // Nested ones first: their git dirs live inside their parent's.
    for rel in out.lines().rev().filter(|l| !l.is_empty()) {
        let sub = wt.join(rel);
        if embed_one(&sub).with_context(|| format!("move the git dir of submodule {rel} into it"))? {
            moved.push(sub);
        }
    }
    Ok(moved)
}

fn embed_one(sub: &Path) -> Result<bool> {
    let dot = sub.join(".git");
    if !dot.symlink_metadata().is_ok_and(|m| m.is_file()) {
        return Ok(false);
    }
    let s = std::fs::read_to_string(&dot)?;
    let Some(target) = s.trim().strip_prefix("gitdir:") else {
        return Ok(false);
    };
    let gitdir = sub.join(target.trim());
    if !gitdir.is_dir() {
        return Ok(false);
    }
    let tmp = sub.join(".git.clove-tmp");
    let _ = std::fs::remove_dir_all(&tmp);
    if std::fs::rename(&gitdir, &tmp).is_err() {
        copy_tree(&gitdir, &tmp)?;
        std::fs::remove_dir_all(&gitdir).with_context(|| format!("remove {}", gitdir.display()))?;
    }
    // From `/`: the submodule's `.git` file no longer resolves.
    let cfg = tmp.join("config");
    let st = git::cmd(Path::new("/"))
        .args(["config", "--file"])
        .arg(&cfg)
        .args(["--unset", "core.worktree"])
        .status()?;
    // 5: it wasn't set.
    if !matches!(st.code(), Some(0 | 5)) {
        anyhow::bail!("git config --unset core.worktree in {}: {st}", cfg.display());
    }
    std::fs::remove_file(&dot)?;
    std::fs::rename(&tmp, &dot)?;
    Ok(true)
}

fn copy_tree(from: &Path, to: &Path) -> Result<()> {
    let m = from.symlink_metadata()?;
    if m.is_symlink() {
        std::os::unix::fs::symlink(std::fs::read_link(from)?, to)?;
    } else if m.is_dir() {
        std::fs::create_dir_all(to)?;
        for e in std::fs::read_dir(from)? {
            let e = e?;
            copy_tree(&e.path(), &to.join(e.file_name()))?;
        }
    } else {
        std::fs::copy(from, to).with_context(|| format!("copy {}", from.display()))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    fn git(dir: &Path, args: &[&str]) -> String {
        let o = Command::new("git")
            .args([
                "-c",
                "protocol.file.allow=always",
                "-c",
                "user.name=t",
                "-c",
                "user.email=t@t",
            ])
            .args(["-c", "init.defaultBranch=main", "-c", "commit.gpgsign=false"])
            .args(args)
            .current_dir(dir)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .output()
            .unwrap();
        assert!(
            o.status.success(),
            "git {args:?}: {}",
            String::from_utf8_lossy(&o.stderr)
        );
        String::from_utf8(o.stdout).unwrap()
    }

    fn repo(dir: &Path) {
        std::fs::create_dir_all(dir).unwrap();
        git(dir, &["init", "-q"]);
        std::fs::write(dir.join("f"), dir.display().to_string()).unwrap();
        git(dir, &["add", "f"]);
        git(dir, &["commit", "-qm", "f"]);
    }

    #[test]
    fn a_copied_worktree_keeps_working_submodules() {
        let t = tempfile::tempdir().unwrap();
        let t = t.path().canonicalize().unwrap();
        let (inner, lib, main) = (t.join("inner"), t.join("lib"), t.join("main"));
        repo(&inner);
        repo(&lib);
        git(&lib, &["submodule", "add", "-q", inner.to_str().unwrap(), "deep"]);
        git(&lib, &["commit", "-qm", "deep"]);
        repo(&main);
        git(
            &main,
            &["submodule", "add", "-q", lib.to_str().unwrap(), "vendor/lib"],
        );
        git(&main, &["commit", "-qm", "lib"]);

        let golden = t.join("mnt/golden/main");
        git(
            &main,
            &["worktree", "add", "-q", "--detach", golden.to_str().unwrap()],
        );
        git(&golden, &["submodule", "update", "-q", "--init", "--recursive"]);

        let moved = embed_gitdirs(&golden).unwrap();
        assert_eq!(
            moved,
            vec![golden.join("vendor/lib/deep"), golden.join("vendor/lib")]
        );
        assert!(golden.join("vendor/lib/.git").is_dir());
        assert!(golden.join("vendor/lib/deep/.git").is_dir());
        assert_eq!(git(&golden, &["status", "--porcelain"]), "");

        // A clone: the image copied elsewhere, the golden image gone.
        let clone = t.join("clones/feat/main");
        std::fs::create_dir_all(clone.parent().unwrap()).unwrap();
        copy_tree(&golden, &clone).unwrap();
        std::fs::remove_dir_all(t.join("mnt")).unwrap();
        let admin = std::fs::read_to_string(clone.join(".git")).unwrap();
        let admin = Path::new(admin.trim().strip_prefix("gitdir: ").unwrap());
        std::fs::write(
            admin.join("gitdir"),
            format!("{}\n", clone.join(".git").display()),
        )
        .unwrap();

        assert_eq!(git(&clone, &["status", "--porcelain"]), "");
        let top = git(&clone.join("vendor/lib/deep"), &["rev-parse", "--show-toplevel"]);
        assert_eq!(Path::new(top.trim()), clone.join("vendor/lib/deep"));
        assert_eq!(embed_gitdirs(&clone).unwrap(), Vec::<PathBuf>::new());
    }

    #[test]
    fn no_gitmodules_runs_no_git() {
        let t = tempfile::tempdir().unwrap();
        assert!(embed_gitdirs(t.path()).unwrap().is_empty());
    }
}
