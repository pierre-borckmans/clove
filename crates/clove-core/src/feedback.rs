//! Feedback to the maintainer: a message, an optional email for a reply and
//! a short diagnostics text, posted to the feedback service with `curl`.
//! Nothing leaves the machine until the user sends. `feedback.json` in the
//! state folder keeps a random install id (for the service's rate limit) and
//! the last email given, to prefill the next time.

use anyhow::{Context, Result, bail};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Stdio;

/// The service; `CLOVE_FEEDBACK_URL` points elsewhere (a local one, tests).
pub const SERVICE: &str = "https://feedback.clove.fast";
pub const MAX_MESSAGE: usize = 5000;
pub const MAX_EMAIL: usize = 254;
pub const MAX_DETAILS: usize = 20_000;

/// What the user sends.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Feedback {
    pub message: String,
    #[serde(default)]
    pub email: Option<String>,
    /// [`details`], when the user keeps it.
    #[serde(default)]
    pub details: Option<String>,
    /// A base64 PNG.
    #[serde(default)]
    pub screenshot: Option<String>,
}

/// The request body, as the service takes it.
#[derive(Debug, Serialize)]
struct Body<'a> {
    message: &'a str,
    email: Option<&'a str>,
    version: &'a str,
    os: &'a str,
    install_id: &'a str,
    details: Option<&'a str>,
    screenshot: Option<&'a str>,
}

/// What `feedback.json` holds.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct Saved {
    #[serde(default)]
    install_id: Option<String>,
    #[serde(default)]
    email: Option<String>,
}

fn saved_path() -> PathBuf {
    crate::state_home().join("feedback.json")
}

