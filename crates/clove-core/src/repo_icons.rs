//! Icons a repo already has, for the app to offer as its mark: favicons,
//! logos, app icons and the JetBrains project icon, among the files git
//! tracks. Found, ranked and offered; never applied on their own.

use anyhow::{Result, bail};
use serde::Serialize;
use std::path::Path;

/// Formats a webview shows in an `<img>`.
const EXTS: &[&str] = &["svg", "png", "ico", "webp", "jpg", "jpeg"];

/// Big enough for any icon; bigger files are pictures, not icons.
const MAX_BYTES: u64 = 512 * 1024;

/// How many the picker shows.
const MAX: usize = 9;

/// Folders whose images are someone else's (other companies' logos, tools)
/// or test data.
const SKIP: &[&str] = &[
    "node_modules",
    "vendor",
    "third_party",
    "third-party",
    "fixtures",
    "fixture",
    "testdata",
    "test",
    "tests",
    "__tests__",
    "e2e",
    "examples",
    "example",
    "samples",
    "templates",
    "screenshots",
    "snapshots",
    ".clove",
    "logos",
    "partners",
    "customers",
    "clients",
    "sponsors",
    "integrations",
    "pricing",
    "testimonials",
    "companies",
    "tools",
    "providers",
];

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct IconCandidate {
    /// From the repo root, with `/`.
    pub path: String,
    pub bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct IconData {
    pub mime: &'static str,
    pub base64: String,
}

fn ext(path: &str) -> Option<String> {
    let name = path.rsplit('/').next()?;
    let (_, e) = name.rsplit_once('.')?;
    let e = e.to_ascii_lowercase();
    EXTS.contains(&e.as_str()).then_some(e)
}

/// A folder that holds one icon at several sizes: Xcode's `AppIcon.appiconset`,
/// an Icon Composer `.icon` bundle, Android's `mipmap-*`, Tauri's and
/// Electron's `icons/`. The picker shows one image of each.
fn icon_set(dir: &str) -> bool {
    let last = dir.rsplit('/').next().unwrap_or(dir);
    last.ends_with(".appiconset")
        || last.starts_with("mipmap")
        || last == "icons"
        || dir.split('/').any(|p| p.ends_with(".icon"))
}

/// One icon at its sizes: `app-icon-512.png` and `app-icon-180.png`, or
/// `logo@2x.png` and `logo.png`, are one family; the formats stay apart.
fn family(path: &str) -> String {
    let lower = path.to_ascii_lowercase();
    let (dir, file) = lower.rsplit_once('/').unwrap_or(("", &lower));
    let (stem, ext) = file.rsplit_once('.').unwrap_or((file, ""));
    let stem = stem.split('@').next().unwrap_or(stem);
    let trimmed = stem.trim_end_matches(|c: char| c.is_ascii_digit() || c == 'x' || c == '-' || c == '_');
    let stem = if trimmed.is_empty() { stem } else { trimmed };
    format!("{dir}/{stem}.{ext}")
}

/// Lower is better; None: not an icon.
fn rank(path: &str) -> Option<i32> {
    let e = ext(path)?;
    let lower = path.to_ascii_lowercase();
    let parts: Vec<&str> = lower.split('/').collect();
    let dirs = &parts[..parts.len() - 1];
    if dirs.iter().any(|p| SKIP.contains(p)) {
        return None;
    }
    let file = parts[parts.len() - 1];
    let stem = file.rsplit_once('.').map_or(file, |(s, _)| s);
    // `app-icon`, `app_icon`, `AppIcon` and `appicon` are one name.
    let n: String = stem
        .chars()
        .filter(|c| !matches!(c, '-' | '_' | ' ' | '.'))
        .collect();
    let dir = dirs.join("/");
    let brandish = dirs.iter().any(|p| {
        matches!(
            *p,
            "public"
                | "static"
                | "assets"
                | ".github"
                | "docs"
                | "brand"
                | "branding"
                | "icons"
                | "build"
                | "resources"
        )
    }) || dirs
        .iter()
        .any(|p| p.ends_with(".icon") || p.ends_with(".appiconset"));
    let name = if lower == ".idea/icon.svg" || lower == ".idea/icon.png" {
        0
    } else if dirs.iter().any(|p| p.ends_with(".icon")) || dir.ends_with(".appiconset") {
        // An app's own icon: Icon Composer or Xcode.
        6
    } else if n == "appicon" || n == "applogo" {
        8
    } else if n == "logo" || n == "icon" || n == "logomark" || n == "brandmark" || (n == "mark" && brandish) {
        10
    } else if n.starts_with("appletouchicon") {
        12
    } else if n.starts_with("iclauncher") && dirs.last().is_some_and(|d| d.starts_with("mipmap")) {
        13
    } else if n == "favicon" {
        14
    } else if dirs.last() == Some(&"icons") && (n == "128x128" || n == "128x1282x" || n == "icon") {
        // Tauri's app icons.
        16
    } else if n.starts_with("logo")
        || n.starts_with("icon")
        || n.starts_with("appicon")
        || n.starts_with("androidchrome")
    {
        20
    } else if n.ends_with("mark") && brandish {
        // `balise-mark.svg` in a brand folder.
        22
    } else if n.ends_with("logo") || n.ends_with("appicon") {
        // `daikin-logo.svg`; also `github-logo.svg`, so after the rest.
        24
    } else {
        return None;
    };
    let format = match e.as_str() {
        "svg" => 0,
        "png" | "webp" => 2,
        "ico" => 4,
        _ => 5,
    };
    let depth = dirs.len() as i32;
    let home = if brandish { 0 } else { 3 };
    Some(name + format + home + depth)
}

/// The repo's likely icons, best first, at most [`MAX`]. Copies with the
/// same bytes count once, and an icon set shows its biggest image only.
pub fn candidates(root: &Path) -> Vec<IconCandidate> {
    let Ok(o) = crate::git::cmd(root).args(["ls-files", "-z"]).output() else {
        return vec![];
    };
    if !o.status.success() {
        return vec![];
    }
    let mut ranked: Vec<(i32, std::cmp::Reverse<u64>, String)> = o
        .stdout
        .split(|b| *b == 0)
        .filter_map(|f| std::str::from_utf8(f).ok())
        .filter_map(|p| {
            let r = rank(p)?;
            let meta = std::fs::metadata(root.join(p)).ok()?;
            (meta.is_file() && meta.len() <= MAX_BYTES && meta.len() >= 64)
                .then(|| (r, std::cmp::Reverse(meta.len()), p.to_string()))
        })
        .collect();
    ranked.sort();
    let mut out: Vec<IconCandidate> = vec![];
    let mut seen: Vec<Vec<u8>> = vec![];
    let mut sets: Vec<String> = vec![];
    let mut families: Vec<String> = vec![];
    for (_, std::cmp::Reverse(len), path) in ranked {
        if out.len() >= MAX {
            break;
        }
        let dir = path.rsplit_once('/').map_or("", |(d, _)| d).to_ascii_lowercase();
        if icon_set(&dir) {
            if sets.contains(&dir) {
                continue;
            }
            sets.push(dir);
        }
        let family = family(&path);
        if families.contains(&family) {
            continue;
        }
        let Ok(bytes) = std::fs::read(root.join(&path)) else {
            continue;
        };
        families.push(family);
        if seen.contains(&bytes) {
            continue;
        }
        seen.push(bytes);
        out.push(IconCandidate { path, bytes: len });
    }
    out
}

/// One icon's bytes, for an `<img>`. Only files [`candidates`] would offer:
/// tracked, an image, small, inside the repo.
pub fn read(root: &Path, path: &str) -> Result<IconData> {
    if path.starts_with('/') || path.split('/').any(|p| p == ".." || p.is_empty()) {
        bail!("not a path in the repo: {path}");
    }
    let Some(e) = ext(path) else {
        bail!("not an image clove shows: {path}");
    };
    let tracked = crate::git::cmd(root)
        .args(["ls-files", "--error-unmatch", "--", path])
        .output()
        .is_ok_and(|o| o.status.success());
    if !tracked {
        bail!("git doesn't track {path}");
    }
    let full = root.join(path);
    if std::fs::metadata(&full)?.len() > MAX_BYTES {
        bail!("{path} is over 512 KB");
    }
    let bytes = std::fs::read(&full)?;
    use base64::Engine;
    Ok(IconData {
        mime: match e.as_str() {
            "svg" => "image/svg+xml",
            "png" => "image/png",
            "ico" => "image/x-icon",
            "webp" => "image/webp",
            _ => "image/jpeg",
        },
        base64: base64::engine::general_purpose::STANDARD.encode(bytes),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ranks_project_icons_and_skips_others() {
        let order = |paths: &[&str]| -> Vec<String> {
            let mut v: Vec<(i32, String)> = paths
                .iter()
                .filter_map(|p| rank(p).map(|r| (r, p.to_string())))
                .collect();
            v.sort();
            v.into_iter().map(|(_, p)| p).collect()
        };
        assert_eq!(
            order(&[
                "web/public/favicon.ico",
                "README.md",
                "node_modules/x/logo.svg",
                "tests/fixtures/icon.png",
                ".idea/icon.svg",
                "public/logo.svg",
                "apps/desktop/src-tauri/icons/128x128.png",
                "docs/screenshot.png",
            ]),
            [
                ".idea/icon.svg",
                "public/logo.svg",
                "web/public/favicon.ico",
                "apps/desktop/src-tauri/icons/128x128.png",
            ]
        );
        // Daikin's: Wails' build/appicon, an Icon Composer bundle; not a picture.
        assert_eq!(
            order(&[
                "droplet/Assets/Creator.png",
                "app/build/icon/appicon.svg",
                "droplet/Boreas.icon/Assets/mark.png",
                "app/build/appicon.png",
            ]),
            [
                "app/build/icon/appicon.svg",
                "droplet/Boreas.icon/Assets/mark.png",
                "app/build/appicon.png"
            ]
        );
        assert_eq!(
            order(&[
                "ios/App/Assets.xcassets/AppIcon.appiconset/Icon-1024.png",
                "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",
                "site/src/components/github-logo.svg",
                "src/assets/mark.svg",
                "src/mark.svg",
            ]),
            [
                "ios/App/Assets.xcassets/AppIcon.appiconset/Icon-1024.png",
                "src/assets/mark.svg",
                "android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png",
                "site/src/components/github-logo.svg",
            ]
        );
    }

    #[test]
    fn sizes_of_one_icon_are_one_family() {
        assert_eq!(
            family("public/brand/app-icon-512.png"),
            family("public/brand/app-icon-180.png")
        );
        assert_eq!(family("img/logo@2x.png"), family("img/logo.png"));
        assert_ne!(family("img/logo.png"), family("img/logo.svg"));
        assert_ne!(family("img/logo.png"), family("img/favicon.png"));
        assert!(rank("public/brand/balise-mark.svg").is_some());
        assert!(rank("public/pricing/logo-senja.svg").is_none());
        assert!(
            rank("src/mark.svg").is_none(),
            "a bare mark outside a brand folder"
        );
    }

    #[test]
    fn finds_tracked_icons_once_and_reads_only_those() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let git = |args: &[&str]| {
            assert!(crate::git::cmd(root).args(args).status().unwrap().success());
        };
        git(&["init", "-q"]);
        let svg = format!(
            "<svg xmlns=\"http://www.w3.org/2000/svg\">{}</svg>",
            " ".repeat(80)
        );
        for p in [
            "public/logo.svg",
            "docs/logo.svg",
            "public/favicon.png",
            "big/logo.png",
        ] {
            std::fs::create_dir_all(root.join(p).parent().unwrap()).unwrap();
        }
        std::fs::write(root.join("public/logo.svg"), &svg).unwrap();
        std::fs::write(root.join("docs/logo.svg"), &svg).unwrap();
        std::fs::write(root.join("public/favicon.png"), [7u8; 100]).unwrap();
        std::fs::write(root.join("big/logo.png"), vec![0u8; MAX_BYTES as usize + 1]).unwrap();
        std::fs::write(root.join("untracked-logo.svg"), &svg).unwrap();
        git(&["add", "public", "docs", "big"]);
        let found: Vec<String> = candidates(root).into_iter().map(|c| c.path).collect();
        assert_eq!(found.len(), 2, "same bytes once, too big skipped: {found:?}");
        assert!(found[0].ends_with("logo.svg"));
        assert_eq!(found[1], "public/favicon.png");
        assert_eq!(read(root, "public/favicon.png").unwrap().mime, "image/png");
        assert!(read(root, "untracked-logo.svg").is_err());
        assert!(read(root, "../x.svg").is_err());
        assert!(read(root, "big/logo.png").is_err());
    }
}
