//! Feedback to the maintainer, sent from this computer whatever machine the
//! window shows. clove-core does the work, as for `clove feedback`.

use crate::commands::{CmdResult, block};
use clove_core::feedback::{self, Feedback};
use serde::Serialize;

/// What the form starts with: the email given last time, and the exact
/// details text that goes with the message unless the user turns it off.
#[derive(Serialize)]
pub struct FeedbackDefaults {
    pub email: Option<String>,
    pub details: String,
}

#[tauri::command]
pub async fn feedback_defaults() -> CmdResult<FeedbackDefaults> {
    block(|| {
        Ok(FeedbackDefaults {
            email: feedback::remembered_email(),
            details: feedback::details("app"),
        })
    })
    .await
}

/// Posts it; the id the service gave it.
#[tauri::command]
pub async fn send_feedback(feedback: Feedback) -> CmdResult<u64> {
    block(move || feedback::send(&feedback)).await
}
