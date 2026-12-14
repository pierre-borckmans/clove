use crate::args::{AgentsAction, AgentsArgs};
use crate::ctx::Ctx;
use crate::output;
use crate::render::*;
use anstream::eprintln;
use anyhow::Result;
use clove_core::agents::{self, State};

pub fn guide() -> Result<()> {
    print!("{}", agents::GUIDE);
    Ok(())
}

pub fn agents(ctx: &Ctx, a: &AgentsArgs) -> Result<()> {
    let (ts, verb, no_targets, skipped) = match a.action {
        AgentsAction::Install => {
            let report = agents::install_with_report()?;
            if report.opencode_skipped {
                eprintln!("{}", agents::OPENCODE_SKIPPED_NOTICE);
            }
            (report.changed, "installed", !report.has_targets, report.skipped)
        }
        AgentsAction::Remove => (agents::remove()?, "removed", false, Vec::new()),
        AgentsAction::Status => {
            let ts = agents::status()?;
            let no_targets = ts.is_empty();
            (ts, "", no_targets, Vec::new())
        }
    };
    if ctx.json {
        for t in &skipped {
            match &t.link {
                Some(link) => eprintln!(
                    "skipped {} ({}): a symlink to {}, and clove doesn't write through symlinks; {}",
                    t.what,
                    tilde(&t.path),
                    tilde(&link.to),
                    link.fix
                ),
                None => eprintln!(
                    "skipped {} ({}): existing file was not written by clove",
                    t.what,
                    tilde(&t.path)
                ),
            }
        }
        return output::emit(&ts);
    }
    if no_targets {
        eprintln!(
            "no supported coding agent found (looked for ~/.claude, ~/.codex, ~/.pi/agent, \
             and opencode on PATH)"
        );
        return Ok(());
    }
    if ts.is_empty() && skipped.is_empty() && !verb.is_empty() {
        eprintln!("{} nothing to change", paint(GREEN, "✓"));
    }
    for t in &ts {
        let mark = match (verb, t.state) {
            ("", State::Installed) => paint(GREEN, "✓"),
            ("", State::Outdated) => paint(YELLOW, "!"),
            ("", State::Missing) => paint(DIM, "·"),
            ("", State::Symlink) => paint(YELLOW, "!"),
            _ => paint(GREEN, "✓"),
        };
        let what = match (verb, t.state) {
            ("", State::Installed) => "installed",
            ("", State::Outdated) => "outdated",
            ("", State::Missing) => "not installed",
            ("", State::Symlink) => "symlink",
            (v, _) => v,
        };
        eprintln!(
            "{mark} {:<28} {:<14} {}",
            t.what,
            what,
            paint(DIM, tilde(&t.path))
        );
        if verb.is_empty() {
            link_help(t);
        }
    }
    for t in &skipped {
        let why = match &t.link {
            Some(link) => format!("-> {} (symlink)", tilde(&link.to)),
            None => "(not written by clove)".to_string(),
        };
        eprintln!(
            "{} {:<28} {:<14} {} {why}",
            paint(YELLOW, "!"),
            t.what,
            "skipped",
            paint(DIM, tilde(&t.path))
        );
        link_help(t);
    }
    match (&a.action, agents::summary(&ts)) {
        (AgentsAction::Status, State::Installed | State::Symlink) => {}
        (AgentsAction::Status, _) => eprintln!("\n{}", paint(BOLD, "clove agents install")),
        (AgentsAction::Install, _) if !ts.is_empty() => eprintln!(
            "\n{}",
            paint(
                DIM,
                "agents now reach for clove in repos it manages; `clove guide` is what they read. \
                 Restart running agent sessions to pick it up."
            )
        ),
        _ => {}
    }
    Ok(())
}

/// For a symlink clove won't write through: what to do by hand, and the
/// block to paste when there is one.
fn link_help(t: &agents::Target) {
    let Some(link) = &t.link else { return };
    eprintln!("    clove doesn't write through symlinks; {}", link.fix);
    if let Some(paste) = &link.paste {
        for line in paste.lines() {
            eprintln!("    {}", paint(DIM, line));
        }
    }
}
