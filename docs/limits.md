# Limits

[← README](../README.md)

Everywhere:

- **Mounts don't survive a reboot.** Run `clove mount --all-repos`, or install the service.
- **Absolute paths don't move.** Python virtualenvs and cargo's `target/` fingerprints record the path they were built at, so they rebuild in a clone. Bazel keeps one output base per path.
- **Changes to a repo's clones take turns** on one lock (see [locks](internals.md#locks)). Each holds it for a second or so, except `gc --apply` while it runs a broken clone's teardown, and rewind while it unmounts and mounts the clone. A command that waits says who holds it.
- **Daemons started by warm steps** (a Bazel server, git's fsmonitor) are stopped when the golden image unmounts, and clove says which.

On macOS:

- **Each clone is its own mounted volume**, so a machine with many clones has many mounts.

On Linux:

- **Clones share one volume per repo.** `clove unmount` without names unmounts it if nothing uses it; a single clone can't be unmounted. `clone_root` must be a folder of its own per repo (the default).
- **Clones live where the volume first mounted.** Without the `/etc/fstab` line, udisks mounts it under `/run/media/$USER/clove-<repo>-<id>` whatever `clone_root` says, and changing `clone_root` later moves nothing. `clove status`, `clove doctor`, `clove config` and the settings in the TUI and the app say where clones are when `clone_root` names another folder. To move them: `clove deinit --all` (it deletes the clones), then `clove init` in a terminal, accepting the `/etc/fstab` line.
- **`clone_root` can't hold files.** The volume mounts over the folder and would hide them, so clove refuses a `clone_root` that isn't empty or holds the main checkout. For clones next to a checkout in `~/code/app/main`, use an empty folder such as `~/code/app/clones`.
- **Freed space comes back a few seconds late**, once btrfs cleans up a removed clone.
- **`clove du` needs btrfs quotas to split the disk** between the golden image and clones (simple quotas from kernel 6.7). Without them it gives the exact total only. See [disk usage](disk-usage.md#linux).
- **Checkpoints, rewind and fork have one test on btrfs:** the CLI scenario in CI. See [checkpoints](design/checkpoints.md#known-limits).
- **The app's tray icon needs AppIndicator support.** KDE, Ubuntu's GNOME and most other desktops have it; stock GNOME needs the AppIndicator extension. Without it the app still works: closing the window hides it, and launching the app again brings it back.
- **Where WebKitGTK paints on the CPU, the app reduces its effects.** With NVIDIA's proprietary driver, `WEBKIT_DISABLE_DMABUF_RENDERER=1` or a software GL like llvmpipe, blurs and soft shadows cost CPU every frame, so the app swaps them for solid surfaces. It asks WebKit (webkit://gpu) at launch, and times a few frames when WebKit can't say. Settings → Effects overrides it: Auto, Full or Reduced. Page transitions run only when WebKit reports its DMA-BUF renderer in use: without it, WebKitGTK 2.50 and 2.52 crash on them.
- **The app can't add the `/etc/fstab` line** that `clove init` offers at a terminal; it needs sudo. `clove doctor` and the app's Doctor page show the command.
