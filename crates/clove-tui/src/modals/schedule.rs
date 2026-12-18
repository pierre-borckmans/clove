//! What clove does on its own, and when (`clove schedule`): how its timers
//! chain into outcomes, then each one on a timeline around now, counting down
//! live.

use super::log::Scroll;
use crate::app::{App, Effect};
use crate::fmt::{pad, width, wrap};
use crate::keys::{Binding, Hint, Key::Any, bind, find, hint};
use crate::layout::{inner_width, modal_block, modal_width, open_modal, scrollbar, tall_modal_rect};
use crate::model::*;
use crate::theme::*;
use crate::tooltip::{SpanTips, Tip};
use crate::ui::Drawn;
use crate::worker::guarded;
use clove_core::Clove;
use clove_core::schedule::{Control, ControlKind, Flow, Kind, Schedule, Timer, span};
use ratatui::Frame;
use ratatui::crossterm::event::{KeyCode::*, KeyEvent};
use ratatui::layout::Rect;
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;
use std::path::PathBuf;
use std::sync::mpsc::Sender;

/// How often the open view reads the schedule again: only state files.
pub const SCHEDULE_OPEN_MS: u64 = 5000;

#[derive(Debug, Clone, Default)]
pub struct ScheduleView {
    /// None until the first answer.
    pub schedule: Option<Result<Box<Schedule>, String>>,
    pub scroll: Smooth,
    pub loading: bool,
    pub asked_ms: Option<u64>,
}

pub fn load(tx: Sender<Msg>, root: PathBuf) {
    std::thread::spawn(move || {
        let result = guarded(|| {
            let c = Clove::open(&root).map_err(|e| format!("{e:#}"))?;
            Ok::<_, String>(Box::new(clove_core::schedule::schedule(std::slice::from_ref(&c))))
        });
        let _ = tx.send(Msg::Schedule { root, result });
    });
}

impl App {
    /// `w`: what the current repo and the machine do on their own.
    pub(crate) fn open_schedule(&mut self) -> Vec<Effect> {
        let Some(root) = self.root() else { return vec![] };
        if self.current().is_none() {
            return vec![];
        }
        self.modal = Some(Modal::Schedule(Box::default()));
        vec![Effect::LoadSchedule { root }]
    }

    pub fn needs_schedule(&self) -> bool {
        matches!(&self.modal, Some(Modal::Schedule(v))
            if !v.loading && v.asked_ms.is_none_or(|t| self.now_ms.saturating_sub(t) >= SCHEDULE_OPEN_MS))
    }

    /// Marks the view as loading; false when it closed.
    pub(crate) fn schedule_asked(&mut self) -> bool {
        let now = self.now_ms;
        match &mut self.modal {
            Some(Modal::Schedule(v)) if !v.loading => {
                v.loading = true;
                v.asked_ms = Some(now);
                true
            }
            _ => false,
        }
    }

    pub(crate) fn on_schedule(&mut self, root: PathBuf, result: Result<Box<Schedule>, String>) {
        let here = self.root().is_some_and(|r| r == root);
        if let Some(Modal::Schedule(v)) = &mut self.modal
            && here
        {
            v.loading = false;
            if result.is_ok() || !matches!(v.schedule, Some(Ok(_))) {
                v.schedule = Some(result);
            }
        }
    }

    pub(crate) fn schedule_key(
        &mut self,
        mut v: Box<ScheduleView>,
        k: KeyEvent,
    ) -> (Option<Modal>, Vec<Effect>) {
        match find(KEYS, k) {
            Some(Scroll::Close) => return (None, vec![]),
            Some(Scroll::Lines(n)) => v.scroll.set(v.scroll.target().saturating_add_signed(n)),
            Some(Scroll::Page(n)) => v.scroll.set(v.scroll.target().saturating_add_signed(10 * n)),
            None => {}
        }
        (Some(Modal::Schedule(v)), vec![])
    }

    pub(crate) fn schedule_wheel(&mut self, d: isize) {
        if let Some(Modal::Schedule(v)) = &mut self.modal {
            let t = v.scroll.target() as isize + d * 2;
            v.scroll.set(t.max(0) as usize);
        }
    }
}

