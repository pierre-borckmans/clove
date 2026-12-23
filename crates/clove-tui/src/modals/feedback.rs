//! `F`: a private note to the maintainer (`clove feedback`). Closing the
//! form keeps the draft until it's sent.

use crate::app::{App, Effect};
use crate::fmt::{self, width};
use crate::jobs::Finish;
use crate::keys::{Binding, Hint, Key::Any, Key::Ctrl, bind, find, hint};
use crate::layout::{inner_width, modal_block, modal_rect, open_modal};
use crate::model::*;
use crate::theme::*;
use crate::tooltip::cut_left;
use crate::ui::Drawn;
use crate::worker::guarded;
use clove_core::feedback::Feedback;
use ratatui::Frame;
use ratatui::crossterm::event::KeyCode::*;
use ratatui::crossterm::event::KeyEvent;
use ratatui::layout::{Position, Rect};
use ratatui::text::{Line, Span};
use ratatui::widgets::Paragraph;
use std::sync::mpsc::Sender;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum Field {
    #[default]
    Message,
    Email,
}

#[derive(Debug, Clone, Default)]
pub struct FeedbackForm {
    pub message: Input,
    pub email: Input,
    pub field: Field,
    pub details: bool,
}

/// The details text, read off the UI thread (doctor's checks run commands).
pub fn load(tx: Sender<Msg>) {
    std::thread::spawn(move || {
        if let Ok(d) = guarded(|| Ok::<_, String>(clove_core::feedback::details("tui"))) {
            let _ = tx.send(Msg::FeedbackDetails(d));
        }
    });
}

impl App {
    /// `F`: the form, with the last draft or a fresh one.
    pub(crate) fn open_feedback(&mut self) -> Vec<Effect> {
        let form = self.feedback_draft.clone().unwrap_or_else(|| FeedbackForm {
            email: Input::new(&clove_core::feedback::remembered_email().unwrap_or_default()),
            details: true,
            ..Default::default()
        });
        self.modal = Some(Modal::Feedback(form));
        match self.feedback_details {
            Some(_) => vec![],
            None => vec![Effect::LoadFeedbackDetails],
        }
    }

    pub(crate) fn feedback_key(&mut self, mut f: FeedbackForm, k: KeyEvent) -> (Option<Modal>, Vec<Effect>) {
        match find(KEYS, k) {
            Some(FeedbackKey::Close) => {
                self.feedback_draft = Some(f);
                (None, vec![])
            }
            Some(FeedbackKey::Next) => {
                f.field = match f.field {
                    Field::Message => Field::Email,
                    Field::Email => Field::Message,
                };
                (Some(Modal::Feedback(f)), vec![])
            }
            Some(FeedbackKey::Details) => {
                f.details = !f.details;
                (Some(Modal::Feedback(f)), vec![])
            }
            Some(FeedbackKey::Send) => {
                if f.message.text.trim().is_empty() {
                    self.toast(ToastKind::Err, "write a message first");
                    return (Some(Modal::Feedback(f)), vec![]);
                }
                let fb = Feedback {
                    message: f.message.text.trim().to_string(),
                    email: Some(f.email.text.trim().to_string()).filter(|e| !e.is_empty()),
                    details: if f.details {
                        self.feedback_details.clone()
                    } else {
                        None
                    },
                    screenshot: None,
                };
                self.feedback_draft = Some(f);
                (None, self.spawn(Task::Feedback(Box::new(fb)), After::Nothing))
            }
            None => {
                match f.field {
                    Field::Message => f.message.edit(k),
                    Field::Email => f.email.edit(k),
                };
                (Some(Modal::Feedback(f)), vec![])
            }
        }
    }

    pub(crate) fn feedback_sent(&mut self, fin: &mut Finish) -> String {
        self.feedback_draft = None;
        fin.ok("feedback sent. Thanks, every message gets read".into())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FeedbackKey {
    Send,
    Next,
    Details,
    Close,
}

/// Other keys edit the focused field.
pub const KEYS: &[Binding<FeedbackKey>] = &[
    bind(&[Any(Enter)], "⏎", "send", FeedbackKey::Send),
    bind(
        &[Any(Tab), Any(BackTab), Any(Down), Any(Up)],
        "tab",
        "next field",
        FeedbackKey::Next,
    ),
    bind(&[Ctrl(Char('t'))], "ctrl-t", "details", FeedbackKey::Details)
        .tip("send clove's version, OS and doctor summary with it, or not"),
    bind(&[Any(Esc)], "esc", "close (keeps the draft)", FeedbackKey::Close),
];

pub fn hints() -> Vec<Hint> {
    [
        FeedbackKey::Send,
        FeedbackKey::Next,
        FeedbackKey::Details,
        FeedbackKey::Close,
    ]
    .map(|a| hint(KEYS, a))
    .to_vec()
}

const W: u16 = 72;

pub fn draw(f: &mut Frame, app: &App, out: &mut Drawn, area: Rect, form: &FeedbackForm) {
    let iw = inner_width(W);
    let mut lines = vec![];
    for l in fmt::wrap(
        "Goes privately to clove's maintainer, who reads every message. Leave an email for a reply.",
        iw,
    ) {
        lines.push(Line::from(Span::styled(l, muted())));
    }
    lines.push(Line::from(""));
    let pw = width("message ❯ ");
    let field = |label: &'static str, input: &Input, on: bool, empty: &'static str| {
        let (shown, _) = cut_left(&input.text, iw.saturating_sub(pw + 1));
        let value = if input.text.is_empty() {
            Span::styled(empty, muted())
        } else {
            Span::styled(shown, bold())
        };
        Line::from(vec![Span::styled(label, if on { key() } else { muted() }), value])
    };
    let row_message = lines.len();
    lines.push(field(
        "message ❯ ",
        &form.message,
        form.field == Field::Message,
        "what's working, what isn't, what you wish clove did",
    ));
    let row_email = lines.len();
    lines.push(field(
        "email   ❯ ",
        &form.email,
        form.field == Field::Email,
        "optional, for a reply",
    ));
    lines.push(Line::from(""));
    if form.details {
        lines.push(Line::from(vec![
            Span::styled("✓ ", fg(BOTTLE)),
            Span::styled("with these details", bold()),
            Span::styled(" · ctrl-t leaves them out", muted()),
        ]));
        match &app.feedback_details {
            Some(d) => {
                for l in d.lines() {
                    lines.push(Line::from(Span::styled(
                        format!("  {}", fmt::trunc(l, iw.saturating_sub(2))),
                        muted(),
                    )));
                }
            }
            None => lines.push(Line::from(Span::styled("  reading…", muted()))),
        }
    } else {
        lines.push(Line::from(vec![
            Span::styled("· ", muted()),
            Span::styled("the message alone", bold()),
            Span::styled(" · ctrl-t adds clove's version, OS and doctor summary", muted()),
        ]));
    }
    let rect = modal_rect(area, W, lines.len());
    open_modal(f, &mut out.hits, area, rect);
    let block = modal_block(vec![Span::styled("send feedback", title())]);
    let inner = block.inner(rect);
    f.render_widget(Paragraph::new(lines).block(block), rect);
    let (input, row) = match form.field {
        Field::Message => (&form.message, row_message),
        Field::Email => (&form.email, row_email),
    };
    let before: String = input.text.chars().take(input.cursor).collect();
    let cx = width(&before).min(iw.saturating_sub(pw + 1)) as u16;
    if (row as u16) < inner.height {
        f.set_cursor_position(Position::new(inner.x + pw as u16 + cx, inner.y + row as u16));
    }
}
