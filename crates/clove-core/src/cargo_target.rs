//! Moves cargo's `target/` that came from the golden image to the clone.
//!
//! Cargo's dep-info (`dep-*` next to each unit's fingerprint) names files
//! outside the package by absolute path, e.g. `include_str!("../../x.toml")`.
//! In a clone those paths still point into the golden worktree: on macOS it
//! is unmounted, so the unit and everything above it rebuilds; on Linux it
//! exists, so cargo would check the golden's file instead of the clone's.
//! Rewriting them to the clone keeps the mtime checks on the clone's files.
//!
//! A unit whose code reads a path env var at compile time
//! (`env!("CARGO_MANIFEST_DIR")`) has the golden's path baked in, and cargo
//! doesn't track that. Its dep-info is removed so cargo rebuilds it. Values
//! inside `target/` (OUT_DIR, `rustc-env` paths into it) are left alone:
//! cargo relocates them, and they are nearly always `include!`d at compile time.

use crate::git;
use std::path::{Path, PathBuf};

#[derive(Debug, Default, PartialEq, Eq)]
pub struct Moved {
    pub rewritten: usize,
    pub invalidated: usize,
}

/// Fixes the `target/` next to each tracked lockfile named in `lockfiles`
/// (`Cargo.lock`) in `wt` that was built in another worktree of the repo.
pub fn relocate(wt: &Path, lockfiles: &[&str]) -> Moved {
    let mut moved = Moved::default();
    if lockfiles.is_empty() {
        return moved;
    }
    let mut args = vec!["ls-files".to_string(), "--".into()];
    for f in lockfiles {
        args.extend([format!(":(glob){f}"), format!(":(glob)**/{f}")]);
    }
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let Ok(locks) = git::out(wt, &args) else {
        return moved;
    };
    let new_root = wt.to_string_lossy().trim_end_matches('/').to_string();
    for rel in locks.lines().filter_map(|l| Path::new(l).parent()) {
        let m = relocate_target(wt, &new_root, &wt.join(rel).join("target"));
        moved.rewritten += m.rewritten;
        moved.invalidated += m.invalidated;
    }
    moved
}

/// One build profile's directory (`target/debug`, `target/<triple>/release`):
/// its units' dep-info and rustc's own `.d` files.
struct Profile {
    dep_infos: Vec<PathBuf>,
    rustc_d: Vec<PathBuf>,
}

fn relocate_target(wt: &Path, new_root: &str, target: &Path) -> Moved {
    let mut moved = Moved::default();
    let profiles = profiles(target);
    let Some(old_root) = profiles
        .iter()
        .flat_map(|p| &p.rustc_d)
        .find_map(|d| built_in(wt, d))
    else {
        return moved;
    };
    if old_root == new_root {
        return moved;
    }
    let (from, to) = (format!("{old_root}/"), format!("{new_root}/"));
    let Ok(rel_target) = target.strip_prefix(wt) else {
        return moved;
    };
    let old_target = format!("{old_root}/{}/", rel_target.display());
    for p in &profiles {
        for d in &p.rustc_d {
            if bakes_path(d, &from, &old_target) {
                for dep in dep_infos_of(d) {
                    moved.invalidated += usize::from(std::fs::remove_file(dep).is_ok());
                }
            }
        }
        for f in &p.dep_infos {
            moved.rewritten += usize::from(rewrite(f, from.as_bytes(), to.as_bytes()));
        }
    }
    moved
}

fn dir(p: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(p)
        .map(|rd| rd.flatten().map(|e| e.path()).collect())
        .unwrap_or_default()
}

fn named(p: &Path, f: impl Fn(&str) -> bool) -> bool {
    p.file_name().and_then(|n| n.to_str()).is_some_and(f)
}

