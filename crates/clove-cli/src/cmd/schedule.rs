use crate::args::ScheduleArgs;
use crate::ctx::Ctx;
use crate::output;
use crate::render::*;
use anstream::println;
use anyhow::Result;
use clove_core::schedule::{Control, ControlKind, Flow, Kind, Timer, span};

pub fn schedule(ctx: &Ctx, a: &ScheduleArgs) -> Result<()> {
    let repos = ctx.targets(a.all_repos)?;
    let s = clove_core::schedule::schedule(&repos);
    if ctx.json {
        return output::emit(&s);
    }
    if let Some(r) = s.repos.first() {
        let whose = if s.repos.len() > 1 {
            format!(" (with {}'s settings)", r.repo)
        } else {
            String::new()
        };
        println!("{}{}", paint(BOLD, "How it works"), paint(DIM, whose));
        for f in &r.flows {
            flow(f);
        }
        println!();
    }
    let bar = BAR.min(term_width().saturating_sub(NAME + 34).max(17));
    println!("{}", paint(BOLD, "When"));
    println!("{}  {}", " ".repeat(NAME + 2), paint(DIM, axis(bar)));
    section("machine", &s.machine, s.now, bar);
    for r in &s.repos {
        section(&r.repo, &r.timers, s.now, bar);
    }
    println!(
        "\n{}",
        paint(
            DIM,
            format!(
                "● last time  ◆ next time  ! due now   axis: log scale, {} each way",
                span(HORIZON)
            )
        )
    );
    if let Some(r) = s.repos.first() {
        println!();
        knobs(&clove_core::schedule::controls(&s.machine, r));
    }
    Ok(())
}

/// Columns for names, and for the timeline at most.
const NAME: usize = 18;
const BAR: usize = 41;
/// The timeline spans this far into the past and the future.
const HORIZON: u64 = 86_400;

fn flow(f: &Flow) {
    println!(
        "\n  {} {}",
        paint(BOLD, &f.title),
        paint(DIM, format!("· {}", f.summary))
    );
    if let Some(o) = &f.off {
        println!("    {}", paint(YELLOW, format!("off: {o}")));
    }
    for (i, st) in f.steps.iter().enumerate() {
        let mut line = format!("    {} {}", paint(ACCENT, format!("{}", i + 1)), st.text);
        if let Some(w) = &st.wait {
            line.push_str(&format!("  {}", paint(GREEN, format!("⏱ {w}"))));
        }
        for c in &st.controls {
            line.push_str(&format!("  {}", control(c)));
        }
        println!("{line}");
    }
}

/// A control inline: a setting as `key=value`, a command with its value,
/// a built-in value marked fixed.
fn control(c: &Control) -> String {
    match c.kind {
        ControlKind::Setting if c.value.is_empty() => paint(CYAN, &c.name),
        ControlKind::Setting => paint(CYAN, format!("{}={}", c.name, c.value)),
        ControlKind::Command => paint(CYAN, format!("{} {}", c.name, c.value)),
        ControlKind::Fixed => paint(YELLOW, format!("{} fixed", c.value)),
    }
}

/// What you can change and what is built in, with today's values.
fn knobs(all: &[Control]) {
    let w = all.iter().map(|c| c.name.chars().count()).max().unwrap_or(0);
    let row = |c: &Control, how: String| {
        println!(
            "    {}  {}  {}",
            paint(CYAN, pad(&c.name, w)),
            pad(&c.value, 14),
            paint(DIM, how)
        );
    };
    println!("{}", paint(BOLD, "What you can change"));
    for c in all.iter().filter(|c| c.kind == ControlKind::Setting) {
        let how = if c.name.starts_with("[[") {
            "the step's watch list in .clove.toml".to_string()
        } else {
            format!("clove config set {} <value>", c.name)
        };
        row(c, how);
    }
    for c in all.iter().filter(|c| c.kind == ControlKind::Command) {
        row(c, format!("rerun `{} <every>`", c.name));
    }
    let fixed: Vec<&Control> = all.iter().filter(|c| c.kind == ControlKind::Fixed).collect();
    if !fixed.is_empty() {
        println!("{}", paint(BOLD, "Built into clove"));
        for c in fixed {
            println!("    {}  {}", pad(&c.name, w), paint(YELLOW, &c.value));
        }
    }
}

