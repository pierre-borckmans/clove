---
name: clove.fast
description: The clove website drawn as a git history, a heavy ink trunk on cool paper with one coloured lane per agent.
colors:
  paper: "#f6f7f4"
  sheet: "#fcfcfa"
  ink: "#15181b"
  ink-2: "#393f44"
  muted: "#5b6267"
  dim: "#6b7176"
  rule: "#d9ddd6"
  rule-2: "#b9beb6"
  lane-red: "#d6453d"
  lane-red-text: "#b9362f"
  lane-blue: "#2b6cb0"
  lane-amber: "#c99a1f"
  lane-amber-text: "#7d600a"
  lane-violet: "#8a4fb3"
  ok: "#2f7d52"
  link: "#2b6cb0"
  frame: "#15181b"
  on-frame: "#f6f7f4"
  on-frame-dim: "#c9cec6"
  tool-git: "#80868a"
  tool-worktrunk: "#2f7f86"
  tool-gtr: "#8a6748"
  tool-wtp: "#74802f"
  tool-rift: "#5a6a92"
typography:
  display:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(3rem, 4.6vw, 4.3rem)"
    fontWeight: 700
    lineHeight: 1.03
    letterSpacing: "-0.03em"
  statement:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "4.4rem"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.9rem"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.3rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body-lead:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.2rem"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Schibsted Grotesk, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.05rem"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "0.85rem"
    fontWeight: 400
    lineHeight: 1.6
    fontFeature: "tnum"
  label-sm:
    fontFamily: "JetBrains Mono, ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "0.78rem"
    fontWeight: 600
    lineHeight: 1.5
    fontFeature: "tnum"
rounded:
  hair: "2px"
  ref: "3px"
  sheet: "4px"
  dot: "50%"
spacing:
  trunk-x-sm: "22px"
  trunk-x-lg: "56px"
  trunk-w-sm: "5px"
  trunk-w-lg: "8px"
  gutter-sm: "46px"
  gutter-lg: "9.5rem"
  page-pad-sm: "16px"
  page-pad: "2rem"
  section-y-sm: "4rem"
  section-y: "6rem"
  container: "84rem"
components:
  ref:
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.ref}"
    padding: "0.05em 0.45em"
  ref-fill:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.ref}"
    padding: "0.05em 0.45em"
  panel:
    backgroundColor: "{colors.sheet}"
    rounded: "{rounded.sheet}"
  term-bar:
    backgroundColor: "{colors.frame}"
    textColor: "{colors.on-frame}"
    typography: "{typography.label}"
    padding: "0.35rem 0.9rem"
    height: "2.25rem"
  term-body:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sheet}"
    padding: "0.55rem 0.9rem 0.7rem"
  copy-command:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sheet}"
    height: "48px"
  copy-command-button:
    backgroundColor: "{colors.frame}"
    textColor: "{colors.on-frame}"
    width: "4.6rem"
  os-switch-on:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    height: "40px"
  os-switch-off:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    height: "40px"
  nav-link:
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    height: "44px"
  nav-link-hover:
    textColor: "{colors.ink}"
---

# Design System: clove.fast

## Overview

**Creative North Star: "The Commit Graph"**

Every page is a git history. A heavy ink trunk runs down the page and each section is a commit on it: a ring-shaped dot lands on the trunk at the heading's first line, and the last section is HEAD, a filled dot where the trunk stops. Agents are lanes forking off that trunk, one colour each, and the colour is structure (rails, dots, marks) before it is ever text. On the landing page the trunk runs down the left through the problem, turns, crosses the page through a node holding the clove mark, and runs down the right through what clove does. The benchmarks and docs pages keep a single trunk on the left.

The ground is a cool paper with flat sheets laid on it; there is no gloss, no gradient, no glow. Terminals are real output, set in a frame whose title bar is dark ink in both themes. Grotesk headlines are big and tight; everything that is a ref, a number, a path or a command is set in mono with tabular figures. Density is moderate on the landing page and higher on /benchmarks/, where dot plots and spread bars carry the numbers.

Dark mode is the same graph on graphite, with every lane muted and no glow anywhere. The ink tokens flip to a warm off-white, so the trunk becomes a light line on a dark ground.

**Key Characteristics:**
- One ink trunk per page, sections as commit dots on it, HEAD as the filled last dot.
- Four agent lane colours (red, blue, amber, violet) used as structure; text in a lane colour uses its accessible `-text` shade.
- Boxed mono refs (HEAD → main, a branch, gen 15, macOS) are the label system.
- Flat sheets with ink borders; stroke weight, not shadow, says how important a box is.
- Terminal title bars stay dark ink in light and dark mode.
- No commit hashes in the site's own graph: commits are dots. Hashes appear only where git itself prints them (terminal output, the golden image's base ref).

