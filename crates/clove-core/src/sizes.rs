//! What each clone holds alone, as last measured. Measuring it makes the
//! kernel walk every extent of the clone's image (APFS's PRIVATESIZE): tens
//! of seconds on a big, fragmented one. So `new`, lists and the UIs show the
//! last measurement and never wait for one; a background job takes a new
//! one. `clove du` measures on the spot. Trashed clones work the same way,
//! their measurement kept in the trash entry's folder.

use crate::repo::{Clove, read_json};
use crate::util::now_unix;
use serde::{Deserialize, Serialize};
use std::path::Path;

const FILE: &str = "size.json";
const LOCK: &str = "measure.lock";
/// A clone whose storage changed is measured again after this many seconds.
const CHANGED_TTL: u64 = 60;
/// One whose storage did not still is, now and then: blocks it shares
/// become its own when the golden image or another clone goes.
const MAX_AGE: u64 = 3600;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Measured {
    own: u64,
    at: u64,
    /// The storage file's (mtime in ns, size) when measured.
    #[serde(default)]
    stamp: Option<(u64, u64)>,
}

fn stamp_of(p: &Path) -> Option<(u64, u64)> {
    let m = std::fs::metadata(p).ok()?;
    let mtime = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?;
    Some((mtime.as_nanos() as u64, m.len()))
}

fn stale(m: Option<&Measured>, stamp: Option<(u64, u64)>, now: u64) -> bool {
    let Some(m) = m else { return true };
    let age = now.saturating_sub(m.at);
    if stamp.is_some() && stamp == m.stamp {
        age >= MAX_AGE
    } else {
        age >= CHANGED_TTL
    }
}

/// A trashed clone's storage never changes; only what it shares does.
fn trash_stale(m: Option<&Measured>, now: u64) -> bool {
    m.is_none_or(|m| now.saturating_sub(m.at) >= MAX_AGE)
}

#[cfg(test)]
thread_local! {
    /// Measurements taken on this thread.
    pub(crate) static MEASURED: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}

impl Clove {
    fn storage_stamp(&self, name: &str) -> Option<(u64, u64)> {
        let file = self.store().ok()?.clone_storage_file(&self.layout(), name)?;
        stamp_of(&file)
    }

    fn measured(&self, name: &str) -> Option<Measured> {
        read_json(&self.clone_dir(name).join(FILE)).ok().flatten()
    }

    /// Clone `name`'s last measured own bytes, if any, and whether it is due
    /// for a new measurement. Reads a file; measures nothing.
    pub(crate) fn last_own_bytes(&self, name: &str) -> (Option<u64>, bool) {
        let m = self.measured(name);
        let due = stale(m.as_ref(), self.storage_stamp(name), now_unix());
        (m.map(|m| m.own), due)
    }

    /// Measures clone `name` now and saves the answer: slow, see the module docs.
    pub fn measure_own_bytes(&self, name: &str) -> Result<u64, anyhow::Error> {
        let meta = self.clone_meta(name)?.ok_or_else(|| self.no_clone(name))?;
        let stamp = self.storage_stamp(name);
        #[cfg(test)]
        MEASURED.with(|n| n.set(n.get() + 1));
        let (_, own) = self.store()?.clone_bytes(&self.layout(), name, &meta.mount);
        let m = Measured {
            own,
            at: now_unix(),
            stamp,
        };
        // Never recreates the folder of a clone removed or renamed meanwhile.
        crate::util::write_atomic(&self.clone_dir(name).join(FILE), &serde_json::to_vec(&m)?)?;
        Ok(own)
    }

    fn trash_measured(&self, id: &str) -> Option<Measured> {
        read_json(&self.layout().trash_entry(id).join(FILE))
            .ok()
            .flatten()
    }

    /// Trash entry `id`'s last measured bytes, checkpoints included, and
    /// whether it is due for a new measurement. Reads a file; measures nothing.
    pub(crate) fn last_trash_bytes(&self, id: &str) -> (Option<u64>, bool) {
        let m = self.trash_measured(id);
        let due = trash_stale(m.as_ref(), now_unix());
        (m.map(|m| m.own), due)
    }

