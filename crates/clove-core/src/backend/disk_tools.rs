//! Deadlines for `diskutil` and `hdiutil`. With a few hundred images
//! attached, `diskutil image attach` was seen never to return: blocked on
//! diskimagescontroller, with nothing in the system log (issue #195). Every
//! call clove makes goes through here, so none can wait forever.

use super::MANY_IMAGES;
#[cfg(test)]
use crate::util::timed_out;
use crate::util::{TimedOut, output_within};
use anyhow::Result;
use std::process::{Command, Output};
use std::time::Duration;

/// What a call does, which sets its deadline.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum DiskOp {
    /// `diskutil image attach`, `hdiutil attach`: ~1.5s, several seconds
    /// when the system is busy.
    Attach,
    /// `diskutil eject` and `unmount`: flushes the volume first, a few
    /// seconds even after a big build.
    Detach,
    /// `diskutil image create blank`, `hdiutil create`: sparse, so quick.
    Create,
    /// `hdiutil info`, `diskutil ... --help`: answers in milliseconds.
    Query,
}

impl DiskOp {
    pub(crate) fn deadline(self) -> Duration {
        let secs = match self {
            DiskOp::Attach => 90,
            DiskOp::Detach => 60,
            DiskOp::Create => 120,
            DiskOp::Query => 30,
        };
        // For tests that put a hanging fake `diskutil` on PATH.
        let cap = std::env::var("CLOVE_TEST_DISK_DEADLINE_SECS")
            .ok()
            .and_then(|s| s.parse::<u64>().ok())
            .unwrap_or(u64::MAX);
        Duration::from_secs(secs.min(cap))
    }
}

/// Runs a disk image tool with `op`'s deadline. A call that outlives it is
/// stopped and fails with a [`TimedOut`] that says what to do.
pub(crate) fn output(op: DiskOp, cmd: &mut Command) -> Result<Output> {
    output_within(cmd, op.deadline()).map_err(|e| explain(op, e))
}

pub(crate) fn run(op: DiskOp, cmd: &mut Command) -> Result<String> {
    let out = output(op, cmd)?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn explain(op: DiskOp, e: anyhow::Error) -> anyhow::Error {
    match (op, e.downcast::<TimedOut>()) {
        (DiskOp::Attach | DiskOp::Detach, Ok(mut t)) => {
            t.hint = Some(format!(
                "macOS's disk image service can stall like this with many images attached \
                 (clove doctor warns past {MANY_IMAGES}): unmount clones you don't use with \
                 `clove unmount <clone>`, or let clove do it with `clove config set mount.idle_after 12h --layer all`"
            ));
            t.into()
        }
        (_, Ok(t)) => t.into(),
        (_, Err(e)) => e,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_stuck_tool_is_stopped_and_the_error_says_what_to_do() {
        let started = std::time::Instant::now();
        let e = output_within(
            crate::util::command("sleep").arg("30"),
            Duration::from_millis(200),
        )
        .unwrap_err();
        let e = explain(DiskOp::Attach, e);
        assert!(started.elapsed() < Duration::from_secs(5));
        assert!(timed_out(&e));
        let msg = format!("{e:#}");
        for want in [
            "`sleep 30` did not finish within 1s",
            "mount.idle_after",
            "clove unmount",
        ] {
            assert!(msg.contains(want), "{want:?} in {msg}");
        }
    }

    #[test]
    fn other_failures_pass_through() {
        let e = explain(DiskOp::Attach, anyhow::anyhow!("no mountable file systems"));
        assert_eq!(format!("{e:#}"), "no mountable file systems");
    }
}