## Colors

Cool paper and near-black ink carry the page; four saturated lane colours mark agents; a separate, quieter five-colour scheme marks rival tools on /benchmarks/.

### Primary
- **Trunk Ink** (#15181b; dark #e6e8e3): the trunk, commit dot rings, headings, the filled ref, the active OS switch, heavy sheet borders. It is the brand colour: clove itself is drawn in ink on every chart.

### Secondary (the agent lanes)
- **Claude Red** (#d6453d; dark #d06a62): the claude lane's rail and tip; also the cost bars and failure marks in the problem half of the landing page. As text it uses **Red Text** (#b9362f; dark #e48f88).
- **Codex Blue** (#2b6cb0; dark #6c98c9): the codex lane, the merged-lane ring, focus outlines, syntax keys.
- **Cursor Amber** (#c99a1f; dark #c8a24a): the cursor lane. As text it uses **Amber Text** (#7d600a; dark #d8b765), which also marks a rerun step and syntax strings.
- **Pi Violet** (#8a4fb3; dark #a585c4): the pi lane and syntax flags.

### Tertiary (rival tools, /benchmarks/ only)
- **Worktree Grey** (#80868a; dark #8d948f): plain `git worktree add`.
- **Worktrunk Teal** (#2f7f86; dark #5fb0b5), **gtr Umber** (#8a6748; dark #b8916f), **wtp Olive** (#74802f; dark #a3ae5a), **rift Slate** (#5a6a92; dark #8d9ccc): the other tools. Each also has its own mark shape (square, triangle, diamond, down-triangle, cross) so colour is never the only key.

### Neutral
- **Cool Paper** (#f6f7f4; dark graphite #17191c): the page ground and the knockout behind dots that sit on lines.
- **Sheet** (#fcfcfa; dark #1f2226): panels, terminal bodies, code blocks, the tooltip.
- **Ink 2** (#393f44; dark #c2c7c1): body copy and secondary text.
- **Muted** (#5b6267; dark #9ca29d) and **Dim** (#6b7176; dark #8d948f): captions, prompt characters, the free spare lane, table metadata.
- **Rule** (#d9ddd6; dark #2e3338) and **Rule 2** (#b9beb6; dark #4a5056): hairlines, table rows, light panel borders, the dashed free lane.
- **Frame** (#15181b; dark #0d0f11) with **On Frame** (#f6f7f4; dark #e6e8e3) and **On Frame Dim** (#c9cec6; dark #9ca29d): terminal title bars, the copy button, docs code headers.
- **OK Green** (#2f7d52; dark #5cbf88): ✓ results, "working", negative deltas against `git worktree add`.
- **Link** (#2b6cb0; dark #8ab3e0): inline links, underlined at 40% opacity until hover.
- **Track** (rgba(21,24,27,0.07); dark rgba(232,234,230,0.1)): empty bar tracks and the noise band on dot plots.

### Named Rules
**The Lanes Are Structure Rule.** A lane colour draws rails, tips, dots and marks. When a lane colour must be text, it uses its `-text` shade (red and amber) so it holds 4.5:1 on paper and sheet; blue and violet already do.

**The Trunk Is Ink Rule.** clove is always ink: the trunk, the clove dots on every benchmark chart, the filled refs. No lane colour and no tool colour ever stands in for clove.

**The Two Palettes Rule.** Rival tools on /benchmarks/ take only the tool palette (grey, teal, umber, olive, slate), never a lane colour and never the failure red. Agents take only the lane palette.

**The Graphite Rule.** Dark mode is graphite (#17191c), not near-black, with every lane desaturated and lightened. No glow, no bloom, no neon edge in either theme.

## Typography

**Display Font:** Schibsted Grotesk (with ui-sans-serif, system-ui)
**Body Font:** Schibsted Grotesk
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SF Mono, Menlo)

**Character:** A dense, newsy grotesk set bold and tightly tracked for statements, against a mono that carries every ref, path, number and command. Both load from Google Fonts as variable weights (Grotesk 400–800, Mono 400–700).

### Hierarchy
- **Display** (700, clamp(3rem, 4.6vw, 4.3rem) from 1024px, 2.2rem below, line-height 1.03, -0.03em): every page title, held to 15ch: the hero headline, /benchmarks/ and docs. One h1 per page, all on this one clamp.
- **Statement** (700, 4.4rem, 2.5rem phone, 1.02, -0.025em): section headings meant to land like a claim, held to 18ch, and the two part heads that open each side of the landing page ("The problem." and the crossing label "What clove does about it.", both left-aligned). The outro wordmark is the one step above it (5rem, 3.4rem phone, line-height 1, -0.04em).
- **Headline** (700, 2.9rem, 2rem phone, 1.08, -0.025em): ordinary section headings on every page, held to 24ch.
- **Title** (700, 1.3rem, 1.25, -0.01em): card and feature headings.
- **Body lead** (400, 1.2rem, 1.1rem phone, 1.6, Ink 2): the paragraph under a section heading, max 40rem.
- **Body** (400, 1.05rem, 1.65, Ink 2): docs prose, max 40rem. Docs article headings stay at reading scale, off the ramp above: h2 1.8rem / 1.15 with a Rule hairline above it, h3 1.3rem, both 650 weight at -0.015em.
- **Label** (mono 400, 0.85rem, tabular figures): refs, nav links, install options, captions, table cells.
- **Label small** (mono 600, 0.78rem): table headers, tooltip heads, command-reference group heads.

### Named Rules
**The Mono Means Machine Rule.** Anything a terminal, git or a benchmark would print (a branch, a ref, a time, a size, a command, a path) is mono with `tabular-nums`. Prose and headings are never mono.

**The Tight Statement Rule.** Headings are 700 weight with negative tracking (-0.01em to -0.04em, tighter as they grow) and `text-wrap: balance`; body uses `text-wrap: pretty`.

**The One Ramp Rule.** A heading takes a step from the ramp (display, statement, headline, title) and never a size of its own. Only the outro wordmark sits above statement, and only docs article headings sit below it at reading scale.

## Layout

The trunk sets the grid. It sits `--tx` from the content box's left edge (22px, 56px at 1024px and up) and is `--tw` thick (5px, then 8px). Section content starts after a gutter (46px, then 9.5rem), so every heading has room for its commit dot. Content wraps at 84rem (90rem on wide docs and benchmark pages) with 16px side padding on phones and 2rem from 640px.

Sections breathe: 4rem vertical padding on phones, 6rem from 640px. A split section puts the heading left and the evidence right at 0.8fr / 1.2fr from 1024px.

The landing page has three movements: the hero fork graph, the problem side (trunk on the left), the crossing, and clove's side (trunk on the right, so its commits hang off the right edge). The crossing is 200px tall (250px on desktop) with rounded elbows of 28px / 48px radius and the clove-mark node at the centre.

The hero is a two-column grid at 1024px and up: a 560px graph column 820px tall where four lanes fork right off the trunk and run down with vertical labels, and the copy column. Below 1024px the lanes run horizontally across the top, one 44px row each, and the copy and install command follow.

Breakpoints in use: 480px (nav icons drop), 640px (sm), 760px (docs tables and command references stack), 1024px (lg, the trunk and hero change shape).

## Elevation & Depth

The world is flat. Depth is said by stroke weight and by laying a sheet on paper: a 1px Rule 2 border for a quiet panel, 1.5px for a terminal or a code block, 2px for the copy command, 3px ink for the boxes that are commits on the trunk (the golden image, the on-trunk generation card). Dots that sit over lines punch a knockout ring of paper around themselves so lines pass behind them.

### Shadow Vocabulary
- **Knockout** (`box-shadow: 0 0 0 4px var(--paper)`): on lane tips and on-trunk dots, so a dot reads in front of the line it sits on. It is a solid paper ring, not a shadow.
- **Selected lane ring** (`box-shadow: 0 0 0 4px var(--paper), 0 0 0 7px var(--c)`): a lane tip when that lane is isolated.
- **Tooltip lift** (`box-shadow: 0 10px 24px -12px rgba(21,24,27,0.35)`): the benchmark tooltip, the only element that floats above the page.

### Named Rules
**The Stroke Weight Rule.** Importance is a thicker ink border, never a shadow. The one drop shadow belongs to the floating benchmark tooltip.

## Shapes

Corners are almost square: 3px on refs and small buttons, 4px on panels, terminals, the copy command and the OS switch, 2px on bar ends and tracks. Everything round is a graph part: commit dots and lane tips are full circles, and the trunk's turns are large rounded elbows. Lines have round caps. A free lane, one no agent holds, is dashed (rail and tip); a taken lane is solid.

## Components

### Ref
A boxed mono label, the way git names things: HEAD → main in the header, a branch on a lane, gen 15 on the golden image, macOS and Linux under the install command.
- **Shape:** 1.5px border in currentColor, 3px radius, padding 0.05em 0.45em, line-height 1.35.
- **Fill variant:** ink background, paper text, used for HEAD and for a ref set on the trunk.
- **On a lane:** text in the lane's `-text` shade, paper background, weight 650.

### Commit dot
The section marker. A ring (18px with a 4px ink border; 28px with 6px from 1024px) on the trunk at the heading's first line, paper-filled. HEAD is the same dot filled ink. With JS and motion allowed it lands with `scale(0.2)` to 1 over 0.5s, cubic-bezier(0.16, 1, 0.3, 1).

### Hero fork graph (signature)
The golden node (a 40px paper ring, 8px ink border) with "golden · gen N" beside it, and four agent lanes plus a dashed free spare forking off the trunk on their own curves. Hovering or tapping a lane isolates it: the others drop to 0.16 opacity, its tip gains the selected ring, and the recipe below shows what that clone ran and what it skipped. With motion allowed, lanes draw out of the trunk once (0.8s per path, staggered 60ms) and recorded output lands at its own times; a replay button in the recipe's title bar plays it again, identically.

### Terminal
- **Frame:** title bar in Frame with On Frame mono 0.8rem text, min-height 2.25rem; the body is Sheet with a 1.5px border in the frame line colour (ink in light, #3a4046 in dark), 4px radius.
- **Content:** real command output only, syntax coloured from the lane palette (flags violet, keys blue, strings amber text, numbers red text, success green).
- **Cast tabs:** outlined 3px-radius buttons in the title bar (1px On Frame at 35%, On Frame Dim text, 32px tall, 44px on phones); the pressed tab fills On Frame.
- **Recorded casts at rest:** the frame shows each recording's last screen as plain text, set like the other frames' output (mono 13px, 12px on a phone, line-height 1.75, about 25px in from the frame), so it reads with and without JS. A play tab with the drawn play mark runs it in the player, which rests on its last frame again.
- **Docs code blocks:** a Frame header with the copy button over a Sheet body. Each line is a row; a trailing `#` comment hangs at its own column when it wraps, continuation lines keep that column, and below 760px the comment goes under its command, `#` first.

### Copy command (primary action)
- **Shape:** 2px frame-line border, 4px radius, min-height 48px, Sheet background, mono.
- **Content:** a muted `$` prompt, the command, and a copy button on the right.
- **Button:** Frame background, On Frame text, weight 600, min-width 4.6rem; hover mixes 15% On Frame into it; focus ring sits inset in On Frame.

### Play mark
A drawn triangle in a filled disc, never a glyph: Ink disc with a Paper triangle on the page (24px, the "Watch the intro" button), On Frame disc with a Frame triangle in a terminal title bar (18px, the cast play tab). The triangle sits 2px right of centre so it looks centred.

### Panel
A flat sheet: Sheet background, 1px Rule 2 border, 4px radius. Heavier variants step the border to 2px or 3px ink when the box is itself a commit.

### Navigation
A sticky 60px header on Paper with a 1px Rule bottom border. Left: the clove mark and wordmark (1.3rem, 700, -0.02em) and a ref naming the current page as HEAD. Right: mono 0.85rem links (docs, benchmarks, github) with icons that drop below 480px, each 44px tall, Ink 2 turning Ink with an underline on hover; then the theme switch, a 44px half-filled circle. The docs sidebar is a short trunk of its own: 3px ink line, 13px ring dots, the open page a filled dot.

### OS switch
Two labels joined in a 1.5px ink box with a 4px radius, mono 0.8rem, 40px tall. The chosen platform is filled ink with paper text; the other is Ink 2 on Sheet and turns Paper on hover.

### Benchmark marks
Dot plots on a log axis: a 1px Rule centre line, Rule gridlines, a Track noise band, and one mark per tool in its colour and shape; clove's mark is ink and sits on top. Spread bars show the median as a 6px bar and the middle half of runs as a whisker. The tooltip is a Sheet with a 1.5px ink border, mono 0.78rem.

## Do's and Don'ts

### Do:
- **Do** run one ink trunk down every page and make each section a commit dot on it, with the last one filled as HEAD.
- **Do** keep lane colours as structure and switch to `-text` shades (#b9362f, #7d600a) when red or amber must be read.
- **Do** draw clove in ink on every chart and give each rival tool both its tool colour and its own mark shape.
- **Do** take every heading size from the ramp: display clamp for page titles, 4.4rem statement, 2.9rem headline, 1.3rem title.
- **Do** set refs, numbers, paths and commands in JetBrains Mono with tabular figures, and show numbers as deltas against `git worktree add` where they are compared.
- **Do** keep terminal title bars in Frame ink in both themes and show only real output inside them.
- **Do** say importance with a heavier ink border (1px, 1.5px, 2px, 3px), not a shadow.
- **Do** let every animated element rest in its final state without JS and under reduced motion.

### Don't:
- **Don't** show commit hashes in the site's own graph; commits are dots. Real git output keeps its real hashes (`HEAD is now at c9483ee`).
- **Don't** use a lane colour for a rival tool, or a tool colour for an agent.
- **Don't** add glows, neon edges or a near-black ground in dark mode; dark is graphite with muted lanes.
- **Don't** use gradients, glass, or drop shadows on sheets; the one shadow belongs to the floating tooltip.
- **Don't** round corners past 4px on sheets, terminals or buttons; roundness is for dots and the trunk's elbows.
