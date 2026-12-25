//! Title bar buttons in the Linux AppImage.
//!
//! The AppImage brings its own GSettings schemas, whose default button layout
//! is GNOME's `appmenu:close`. Distros that add minimize and maximize (Ubuntu
//! among them) do it with an override in the host's schemas, which the bundled
//! GTK never reads, so clove showed only a close button (#207). The host's own
//! `gsettings` knows the real layout; GTK gets it from there.

/// GNOME's `button-layout` as GTK's `gtk-decoration-layout`: gsettings prints
/// it quoted, and GNOME's `appmenu` is GTK's `menu`.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn decoration_layout(gsettings: &str) -> Option<String> {
    let v = gsettings.trim().trim_matches('\'');
    if v.is_empty() || !v.contains(':') {
        return None;
    }
    Some(v.replace("appmenu", "menu"))
}

/// Applies the host's button layout when running from the AppImage. Call it on
/// the main thread once GTK is up; open windows update in place.
#[cfg(target_os = "linux")]
pub fn use_host_layout() {
    use gtk::prelude::GtkSettingsExt;
    if std::env::var_os("APPIMAGE").is_none() {
        return;
    }
    // util::command drops the AppImage's variables, so this is the host's
    // gsettings with the host's schemas and overrides.
    let Ok(out) = clove_core::util::command("gsettings")
        .args(["get", "org.gnome.desktop.wm.preferences", "button-layout"])
        .output()
    else {
        return;
    };
    if !out.status.success() {
        return;
    }
    let Some(layout) = decoration_layout(&String::from_utf8_lossy(&out.stdout)) else {
        return;
    };
    if let Some(s) = gtk::Settings::default() {
        s.set_gtk_decoration_layout(Some(&layout));
    }
}

#[cfg(test)]
mod tests {
    use super::decoration_layout;

    #[test]
    fn reads_gsettings_output() {
        assert_eq!(
            decoration_layout("'appmenu:minimize,maximize,close'\n").as_deref(),
            Some("menu:minimize,maximize,close")
        );
        assert_eq!(
            decoration_layout("'close,minimize:'").as_deref(),
            Some("close,minimize:")
        );
        assert_eq!(decoration_layout("''"), None);
        assert_eq!(decoration_layout("No such schema"), None);
    }
}