/// Profiles at `target/<profile>` and `target/<triple>/<profile>`, in both
/// layouts: `.fingerprint/<unit>/` with `deps/*.d`, or (cargo 1.9x+)
/// `build/<pkg>/<hash>/{fingerprint,out}/`.
fn profiles(target: &Path) -> Vec<Profile> {
    let mut dirs = vec![];
    for d in dir(target) {
        if d.join(".fingerprint").is_dir() || d.join("build").is_dir() {
            dirs.push(d);
        } else {
            dirs.extend(
                dir(&d)
                    .into_iter()
                    .filter(|d| d.join(".fingerprint").is_dir() || d.join("build").is_dir()),
            );
        }
    }
    dirs.iter()
        .map(|d| {
            let mut p = Profile {
                dep_infos: vec![],
                rustc_d: vec![],
            };
            let is_dep = |f: &Path| named(f, |n| n.starts_with("dep-"));
            let is_d = |f: &Path| named(f, |n| n.ends_with(".d"));
            for unit in dir(&d.join(".fingerprint")) {
                p.dep_infos.extend(dir(&unit).into_iter().filter(|f| is_dep(f)));
            }
            p.rustc_d
                .extend(dir(&d.join("deps")).into_iter().filter(|f| is_d(f)));
            for unit in dir(&d.join("build")).iter().flat_map(|pkg| dir(pkg)) {
                p.dep_infos
                    .extend(dir(&unit.join("fingerprint")).into_iter().filter(|f| is_dep(f)));
                p.rustc_d
                    .extend(dir(&unit.join("out")).into_iter().filter(|f| is_d(f)));
            }
            p
        })
        .collect()
}

/// The worktree a rustc `.d` file was written in: its first output path
/// (`<root>/target/debug/deps/x-1a2b.rmeta: ...`) minus the file's own folder.
fn built_in(wt: &Path, d: &Path) -> Option<String> {
    let rel = d.parent()?.strip_prefix(wt).ok()?.to_string_lossy().to_string();
    let text = std::fs::read_to_string(d).ok()?;
    let first = text.lines().next()?.split(": ").next()?;
    let at = first.find(&format!("/{rel}/"))?;
    first.starts_with('/').then(|| first[..at].to_string())
}

/// Whether rustc saw an env var holding a path in the old worktree outside
/// its `target/` (`# env-dep:K=V`).
fn bakes_path(d: &Path, old_root: &str, old_target: &str) -> bool {
    let Ok(text) = std::fs::read_to_string(d) else {
        return false;
    };
    text.lines()
        .filter_map(|l| l.strip_prefix("# env-dep:")?.split_once('='))
        .map(|(_, v)| format!("{v}/"))
        .any(|v| v.starts_with(old_root) && !v.starts_with(old_target))
}

/// The unit dep-info files that go with a rustc `.d` file.
fn dep_infos_of(d: &Path) -> Vec<PathBuf> {
    let Some(parent) = d.parent() else {
        return vec![];
    };
    let is_dep = |f: &PathBuf| named(f, |n| n.starts_with("dep-"));
    if named(parent, |n| n == "out") {
        // build/<pkg>/<hash>/out/x.d -> build/<pkg>/<hash>/fingerprint/dep-*
        let fp = parent.with_file_name("fingerprint");
        return dir(&fp).into_iter().filter(is_dep).collect();
    }
    // <profile>/deps/<crate>-<hash>.d -> <profile>/.fingerprint/<pkg>-<hash>/dep-*
    let Some(hash) = d
        .file_stem()
        .and_then(|s| s.to_str())
        .and_then(|s| s.rsplit_once('-'))
        .map(|(_, h)| format!("-{h}"))
    else {
        return vec![];
    };
    let Some(profile) = parent.parent() else {
        return vec![];
    };
    dir(&profile.join(".fingerprint"))
        .into_iter()
        .filter(|u| named(u, |n| n.ends_with(&hash)))
        .flat_map(|u| dir(&u))
        .filter(is_dep)
        .collect()
}

/// Rewrites each length-prefixed path (u32 LE, then the bytes) that starts
/// with `from`. Keeps the file's mtime: cargo compares sources against it.
fn rewrite(f: &Path, from: &[u8], to: &[u8]) -> bool {
    let Ok(bytes) = std::fs::read(f) else {
        return false;
    };
    let Some(out) = rewrite_bytes(&bytes, from, to) else {
        return false;
    };
    let Ok(mtime) = std::fs::metadata(f).and_then(|m| m.modified()) else {
        return false;
    };
    let tmp = f.with_extension("clove-tmp");
    let ok = std::fs::write(&tmp, &out).is_ok()
        && std::fs::File::options()
            .write(true)
            .open(&tmp)
            .and_then(|h| h.set_modified(mtime))
            .is_ok()
        && std::fs::rename(&tmp, f).is_ok();
    if !ok {
        let _ = std::fs::remove_file(&tmp);
    }
    ok
}

