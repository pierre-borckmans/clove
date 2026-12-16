//! Repository timings (`clove stats`).

use super::log::{RemovalsView, Scroll};
use crate::app::{App, Effect};
use crate::fmt::width;
use crate::keys::{Binding, Hint, Key::Any, bind, hint};
use crate::layout::{inner_width, modal_block, modal_width, open_modal, scrollbar, tall_modal_rect};
use crate::model::*;
use crate::theme::*;
use crate::tooltip::cut;
use crate::ui::Drawn;
use ratatui::Frame;
use ratatui::crossterm::event::{KeyCode::*, KeyEvent};
use ratatui::layout::Rect;
use ratatui::style::Style;
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;

impl App {
    pub(crate) fn stats_key(&mut self, mut v: RemovalsView, k: KeyEvent) -> (Option<Modal>, Vec<Effect>) {
        if !v.key(KEYS, k) {
            return (None, vec![]);
        }
        (Some(Modal::Stats(v)), vec![])
    }

    /// `t`: the timings of the current repo, once loaded.
    pub(crate) fn open_stats(&mut self) {
        if self.current().is_some() {
            self.modal = Some(Modal::Stats(RemovalsView::default()));
        }
    }
}

// ---- drawing -----------------------------------------------------------

pub const KEYS: &[Binding<Scroll>] = &[
    bind(&[Any(Down), Any(Char('j'))], "↑↓", "scroll", Scroll::Lines(1)),
    bind(&[Any(Up), Any(Char('k'))], "↑", "scroll", Scroll::Lines(-1)),
    bind(&[Any(PageDown), Any(Char(' '))], "pgdn", "page", Scroll::Page(1)),
    bind(&[Any(PageUp)], "pgup", "page", Scroll::Page(-1)),
    bind(
        &[Any(Esc), Any(Char('q')), Any(Char('t')), Any(Enter)],
        "esc",
        "close",
        Scroll::Close,
    ),
];

pub fn hints() -> Vec<Hint> {
    vec![hint(KEYS, Scroll::Lines(1)), hint(KEYS, Scroll::Close)]
}

/// The view's width, when the terminal has room.
const W: u16 = 100;

