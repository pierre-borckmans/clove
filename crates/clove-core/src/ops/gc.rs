//! `gc`: finds and removes what interrupted operations and outside tools left.

use super::registration::{admin_registration_matches, drop_admin_registration, remove_reservation_dir};
use crate::backend;
use crate::git;
use crate::repo::{CloneMeta, Clove, PLACED_FILE, write_json};
use crate::util::{FileLock, now_unix};
use anyhow::{Context, Result, bail};
use std::path::{Path, PathBuf};

/// What a clone slot left without `meta.json` by a `new` or `fork` that died
/// holds (see [`Clove::interrupted_clone`]).
pub(super) enum Interrupted {
    /// Nothing checked out in it: no registration for it, or no storage.
    Bare,
    /// Checked out, with nothing uncommitted.
    Clean,
    /// Checked out, with uncommitted changes.
    Work,
    /// Unmounted, and looking was not allowed to mount it.
    Unchecked,
    /// Could not be looked at safely.
    Unsafe(anyhow::Error),
}

/// The leftover line for a clone marked to go once nothing uses it.
pub(crate) fn pending_action(name: &str) -> String {
    format!("remove clone {name} once nothing uses it (asked earlier)")
}

impl Clove {
    /// What an outside tool broke, if anything. A clone needs its git
    /// registration (the admin dir) and, when mounted, its worktree.
    pub(super) fn clone_issue(&self, name: &str, wt: &Path, mounted: bool) -> Option<String> {
        if !self.clone_admin(name).exists() {
            return Some("unregistered from git outside clove".into());
        }
        if mounted && !wt.join(".git").exists() {
            return Some("worktree deleted outside clove".into());
        }
        None
    }

    /// Puts back what [`Clove::clone_issue`] finds missing, so the clone can be
    /// inspected again. Git's own copy of HEAD went with a deleted registration:
    /// the new one is on the clone's branch, or when detached the commit it was
    /// made at, with the index read from it, so any difference shows as a change.
    fn relink_clone(&self, name: &str, meta: &CloneMeta) -> Result<()> {
        if !self.store()?.clone_attached(&self.layout(), name, &meta.mount) {
            self.mount_inner(name, false)?;
        }
        let admin = self.clone_admin(name);
        if admin.exists() {
            return crate::rename::link_admin(&admin, &meta.path, name);
        }
        let head = match &meta.branch {
            Some(b) if git::ref_exists(&self.root, &format!("refs/heads/{b}")) => {
                format!("ref: refs/heads/{b}")
            }
            _ => meta
                .setup_commit
                .clone()
                .unwrap_or_else(|| meta.golden_commit.clone()),
        };
        std::fs::create_dir_all(self.common_dir.join("worktrees"))?;
        std::fs::create_dir(&admin)?;
        std::fs::write(admin.join("HEAD"), format!("{head}\n"))?;
        std::fs::write(admin.join("commondir"), "../..\n")?;
        crate::rename::link_admin(&admin, &meta.path, name)?;
        git::run_ok(&meta.path, &["read-tree", "HEAD"])
    }