/// Trash entries past this many fold into one summary row.
const TRASH_ROWS: usize = 2;

fn section(title: &str, timers: &[Timer], now: u64, bar: usize) {
    println!("\n{}", paint(BOLD, title));
    let trash: Vec<&Timer> = timers.iter().filter(|t| t.id == "trash-expiry").collect();
    let mut shown = 0;
    for t in timers {
        if t.id == "trash-expiry" {
            shown += 1;
            if shown > TRASH_ROWS {
                if shown == TRASH_ROWS + 1 {
                    let rest = &trash[TRASH_ROWS..];
                    let at =
                        |f: fn(u64, u64) -> u64| rest.iter().filter_map(|t| t.next).reduce(f).unwrap_or(now);
                    println!(
                        "  {}  {}",
                        " ".repeat(NAME),
                        paint(
                            DIM,
                            format!(
                                "+{} more in the trash, deleted in {} to {} (`clove trash`)",
                                rest.len(),
                                human(at(u64::min).saturating_sub(now)),
                                human(at(u64::max).saturating_sub(now))
                            )
                        )
                    );
                }
                continue;
            }
        }
        let name = cut(&t.name, NAME);
        let line = timeline(t, now, bar);
        let when = when(t, now);
        if t.off.is_some() {
            println!(
                "  {}  {}  {}",
                paint(DIM, pad(&name, NAME)),
                paint(DIM, line),
                paint(DIM, when)
            );
        } else {
            println!("  {}  {}  {}", pad(&name, NAME), line, when);
        }
        let what = match &t.subject {
            Some(sub) => format!("{} {}", paint(MAGENTA, sub), t.does),
            None => t.does.clone(),
        };
        println!("  {}  {}", " ".repeat(NAME), paint(DIM, what));
        if t.kind != Kind::OnEvent {
            let mut how = t.rule.clone();
            for c in &t.controls {
                how.push_str(&format!(" · {}", control(c)));
            }
            println!("  {}  {}", " ".repeat(NAME), paint(DIM, how));
        }
        if let Some(n) = &t.note {
            println!("  {}  {}", " ".repeat(NAME), paint(DIM, n));
        }
        if let Some(o) = &t.off {
            println!("  {}  {}", " ".repeat(NAME), paint(YELLOW, format!("off: {o}")));
        }
    }
}

/// "ran 3m ago · next in 57m", in the words that fit the row's kind.
fn when(t: &Timer, now: u64) -> String {
    let ago = |at: u64| clove_core::history::ago(now.saturating_sub(at));
    let mut parts = vec![];
    if let Some(l) = t.last {
        parts.push(format!(
            "{} {}",
            match t.id.as_str() {
                "fetch" => "fetched",
                "golden-age" => "built",
                "auto-prune" => "last git activity",
                "trash-expiry" => "removed",
                _ => "ran",
            },
            ago(l)
        ));
    }
    match (t.next, t.kind) {
        (Some(n), _) if n <= now => parts.push(paint(
            YELLOW,
            match t.id.as_str() {
                "fetch" => "next clone or agent run fetches".to_string(),
                "golden-age" => "stale: next agent run rebuilds".to_string(),
                "auto-prune" => "due: next PR watcher tick".to_string(),
                "trash-expiry" => "due: next service tick".to_string(),
                _ => format!("due {}", ago(n)),
            },
        )),
        (Some(n), _) => parts.push(format!("next in {}", human(n - now))),
        (None, Kind::OnEvent) => parts.push(t.rule.clone()),
        (None, _) if t.last.is_none() => parts.push(paint(DIM, "never ran yet")),
        _ => {}
    }
    parts.join(" · ")
}