pub fn draw(f: &mut Frame, app: &App, out: &mut Drawn, area: Rect, v: &RemovalsView) {
    use clove_core::stats::{FAST_MS, RERAN_MS};
    let w = modal_width(area, W);
    let iw = inner_width(w);
    let secs = |ms: f64| {
        if ms < 1000.0 {
            format!("{:.2}s", ms / 1000.0)
        } else if ms < 60_000.0 {
            format!("{:.1}s", ms / 1000.0)
        } else {
            format!(
                "{}m{:02}s",
                (ms / 60_000.0) as u64,
                ((ms % 60_000.0) / 1000.0) as u64
            )
        }
    };
    let (created, golden, operations) = app
        .current()
        .map(|d| {
            (
                d.created.as_slice(),
                d.golden_builds.as_slice(),
                d.operations.as_slice(),
            )
        })
        .unwrap_or_default();
    let s = clove_core::stats::stats(created, golden);
    let mut lines: Vec<Line> = vec![];
    if s.clones == 0 {
        lines.push(Line::from(Span::styled(
            "no clones made yet. Each new clone's timings land here.",
            muted(),
        )));
    } else {
        lines.push(Line::from(vec![
            Span::styled(
                format!("{} clone{}", s.clones, if s.clones == 1 { "" } else { "s" }),
                bold(),
            ),
            Span::styled("  median ", muted()),
            Span::styled(secs(s.median_ms), bold()),
            Span::styled("  p90 ", muted()),
            Span::raw(secs(s.p90_ms)),
            Span::styled(
                format!("  ·  {} of {} under {}", s.fast, s.clones, secs(FAST_MS)),
                muted(),
            ),
        ]));
        if let Some(m) = s.clean_median_ms {
            lines.push(Line::from(vec![
                Span::styled("clove itself  ", fg(SAGE)),
                Span::styled(secs(m), bold()),
                Span::styled(" median when no setup step had to rerun", muted()),
            ]));
        }
        if s.reran > 0 {
            lines.push(Line::from(vec![
                Span::styled("setup reran   ", fg(AMBER)),
                Span::raw(format!("{} of {}", s.reran, s.clones)),
                Span::styled(
                    format!(
                        " (over {}): the branch changed what the golden image set up",
                        secs(RERAN_MS)
                    ),
                    muted(),
                ),
            ]));
        }
    }
    if let Some(g) = s.golden_median_ms {
        lines.push(Line::from(vec![
            Span::styled("golden        ", muted()),
            Span::raw(format!(
                "{} build{} · median {}",
                s.golden_builds,
                if s.golden_builds == 1 { "" } else { "s" },
                secs(g)
            )),
        ]));
    }
    if !operations.is_empty() {
        lines.push(Line::default());
        lines.push(Line::from(Span::styled(
            format!(
                "{:<17}{:>6}{:>10}{:>9}{:>10}   {}",
                "OPERATION", "RUNS", "MEDIAN", "P90", "LATEST", "WHEN"
            ),
            muted(),
        )));
        for op in operations {
            use clove_core::util::human_ms;
            let latest = op.recent.first();
            let elapsed = latest.map(|t| human_ms(t.total_ms)).unwrap_or_default();
            let when = latest
                .map(|t| clove_core::history::ago(app.now_unix.saturating_sub(t.at)))
                .unwrap_or_default();
            lines.push(Line::from(vec![
                Span::styled(format!("{:<17}", op.operation.replace('_', " ")), bold()),
                Span::raw(format!(
                    "{:>6}{:>10}{:>9}{:>10}   ",
                    op.runs,
                    human_ms(op.median_ms),
                    human_ms(op.p90_ms),
                    elapsed
                )),
                Span::styled(when, muted()),
                Span::styled(
                    latest
                        .and_then(|t| t.method.as_deref())
                        .map(|m| format!(" ({m})"))
                        .unwrap_or_default(),
                    muted(),
                ),
            ]));
        }
    }
    if s.clones > 0 {
        lines.push(Line::default());
        lines.push(Line::from(Span::styled(
            "CLONE CREATION  median when the step ran",
            muted(),
        )));
        // On the scale of a clone that reran nothing; reruns overflow with ▸.
        let scale = s.clean_median_ms.unwrap_or(s.median_ms).max(1.0);
        let nw = s.steps.iter().map(|x| width(&x.step)).max().unwrap_or(4);
        let bar_w = iw.saturating_sub(nw + 34).clamp(8, 30);
        for x in s.steps.iter().filter(|x| x.max_ms >= 5.0) {
            let cells = ((x.median_ms / scale) * bar_w as f64).round().max(1.0) as usize;
            let bar = if cells > bar_w {
                format!("{}▸", "█".repeat(bar_w))
            } else {
                "█".repeat(cells)
            };
            let mut l = vec![
                Span::raw(format!("{:<nw$}  ", x.step)),
                Span::styled(format!("{:>6}  ", secs(x.median_ms)), bold()),
                Span::styled(
                    bar,
                    fg(if x.step.starts_with("setup ") {
                        AMBER
                    } else {
                        BOTTLE
                    }),
                ),
            ];
            if x.runs < s.clones {
                l.push(Span::styled(
                    format!("  in {} of {} clones", x.runs, s.clones),
                    muted(),
                ));
            }
            lines.push(Line::from(l));
        }
        lines.push(Line::default());
        lines.push(Line::from(Span::styled(
            format!(
                "{:<9}{:<26}{:>8}{:>8}{:>10}{:>9}",
                "WHEN", "RECENT CLONES", "TOTAL", "MOUNT", "CHECKOUT", "SETUP"
            ),
            muted(),
        )));
        for e in created {
            let step = |n: &str| {
                e.timings
                    .iter()
                    .find(|t| t.step == n)
                    .map(|t| secs(t.ms))
                    .unwrap_or_else(|| "–".into())
            };
            let when = clove_core::history::ago(app.now_unix.saturating_sub(e.at));
            let total_c = if e.total_ms < FAST_MS {
                SAGE
            } else if e.reran() {
                AMBER
            } else {
                RED
            };
            let (name, _) = cut(&e.name, 24);
            lines.push(Line::from(vec![
                Span::styled(format!("{:<9}", when), muted()),
                Span::styled(format!("{:<26}", name), bold()),
                Span::styled(format!("{:>8}", secs(e.total_ms)), fg(total_c)),
                Span::raw(format!("{:>8}{:>10}", step("mount"), step("checkout"))),
                Span::styled(
                    format!("{:>9}", secs(e.setup_ms())),
                    if e.reran() { fg(AMBER) } else { Style::new() },
                ),
            ]));
        }
    }
    let rect = tall_modal_rect(area, w, lines.len());
    open_modal(f, &mut out.hits, area, rect);
    let block = modal_block(vec![Span::styled("timings · clove stats", title())]);
    let inner = block.inner(rect);
    f.render_widget(block, rect);
    let view = inner.height as usize;
    let len = lines.len();
    let mut scroll = v.scroll;
    scroll.clamp(view, len);
    let off = scroll.offset().min(len.saturating_sub(view));
    out.scrolled.modal = Some(scroll);
    let visible: Vec<Line> = lines.into_iter().skip(off).take(view).collect();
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
