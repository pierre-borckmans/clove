//! `mount.idle_after`: the service unmounts clones nothing uses, so the
//! number of attached disk images stays low (macOS's disk image service
//! stalls with hundreds attached). A clone mounts again on use.
//!
//! "Unused" is cheap to tell every minute: no process works in the clone,
//! and neither git nor a write to its volume happened for `idle_after`. A
//! clone's volume is a disk image file of its own, so any write in it (an
//! edit, a build) moves the image's mtime: one `stat` per clone covers what
//! git's files miss, without walking the tree.

use crate::events::{Event, Reporter};
use crate::history::{By, Kind, Removed};
use crate::repo::Clove;
use crate::util::now_unix;
use std::path::PathBuf;

/// What only clove stops by itself and that holds a clone for nobody.
const CACHE_DAEMON: &str = "git fsmonitor";

fn mtime_secs(p: &std::path::Path) -> u64 {
    std::fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map_or(0, |d| d.as_secs())
}

impl Clove {
    /// When a clone was last used, as far as cheap signals tell: the newest
    /// of git's activity in it (what auto-prune waits on) and the last write
    /// to its volume (its image file's mtime).
    pub fn last_used(&self, name: &str) -> u64 {
        let image = self
            .store()
            .ok()
            .and_then(|s| s.clone_storage_file(&self.layout(), name))
            .map_or(0, |f| mtime_secs(&f));
        self.last_activity(name).max(image)
    }

    fn idle_mark(&self, name: &str) -> PathBuf {
        self.state.join("idle-unmounted").join(name)
    }

    /// The service unmounted it for being idle, and it wasn't mounted since.
    pub fn idle_unmounted(&self, name: &str) -> bool {
        self.idle_mark(name).exists()
    }

    pub(crate) fn clear_idle_mark(&self, name: &str) {
        let _ = std::fs::remove_file(self.idle_mark(name));
    }

    /// Whether the login mount (`mount --all-repos`) leaves it alone: not
    /// mounted, and idle past `mount.idle_after` or unmounted for that and
    /// unused since. Mounting every clone at login would undo the setting.
    pub fn stays_unmounted(&self, name: &str) -> bool {
        let after = self.config.mount.idle_after_secs;
        if after == 0 || self.shared_volume() {
            return false;
        }
        let mounted = match (self.store(), self.clone_meta(name)) {
            (Ok(s), Ok(Some(m))) => s.clone_attached(&self.layout(), name, &m.mount),
            _ => return false,
        };
        !mounted && (self.idle_unmounted(name) || now_unix().saturating_sub(self.last_used(name)) >= after)
    }

    /// Unmounts the clones idle past `mount.idle_after`: mounted, nothing
    /// but git's fsmonitor running in them, quiet that long. One `lsof` for
    /// all of them, only when one is quiet enough. Each lands in the history.
    pub fn unmount_idle(&self, r: &dyn Reporter) -> Vec<String> {
        let after = self.config.mount.idle_after_secs;
        if after == 0 || self.shared_volume() {
            return vec![];
        }
        let (Ok(store), Ok(names)) = (self.store(), self.clone_names()) else {
            return vec![];
        };
        let layout = self.layout();
        let now = now_unix();
        let pending = self.pending_removals();
        let quiet: Vec<(String, u64)> = names
            .into_iter()
            .filter(|n| !pending.contains(n))
            .filter_map(|n| {
                let meta = self.clone_meta(&n).ok()??;
                if !store.clone_attached(&layout, &n, &meta.mount) {
                    return None;
                }
                let idle = now.saturating_sub(self.last_used(&n));
                (idle >= after).then_some((n, idle))
            })
            .collect();
        if quiet.is_empty() {
            return vec![];
        }
        let names: Vec<String> = quiet.iter().map(|(n, _)| n.clone()).collect();
        let Ok(procs) = self.processes(&names) else {
            return vec![];
        };
        let mut out = vec![];
        for (name, idle) in quiet {
            let used = procs
                .get(&name)
                .is_some_and(|ps| ps.iter().any(|p| p.label != CACHE_DAEMON));
            if used {
                continue;
            }
            match self.unmount(&name, false) {
                Ok(()) => {
                    if let Some(dir) = self.idle_mark(&name).parent() {
                        let _ = std::fs::create_dir_all(dir);
                    }
                    let _ = std::fs::write(self.idle_mark(&name), now.to_string());
                    let meta = self.clone_meta(&name).ok().flatten();
                    self.record_removal(Removed {
                        at: now,
                        kind: Kind::Mount,
                        name: name.clone(),
                        path: meta.as_ref().map(|m| m.path.clone()).unwrap_or_default(),
                        branch: meta.as_ref().and_then(|m| m.branch.clone()),
                        head: None,
                        by: By::IdleUnmount,
                        reason: Some(format!(
                            "quiet for {}, nothing running in it",
                            crate::util::human_age(idle)
                        )),
                        branch_deleted: false,
                        trash: None,
                        pr: None,
                        made_by: vec![],
                    });
                    out.push(name);
                }
                // Something started using it since the scan.
                Err(e) if crate::error::Refusal::of(&e).is_some() => {}
                Err(e) => r.event(Event::Warn {
                    message: format!("idle unmount kept {name} mounted: {e:#}"),
                }),
            }
        }
        out
    }
}

/// Mounts the clone `path` lies in when it isn't mounted, so an app opened
/// on it (an editor, a terminal, Finder) finds its files and not an empty
/// folder. Some(name) when it mounted one. Reads clone records only; opens
/// the one repo that has it.
pub fn mount_containing(path: &std::path::Path) -> anyhow::Result<Option<String>> {
    use crate::repo::{CloneMeta, RepoRecord, read_json};
    // Linux clones are folders of one shared volume, never mount points.
    if cfg!(target_os = "linux") && path.exists() {
        return Ok(None);
    }
    let Ok(repos) = std::fs::read_dir(crate::repo::state_home().join("repos")) else {
        return Ok(None);
    };
    for repo in repos.flatten().map(|e| e.path()) {
        let Ok(clones) = std::fs::read_dir(repo.join("clones")) else {
            continue;
        };
        for dir in clones.flatten().map(|e| e.path()) {
            let Ok(Some(m)) = read_json::<CloneMeta>(&dir.join("meta.json")) else {
                continue;
            };
            if !path.starts_with(&m.mount) || crate::backend::is_mounted(&m.mount) {
                continue;
            }
            let Ok(Some(r)) = read_json::<RepoRecord>(&repo.join("repo.json")) else {
                continue;
            };
            Clove::open(&r.root)?.mount(&m.name)?;
            return Ok(Some(m.name));
        }
    }
    Ok(None)
}
