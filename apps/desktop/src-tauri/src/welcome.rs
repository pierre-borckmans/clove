//! The welcome window: the website's landing page and intro, built into
//! public/welcome/ (site/scripts/app-welcome.mjs). It opens on first launch
//! with the main window held back until it closes, and again on request.

use std::path::PathBuf;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "welcome";

/// Written when the welcome window first closes.
fn seen_marker(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("welcome-seen"))
}

/// Opens on the welcome window: before it ever closed, or with CLOVE_WELCOME
/// set (to see it again while working on it).
pub fn due(app: &AppHandle) -> bool {
    std::env::var_os("CLOVE_WELCOME").is_some() || seen_marker(app).is_some_and(|m| !m.exists())
}

/// `play`: start the intro by itself, for "Watch the intro" in the app.
pub fn open(app: &AppHandle, play: bool) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window(LABEL) {
        w.show()?;
        return w.set_focus();
    }
    let page = if play {
        "welcome/meet.html"
    } else {
        "welcome/index.html"
    };
    let builder = WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App(page.into()))
        .title("Welcome to clove")
        .inner_size(1100.0, 760.0)
        .resizable(false)
        .center()
        // Transparent until the page fades itself in.
        .transparent(true);
    // A real window for its rounded corners and shadow, minus the title bar
    // and buttons: a welcome screen leaves through its own buttons or Escape.
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);
    let window = builder.build()?;
    #[cfg(target_os = "macos")]
    hide_window_buttons(&window)?;
    #[cfg(not(target_os = "macos"))]
    let _ = window;
    Ok(())
}

#[cfg(target_os = "macos")]
fn hide_window_buttons(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use objc2_app_kit::{NSWindow, NSWindowButton};
    let ns = window.ns_window()?;
    // SAFETY: the pointer is this window's live NSWindow, and the setup hook
    // and sync commands run on the main thread AppKit needs.
    let ns = unsafe { &*ns.cast::<NSWindow>() };
    for kind in [
        NSWindowButton::CloseButton,
        NSWindowButton::MiniaturizeButton,
        NSWindowButton::ZoomButton,
    ] {
        if let Some(button) = ns.standardWindowButton(kind) {
            button.setHidden(true);
        }
    }
    Ok(())
}

/// Called when the welcome window is gone, however it closed: the app opens.
pub fn closed(app: &AppHandle) {
    if let Some(m) = seen_marker(app) {
        let _ = m.parent().map(std::fs::create_dir_all);
        let _ = std::fs::write(m, "");
    }
    crate::show_main(app);
}

#[tauri::command]
pub fn open_welcome(app: AppHandle) -> Result<(), String> {
    open(&app, true).map_err(|e| e.to_string())
}

/// "Open Clove", Escape, or the intro's end or skip, in the welcome window.
#[tauri::command]
pub fn welcome_done(app: AppHandle) {
    if let Some(w) = app.get_webview_window(LABEL) {
        let _ = w.close();
    }
}
