# Recording leaf tours

Run `pnpm install` in `site/`. You need uv, Git, authenticated GitHub CLI
(`gh`), a working Clove storage backend, and FFmpeg with libx264 for app
tours. Tested on macOS.

Run these from `site/`.

| Command                                                                  | Result                                          |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| `pnpm demos`                                                             | Regenerate every tour                           |
| `pnpm demos diff`                                                        | Replace only the Diff assets                    |
| `pnpm demos --app-only --desktop-ref HEAD`                               | Capture the committed desktop UI before release |
| `pnpm demos --app-only`                                                  | Regenerate just the desktop tours               |
| `uv run scripts/leaf-demos/terminal.py fork rewind`                      | Replace just those terminal recordings          |
| `uv run --python 3.13 python -m unittest discover -s scripts/leaf-demos` | Check release selection and publishing offline  |
| `pnpm build && node --test scripts/hero.test.mjs`                        | Check playback against the production site      |

Open `/#setup-suggest`, `/#agent-live` or `/#forks-diff` in the dev server to skip the intro.
The site only loads the active recording. With reduced motion enabled it
shows the poster until you press Play. Switching tabs keeps the play or
pause setting. For browser tests, install the dependencies in `apps/desktop`
and run `pnpm exec playwright install chromium` there.

## Capture pipeline

- Every run resolves the latest stable Clove release on GitHub once.
  `release.py` checks the downloaded CLI's SHA-256 digest and version,
  exports the matching desktop source into a temporary directory, installs
  its locked dependencies and ensures Playwright has Chromium. A missing
  release, digest or version mismatch stops the run. The local Clove
  installation stays untouched. `public/demos/versions.json` records the
  tag and commit per clip so partial reruns remain traceable.
- For an unreleased UI, commit the desktop changes first. Pass
  `--app-only --desktop-ref HEAD` to use that revision for the browser build.
  The CLI fixture still comes from the verified release. The manifest adds
  `desktopCommit` to each affected movie. Run `scripts/surface-posters.sh`
  after changing the Map tour. For the other website screenshots, start
  `pnpm dev` in `apps/desktop` and run `node scripts/screenshots.mjs --site`
  there. With the desktop Playwright dependencies installed, run
  `pnpm build && pnpm screenshots` in `site/` to refresh the full Explore
  page on desktop and mobile.
- `terminal.py` creates an isolated home, local Git origin and disposable
  two-package project for each selected fixture. It uses Clove to create a worktree with tracked,
  untracked and ignored changes. It unmounts the demo clones before
  deleting that home. If cleanup fails, the printed temporary path remains
  available for inspection.
- The workflows fixture in `fixtures.py` supplies synthetic local Claude
  session logs, a temporary listener on a free loopback port and local
  GitHub CLI responses for two pull requests. Only file transport is
  allowed for Git once the fake origin is in place. The prune sequence
  removes a worktree from this disposable project.
- Real commands and TUI keystrokes run in a pseudo-terminal. TUI recordings
  keep the full 136×40 ANSI stream between steps. CLI recordings display
  focused excerpts of command output with simulated prompt typing. Both
  use asciicast v2 with holds timed for reading. The last terminal frame
  doubles as the poster.
- `app.mjs` starts the desktop browser build on a private loopback port.
  A temporary Vite plugin seeds its mock backend. The diff viewer receives
  the fixture's actual `clove diff --json` on stdin. Playwright drives the
  controls from the full map and captures each state at 3× resolution.
  `movie.mjs` animates the camera between states, outlines the target
  and encodes a silent MP4 with a separate WebVTT cue sheet. The timings
  illustrate the interaction and should never be used for benchmarks.
- `src/data/leaf-demos.json` lists each tour, fixture and available
  surfaces. Live view is desktop-only. Selecting it leaves your CLI or
  TUI preference intact for the next tour. Concepts like copy-on-write
  use diagrams without a player.
- Each requested terminal fixture runs in sequence even for a single leaf. Selecting IDs
  limits movie encoding and the files copied to `public/demos/`. Output is
  staged until all requested recordings and posters are present.

## Adding a feature

1. Choose a stable topic ID and one concrete change to follow. Extend
   `setup` and `loginRepo` if needed. Keep the fixture local and synthetic.
2. In `record`, call `cli(id, args, expected, columns)`. For multi-command
   tours, concatenate frames from `command`, then pass them and optional
   timed captions to `save`. The Diff example shows how to isolate a hunk.
3. Start `tour = Tour(t)` in a `with tui() as t` block. The tour starts in
   the clone list. Send keys via `t.press`, wait for results via `t.wait`, and
   call `tour.show(caption, hold=1.8)` for each step. Wrap keys in
   backticks for keycaps.
   End with `tour.save(id)`. Hold the outcome long enough to read it.
4. For workflows, use `record(id, opening, steps)` in `workflows.mjs`.
   The last frame becomes the poster. For experiments in `app.mjs`, take
   a `focus` poster and add a `record(id, async (shot) => …)`
   sequence. The first shot holds the full window for 1.5 seconds with
   the opening caption, then zooms to the target. For a new view within a
   tour, `overview: true` briefly shows the full window again.
   Call `await shot(locator, caption, options)` before clicking a
   target and again on the outcome. Anchor by role or text. Set `span` to
   the camera width in CSS pixels, `dx` and `dy` to adjust the center, and
   `hold` in seconds. Use `cut` for scene changes and `mark: false` when
   the UI already highlights the result.
5. Add the poster description and fallback hints to `src/data/leaf-demos.json` and
   use `<LeafDemo id="…"/>` as the topic scene. Run `pnpm demos <id>`.
   Inspect the available surfaces at card and dialog sizes, including the loop
   and reduced-motion poster. Add assertions for the outcome to the tests.