pub const KEYS: &[Binding<Scroll>] = &[
    bind(&[Any(Down), Any(Char('j'))], "↑↓", "scroll", Scroll::Lines(1)),
    bind(&[Any(Up), Any(Char('k'))], "↑", "scroll", Scroll::Lines(-1)),
    bind(&[Any(PageDown), Any(Char(' '))], "pgdn", "page", Scroll::Page(1)),
    bind(&[Any(PageUp)], "pgup", "page", Scroll::Page(-1)),
    bind(
        &[Any(Esc), Any(Char('q')), Any(Char('w')), Any(Enter)],
        "esc",
        "close",
        Scroll::Close,
    ),
];

pub fn hints() -> Vec<Hint> {
    vec![hint(KEYS, Scroll::Lines(1)), hint(KEYS, Scroll::Close)]
}

// ---- drawing -----------------------------------------------------------

/// The view's width, when the terminal has room.
const W: u16 = 130;
/// Columns for a timer's name.
const NAME: usize = 18;
/// Where a timer's details start: under its timeline.
const DETAIL: usize = 2 + NAME + 2;
/// The timeline's width at most, and at least.
const BAR: usize = 41;
/// Room kept right of the timeline for "last git activity 36m ago · next in 23h42m".
const WHEN: usize = 46;
const BAR_MIN: usize = 17;
/// The timeline spans this far into the past and the future.
const HORIZON: u64 = 86_400;
/// The widest a flow step's wait and setting column gets before it wraps.
const SIDE: usize = 40;
/// Trash entries past this many fold into one line.
const TRASH_ROWS: usize = 2;

/// Config keys and commands.
fn setting() -> Style {
    fg(SKY)
}

fn heading(s: &str) -> Line<'static> {
    Line::from(Span::styled(
        s.to_uppercase(),
        muted().add_modifier(Modifier::BOLD),
    ))
}

/// Where `at` lands on a `width`-column axis, now in the middle, on a log
/// scale that reaches [`HORIZON`] at the edges.
pub(crate) fn x(at: i64, now: i64, width: usize) -> usize {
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

/// The timer's timeline: ● when it last happened, ◆ when it happens next,
/// ─ between, ! at now when it is due.
pub(crate) fn timeline(t: &Timer, now: u64, width: usize) -> Vec<char> {
    let mut line = vec!['·'; width];
    let mid = width / 2;
    let (now, last, next) = (now as i64, t.last.map(|l| l as i64), t.next.map(|n| n as i64));
    if let (Some(l), Some(n)) = (last, next) {
        let (a, b) = (x(l, now, width), x(n.max(now), now, width));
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
    line
}

/// The timeline as spans, one per run of a style.
fn timeline_spans(t: &Timer, now: u64, width: usize) -> Vec<Span<'static>> {
    let style = |c: char| match c {
        _ if t.off.is_some() => muted(),
        '●' => bold(),
        '◆' => key(),
        '!' => fg(AMBER).add_modifier(Modifier::BOLD),
        '─' => fg(SAGE),
        _ => muted(),
    };
    let mut out: Vec<Span> = vec![];
    for c in timeline(t, now, width) {
        let st = style(c);
        match out.last_mut() {
            Some(s) if s.style == st => s.content.to_mut().push(c),
            _ => out.push(Span::styled(c.to_string(), st)),
        }
    }
    out
}

/// A countdown that ticks: seconds show while it is under ten minutes.
pub(crate) fn countdown(secs: u64) -> String {
    match secs {
        0..60 => format!("{secs}s"),
        60..600 => format!("{}m{:02}s", secs / 60, secs % 60),
        600..3600 => format!("{}m", secs / 60),
        3600..86_400 => match (secs % 3600) / 60 {
            0 => format!("{}h", secs / 3600),
            m => format!("{}h{m:02}m", secs / 3600),
        },
        _ => format!("{}d", secs / 86_400),
    }
}

fn due(t: &Timer, now: u64) -> bool {
    t.off.is_none() && t.next.is_some_and(|n| n <= now)
}

/// "ran 3m ago · next in 1m05s", in the words that fit the row's kind.
fn when(t: &Timer, now: u64) -> Vec<Span<'static>> {
    let ago = |at: u64| clove_core::history::ago(now.saturating_sub(at));
    let mut out = vec![];
    if let Some(l) = t.last {
        let verb = match t.id.as_str() {
            "fetch" => "fetched",
            "golden-age" => "built",
            "auto-prune" => "last git activity",
            "trash-expiry" => "removed",
            _ => "ran",
        };
        out.push(Span::raw(format!("{verb} {}", ago(l))));
    }
    let next = match (t.next, t.kind) {
        (Some(n), _) if n <= now => Some(Span::styled(
            match t.id.as_str() {
                "fetch" => "next clone or agent run fetches".to_string(),
                "golden-age" => "stale: next agent run rebuilds".to_string(),
                "auto-prune" => "due: next PR watcher tick".to_string(),
                "trash-expiry" => "due: next service tick".to_string(),
                _ => format!("due {}", ago(n)),
            },
            fg(AMBER).add_modifier(Modifier::BOLD),
        )),
        (Some(n), _) => Some(Span::raw(format!("next in {}", countdown(n - now)))),
        (None, Kind::OnEvent) => Some(Span::raw(t.rule.clone())),
        (None, _) if t.last.is_none() => Some(Span::styled("never ran yet", muted())),
        _ => None,
    };
    if let Some(n) = next {
        if !out.is_empty() {
            out.push(Span::styled(" · ", muted()));
        }
        out.push(n);
    }
    if t.off.is_some() {
        for s in &mut out {
            s.style = muted();
        }
    }
    out
}