    /// Whether the slot `name`, which has no `meta.json` and no creator,
    /// holds work. With `attach`, mounts its image to look.
    pub(super) fn interrupted_clone(&self, name: &str, attach: bool) -> Interrupted {
        let wt = self.worktree_of(name);
        let admin = self.clone_admin(name);
        // `new` and `fork` point the registration at the worktree before
        // they check anything out in it.
        if !admin_registration_matches(&admin, &wt) {
            return Interrupted::Bare;
        }
        let look = || -> Result<Interrupted> {
            let store = self.store()?;
            let mount = self.mount_of(name);
            if !store.clone_attached(&self.layout(), name, &mount) {
                if !store.clone_stored(&self.layout(), name, &mount) {
                    return Ok(Interrupted::Bare);
                }
                if !attach {
                    return Ok(Interrupted::Unchecked);
                }
                store.clone_attach(&self.layout(), name, &mount)?;
            }
            match wt.join(".git").symlink_metadata() {
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Interrupted::Bare),
                r => r?,
            };
            let git_dir = git::out(&wt, &["rev-parse", "--git-dir"])?;
            if wt.join(git_dir).canonicalize()? != admin.canonicalize()? {
                bail!("its Git admin directory does not match its registration");
            }
            let top = git::out(&wt, &["rev-parse", "--show-toplevel"])?;
            if Path::new(&top).canonicalize()? != wt.canonicalize()? {
                bail!("its Git checkout root does not match the clone path");
            }
            Ok(if git::holds_work(&wt)? {
                Interrupted::Work
            } else {
                Interrupted::Clean
            })
        };
        look().unwrap_or_else(Interrupted::Unsafe)
    }

    /// Gives an interrupted clone that holds work the record `new` would
    /// have written, so it lists, mounts and removes like any other. Its
    /// setup is marked interrupted: `clove setup` finishes it.
    fn adopt_interrupted(&self, name: &str) -> Result<()> {
        let wt = self.worktree_of(name);
        let golden = self.golden_meta().ok().flatten();
        let golden_commit = match &golden {
            Some(g) => g.commit.clone(),
            None => git::head_commit(&wt).context("read the clone's HEAD")?,
        };
        let meta = CloneMeta {
            name: name.to_string(),
            branch: git::current_branch(&wt),
            path: wt,
            mount: self.mount_of(name),
            base: self.config.base.clone(),
            golden_commit,
            golden_generation: golden.map_or(0, |g| g.generation),
            created_at: now_unix(),
            timings: vec![],
            total_ms: 0.0,
            failed_steps: vec!["setup (interrupted)".into()],
            setup_commit: None,
            forked_from: None,
            past: vec![],
            made_by: vec![],
            group: None,
        };
        let dir = self.clone_dir(name);
        write_json(&dir.join("meta.json"), &meta)?;
        let _ = std::fs::remove_file(dir.join(super::CREATING_LOCK));
        let _ = std::fs::remove_file(dir.join(PLACED_FILE));
        Ok(())
    }

    /// Finds leftovers from interrupted operations. With `apply`, removes them.
    /// Only `apply` takes the repo lock: a listing must not queue behind
    /// (or in front of) `new`, and the app asks for one often.
    pub fn gc(&self, apply: bool) -> Result<Vec<String>> {
        let _lock = if apply { Some(self.lock()?) } else { None };
        let mut actions = vec![];
        if let Some((from, to)) = self.interrupted_rename() {
            actions.push(format!(
                "put back clone {from}: its rename to {to} was interrupted"
            ));
            if apply {
                self.recover_rename_locked()?;
            }
        }
        actions.extend(self.recover_trash(apply));
        let names = self.clone_names()?;
        let store = self.store()?;
        for n in &names {
            let mount = self.mount_of(n);
            if store.rewind_interrupted(&self.layout(), n, &mount) {
                actions.push(format!("put back clone {n}: a rewind was interrupted"));
                if apply {
                    store.rewind_undo(&self.layout(), n, &mount)?;
                }
            }
        }
        // Not just `names`: a clone may be mid-creation (no meta.json yet), or
        // made while the lock is released below. Check progress before meta:
        // a creator writes meta.json before it lets go of the lock.
        let live = |n: &str| {
            names.iter().any(|x| x == n)
                || self.clone_in_progress(n)
                || self.clone_dir(n).join("meta.json").exists()
        };

        // Slots a dead `new` or `fork` left: removed when they hold no work,
        // otherwise kept, and made clones again when that works.
        let mut kept = vec![];
        if let Ok(rd) = std::fs::read_dir(self.state.join("clones")) {
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                if live(&n) {
                    continue;
                }
                match self.interrupted_clone(&n, apply) {
                    Interrupted::Bare | Interrupted::Clean => {
                        actions.push(format!("remove half-created clone {n}"));
                        if apply {
                            let (mount, wt) = (self.mount_of(&n), self.worktree_of(&n));
                            let _ = store.clone_detach(&self.layout(), &n, &mount, true);
                            let _ = store.clone_delete(&self.layout(), &n, &mount);
                            let _ = drop_admin_registration(&self.clone_admin(&n), &wt);
                            if mount != self.clone_mount(&n) {
                                let _ = std::fs::remove_dir(&mount);
                            }
                            std::fs::remove_dir_all(e.path())?;
                        }
                    }
                    Interrupted::Work if !apply => {
                        actions.push(format!(
                            "make half-created clone {n} a clone again: it has uncommitted changes"
                        ));
                        kept.push(n);
                    }
                    Interrupted::Work => {
                        actions.push(match self.adopt_interrupted(&n) {
                            Ok(()) => format!(
                                "kept half-created clone {n}: it has uncommitted changes, so it's a clone again (`clove setup {n}` finishes its setup)"
                            ),
                            Err(e) => format!("kept half-created clone {n}: it has uncommitted changes ({e:#})"),
                        });
                        kept.push(n);
                    }
                    Interrupted::Unchecked => {
                        actions.push(format!(
                            "remove half-created clone {n}, unless it has uncommitted changes"
                        ));
                        kept.push(n);
                    }
                    Interrupted::Unsafe(e) => {
                        let verb = if apply { "kept" } else { "keep" };
                        actions.push(format!(
                            "{verb} half-created clone {n}: cannot safely inspect it: {e:#}"
                        ));
                        kept.push(n);
                    }
                }
            }
        }
        let live = |n: &str| live(n) || kept.iter().any(|k| k == n);
        let pending = self.pending_removals();
        for n in &pending {
            actions.push(pending_action(n));
        }
        // remove() takes the repo lock itself: release ours around it.
        let _lock = if apply && !pending.is_empty() {
            drop(_lock);
            self.remove_pending(&crate::events::Silent);
            Some(self.lock()?)
        } else {
            _lock
        };
        // Clones an outside tool broke: worktree deleted, or unregistered.
        for n in &names {
            let Ok(Some(meta)) = self.clone_meta(n) else {
                continue;
            };
            let mounted = store.clone_attached(&self.layout(), n, &meta.mount);
            if let Some(issue) = self.clone_issue(n, &meta.path, mounted) {
                // A mounted worktree with nothing in it has nothing to lose.
                // Anything else may hold work, and goes only as `rm` would let it.
                let empty = mounted
                    && if meta.placed() {
                        crate::placed::is_empty(&meta.path)
                    } else {
                        crate::rename::is_empty_or_missing(&meta.path)
                    };
                actions.push(if empty {
                    format!("remove clone {n}: {issue}")
                } else {
                    format!("remove clone {n}: {issue}, unless it has uncommitted changes")
                });
                if !apply {
                    continue;
                }
                if !empty
                    && let Err(e) = self
                        .relink_clone(n, &meta)
                        .and_then(|()| self.require_clean_clone(n))
                {
                    actions.push(format!("kept clone {n}: {e:#}"));
                    continue;
                }
                for f in self.teardown(n, &crate::events::Silent) {
                    actions.push(format!("teardown of clone {n}: {f}"));
                }
                let _ = store.clone_detach(&self.layout(), n, &meta.mount, true);
                let _ = std::fs::remove_dir_all(self.clone_admin(n));
                self.forget_checkpoints(n);
                let _ = store.clone_delete(&self.layout(), n, &meta.mount);
                let _ = std::fs::remove_dir_all(self.clone_dir(n));
                let _ = std::fs::remove_dir(&meta.mount);
            }
        }
        if let Ok(rd) = std::fs::read_dir(self.common_dir.join("worktrees")) {
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                if let Some(clone) = n.strip_prefix("clove-")
                    && !live(clone)
                    && stale_registration(&e.path(), &self.worktree_of(clone))
                {
                    actions.push(format!("remove git registration {n}"));
                    if apply {
                        remove_reservation_dir(&e.path())?;
                    }
                }
            }
        }
        if let Ok(rd) = std::fs::read_dir(self.clone_root()) {
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                let empty = std::fs::read_dir(e.path())
                    .map(|mut d| d.next().is_none())
                    .unwrap_or(false);
                // The spare's mount point is handled below, with the spare.
                if !live(&n) && empty && e.path() != self.spare_mount() {
                    actions.push(format!("remove empty mount point {}", e.path().display()));
                    if apply {
                        let _ = std::fs::remove_dir(e.path());
                    }
                }
            }
        }
        // Daemons started from a clone that is gone or unmounted (a forced
        // unmount, a clone removed outside clove): nothing else stops them,
        // and some spin once their files are gone.
        let roots = clone_roots(&self.clone_root());
        for (pid, ppid, exe) in backend::processes() {
            let Some(clone) = clone_of(&exe, &roots) else {
                continue;
            };
            let known = live(&clone);
            if ppid != 1 || (known && store.clone_attached(&self.layout(), &clone, &self.mount_of(&clone))) {
                continue;
            }
            let what = exe
                .file_name()
                .map_or_else(|| exe.display().to_string(), |n| n.to_string_lossy().to_string());
            let state = if known { "unmounted" } else { "removed" };
            actions.push(format!(
                "stop {what} (pid {pid}), still running from {state} clone {clone}"
            ));
            if apply {
                backend::stop_processes(&[pid], std::time::Duration::from_secs(5));
            }
        }
        match self.spare_state() {
            crate::spare::SpareState::Stale(why) => {
                actions.push(format!("detach and delete the spare clone: {why}"));
                if apply {
                    self.discard_spare(true)?;
                }
            }
            crate::spare::SpareState::Off if self.spare_exists() => {
                actions.push("detach and delete the spare clone (spare = false)".into());
                if apply {
                    self.discard_spare(false)?;
                }
            }
            _ => {}
        }
        if store.golden_stuck(&self.layout())
            && let Ok(lock) = FileLock::try_acquire(&self.state.join("refresh.lock"))
        {
            actions.push("unmount golden image left mounted by an interrupted refresh".into());
            if apply {
                store.golden_reset(&self.layout())?;
            }
            drop(lock);
        }
        if let Some(cur) = self.current_generation()?
            && let Ok(rd) = std::fs::read_dir(self.golden_dir())
        {
            // A newer generation is a running refresh's build, unless no
            // refresh runs. Held while deleting so none starts meanwhile.
            let idle = FileLock::try_acquire(&self.state.join("refresh.lock")).ok();
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                let Some(g) = n.strip_prefix("gen-").and_then(|g| g.parse::<u32>().ok()) else {
                    continue;
                };
                if g == cur || (g > cur && idle.is_none()) {
                    continue;
                }
                actions.push(format!("remove old golden {n}"));
                if apply {
                    store.golden_drop(&self.layout(), g)?;
                    // The refresh that made it may be deleting it too.
                    match std::fs::remove_dir_all(e.path()) {
                        Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.into()),
                        _ => {}
                    }
                }
            }
        }
        let due = self.trash_due();
        for p in &due {
            actions.push(format!(
                "delete {} from the trash ({}): {}",
                p.item.entry.name,
                crate::util::human_bytes_or_pending(p.item.bytes),
                p.why.label()
            ));
        }
        if apply && !due.is_empty() {
            drop(_lock);
            self.expire_trash();
        }
        Ok(actions)
    }
}