fn load(path: &Path) -> Saved {
    std::fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

pub fn url() -> String {
    url_from(std::env::var("CLOVE_FEEDBACK_URL").ok().as_deref())
}

fn url_from(base: Option<&str>) -> String {
    let base = base.map(str::trim).filter(|u| !u.is_empty()).unwrap_or(SERVICE);
    format!("{}/v1/feedback", base.trim_end_matches('/'))
}

/// A random id made the first time and kept: it tells the service two
/// messages came from one install, and nothing else.
pub fn install_id() -> Result<String> {
    install_id_in(&saved_path())
}

fn install_id_in(path: &Path) -> Result<String> {
    let mut s = load(path);
    if let Some(id) = s.install_id.as_deref().filter(|id| valid_id(id)) {
        return Ok(id.to_string());
    }
    let id = crate::util::random_hex(16)?;
    s.install_id = Some(id.clone());
    crate::repo::write_json(path, &s)?;
    Ok(id)
}

fn valid_id(id: &str) -> bool {
    (8..=64).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// The email given last time, to prefill.
pub fn remembered_email() -> Option<String> {
    load(&saved_path()).email
}

/// Keeps `email` for next time; None or blank forgets it.
pub fn remember_email(email: Option<&str>) -> Result<()> {
    remember_email_in(&saved_path(), email)
}

fn remember_email_in(path: &Path, email: Option<&str>) -> Result<()> {
    let mut s = load(path);
    let email = email.map(str::trim).filter(|e| !e.is_empty()).map(str::to_string);
    if s.email == email {
        return Ok(());
    }
    s.email = email;
    crate::repo::write_json(path, &s)
}

/// "macOS 26.3 arm64", "Ubuntu 24.04 x86_64".
pub fn os() -> String {
    let arch = match std::env::consts::ARCH {
        "aarch64" if cfg!(target_os = "macos") => "arm64",
        a => a,
    };
    let name = if cfg!(target_os = "macos") {
        crate::util::run(crate::util::command("sw_vers").arg("-productVersion"))
            .ok()
            .filter(|v| !v.is_empty())
            .map_or_else(|| "macOS".to_string(), |v| format!("macOS {v}"))
    } else {
        std::fs::read_to_string("/etc/os-release")
            .ok()
            .and_then(|t| os_release_name(&t))
            .unwrap_or_else(|| std::env::consts::OS.to_string())
    };
    format!("{name} {arch}")
}

/// "Ubuntu 24.04" from /etc/os-release: NAME and VERSION_ID, else PRETTY_NAME.
fn os_release_name(text: &str) -> Option<String> {
    let field = |key: &str| {
        text.lines().find_map(|l| {
            let v = l.strip_prefix(key)?.strip_prefix('=')?;
            let v = v.trim().trim_matches('"').trim();
            (!v.is_empty()).then(|| v.to_string())
        })
    };
    match (field("NAME"), field("VERSION_ID")) {
        (Some(n), Some(v)) => Some(format!("{n} {v}")),
        (n, _) => field("PRETTY_NAME").or(n),
    }
}

/// The diagnostics that go with a message when the user keeps them: version,
/// OS, how many repos, and `clove doctor`'s machine checks by name and level.
/// Nothing else: no paths, repo or branch names, or environment.
/// `surface` is where it was sent from: "cli", "tui" or "app".
pub fn details(surface: &str) -> String {
    let checks = crate::doctor::machine();
    details_text(surface, &os(), crate::known_repos().len(), &checks)
}

/// Checks whose detail is a version or a backend, free of anything personal.
const PLAIN_DETAILS: &[&str] = &["git", "disk images", "btrfs-progs"];

fn details_text(surface: &str, os: &str, repos: usize, checks: &[crate::doctor::Check]) -> String {
    use crate::doctor::Level;
    let mut out = vec![
        format!("clove {} ({surface})", crate::upgrade::VERSION),
        format!("os: {os}"),
        format!("repos: {repos}"),
    ];
    for c in checks.iter().filter(|c| PLAIN_DETAILS.contains(&c.name.as_str())) {
        out.push(format!("{}: {}", c.name, c.detail));
    }
    let count = |l: Level| checks.iter().filter(|c| c.level == l).count();
    let names = |l: Level| {
        let mut n: Vec<&str> = checks
            .iter()
            .filter(|c| c.level == l)
            .map(|c| c.name.as_str())
            .collect();
        n.dedup();
        n.join(", ")
    };
    let mut doctor = format!("doctor: {} ok", count(Level::Ok));
    for (l, word) in [(Level::Warn, "warning"), (Level::Fail, "failed")] {
        let n = count(l);
        if n > 0 {
            doctor.push_str(&format!(", {n} {word} ({})", names(l)));
        }
    }
    out.push(doctor);
    out.join("\n")
}

/// Checks the message and email before anything is sent.
fn validate(f: &Feedback) -> Result<()> {
    let n = f.message.trim().chars().count();
    if n == 0 {
        bail!("write a message first");
    }
    if n > MAX_MESSAGE {
        bail!("the message is {n} characters; the limit is {MAX_MESSAGE}");
    }
    if let Some(e) = f.email.as_deref().map(str::trim).filter(|e| !e.is_empty())
        && (e.len() > MAX_EMAIL || !e.contains('@') || e.contains(char::is_whitespace))
    {
        bail!("`{e}` doesn't look like an email address");
    }
    Ok(())
}

/// Posts `f` with the version, OS and install id; returns the message's id.
/// A given email is remembered for next time.
pub fn send(f: &Feedback) -> Result<u64> {
    validate(f)?;
    let email = f.email.as_deref().map(str::trim).filter(|e| !e.is_empty());
    let details = f.details.as_deref().map(str::trim).filter(|d| !d.is_empty());
    let details = details.map(|d| match d.char_indices().nth(MAX_DETAILS) {
        Some((i, _)) => &d[..i],
        None => d,
    });
    let id = install_id()?;
    let os = os();
    let body = serde_json::to_vec(&Body {
        message: f.message.trim(),
        email,
        version: crate::upgrade::VERSION,
        os: &os,
        install_id: &id,
        details,
        screenshot: f.screenshot.as_deref().filter(|s| !s.is_empty()),
    })?;
    let url = url();
    let (code, answer) = post(&url, &body)?;
    let sent = outcome(code, &answer)?;
    let _ = remember_email(email);
    Ok(sent)
}

/// `curl`, like the update check: clove carries no HTTP client. The body
/// goes on stdin, since a screenshot can make it megabytes.
fn post(url: &str, body: &[u8]) -> Result<(u16, String)> {
    let mut cmd = crate::util::command("curl");
    cmd.args(["-sS", "--max-time", "30", "-D", "-", "-X", "POST"])
        .args(["-H", "Content-Type: application/json"])
        .args(["-H", "Expect:"])
        .arg("-H")
        .arg(format!("User-Agent: clove/{}", crate::upgrade::VERSION))
        .args(["--data-binary", "@-"])
        .arg(url);
    crate::util::scrub_appimage_env(&mut cmd);
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .context("running curl")?;
    let mut stdin = child.stdin.take().context("curl's stdin")?;
    let body = body.to_vec();
    let writer = std::thread::spawn(move || stdin.write_all(&body));
    let out = child.wait_with_output().context("running curl")?;
    let _ = writer.join();
    if !out.status.success() {
        let why = String::from_utf8_lossy(&out.stderr);
        let why = why.trim().trim_start_matches("curl: ");
        // "(7) Failed to connect ...": curl's exit code says nothing more.
        let why = match why.strip_prefix('(').and_then(|r| r.split_once(')')) {
            Some((n, rest)) if n.chars().all(|c| c.is_ascii_digit()) => rest.trim(),
            _ => why.trim(),
        };
        let host = url
            .split("://")
            .nth(1)
            .and_then(|r| r.split('/').next())
            .unwrap_or(url);
        bail!(
            "couldn't reach {host}{}. Check your connection and try again",
            if why.is_empty() {
                String::new()
            } else {
                format!(": {why}")
            }
        );
    }
    let r = crate::upgrade::parse_response(&String::from_utf8_lossy(&out.stdout))
        .context("the feedback service gave no answer")?;
    Ok((r.code, r.body))
}

/// The service's answer as a result: the id, or why it didn't take it.
fn outcome(code: u16, body: &str) -> Result<u64> {
    let json: Option<serde_json::Value> = serde_json::from_str(body.trim()).ok();
    let error = json
        .as_ref()
        .and_then(|v| v["error"].as_str())
        .map(str::to_string);
    match code {
        200 | 201 => json
            .as_ref()
            .and_then(|v| v["id"].as_u64())
            .context("the feedback service answered without an id"),
        400 => bail!(
            "the feedback service refused it: {}",
            error.unwrap_or_else(|| "bad request".into())
        ),
        413 => bail!("too big to send; try without the screenshot or the details"),
        429 => bail!("too many messages sent from here for now (5 an hour, 20 a day). Try again later"),
        500..=599 => bail!("the feedback service is busy or down (HTTP {code}). Try again in a few minutes"),
        _ => bail!(
            "unexpected answer from the feedback service (HTTP {code}){}",
            error.map(|e| format!(": {e}")).unwrap_or_default()
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::doctor::{Check, Level};

    fn check(name: &str, level: Level, detail: &str) -> Check {
        Check {
            name: name.into(),
            level,
            detail: detail.into(),
            fix: None,
        }
    }

    #[test]
    fn the_install_id_is_made_once_and_kept() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("feedback.json");
        let a = install_id_in(&path).unwrap();
        assert_eq!(a.len(), 32);
        assert!(valid_id(&a));
        assert_eq!(install_id_in(&path).unwrap(), a);
        remember_email_in(&path, Some(" me@example.com ")).unwrap();
        assert_eq!(install_id_in(&path).unwrap(), a);
        assert_eq!(load(&path).email.as_deref(), Some("me@example.com"));
        remember_email_in(&path, Some("")).unwrap();
        assert_eq!(load(&path).email, None);
        assert_eq!(load(&path).install_id.as_deref(), Some(a.as_str()));
    }

    #[test]
    fn a_broken_install_id_is_replaced() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("feedback.json");
        std::fs::write(&path, r#"{"install_id":"no spaces allowed","email":"a@b.c"}"#).unwrap();
        let id = install_id_in(&path).unwrap();
        assert!(valid_id(&id));
        assert_eq!(load(&path).email.as_deref(), Some("a@b.c"));
    }

    #[test]
    fn details_say_version_os_and_check_levels_without_paths() {
        let checks = [
            check("disk images", Level::Ok, "ASIF via diskutil (macOS 26+)"),
            check("state volume", Level::Ok, "/Users/someone/.clove is on APFS"),
            check("git", Level::Ok, "2.47.1"),
            check(
                "agents",
                Level::Warn,
                "CLAUDE.md skipped: /Users/someone/x is a symlink",
            ),
            check("agents", Level::Warn, "again"),
        ];
        let d = details_text("app", "macOS 26.3 arm64", 3, &checks);
        assert_eq!(
            d,
            format!(
                "clove {} (app)\nos: macOS 26.3 arm64\nrepos: 3\ndisk images: ASIF via diskutil (macOS 26+)\n\
                 git: 2.47.1\ndoctor: 3 ok, 2 warning (agents)",
                crate::upgrade::VERSION
            )
        );
        assert!(!d.contains("someone"));
    }

    #[test]
    fn os_release_gives_name_and_version() {
        let ubuntu = "PRETTY_NAME=\"Ubuntu 24.04.1 LTS\"\nNAME=\"Ubuntu\"\nVERSION_ID=\"24.04\"\n";
        assert_eq!(os_release_name(ubuntu).as_deref(), Some("Ubuntu 24.04"));
        let arch = "NAME=\"Arch Linux\"\nPRETTY_NAME=\"Arch Linux\"\nID=arch\n";
        assert_eq!(os_release_name(arch).as_deref(), Some("Arch Linux"));
        assert_eq!(os_release_name(""), None);
    }

    #[test]
    fn answers_map_to_ids_or_clear_errors() {
        assert_eq!(outcome(201, r#"{"id":42}"#).unwrap(), 42);
        let msg = |code, body| outcome(code, body).unwrap_err().to_string();
        assert_eq!(
            msg(400, r#"{"error":"message is required"}"#),
            "the feedback service refused it: message is required"
        );
        assert!(msg(429, r#"{"error":"slow down"}"#).contains("5 an hour, 20 a day"));
        assert!(msg(503, "").contains("busy or down (HTTP 503)"));
        assert!(msg(413, "").contains("too big"));
        assert!(msg(418, r#"{"error":"teapot"}"#).ends_with("(HTTP 418): teapot"));
        assert!(outcome(201, "not json").is_err());
    }

    #[test]
    fn messages_and_emails_are_checked_before_sending() {
        let f = |message: &str, email: Option<&str>| Feedback {
            message: message.into(),
            email: email.map(str::to_string),
            ..Default::default()
        };
        assert!(validate(&f("love it", None)).is_ok());
        assert!(validate(&f("love it", Some(""))).is_ok());
        assert!(validate(&f("love it", Some("me@example.com"))).is_ok());
        assert_eq!(
            validate(&f("  ", None)).unwrap_err().to_string(),
            "write a message first"
        );
        assert!(validate(&f("x", Some("nope"))).is_err());
        assert!(validate(&f(&"x".repeat(MAX_MESSAGE + 1), None)).is_err());
    }

    #[test]
    fn the_url_takes_an_override() {
        assert_eq!(url_from(None), "https://feedback.clove.fast/v1/feedback");
        assert_eq!(url_from(Some(" ")), "https://feedback.clove.fast/v1/feedback");
        assert_eq!(
            url_from(Some("http://localhost:8787/")),
            "http://localhost:8787/v1/feedback"
        );
    }
}