/// The exact times behind the row's timeline, for its tooltip.
fn timeline_tip(t: &Timer, now: u64) -> Option<Tip> {
    let mut parts = vec![];
    if let Some(l) = t.last {
        parts.push(format!("last: {} ago", countdown(now.saturating_sub(l))));
    }
    match t.next {
        Some(n) if n <= now => parts.push(format!("due for {}", countdown(now - n))),
        Some(n) => parts.push(format!("next: in {}", countdown(n - now))),
        None => {}
    }
    if parts.is_empty() {
        return None;
    }
    Some(Tip::new(parts.join(", ")).note(format!(
        "● last time, ◆ next time, ! due now. Log scale, {} each way.",
        span(HORIZON)
    )))
}

fn control_tip(c: &Control) -> Tip {
    match c.kind {
        ControlKind::Setting if c.name.starts_with("[[") => {
            Tip::new("a setting: each step's watch list in .clove.toml")
        }
        ControlKind::Setting => Tip::new(format!(
            "a setting: s opens settings, or `clove config set {} <value>`",
            c.name
        )),
        ControlKind::Command => Tip::new("a command: rerun it in a terminal to change this"),
        ControlKind::Fixed => Tip::new(format!("built into clove: nothing changes the {}", c.name)),
    }
}

/// A control inline: `key=value` for a setting, the command and its value,
/// or a built-in value marked fixed.
fn control_text(c: &Control) -> String {
    match c.kind {
        ControlKind::Setting if c.value.is_empty() => c.name.clone(),
        ControlKind::Setting => format!("{}={}", c.name, c.value),
        ControlKind::Command => format!("{} {}", c.name, c.value),
        ControlKind::Fixed => format!("{} fixed", c.value),
    }
}

fn control_style(c: &Control) -> Style {
    match c.kind {
        ControlKind::Fixed => fg(AMBER),
        _ => setting(),
    }
}

/// What you can change, and what is built in, with today's values.
fn knobs(o: &mut Out, all: &[Control], iw: usize) {
    let w = all.iter().map(|c| width(&c.name)).max().unwrap_or(0).min(iw / 2);
    let row = |o: &mut Out, c: &Control, how: Option<String>, style: Style| {
        let mut l = vec![Span::raw("  ")];
        o.tips.add(o.lines.len(), l.len(), Some(control_tip(c)));
        l.push(Span::styled(pad(&c.name, w), style));
        l.push(Span::raw("  "));
        l.push(Span::styled(pad(&c.value, 14), bold()));
        if let Some(h) = how {
            l.push(Span::styled(h, muted()));
        }
        o.push(Line::from(l));
    };
    o.blank();
    o.push(heading("what you can change"));
    for c in all.iter().filter(|c| c.kind != ControlKind::Fixed) {
        let how = match c.kind {
            ControlKind::Command => format!("rerun `{} <every>`", c.name),
            _ if c.name.starts_with("[[") => "each step's watch list in .clove.toml".into(),
            _ => format!("clove config set {} <value>", c.name),
        };
        row(o, c, Some(how), setting());
    }
    if all.iter().any(|c| c.kind == ControlKind::Fixed) {
        o.blank();
        o.push(heading("built into clove"));
        for c in all.iter().filter(|c| c.kind == ControlKind::Fixed) {
            row(o, c, None, Style::default());
        }
    }
}