/// A registration a clone with no record left: it names that clone's
/// worktree, or none that exists. One naming another worktree is not ours.
fn stale_registration(dir: &Path, wt: &Path) -> bool {
    if admin_registration_matches(dir, wt) {
        return true;
    }
    match std::fs::read_to_string(dir.join("gitdir")) {
        Ok(gitdir) => Path::new(gitdir.trim()).symlink_metadata().is_err(),
        Err(_) => true,
    }
}

/// A folder deep enough to hold clones and nothing else: never `/`, an empty
/// path, or a top-level system folder.
fn safe_root(p: &Path) -> bool {
    p.is_absolute() && p.components().count() >= 4
}

/// Where clones of this repo live, as written and resolved. Empty when the
/// folder doesn't exist: a missing one must never become an empty prefix,
/// which every path starts with.
fn clone_roots(root: &Path) -> Vec<PathBuf> {
    let mut v = vec![];
    if let Ok(real) = root.canonicalize() {
        v.push(root.to_path_buf());
        v.push(real);
    }
    v.retain(|r| safe_root(r));
    v
}

/// The clone a process's executable lives in, if it lives under a root.
fn clone_of(exe: &Path, roots: &[PathBuf]) -> Option<String> {
    let rel = roots.iter().find_map(|r| exe.strip_prefix(r).ok())?;
    match rel.components().next()? {
        std::path::Component::Normal(first) => Some(first.to_string_lossy().to_string()),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_missing_clone_folder_claims_no_process() {
        let gone = Path::new("/Users/nobody/src/app.clove");
        assert!(clone_roots(gone).is_empty());
        assert_eq!(clone_of(Path::new("/usr/libexec/logd"), &clone_roots(gone)), None);
        // What 0.1.12 to 0.1.17 did: an empty root matched every process.
        assert_eq!(clone_of(Path::new("/usr/libexec/logd"), &[PathBuf::new()]), None);
    }

    #[test]
    fn only_deep_folders_are_roots() {
        for p in ["", "/", "/Users", "/Users/me", "relative/a/b/c"] {
            assert!(!safe_root(Path::new(p)), "{p:?}");
        }
        assert!(safe_root(Path::new("/Users/me/src/app.clove")));
    }

    #[test]
    fn a_process_belongs_to_the_clone_folder_it_runs_from() {
        let t = tempfile::tempdir().unwrap();
        let root = t.path().join("app.clove");
        std::fs::create_dir_all(&root).unwrap();
        let roots = clone_roots(&root);
        assert!(!roots.is_empty());
        let exe = roots[1].join("feat-x/app/node_modules/.bin/turbo");
        assert_eq!(clone_of(&exe, &roots).as_deref(), Some("feat-x"));
        assert_eq!(clone_of(Path::new("/usr/bin/git"), &roots), None);
    }
}
