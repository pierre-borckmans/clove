//! `feedback`: a private message to the maintainer.

use crate::args::FeedbackArgs;
use crate::ctx::Ctx;
use crate::output;
use crate::render::*;
use anstream::{eprintln, println};
use anyhow::{Result, bail};
use clove_core::feedback::{self, Feedback};
use serde::Serialize;
use std::io::{IsTerminal, Read};

#[derive(Serialize)]
struct Sent {
    id: u64,
    email: Option<String>,
    details: bool,
}

pub fn feedback(ctx: &Ctx, a: &FeedbackArgs) -> Result<()> {
    let email = match &a.email {
        Some(e) => Some(e.trim().to_string()).filter(|e| !e.is_empty()),
        None => feedback::remembered_email(),
    };
    let details = (!a.no_details).then(|| feedback::details("cli"));
    let message = match a.message.join(" ").trim() {
        "" => ask(ctx, details.as_deref(), email.as_deref())?,
        m => m.to_string(),
    };
    if message.trim().is_empty() {
        bail!("nothing to send: the message is empty");
    }
    let id = feedback::send(&Feedback {
        message,
        email: email.clone(),
        details,
        screenshot: None,
    })?;
    if ctx.json {
        return output::emit(&Sent {
            id,
            email,
            details: !a.no_details,
        });
    }
    println!("{} Sent. Thanks, I read every message.", paint(GREEN, "✓"));
    match email {
        Some(e) => eprintln!("{}", paint(DIM, format!("  A reply, if any, goes to {e}."))),
        None => eprintln!(
            "{}",
            paint(DIM, "  For a reply, send again with --email <address>.")
        ),
    }
    Ok(())
}

/// The message when none was given: piped stdin, else $EDITOR like `git
/// commit`, else typed at the prompt.
fn ask(ctx: &Ctx, details: Option<&str>, email: Option<&str>) -> Result<String> {
    if !std::io::stdin().is_terminal() {
        let mut s = String::new();
        std::io::stdin().read_to_string(&mut s)?;
        return Ok(s);
    }
    if ctx.json || !crate::ctx::tty() {
        bail!("give the message: clove feedback \"...\"");
    }
    let editor = ["VISUAL", "EDITOR"]
        .iter()
        .filter_map(|v| std::env::var(v).ok())
        .find(|v| !v.trim().is_empty());
    match editor {
        Some(ed) => in_editor(&ed, details, email),
        None => typed(details, email),
    }
}

fn template(details: Option<&str>, email: Option<&str>) -> String {
    let mut t = String::from(
        "\n# What's working, what isn't, what you wish clove did. It goes privately\n\
         # to clove's maintainer, who reads every message. Lines starting with #\n\
         # are left out; an empty message sends nothing.\n#\n",
    );
    match email {
        Some(e) => t.push_str(&format!("# A reply goes to {e} (--email changes it).\n")),
        None => t.push_str("# No email: add --email <address> for a reply.\n"),
    }
    match details {
        Some(d) => {
            t.push_str("#\n# Sent with it (--no-details leaves it out):\n");
            for l in d.lines() {
                t.push_str(&format!("#   {l}\n"));
            }
        }
        None => t.push_str("# Nothing else is sent with it.\n"),
    }
    t
}

fn strip_comments(text: &str) -> String {
    text.lines()
        .filter(|l| !l.starts_with('#'))
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string()
}

fn in_editor(editor: &str, details: Option<&str>, email: Option<&str>) -> Result<String> {
    let path = std::env::temp_dir().join(format!("clove-feedback-{}.txt", std::process::id()));
    std::fs::write(&path, template(details, email))?;
    // $EDITOR may carry flags ("code -w"), so let the shell split it.
    let status = std::process::Command::new("sh")
        .arg("-c")
        .arg(format!("{editor} \"$1\""))
        .arg("sh")
        .arg(&path)
        .status();
    let text = std::fs::read_to_string(&path).unwrap_or_default();
    let _ = std::fs::remove_file(&path);
    let status = status?;
    if !status.success() {
        bail!("the editor exited with {status}; nothing sent");
    }
    Ok(strip_comments(&text))
}

fn typed(details: Option<&str>, email: Option<&str>) -> Result<String> {
    eprintln!(
        "{}",
        paint(BOLD, "Your feedback, privately to clove's maintainer.")
    );
    for l in template(details, email).lines().filter(|l| l.starts_with('#')) {
        eprintln!(
            "{}",
            paint(DIM, l.trim_start_matches('#').trim_start_matches(' '))
        );
    }
    eprintln!(
        "\n{}",
        paint(DIM, "Type it, then an empty line to send. Ctrl-C cancels.")
    );
    let mut lines = vec![];
    for l in std::io::stdin().lines() {
        let l = l?;
        if l.trim().is_empty() && !lines.is_empty() {
            break;
        }
        lines.push(l);
    }
    Ok(lines.join("\n").trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::args::{Cli, Cmd};
    use clap::Parser;

    fn parse(args: &[&str]) -> FeedbackArgs {
        let cli = Cli::try_parse_from(args).unwrap();
        match cli.cmd {
            Some(Cmd::Feedback(a)) => a,
            _ => panic!("not feedback"),
        }
    }

    #[test]
    fn words_join_and_details_default_on() {
        let a = parse(&["clove", "feedback", "love", "it"]);
        assert_eq!(a.message.join(" "), "love it");
        assert!(!a.no_details && a.email.is_none());
        let a = parse(&["clove", "feedback", "--no-details", "--email", "me@x.io", "hi"]);
        assert!(a.no_details);
        assert_eq!(a.email.as_deref(), Some("me@x.io"));
        let a = parse(&["clove", "feedback", "--no-details", "--details", "hi"]);
        assert!(!a.no_details);
    }

    #[test]
    fn the_editor_template_shows_what_goes_with_it() {
        let t = template(Some("clove 1.0 (cli)\nos: macOS"), Some("me@x.io"));
        assert!(t.contains("#   clove 1.0 (cli)\n#   os: macOS"));
        assert!(t.contains("A reply goes to me@x.io"));
        assert_eq!(
            strip_comments(&format!("great tool\n\nreally{t}")),
            "great tool\n\nreally"
        );
        assert_eq!(strip_comments(&template(None, None)), "");
    }
}
