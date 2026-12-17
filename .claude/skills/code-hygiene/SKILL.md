---
name: code-hygiene
description: Routine hygiene pass over an area of clove, keeping it readable without changing behavior. Use when asked for a code hygiene, cleanup or readability pass, or to review architecture, interfaces, components or hooks.
---

# Code hygiene

Routine upkeep over one area (a crate, or a folder of `apps/desktop/src`): catch what drifted since the last pass, so the code stays easy to find your way in, read and extend, and does exactly what it did before. It is maintenance, not a rewrite: an area in good shape yields a short report and few or no changes. AGENTS.md's rules hold throughout; this adds how to look and what to change.

## 1. Survey

List the area's files with their line counts. Read the biggest and the most imported first (`rg -l "from \"@/lib/x\"|use crate::x"` counts importers): they are where readers spend their time. Skim the rest.

Done when you can say, for each file you read, what it owns in one sentence. A file you can't say that about is the first finding.

## 2. Find

Look for these, in order of value:

1. **Shallow seams.** A module or component whose interface is as complex as its body, or one concept spread across files that must change together. Deepen it: one entry point, the details behind it.
2. **Tangled state.** A React component mixing data loading, state machines and markup: pull the logic into a hook (`useX`) or a pure function in `lib/` that a test can reach. A Rust function doing I/O and decisions together: split the decision into a pure function.
3. **Copies.** The same logic, or the same 5+ lines of JSX or Rust, in two places: one helper, named for what it does.
4. **Oversized units.** A component over ~300 lines or a function over ~80 that has separable parts: split along the parts, each named.
5. **Names.** A name that says how instead of what, or that disagrees with the domain words the rest of the code uses (clone, golden image, repo group, checkpoint…).
6. **Comments.** Delete those that narrate what the next line does, restate a name, or record history ("used to", "now", "new"). Keep the why the code can't show: an invariant, a platform quirk, a reason for an odd choice. Rewrite a vague one rather than keep it.
7. **Dead code.** Unused exports, functions, props, branches, files. Confirm with a search before deleting.

## 3. Change

Apply only clear wins: a reviewer sees each change's point in a minute and agrees it reads better. Leave anything that is a matter of taste (another way to split a component, a name you merely prefer, reordering, reformatting); note it in the report if it seems worth discussing.

Hold these fixed:
- Behavior, including what the CLI prints, `--json` shapes, API commands and their arguments, files on disk, and what the app shows.
- `pub` items other crates use, unless you update every caller in the same change.
- Files outside your area.

Done when every kept finding is applied and the area's checks pass:
- Rust: `cargo fmt --all --check`, `cargo clippy -p <crate> --all-targets -- -D warnings`, `cargo test -p <crate>`.
- Desktop: in `apps/desktop`, `npx biome check --write <files>`, `npx tsc --noEmit -p .`, `pnpm test`. Browser checks (`scripts/check-*.mjs`) need the dev server; run them if it is up.

## 4. Report

Per change: the file, what changed, and why it reads better. Then the findings you left, and why. Deleted comments and dead code as counts.