/// Lines and their tooltips.
struct Out {
    lines: Vec<Line<'static>>,
    tips: SpanTips,
}

impl Out {
    fn push(&mut self, l: Line<'static>) {
        self.lines.push(l);
    }

    fn blank(&mut self) {
        self.lines.push(Line::default());
    }

    /// `text` wrapped to `w` columns, each line after `indent` spaces.
    fn para(&mut self, indent: usize, text: &str, w: usize, style: Style) {
        for l in wrap(text, w.saturating_sub(indent).max(10)) {
            self.push(Line::from(vec![
                Span::raw(" ".repeat(indent)),
                Span::styled(l, style),
            ]));
        }
    }
}

fn flow(o: &mut Out, f: &Flow, iw: usize) {
    o.push(Line::from(Span::styled(f.title.clone(), bold())));
    o.para(2, &f.summary, iw, muted());
    if let Some(off) = &f.off {
        o.para(2, &format!("off: {off}"), iw, fg(AMBER));
    }
    let sides = |st: &clove_core::schedule::Step, w: usize| {
        let mut v = vec![];
        if let Some(wait) = &st.wait {
            let lead = width("⏱ ");
            for (i, l) in wrap(wait, w.saturating_sub(lead)).into_iter().enumerate() {
                let mark = if i == 0 {
                    "⏱ ".to_string()
                } else {
                    " ".repeat(lead)
                };
                v.push((format!("{mark}{l}"), fg(SAGE), None));
            }
        }
        for c in &st.controls {
            for l in wrap(&control_text(c), w) {
                v.push((l, control_style(c), Some(control_tip(c))));
            }
        }
        v
    };
    let widest = f
        .steps
        .iter()
        .flat_map(|s| {
            let wait = s.wait.iter().map(|w| width(&format!("⏱ {w}")));
            wait.chain(s.controls.iter().map(|c| width(&control_text(c))))
        })
        .max()
        .unwrap_or(0);
    let side_w = widest.min(SIDE);
    let text_w = iw.saturating_sub(5 + side_w + 2);
    let beside = text_w >= 40;
    let (text_w, side_w) = if beside {
        (text_w, side_w)
    } else {
        (iw.saturating_sub(5), iw.saturating_sub(5))
    };
    for (i, st) in f.steps.iter().enumerate() {
        let text = wrap(&st.text, text_w.max(10));
        let mut side = sides(st, side_w).into_iter();
        let rows = if beside {
            text.len().max(side.len())
        } else {
            text.len()
        };
        for r in 0..rows {
            let num = if r == 0 {
                format!("{:>3}", i + 1)
            } else {
                "   ".into()
            };
            let mut l = vec![
                Span::styled(num, key()),
                Span::raw("  "),
                Span::raw(pad(text.get(r).map_or("", |s| s.as_str()), text_w)),
            ];
            if beside && let Some((s, style, tip)) = side.next() {
                l.push(Span::raw("  "));
                o.tips.add(o.lines.len(), l.len(), tip);
                l.push(Span::styled(s, style));
            }
            o.push(Line::from(l));
        }
        for (s, style, tip) in side {
            o.tips.add(o.lines.len(), 1, tip);
            o.push(Line::from(vec![Span::raw("     "), Span::styled(s, style)]));
        }
    }
}

