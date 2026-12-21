//! Linux: the /etc/fstab `user` line that mounts a repo's volume at
//! `clone_root` as the user. Without it udisks mounts the volume under
//! /run/media/<user>, whatever `clone_root` says (see `live_in`). Adding it
//! takes root: `sudo` in a terminal, `pkexec` from the desktop app. macOS
//! needs no line, so the plan there is always None.

use crate::repo::Clove;
use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// How to get root to append the line.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Elevation {
    /// `sudo tee`: asks for the password in the terminal.
    Sudo,
    /// `pkexec /usr/bin/tee`: the desktop's polkit agent asks for it.
    Pkexec,
}

/// The line a repo needs, when /etc/fstab doesn't have one for its image.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FstabPlan {
    pub line: String,
    /// Where the line mounts the volume: `clone_root`.
    pub folder: PathBuf,
    /// Adds the line from a terminal.
    pub command: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FstabAdded {
    Added,
    /// /etc/fstab already mounts the image at `clone_root`.
    AlreadyThere,
}

/// The line wasn't added: why, and the command that adds it from a terminal.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FstabNotAdded {
    pub why: String,
    pub command: String,
}

impl std::fmt::Display for FstabNotAdded {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}. To add it from a terminal: {}", self.why, self.command)
    }
}

impl std::error::Error for FstabNotAdded {}

/// What `tee -a /etc/fstab` gets: a leading newline, so a file without a
/// trailing one doesn't get the line glued onto its last entry.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub(crate) fn payload(line: &str) -> String {
    format!("\n# clove: mounts this repo's image as you (noauto)\n{line}\n")
}

/// Appends `line` to /etc/fstab from a terminal.
pub fn terminal_command(line: &str) -> String {
    format!(
        "printf '\\n%s\\n' {} | sudo tee -a /etc/fstab",
        crate::machines::sh_quote(line)
    )
}

/// Why pkexec didn't run tee. 126: the agent's prompt was dismissed. 127:
/// "Not authorized" (a wrong password, or a text agent cancelled), else no
/// agent at all, as over ssh ("No authentication agent found", or from
/// newer pkexec "Error creating textual authentication agent").
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub(crate) fn pkexec_failure(code: Option<i32>, stderr: &str) -> String {
    match code {
        Some(126) => "the password prompt was cancelled".into(),
        Some(127) if stderr.contains("Not authorized") => {
            "authentication failed, or the password prompt was cancelled".into()
        }
        Some(127) => "no polkit authentication agent is running to ask for your password".into(),
        _ => {
            let said = stderr.trim();
            if said.is_empty() {
                format!(
                    "pkexec tee -a /etc/fstab failed ({})",
                    code.map_or("killed".into(), |c| format!("exit {c}"))
                )
            } else {
                format!("pkexec tee -a /etc/fstab failed: {said}")
            }
        }
    }
}

impl Clove {
    /// Linux: the /etc/fstab line that lets this repo's volume mount at
    /// `clone_root` without root, when /etc/fstab has none for its image.
    /// None on macOS, and when `clone_root` holds files the mount would hide.
    pub fn fstab_plan(&self) -> Option<FstabPlan> {
        #[cfg(target_os = "linux")]
        if self.shared_volume() && self.live_in_problem(&self.config.clone_root).is_none() {
            use crate::backend::btrfs;
            let image = btrfs::image_path(&self.layout());
            if btrfs::fstab_target(&image).is_none() {
                let line = btrfs::fstab_line(&image, &self.config.clone_root);
                return Some(FstabPlan {
                    command: terminal_command(&line),
                    folder: self.config.clone_root.clone(),
                    line,
                });
            }
        }
        None
    }

    /// Appends the line [`Clove::fstab_plan`] gives to /etc/fstab, getting
    /// root as `how` says. Adds nothing when /etc/fstab already has a line
    /// for the image. Fails with [`FstabNotAdded`] when the user can't or
    /// won't authenticate (pkexec without a polkit agent, a cancelled prompt).
    pub fn add_fstab_line(&self, how: Elevation) -> Result<FstabAdded> {
        #[cfg(target_os = "linux")]
        {
            use crate::backend::btrfs;
            if !self.shared_volume() {
                bail!("this repo's clones don't share a volume; no /etc/fstab line needed");
            }
            let image = btrfs::image_path(&self.layout());
            let at = &self.config.clone_root;
            match btrfs::fstab_target(&image) {
                Some(t) if t == *at => return Ok(FstabAdded::AlreadyThere),
                Some(t) => bail!(
                    "/etc/fstab already mounts {} at {}; change that line's mount point to {} by hand",
                    image.display(),
                    t.display(),
                    at.display()
                ),
                None => {}
            }
            if let Some(why) = self.live_in_problem(at) {
                bail!("{why}");
            }
            let line = btrfs::fstab_line(&image, at);
            let command = terminal_command(&line);
            btrfs::append_fstab(&line, how).map_err(|why| {
                anyhow::Error::new(FstabNotAdded {
                    why,
                    command: command.clone(),
                })
            })?;
            if btrfs::fstab_target(&image).as_ref() != Some(at) {
                bail!(FstabNotAdded {
                    why: "the line isn't in /etc/fstab after adding it".into(),
                    command,
                });
            }
            Ok(FstabAdded::Added)
        }
        #[cfg(not(target_os = "linux"))]
        {
            let _ = how;
            bail!("{}: no /etc/fstab line needed on this system", self.name)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_terminal_command_quotes_the_line() {
        let line = "/home/u/.clove/repos/app-1/pool.btrfs /home/u/code/clones btrfs loop,user 0 0";
        assert_eq!(
            terminal_command(line),
            format!("printf '\\n%s\\n' '{line}' | sudo tee -a /etc/fstab")
        );
        assert!(terminal_command("/it's x").contains(r"'/it'\''s x'"));
    }

    #[test]
    fn the_payload_starts_on_a_new_line() {
        let p = payload("img at btrfs opts 0 0");
        assert!(
            p.starts_with('\n') && p.ends_with("img at btrfs opts 0 0\n"),
            "{p:?}"
        );
    }

    #[test]
    fn pkexec_exit_codes_say_what_happened() {
        let no_tty = "Error creating textual authentication agent: Error opening current controlling terminal for the process (`/dev/tty'): No such device or address\n";
        assert!(pkexec_failure(Some(127), no_tty).contains("no polkit authentication agent"));
        assert!(pkexec_failure(Some(127), "").contains("no polkit authentication agent"));
        let refused =
            "Error executing command as another user: Not authorized\n\nThis incident has been reported.\n";
        assert_eq!(
            pkexec_failure(Some(127), refused),
            "authentication failed, or the password prompt was cancelled"
        );
        assert_eq!(pkexec_failure(Some(126), ""), "the password prompt was cancelled");
        assert_eq!(
            pkexec_failure(Some(1), "tee: /etc/fstab: Read-only file system\n"),
            "pkexec tee -a /etc/fstab failed: tee: /etc/fstab: Read-only file system"
        );
        assert_eq!(
            pkexec_failure(None, ""),
            "pkexec tee -a /etc/fstab failed (killed)"
        );
    }

    #[test]
    fn not_added_carries_the_command() {
        let e = anyhow::Error::new(FstabNotAdded {
            why: "no agent".into(),
            command: "printf x | sudo tee -a /etc/fstab".into(),
        });
        assert_eq!(
            e.to_string(),
            "no agent. To add it from a terminal: printf x | sudo tee -a /etc/fstab"
        );
        assert!(e.downcast_ref::<FstabNotAdded>().is_some());
    }
}
