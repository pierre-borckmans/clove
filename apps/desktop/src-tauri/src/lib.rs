pub mod app_icon;
pub mod commands;
pub mod feedback;
pub mod remote;
pub mod render;
pub mod titlebar;
pub mod upgrade;
pub mod welcome;

use std::sync::Mutex;
use std::time::{Duration, Instant};
#[cfg(target_os = "macos")]
use tauri::RunEvent;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WindowEvent};
use tauri_plugin_positioner::{Position, WindowExt};

/// When the popover last hid itself on blur. A tray click that arrives right
/// after is the same click that blurred it, so it should not reopen it.
struct PopoverState(Mutex<Option<Instant>>);

fn toggle_popover(app: &AppHandle) {
    let Some(w) = app.get_webview_window("popover") else {
        return;
    };
    if w.is_visible().unwrap_or(false) {
        let _ = w.hide();
        return;
    }
    let recently_hidden = app
        .state::<PopoverState>()
        .0
        .lock()
        .ok()
        .and_then(|t| *t)
        .is_some_and(|t| t.elapsed() < Duration::from_millis(250));
    if recently_hidden {
        return;
    }
    // Linux trays report no clicks or position (appindicator): the popover
    // opens from the tray menu instead, in the middle of the screen.
    if cfg!(target_os = "linux") {
        let _ = w.center();
    } else {
        let _ = w.move_window(Position::TrayBottomCenter);
    }
    let _ = w.show();
    let _ = w.set_focus();
    let _ = w.emit("popover-shown", ());
}

pub(crate) fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Brings the main window forward, optionally at a route (`/repo/<id>`) or
/// with an action (`new-clone`), and hides the popover.
#[tauri::command]
fn open_main(app: AppHandle, route: Option<String>, action: Option<String>) {
    if let Some(p) = app.get_webview_window("popover") {
        let _ = p.hide();
    }
    show_main(&app);
    if let Some(main) = app.get_webview_window("main") {
        if let Some(route) = route {
            let _ = main.emit("navigate", route);
        }
        if let Some(action) = action {
            let _ = main.emit("action", action);
        }
    }
}

/// "Check for Updates…" from a menu: the main window comes forward and runs
/// a forced check, then shows the update or says clove is up to date.
fn check_updates(app: &AppHandle) {
    show_main(app);
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.emit("check-updates", ());
    }
}

/// macOS's standard menu bar, with "Check for Updates…" under About.
#[cfg(target_os = "macos")]
fn app_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::default(app)?;
    if let Some(first) = menu.items()?.first()
        && let Some(sub) = first.as_submenu()
    {
        let item = MenuItem::with_id(app, "app-check-updates", "Check for Updates…", true, None::<&str>)?;
        sub.insert(&item, 1)?;
    }
    if let Some(help) = menu.get(tauri::menu::HELP_SUBMENU_ID)
        && let Some(sub) = help.as_submenu()
    {
        sub.append(&MenuItem::with_id(
            app,
            "app-feedback",
            "Send Feedback…",
            true,
            None::<&str>,
        )?)?;
    }
    Ok(menu)
}

#[tauri::command]
fn hide_popover(app: AppHandle) {
    if let Some(p) = app.get_webview_window("popover") {
        let _ = p.hide();
    }
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0);
}

/// Opened from Finder or a Linux app launcher, the app gets the session's bare
/// PATH, so steps can't find pnpm, direnv or nix, and the service would be
/// installed with that PATH. Take PATH from the login shell instead, as a
/// terminal would. Started from a terminal, it already has it.
fn adopt_login_path() {
    if std::env::var_os("TERM").is_some() {
        return;
    }
    let fallback = if cfg!(target_os = "macos") {
        "/bin/zsh"
    } else {
        "/bin/sh"
    };
    let shell = std::env::var("SHELL").unwrap_or_else(|_| fallback.into());
    const MARK: &str = "__clove_path__";
    let Ok(mut child) = clove_core::util::command(&shell)
        .args(["-l", "-i", "-c", &format!("printf '\\n{MARK}%s' \"$PATH\"")])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
    else {
        return;
    };
    // An rc file that waits on input must not hold the app up.
    let start = Instant::now();
    while child.try_wait().ok().flatten().is_none() {
        if start.elapsed() > Duration::from_secs(5) {
            let _ = child.kill();
            let _ = child.wait();
            return;
        }
        std::thread::sleep(Duration::from_millis(20));
    }
    let Ok(out) = child.wait_with_output() else { return };
    let text = String::from_utf8_lossy(&out.stdout);
    if let Some(path) = text.rsplit_once(MARK).map(|(_, p)| p.trim())
        && path.contains("/usr/bin")
    {
        // SAFETY: called first thing in `run`, before any other thread exists.
        unsafe { std::env::set_var("PATH", path) };
    }
}

