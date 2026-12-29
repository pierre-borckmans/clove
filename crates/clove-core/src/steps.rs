//! Runs warm, setup and teardown step commands, streaming their output as events and to a log.

use crate::config::{Exec, Step};
use crate::detect::wrap;
use crate::events::{Event, Reporter};
use anyhow::{Result, bail};
use std::collections::{BTreeMap, VecDeque};
use std::io::Write;
use std::path::Path;
use std::process::Stdio;
use std::sync::Mutex;
use std::sync::atomic::AtomicBool;

pub struct StepRun<'a> {
    pub label: &'a str,
    pub command: &'a str,
    pub cwd: &'a Path,
    pub exec: Exec,
    pub step: &'a Step,
    pub env: &'a BTreeMap<String, String>,
    pub log: &'a Path,
    /// Polled while the command runs; when it turns true the command's whole
    /// process group is stopped. The command then gets its own group, so a
    /// terminal's Ctrl-C reaches clove only, which turns it into this.
    pub cancel: Option<&'a dyn Fn() -> bool>,
}

use crate::util::KILL_GRACE;

/// Runs one step command. On failure the error carries the last lines of output
/// and the log path.
pub fn run_step(r: &dyn Reporter, run: StepRun<'_>) -> Result<()> {
    let argv = if run.step.wrap {
        wrap(run.exec, run.command)
    } else {
        wrap(Exec::None, run.command)
    };
    if let Some(p) = run.log.parent() {
        std::fs::create_dir_all(p)?;
    }
    let log = Mutex::new(std::fs::File::create(run.log)?);
    writeln!(log.lock().unwrap(), "$ {}", run.command)?;

    let mut cmd = crate::util::command(&argv[0]);
    for k in crate::identity::CLONE_VARS {
        cmd.env_remove(k);
    }
    if !crate::toolchains::of(run.step).is_some_and(|t| t.no_ci) {
        cmd.env("CI", std::env::var("CI").unwrap_or_else(|_| "true".into()));
    }
    if run.cancel.is_some() {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }
    let mut child = cmd
        .args(&argv[1..])
        .current_dir(run.cwd)
        .envs(run.env)
        .envs(&run.step.env)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| anyhow::anyhow!("{}: cannot start {}: {e}", run.label, argv[0]))?;

    let tail = Mutex::new(VecDeque::<String>::new());
    let streams: [std::fs::File; 2] = [
        std::os::fd::OwnedFd::from(child.stdout.take().expect("piped")).into(),
        std::os::fd::OwnedFd::from(child.stderr.take().expect("piped")).into(),
    ];
    let stop = AtomicBool::new(false);
    let status = std::thread::scope(|s| {
        let readers = streams.map(|stream| {
            let (log, tail, stop) = (&log, &tail, &stop);
            s.spawn(move || {
                let line = |bytes: &[u8]| {
                    let line = String::from_utf8_lossy(bytes).into_owned();
                    let _ = writeln!(log.lock().unwrap(), "{line}");
                    {
                        let mut t = tail.lock().unwrap();
                        t.push_back(line.clone());
                        if t.len() > 20 {
                            t.pop_front();
                        }
                    }
                    r.event(Event::Output {
                        step: run.label.to_string(),
                        line,
                    });
                };
                let mut pending = vec![];
                crate::util::pump(stream, stop, |chunk| {
                    pending.extend_from_slice(chunk);
                    while let Some(i) = pending.iter().position(|b| *b == b'\n') {
                        line(&pending[..i]);
                        pending.drain(..=i);
                    }
                });
                if !pending.is_empty() {
                    line(&pending);
                }
            })
        });
        let status = wait(&mut child, run.cancel, run.label);
        // A process the command left running may hold the pipes open.
        crate::util::finish_pumps(&readers, &stop);
        status
    })?;

    if !status.success() {
        let t = tail.lock().unwrap();
        let last: Vec<_> = t.iter().rev().take(8).rev().cloned().collect();
        bail!(
            "{} failed ({status}): {}\n{}\nfull log: {}",
            run.label,
            run.command,
            last.join("\n"),
            run.log.display()
        );
    }
    Ok(())
}

/// Waits for the step's command, stopping its process group (pnpm and the
/// node processes under it) when `cancel` says so: SIGTERM, then SIGKILL
/// after [`KILL_GRACE`].
fn wait(
    child: &mut std::process::Child,
    cancel: Option<&dyn Fn() -> bool>,
    label: &str,
) -> Result<std::process::ExitStatus> {
    let Some(cancel) = cancel else {
        return Ok(child.wait()?);
    };
    let poll = std::time::Duration::from_millis(200);
    loop {
        if let Some(status) = child.try_wait()? {
            return Ok(status);
        }
        if cancel() {
            break;
        }
        std::thread::sleep(poll);
    }
    crate::util::stop_group(child, KILL_GRACE);
    Err(crate::error::Refusal::Cancelled {
        why: format!("{label} cancelled"),
    }
    .into())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ci_seen(tool: Option<&str>) -> String {
        let d = tempfile::tempdir().unwrap();
        let step = Step {
            name: "s".into(),
            tool: tool.map(Into::into),
            ..Step::default()
        };
        let out = d.path().join("ci");
        let command = format!("printf %s \"${{CI-unset}}\" > '{}'", out.display());
        run_step(
            &crate::events::Silent,
            StepRun {
                label: "s",
                command: &command,
                cwd: d.path(),
                exec: Exec::None,
                step: &step,
                env: &BTreeMap::new(),
                log: &d.path().join("log"),
                cancel: None,
            },
        )
        .unwrap();
        std::fs::read_to_string(out).unwrap()
    }

    #[test]
    fn cargo_steps_keep_the_callers_ci() {
        let outer = std::env::var("CI").ok();
        assert_eq!(ci_seen(None), outer.clone().unwrap_or("true".into()));
        assert_eq!(ci_seen(Some("cargo")), outer.unwrap_or("unset".into()));
    }

    #[test]
    fn a_step_returns_when_its_command_exits_not_when_its_leftovers_do() {
        let d = tempfile::tempdir().unwrap();
        let pidfile = d.path().join("pid");
        let command = format!("sleep 30 & echo $! > '{}'; echo done", pidfile.display());
        let lines = Mutex::new(vec![]);
        let r = |e: Event| {
            if let Event::Output { line, .. } = e {
                lines.lock().unwrap().push(line);
            }
        };
        let started = std::time::Instant::now();
        run_step(
            &r,
            StepRun {
                label: "s",
                command: &command,
                cwd: d.path(),
                exec: Exec::None,
                step: &Step::default(),
                env: &BTreeMap::new(),
                log: &d.path().join("log"),
                cancel: None,
            },
        )
        .unwrap();
        assert!(
            started.elapsed() < std::time::Duration::from_secs(5),
            "{:?}",
            started.elapsed()
        );
        assert_eq!(*lines.lock().unwrap(), ["done"]);
        let pid: i32 = std::fs::read_to_string(pidfile).unwrap().trim().parse().unwrap();
        // SAFETY: the test's own background sleep.
        unsafe { libc::kill(pid, libc::SIGKILL) };
    }
}