fn timer(o: &mut Out, t: &Timer, now: u64, iw: usize, bar: usize) {
    let off = t.off.is_some();
    let name_style = if off {
        muted()
    } else if due(t, now) {
        fg(AMBER).add_modifier(Modifier::BOLD)
    } else {
        bold()
    };
    let mut l = vec![
        Span::raw("  "),
        Span::styled(pad(&t.name, NAME), name_style),
        Span::raw("  "),
    ];
    let first = l.len();
    let bar_spans = timeline_spans(t, now, bar);
    let tip = timeline_tip(t, now);
    for i in 0..bar_spans.len() {
        o.tips.add(o.lines.len(), first + i, tip.clone());
    }
    l.extend(bar_spans);
    l.push(Span::raw("  "));
    l.extend(when(t, now));
    o.push(Line::from(l));

    let dw = iw.saturating_sub(DETAIL);
    let detail = |style: Style| if off { muted() } else { style };
    let lead = t.subject.as_ref().map_or(0, |s| width(s) + 1);
    for (i, w) in wrap(&t.does, dw.saturating_sub(lead)).into_iter().enumerate() {
        let mut l = vec![Span::raw(" ".repeat(DETAIL))];
        if i == 0
            && let Some(sub) = &t.subject
        {
            l.push(Span::styled(format!("{sub} "), detail(fg(PLUM))));
        }
        l.push(Span::styled(w, muted()));
        o.push(Line::from(l));
    }
    if t.kind != Kind::OnEvent {
        let set: String = t
            .controls
            .iter()
            .map(|c| format!(" · {}", control_text(c)))
            .collect();
        let rule = wrap(&t.rule, dw.saturating_sub(width(&set)));
        let n = rule.len();
        for (i, r) in rule.into_iter().enumerate() {
            let mut l = vec![Span::raw(" ".repeat(DETAIL)), Span::styled(r, muted())];
            if i + 1 == n {
                for c in &t.controls {
                    l.push(Span::styled(" · ", muted()));
                    o.tips.add(o.lines.len(), l.len(), Some(control_tip(c)));
                    l.push(Span::styled(control_text(c), detail(control_style(c))));
                }
            }
            o.push(Line::from(l));
        }
    }
    if let Some(n) = &t.note {
        o.para(DETAIL, n, iw, muted());
    }
    if let Some(off) = &t.off {
        o.para(DETAIL, &format!("off: {off}"), iw, fg(AMBER));
    }
}

fn section(o: &mut Out, title: &str, timers: &[Timer], now: u64, iw: usize, bar: usize) {
    o.blank();
    o.push(Line::from(Span::styled(title.to_string(), title_style())));
    let trash: Vec<&Timer> = timers.iter().filter(|t| t.id == "trash-expiry").collect();
    let mut shown = 0;
    for t in timers {
        if t.id == "trash-expiry" {
            shown += 1;
            if shown > TRASH_ROWS {
                if shown == TRASH_ROWS + 1 {
                    let rest = &trash[TRASH_ROWS..];
                    let at = |f: fn(u64, u64) -> u64| {
                        countdown(
                            rest.iter()
                                .filter_map(|t| t.next)
                                .reduce(f)
                                .unwrap_or(now)
                                .saturating_sub(now),
                        )
                    };
                    let (first, last) = (at(u64::min), at(u64::max));
                    let range = if first == last {
                        first
                    } else {
                        format!("{first} to {last}")
                    };
                    o.blank();
                    o.para(
                        DETAIL,
                        &format!(
                            "+{} more in the trash, deleted in {range} (T opens the trash)",
                            rest.len()
                        ),
                        iw,
                        muted(),
                    );
                }
                continue;
            }
        }
        o.blank();
        timer(o, t, now, iw, bar);
    }
}

fn title_style() -> Style {
    bold().fg(BOTTLE)
}

/// The view's lines for a schedule read at any time, drawn at `now`.
fn lines(s: &Schedule, now: u64, iw: usize) -> Out {
    let mut o = Out {
        lines: vec![],
        tips: SpanTips::default(),
    };
    o.para(
        0,
        "What clove does on its own: how the pieces chain into an outcome, then when each one last ran and runs next.",
        iw,
        muted(),
    );
    let repo = s.repos.first();
    if let Some(r) = repo {
        o.blank();
        o.push(heading("how it works"));
        for f in &r.flows {
            o.blank();
            flow(&mut o, f, iw);
        }
    }
    let bar = iw.saturating_sub(DETAIL + 2 + WHEN).clamp(BAR_MIN, BAR);
    o.blank();
    o.push(Line::from(vec![
        Span::styled(pad("WHEN", DETAIL), muted().add_modifier(Modifier::BOLD)),
        Span::styled(axis(bar), muted()),
    ]));
    o.push(Line::from(vec![
        Span::raw(" ".repeat(DETAIL)),
        Span::styled("● last  ◆ next  ! due now", muted()),
        Span::styled(format!("  · log scale, {} each way", span(HORIZON)), muted()),
    ]));
    section(&mut o, "machine", &s.machine, now, iw, bar);
    if let Some(r) = repo {
        section(&mut o, &r.repo, &r.timers, now, iw, bar);
        knobs(&mut o, &clove_core::schedule::controls(&s.machine, r), iw);
    }
    o
}