    /// Measures trash entry `id` now and saves the answer: slow, see the module docs.
    pub fn measure_trash_bytes(&self, id: &str) -> Result<u64, anyhow::Error> {
        let store = self.store()?;
        #[cfg(test)]
        MEASURED.with(|n| n.set(n.get() + 1));
        let bytes = store.trash_bytes(&self.layout(), id);
        if !self.in_trash(id) {
            anyhow::bail!("trash entry {id} is gone");
        }
        let m = Measured {
            own: bytes,
            at: now_unix(),
            stamp: None,
        };
        crate::util::write_atomic(
            &self.layout().trash_entry(id).join(FILE),
            &serde_json::to_vec(&m)?,
        )?;
        Ok(bytes)
    }

    /// Gives a clone just moved to the trash as entry `id` the size it had
    /// live, so it shows one before any measurement. Not with checkpoints:
    /// the live size leaves theirs out. Nor a 0, what backends that don't
    /// measure clones report.
    pub(crate) fn seed_trash_size(&self, id: &str) {
        let dir = self.layout().trash_entry(id);
        let clone = dir.join("clone");
        let Some(m) = read_json::<Measured>(&clone.join(FILE)).ok().flatten() else {
            return;
        };
        if m.own == 0 || crate::checkpoint::count_in(&clone.join("checkpoints")) > 0 {
            return;
        }
        if let Ok(data) = serde_json::to_vec(&m) {
            let _ = crate::util::write_atomic(&dir.join(FILE), &data);
        }
    }

    /// Measures every clone and trash entry due for it, one at a time.
    /// Returns how many it measured; none when another process is at it already.
    pub fn measure_due(&self) -> anyhow::Result<usize> {
        std::fs::create_dir_all(&self.state)?;
        let Ok(_lock) = crate::util::FileLock::try_acquire(&self.state.join(LOCK)) else {
            return Ok(0);
        };
        let mut n = 0;
        for name in self.clone_names()? {
            if self.last_own_bytes(&name).1 && self.measure_own_bytes(&name).is_ok() {
                n += 1;
            }
        }
        for e in self.trash_entries() {
            if self.last_trash_bytes(&e.id).1 && self.measure_trash_bytes(&e.id).is_ok() {
                n += 1;
            }
        }
        Ok(n)
    }

    /// Has the clones and trash entries due for it measured in the background: on a thread of
    /// this process in a long-running UI, else by a detached `clove measure`.
    pub(crate) fn measure_due_in_background(&self) {
        if crate::memo::serving_saved() {
            let c = self.clone();
            let key = format!("measure:{}", self.root.display());
            crate::memo::background::queue(&crate::memo::background::SIZES, key, move || {
                let _ = c.measure_due();
            });
            return;
        }
        // Only the CLI re-runs itself; a test binary must not.
        let Ok(exe) = std::env::current_exe() else { return };
        if exe.file_name().is_none_or(|n| n != "clove")
            || crate::util::env_flag("CLOVE_NO_BACKGROUND_MEASURE")
        {
            return;
        }
        use std::os::unix::process::CommandExt;
        let _ = std::process::Command::new(exe)
            .arg("-C")
            .arg(&self.root)
            .arg("measure")
            .current_dir(&self.root)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .process_group(0)
            .spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn m(at: u64, stamp: Option<(u64, u64)>) -> Measured {
        Measured { own: 1, at, stamp }
    }

    #[test]
    fn due_when_missing_changed_or_old() {
        let s = Some((5, 10));
        assert!(stale(None, s, 1000));
        assert!(!stale(Some(&m(1000, s)), s, 1000 + MAX_AGE - 1));
        assert!(stale(Some(&m(1000, s)), s, 1000 + MAX_AGE));
        let moved = Some((6, 10));
        assert!(!stale(Some(&m(1000, s)), moved, 1000 + CHANGED_TTL - 1));
        assert!(stale(Some(&m(1000, s)), moved, 1000 + CHANGED_TTL));
        // No storage file to stamp: only age counts.
        assert!(!stale(Some(&m(1000, None)), None, 1000 + CHANGED_TTL - 1));
        assert!(stale(Some(&m(1000, None)), None, 1000 + CHANGED_TTL));
    }

    #[test]
    fn trash_due_when_missing_or_old() {
        assert!(trash_stale(None, 1000));
        assert!(!trash_stale(Some(&m(1000, None)), 1000 + MAX_AGE - 1));
        assert!(trash_stale(Some(&m(1000, None)), 1000 + MAX_AGE));
    }
}