fn rewrite_bytes(bytes: &[u8], from: &[u8], to: &[u8]) -> Option<Vec<u8>> {
    let mut out = Vec::with_capacity(bytes.len());
    let (mut i, mut done, mut changed) = (0, 0, false);
    while i + from.len() <= bytes.len() {
        if i >= 4 && &bytes[i..i + from.len()] == from {
            let len = u32::from_le_bytes(bytes[i - 4..i].try_into().ok()?) as usize;
            if len >= from.len() && i + len <= bytes.len() {
                let new_len = u32::try_from(len - from.len() + to.len()).ok()?;
                out.extend_from_slice(&bytes[done..i - 4]);
                out.extend_from_slice(&new_len.to_le_bytes());
                out.extend_from_slice(to);
                out.extend_from_slice(&bytes[i + from.len()..i + len]);
                i += len;
                done = i;
                changed = true;
                continue;
            }
        }
        i += 1;
    }
    out.extend_from_slice(&bytes[done..]);
    changed.then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(s: &str) -> Vec<u8> {
        let mut v = (s.len() as u32).to_le_bytes().to_vec();
        v.extend_from_slice(s.as_bytes());
        v
    }

    #[test]
    fn rewrites_length_prefixed_paths_only() {
        let mut b = vec![1, 0, 0, 0, 0xff, 1, 2, 0, 0, 0, 0];
        b.extend(entry("src/lib.rs"));
        b.extend([0, 1]);
        b.extend(entry("/golden/app/x.toml"));
        b.push(0);
        let out = rewrite_bytes(&b, b"/golden/app/", b"/clones/feat/app/").unwrap();
        let mut want = vec![1, 0, 0, 0, 0xff, 1, 2, 0, 0, 0, 0];
        want.extend(entry("src/lib.rs"));
        want.extend([0, 1]);
        want.extend(entry("/clones/feat/app/x.toml"));
        want.push(0);
        assert_eq!(out, want);
        assert!(rewrite_bytes(&b, b"/elsewhere/", b"/x/").is_none());
    }

    #[test]
    fn relocates_dep_info_and_drops_units_that_bake_the_path() {
        let tmp = tempfile::tempdir().unwrap();
        let wt = tmp.path().join("clone/app");
        let old = "/golden/app";
        let unit = wt.join("target/debug/build/core/1a2b");
        let baked = wt.join("target/debug/build/cli/3c4d");
        for u in [&unit, &baked] {
            std::fs::create_dir_all(u.join("fingerprint")).unwrap();
            std::fs::create_dir_all(u.join("out")).unwrap();
        }
        std::fs::write(
            unit.join("out/core.d"),
            format!("{old}/target/debug/build/core/1a2b/out/libcore.rmeta: src/lib.rs\n\n# env-dep:OUT_DIR={old}/target/x\n"),
        )
        .unwrap();
        std::fs::write(
            baked.join("out/cli.d"),
            format!("{old}/target/debug/build/cli/3c4d/out/cli: src/main.rs\n\n# env-dep:CARGO_MANIFEST_DIR={old}/cli\n"),
        )
        .unwrap();
        let mut dep = vec![1, 0, 0, 0, 0xff, 1, 1, 0, 0, 0, 1];
        dep.extend(entry(&format!("{old}/languages.toml")));
        dep.extend([0, 0, 0, 0, 0]);
        let dep_path = unit.join("fingerprint/dep-lib-core");
        std::fs::write(&dep_path, &dep).unwrap();
        let past = std::time::SystemTime::UNIX_EPOCH + std::time::Duration::from_secs(1_000_000);
        std::fs::File::options()
            .write(true)
            .open(&dep_path)
            .unwrap()
            .set_modified(past)
            .unwrap();
        std::fs::write(baked.join("fingerprint/dep-bin-cli"), &dep).unwrap();

        let new_root = wt.to_string_lossy().to_string();
        let m = relocate_target(&wt, &new_root, &wt.join("target"));
        assert_eq!(
            m,
            Moved {
                rewritten: 1,
                invalidated: 1
            }
        );
        let got = std::fs::read(&dep_path).unwrap();
        let want = format!("{new_root}/languages.toml");
        assert!(got.windows(want.len()).any(|w| w == want.as_bytes()));
        assert_eq!(std::fs::metadata(&dep_path).unwrap().modified().unwrap(), past);
        assert!(!baked.join("fingerprint/dep-bin-cli").exists());
    }
}