pub fn draw(f: &mut Frame, app: &App, out: &mut Drawn, area: Rect, v: &ScheduleView) {
    let w = modal_width(area, W);
    let iw = inner_width(w);
    let o = match &v.schedule {
        Some(Ok(s)) => lines(s, app.now_unix, iw),
        Some(Err(e)) => Out {
            lines: vec![Line::from(Span::styled(
                format!("couldn't read the schedule: {e}"),
                fg(RED),
            ))],
            tips: SpanTips::default(),
        },
        None => Out {
            lines: vec![Line::from(Span::styled(
                format!("{} reading the schedule", spinner(app.now_ms)),
                muted(),
            ))],
            tips: SpanTips::default(),
        },
    };
    let repo = app.repo().map_or(String::new(), |r| format!(" · {}", r.name));
    let rect = tall_modal_rect(area, w, o.lines.len());
    open_modal(f, &mut out.hits, area, rect);
    let block = modal_block(vec![
        Span::styled("schedule", title()),
        Span::styled(format!("{repo} · clove schedule"), muted()),
    ]);
    let inner = block.inner(rect);
    f.render_widget(block, rect);
    let view = inner.height as usize;
    let len = o.lines.len();
    let mut scroll = v.scroll;
    scroll.clamp(view, len);
    let off = scroll.offset().min(len.saturating_sub(view));
    out.scrolled.modal = Some(scroll);
    o.tips.place(&o.lines, inner, off, &mut out.tips);
    let visible: Vec<Line> = o.lines.into_iter().skip(off).take(view).collect();
    f.render_widget(Paragraph::new(visible), inner);
    out.hits.push((rect, Hit::ScrollRemovals));
    scrollbar(
        f,
        Rect::new(rect.right() - 1, inner.y, 1, inner.height),
        off,
        view,
        len,
    );
}

#[cfg(test)]
mod tests {
    use super::*;
    use clove_core::schedule::Scope;

    #[test]
    fn now_is_the_middle_and_a_day_the_edges() {
        assert_eq!(x(1000, 1000, 41), 20);
        assert_eq!(x(1000 + 86_400, 1000, 41), 40);
        assert_eq!(x(1000 - 86_400, 1000, 41), 0);
        assert_eq!(x(1000 + 10 * 86_400, 1000, 41), 40);
        // Log scale: an hour is past halfway to a day, a minute isn't on now.
        assert!(x(1000 + 3600, 1000, 41) >= 31);
        assert!(x(1000 + 60, 1000, 41) > 21);
        assert!(x(1000 - 60, 1000, 41) < 19);
    }

    #[test]
    fn the_axis_labels_its_ticks() {
        let a = axis(41);
        assert_eq!(a.find("now"), Some(19));
        assert!(a.starts_with("1d") && a.ends_with("1d"), "{a:?}");
    }

    fn t(last: Option<u64>, next: Option<u64>) -> Timer {
        Timer {
            id: "x".into(),
            scope: Scope::Machine,
            kind: Kind::Every,
            name: "x".into(),
            does: "x".into(),
            rule: "x".into(),
            period_secs: Some(300),
            controls: vec![],
            last,
            next,
            subject: None,
            off: None,
            note: None,
        }
    }

    #[test]
    fn timelines_mark_last_next_and_due() {
        let now = 100_000;
        let s: String = timeline(&t(Some(now - 120), Some(now + 180)), now, 21)
            .into_iter()
            .collect();
        assert_eq!(s.matches('●').count(), 1);
        assert_eq!(s.matches('◆').count(), 1);
        assert!(s.find('●') < s.find('┼') && s.find('┼') < s.find('◆'), "{s}");
        let s: String = timeline(&t(Some(now - 600), Some(now - 300)), now, 21)
            .into_iter()
            .collect();
        assert_eq!(s.chars().nth(10), Some('!'), "{s}");
        assert!(!s.contains('◆'));
        let s: String = timeline(&t(None, None), now, 21).into_iter().collect();
        assert_eq!(s, format!("{}┼{}", "·".repeat(10), "·".repeat(10)));
    }

    #[test]
    fn countdowns_tick_in_seconds_when_close() {
        assert_eq!(countdown(45), "45s");
        assert_eq!(countdown(65), "1m05s");
        assert_eq!(countdown(720), "12m");
        assert_eq!(countdown(3 * 3600 + 20 * 60), "3h20m");
        assert_eq!(countdown(4 * 3600), "4h");
        assert_eq!(countdown(2 * 86_400 + 5), "2d");
    }
}