/// Compact duration: "45s", "12m", "3h20m", "2d".
fn human(secs: u64) -> String {
    match secs {
        0..60 => format!("{secs}s"),
        60..3600 => format!("{}m", secs / 60),
        3600..86_400 => match (secs % 3600) / 60 {
            0 => format!("{}h", secs / 3600),
            m => format!("{}h{m:02}m", secs / 3600),
        },
        _ => format!("{}d", secs / 86_400),
    }
}

/// Where `at` lands on a `width`-column axis, now in the middle, log scale.
fn x(at: i64, now: i64, width: usize) -> usize {
    let mid = (width / 2) as f64;
    let d = (at - now) as f64;
    let scale = |s: f64| (1.0 + s / 60.0).ln() / (1.0 + HORIZON as f64 / 60.0).ln();
    let f = scale(d.abs().min(HORIZON as f64)).min(1.0) * d.signum();
    (mid + f * mid).round().clamp(0.0, (width - 1) as f64) as usize
}

fn axis(width: usize) -> String {
    let mut line: Vec<char> = vec![' '; width];
    for (secs, label) in [
        (-86_400i64, "1d"),
        (-3600, "1h"),
        (-300, "5m"),
        (0, "now"),
        (300, "5m"),
        (3600, "1h"),
        (86_400, "1d"),
    ] {
        let at = x(secs, 0, width);
        let start = at.saturating_sub(label.len() / 2).min(width - label.len());
        if line[start..start + label.len()].iter().all(|c| *c == ' ') {
            for (i, ch) in label.chars().enumerate() {
                line[start + i] = ch;
            }
        }
    }
    line.into_iter().collect()
}

fn timeline(t: &Timer, now: u64, width: usize) -> String {
    let mut line: Vec<char> = vec!['·'; width];
    let mid = width / 2;
    let (now, last, next) = (now as i64, t.last.map(|l| l as i64), t.next.map(|n| n as i64));
    if let (Some(l), Some(n)) = (last, next) {
        let (a, b) = (x(l, now, width), x(n, now, width));
        for c in line.iter_mut().take(b.max(a) + 1).skip(a.min(b)) {
            *c = '─';
        }
    }
    line[mid] = '┼';
    if let Some(l) = last {
        line[x(l, now, width)] = '●';
    }
    match next {
        Some(n) if n <= now => line[mid] = '!',
        Some(n) => line[x(n, now, width)] = '◆',
        None => {}
    }
    line.into_iter().collect()
}

fn pad(s: &str, w: usize) -> String {
    format!("{s:<w$}")
}

fn cut(s: &str, w: usize) -> String {
    if s.chars().count() <= w {
        s.to_string()
    } else {
        let mut t: String = s.chars().take(w - 1).collect();
        t.push('…');
        t
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn now_is_the_middle_and_a_day_the_edges() {
        assert_eq!(x(1000, 1000, 41), 20);
        assert_eq!(x(1000 + 86_400, 1000, 41), 40);
        assert_eq!(x(1000 - 86_400, 1000, 41), 0);
        assert_eq!(x(1000 + 10 * 86_400, 1000, 41), 40);
        // Log scale: an hour is past halfway to a day, a minute isn't near now.
        assert!(x(1000 + 3600, 1000, 41) >= 31);
        assert!(x(1000 + 60, 1000, 41) >= 22);
    }

    #[test]
    fn durations_read_short() {
        assert_eq!(human(45), "45s");
        assert_eq!(human(720), "12m");
        assert_eq!(human(3 * 3600 + 20 * 60), "3h20m");
        assert_eq!(human(4 * 3600), "4h");
        assert_eq!(human(2 * 86_400 + 5), "2d");
    }
}
