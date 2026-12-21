# Limits

[← README](../README.md)

Everywhere:

- **Mounts don't survive a reboot.** Run `clove mount --all-repos`, or install the service.
- **Absolute paths don't move.** Python virtualenvs and cargo's `target/` fingerprints record the path they were built at, so they rebuild in a clone. Bazel keeps one output base per path.
- **Changes to a repo's clones take turns** on one lock (see [locks](internals.md#locks)). Each holds it for a second or so, except `gc --apply` while it runs a broken clone's teardown, and rewind while it unmounts and mounts the clone. A command that waits says who holds it.
- **Daemons started by warm steps** (a Bazel server, git's fsmonitor) are stopped when the golden image unmounts, and clove says which.

On macOS:

- **Each clone is its own mounted volume**, so a machine with many clones has many mounts. With a few hundred attached, macOS's disk image service slows down and `diskutil image attach` was seen to never return. clove gives every `diskutil` and `hdiutil` call a deadline (90s to attach, 60s to unmount, 120s to create an image, 30s to list them), stops the tool past it, and fails with the image and command named; a hung attach isn't retried. `clove doctor` and `clove status` warn from 150 attached images.
- **`mount.idle_after` keeps the count down.** Set to `12h`, say, the service unmounts a clone nothing runs in once neither git nor a write to its files happened for that long, and the login mount leaves it unmounted. `clove path`, `clove cd`, `clove run`, the terminal UI and opening it from the app mount it again. A shell already `cd`'d into an unmounted clone sees an empty folder: `cd` into it again (or `clove cd <clone>`) once it is mounted. An editor that has the folder open with nothing running inside it can't be seen, so it may find the folder empty too. `clove log` lists each unmount.

On Linux:

- **Clones share one volume per repo.** `clove unmount` without names unmounts it if nothing uses it; a single clone can't be unmounted. `clone_root` must be a folder of its own per repo (the default).
- **Clones live where the volume first mounted.** Without the `/etc/fstab` line, udisks mounts it under `/run/media/$USER/clove-<repo>-<id>` whatever `clone_root` says, and changing `clone_root` later moves nothing. `clove status`, `clove doctor`, `clove config` and the settings in the TUI and the app say where clones are when `clone_root` names another folder. Moving them deletes every clone and the golden image, adds the `/etc/fstab` line, and builds the image again at `clone_root`: `clove init` in a terminal offers it, as do `m` in the TUI's settings and "Move clones…" under "live in" in the app's Settings. All three refuse while a clone has uncommitted or unpushed work, or something uses it, and ask before deleting. By hand: `clove deinit --all`, then `clove init`. If `/etc/fstab` already mounts the image somewhere else, change that line by hand first.
- **`clone_root` can't hold files.** The volume mounts over the folder and would hide them, so clove refuses a `clone_root` that isn't empty or holds the main checkout. For clones next to a checkout in `~/code/app/main`, use an empty folder such as `~/code/app/clones`.
- **Freed space comes back a few seconds late**, once btrfs cleans up a removed clone.
- **`clove du` needs btrfs quotas to split the disk** between the golden image and clones (simple quotas from kernel 6.7). Without them it gives the exact total only. See [disk usage](disk-usage.md#linux).
- **Checkpoints, rewind and fork have one test on btrfs:** the CLI scenario in CI. See [checkpoints](design/checkpoints.md#known-limits).
- **The app's tray icon needs AppIndicator support.** KDE, Ubuntu's GNOME and most other desktops have it; stock GNOME needs the AppIndicator extension. Without it the app still works: closing the window hides it, and launching the app again brings it back.
- **Where WebKitGTK paints on the CPU, the app reduces its effects.** With NVIDIA's proprietary driver, `WEBKIT_DISABLE_DMABUF_RENDERER=1` or a software GL like llvmpipe, blurs and soft shadows cost CPU every frame, so the app swaps them for solid surfaces. It asks WebKit (webkit://gpu) at launch, and times a few frames when WebKit can't say. Settings → Effects overrides it: Auto, Full or Reduced. Page transitions run only when WebKit reports its DMA-BUF renderer in use: without it, WebKitGTK 2.50 and 2.52 crash on them.
- **The app adds the `/etc/fstab` line through pkexec,** so it needs a polkit agent to ask for your password. GNOME and KDE have one. The prompt names `/usr/bin/tee -a /etc/fstab`, the command that appends the line, not clove. With no agent (over ssh, say) or a cancelled prompt, the app shows the command to run in a terminal; without the line, clones go under `/run/media`. `clove init` doesn't use pkexec: in a terminal sudo asks, and elsewhere it prints the command, so a script never pops up a password prompt.
