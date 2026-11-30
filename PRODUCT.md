# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers who run several coding agents in parallel (Claude Code, Codex, OpenCode, Pi) on a large repository. Each agent needs its own worktree, and on a big repo every `git worktree add` means minutes of installs, gigabytes of `node_modules`, and local files to copy by hand. Railway's monorepo (about 36k tracked files, many nested JavaScript, Python and Go projects) is the reference case clove was built for.

These users live in the terminal and in their agents. They judge a tool by how fast it is, whether it gets out of the way, and whether its numbers hold up.

## Product Purpose

clove makes a git worktree that is ready to work in about a second: dependencies installed, codegen and builds done, dev shell warmed, ignored local files like `.env` in place. Success is an agent or a person starting work in a fresh worktree without running any setup by hand, and cleaning up afterwards without losing anything.

## Positioning

clove keeps one golden image per repository (an APFS disk image on macOS, a btrfs subvolume on Linux) with the repo's setup already run. Each new worktree is a copy-on-write clone of that image, so it costs the same whatever the file count, and it is a regular git worktree that tools and agents don't need to know about. The golden image stays fresh by rerunning only the setup steps whose inputs changed. Other tools copy or reflink files one by one, run setup per worktree, or skip ignored files; clove's claim is the combination of a constant-time clone, a full ready state, and automatic freshness.

clove builds on existing ideas and says so: the README's prior-art section credits the tools it learned from.

## Operating Context

- Used from the CLI (`clove new`, `clove ls`, `clove rm`, `clove close`, `clove suggest`, ...), a full-screen terminal UI, and a desktop app (Tauri, macOS and Linux) with a menu-bar popover. Every feature lands in all three surfaces.
- Agents use clove through hooks and skills installed by `clove agents install`, and through `--json` output on every command.
- A background service remounts clones at login, keeps golden images fresh after fetches, and prunes clones whose PRs merged.
- The website, clove.fast, holds the landing page, the docs (built from `docs/*.md` and the README) and a benchmarks page fed by committed result data.
- People evaluate clove by reading the README, watching the recordings, and checking the benchmarks against `git worktree add` and other worktree tools.

## Capabilities and Constraints

- Platforms: macOS (APFS) and Linux (btrfs in a loop-mounted image; the kernel needs btrfs and loop devices). No Windows.
- Setup is detected from the repo (mise, direnv, nix, pnpm, bun, yarn, npm, deno, uv, Poetry, PDM, Bundler, Composer, Go, Gradle, Maven, .NET, Dart and Flutter, Mix, SwiftPM, CocoaPods, Zig, cargo), at any depth, and configurable in `.clove.toml` (team) or a personal config.
- Clones go to a trash for 7 days on removal, including uncommitted changes. Checkpoints, rewind and fork exist per clone.
- Known limits, stated openly: Rust builds on macOS rebuild some crates in a clone because build outputs point into the golden image; `clove init` costs more than one plain worktree.
- Terms: golden image, clone, spare (a clone mounted ahead of time), generation, steps (warm and setup), trash.

## Brand Commitments

- Voice: plain, short sentences; real numbers over adjectives; limits stated openly; no hype, no em dashes, no "not X but Y" framing. This is binding for all copy.
- The name "clove" and the domain clove.fast are current. The mark (a c holding a clove), the Bottle palette and the app icon exist but were not declared binding; the app icon is being reworked.

## Evidence on Hand

- Benchmarks on 12 public repos against `git worktree add` and four other worktree tools, Linux and macOS: `docs/benchmarks.md`, `site/src/data/bench-suite.json`, raw results in `scripts/bench/results/`. macOS results for 4 repos are still to come.
- Per-release performance history from v0.1.0: `site/src/data/bench-history.json`.
- Terminal recordings of real commands: `site/public/casts/` (GIF and asciinema).
- Screenshots of the desktop app and TUI: `site/public/shots/`; the intro video: `site/public/video/`.
- One public recommendation from a Railway colleague on Hacker News. There are no customer logos, case studies, testimonials or adoption figures beyond that, and future work must not invent them.

## Product Principles

1. Ready means ready: a new worktree should need no setup by hand, and when it does, clove should learn it.
2. Honest numbers: every speed or disk claim traces back to a benchmark someone can rerun, including the cases where clove loses.
3. Invisible to tools: a clone is a regular git worktree; nothing downstream should have to change.
4. Nothing lost: removal is recoverable, and destructive actions say exactly what they do.
5. Same product everywhere: CLI, TUI and app offer the same features.
