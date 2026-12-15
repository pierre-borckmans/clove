# Get started

Create a Git worktree with dependencies installed and local files in place. Your current checkout stays open on its own branch.

## Install

Homebrew installs the command line and terminal UI on macOS and Linux.

```
brew install pierre-borckmans/tap/clove
```

<details>
<summary>Install with npm</summary>

```
npm i -g @pborck/clove
```

You can also run `npx @pborck/clove` without installing it globally. Use npm to upgrade this version.

</details>

<details>
<summary>Get the desktop app</summary>

The app uses the CLI for its background service. With Homebrew 7 or later, trust the tap before installing the cask.

```
brew trust pierre-borckmans/tap
brew install --cask pierre-borckmans/tap/clove-app
```

On Linux the cask installs an AppImage. Install FUSE 2 or set `APPIMAGE_EXTRACT_AND_RUN=1`. You can also download the Linux deb package or AppImage from [GitHub releases](https://github.com/pierre-borckmans/clove/releases/latest).

</details>

<details>
<summary>Download a binary or build from source</summary>

[Download a release](https://github.com/pierre-borckmans/clove/releases/latest) for your operating system or build the CLI with Rust.

```
cargo install --git https://github.com/pierre-borckmans/clove clove-cli
```

</details>

## Quick start

In a Git repository, run the following command and review the setup steps before confirming.

```
clove init
```

Clove detects your tools and prepares a worktree of the base branch. This first setup can take as long as a normal install. Clove calls the prepared copy the **golden image**.

### Create a worktree

```
clove new feat/login
```

Clove prints the path to the new worktree, also called a **clone**. Open it in your editor. With [shell integration](commands.md#shell-integration) enabled, your terminal switches to it automatically.

### Check your worktrees

```
clove ls
```

Look for `feat-login` in the list. Run `clove` without arguments to browse worktrees in the terminal UI. The [command guide](commands.md) covers opening, updating and removing clones.

## Optional integrations

- **Coding agents.** Run `clove agents install` to teach Claude Code, Codex, OpenCode and Pi to use Clove. [See which files change](agents.md).
- **Background service.** Run `clove service install` to remount clones at login and [refresh the golden image](freshness.md) when setup inputs change.
- **Shell integration.** Run `clove shell-init --install` for completions and automatic directory changes in zsh, bash or fish.

## Requirements

### macOS

Use an APFS volume. Clove is tested on macOS 26 with ASIF disk images. The sparse image fallback for older versions is untested.

### Linux

Install `btrfs-progs` and use a kernel with btrfs and loop devices. Clove mounts an image file, so the host disk can use another filesystem. During setup, `clove init` offers to add a mount entry to `/etc/fstab` with sudo. For WSL with Docker Desktop, [check the mount path before running init](https://github.com/pierre-borckmans/clove#linux).

Run `clove doctor` to check your machine. See [platform limits](limits.md) for path-dependent builds, disk reporting and mounts.

## Next steps

[Run agents in parallel](/workflows/#agents), [customize setup](configuration.md) or [compare worktree tools](/benchmarks/).