pub fn run() {
    adopt_login_path();
    // Last known clone statuses at once; git is asked in the background.
    clove_core::memo::serve_saved(true);
    let builder = tauri::Builder::default();
    // macOS keeps one instance itself; on Linux, launching the app again
    // brings the running one forward (its window may be hidden in the tray).
    #[cfg(target_os = "linux")]
    let builder = builder
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show_main(app)))
        .plugin(tauri_plugin_clipboard_manager::init());
    #[cfg(target_os = "macos")]
    let builder = builder
        .menu(app_menu)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "app-check-updates" => check_updates(app),
            "app-feedback" => {
                show_main(app);
                if let Some(main) = app.get_webview_window("main") {
                    let _ = main.emit("action", "feedback");
                }
            }
            _ => {}
        });
    let app = builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_positioner::init())
        .manage(PopoverState(Mutex::new(None)))
        .manage(commands::Active::default())
        .manage(commands::OutputBatch::default())
        .manage(remote::Connections::default())
        .manage(render::Render::default())
        .invoke_handler(tauri::generate_handler![
            commands::call,
            commands::machines,
            commands::machine_save,
            commands::machine_remove,
            commands::machine_connect,
            commands::machine_install,
            commands::set_active_machine,
            commands::installed_apps,
            commands::app_icon,
            commands::open_in,
            commands::open_url,
            commands::copy_text,
            commands::resolve_in_terminal,
            commands::edit_config,
            commands::resume_session,
            upgrade::upgrade_status,
            upgrade::check_upgrade,
            upgrade::clear_upgrade_error,
            upgrade::upgrade_cli,
            upgrade::start_upgrade,
            upgrade::restart_app,
            upgrade::open_release,
            render::render_info,
            feedback::feedback_defaults,
            feedback::send_feedback,
            open_main,
            welcome::open_welcome,
            welcome::welcome_done,
            hide_popover,
            quit,
        ])
        .setup(|app| {
            #[cfg(target_os = "linux")]
            render::start_probe(app.handle());
            #[cfg(target_os = "linux")]
            titlebar::use_host_layout();
            clove_api::watch_repos(std::sync::Arc::new(commands::WindowSink {
                app: app.handle().clone(),
                machine: None,
            }));
            let open = MenuItem::with_id(app, "open", "Open clove", true, None::<&str>)?;
            let quick = MenuItem::with_id(app, "quick", "Quick open…", true, None::<&str>)?;
            let updates = MenuItem::with_id(app, "check-updates", "Check for Updates…", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit clove", true, Some("CmdOrCtrl+Q"))?;
            let sep = PredefinedMenuItem::separator(app)?;
            // A click on a Linux tray icon always opens its menu, so the
            // popover gets a menu item there.
            let menu = if cfg!(target_os = "linux") {
                Menu::with_items(app, &[&open, &quick, &updates, &sep, &quit])?
            } else {
                Menu::with_items(app, &[&open, &updates, &sep, &quit])?
            };
            // The macOS icon is a template the menu bar tints; Linux panels
            // draw icons as is, so they get the colored one.
            let icon = if cfg!(target_os = "macos") {
                Image::from_bytes(include_bytes!("../icons/tray.png"))?
            } else {
                Image::from_bytes(include_bytes!("../icons/64x64.png"))?
            };
            TrayIconBuilder::with_id("clove")
                .icon(icon)
                .icon_as_template(true)
                .tooltip("clove")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id().as_ref() {
                    "open" => show_main(app),
                    "quick" => toggle_popover(app),
                    "check-updates" => check_updates(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_popover(tray.app_handle());
                    }
                })
                .build(app)?;
            // The main window starts hidden (tauri.conf.json) so a first
            // launch can open on the welcome window alone.
            if welcome::due(app.handle()) {
                welcome::open(app.handle(), false)?;
            } else {
                show_main(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::Focused(false) if window.label() == "popover" => {
                if window.is_visible().unwrap_or(false) {
                    let _ = window.hide();
                    if let Ok(mut t) = window.app_handle().state::<PopoverState>().0.lock() {
                        *t = Some(Instant::now());
                    }
                }
            }
            // The app lives in the menu bar (the tray on Linux); closing the
            // window only hides it.
            WindowEvent::CloseRequested { api, .. } if window.label() == "main" => {
                api.prevent_close();
                let _ = window.hide();
            }
            WindowEvent::CloseRequested { .. } if window.label() == "welcome" => welcome::closing(window),
            WindowEvent::Destroyed if window.label() == "welcome" => welcome::closed(window.app_handle()),
            _ => {}
        })
        .build(tauri::generate_context!())
        .expect("build tauri app");

    app.run(|_app, _event| {
        #[cfg(target_os = "macos")]
        if let RunEvent::Reopen { .. } = _event {
            // A Dock click during the first launch's welcome goes back to it.
            match _app.get_webview_window("welcome") {
                Some(w) => drop(w.set_focus()),
                None => show_main(_app),
            }
        }
    });
}
