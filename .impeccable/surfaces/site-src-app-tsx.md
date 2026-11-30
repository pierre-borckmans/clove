---
version: 1
slug: "site-src-app-tsx"
primary_target: "site/src/App.tsx"
related_targets: ["site/src/Benchmarks.tsx","site/src/Docs.tsx"]
---

# clove.fast: landing page (and the site world)

Scope: the landing page first (site/src/App.tsx and its visuals); /benchmarks/ (site/src/Benchmarks.tsx, site/src/bench/*) and the docs pages (site/src/Docs.tsx) adopt the same world in the same build. The desktop app is out of scope.
Mode: Persuade (landing); benchmarks and docs read as Read surfaces inside the same world.

Audience: developers running several coding agents on one large repo, often arriving from Hacker News with two minutes to decide.
Belief to land in the first screen: clove fixes my agent setup (each agent gets its own ready worktree, no reinstalls, no clashes).
Action: install (brew command with copy), with the benchmarks one link away.
Proof on hand: real CLI output, the recordings in site/public/casts, the benchmarks data, the screenshots. No invented claims.
Must avoid: startup/SaaS gloss, hiding the terminal, cute over clear, the dark-mode dev cliché (near-black with one neon accent and glowing edges).
Keep: all current content and copy facts (including the critique fixes, the limits block and the existing light touches of tone), the plain voice.

## Direction contract

THESIS: The site is a git history. One golden line runs down every page and each agent forks a ready lane off it; the page refuses the category's dark hero over a feature grid.

OWN-WORLD: A light, cool paper ground (#f6f7f4) with ink (#15181b) lines; one colour per agent lane (red #d6453d, blue #2b6cb0, amber #c99a1f, violet #8a4fb3) used as structure at page scale, the golden trunk in heavy ink. Components are graph parts: commit dots, lane rails, ref labels in boxed mono (HEAD, main, tags), hashes as small mono prefixes. Type: Schibsted Grotesk for headlines and text, JetBrains Mono for refs, hashes, numbers and terminals. Terminals stay as real output, set in ink frames on paper.

STORY: The visitor sees four agents fork four ready worktrees off one golden image, believes it because each lane shows its time and what setup it skipped, and installs with the brew command or follows the benchmarks link.

FIRST VIEWPORT: Desktop: the graph owns the left ~40% at full height, the golden trunk with a "golden · gen N" commit node, four agent lanes forking off it at one instant, each labelled agent · branch · 1.0s. On the right, the hash-prefixed ref line, the headline about every agent getting its own branch already set up, one sentence, the brew command with copy as the primary action, and the saving shown as a delta against git worktree add linked to /benchmarks/. Mobile: the four lanes run horizontally across the top under the trunk, the copy and the install command below, the delta line in the first screen.

FORM: grounded direction, position 6 of the ordered list (commit graph); seed:96eea3dc6e201823. Raised from the declined challengers: numbers tabular and shown as deltas against git worktree add (exposure record); selecting an agent lane isolates it and dims the rest (collider); a taken branch is an occupied lane tagged with its agent, a free slot a dashed lane (video rental wall); each clone carries its recipe, the setup steps it skipped (kiln shelf); the hero replays one recorded run, the same every time (rain garden).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Signature interaction: the graph lanes are live; hovering or tapping a lane isolates that agent's worktree and shows its recipe (skipped steps and times), the hero replays one recorded fork run deterministically, and the trunk continues down the page with each section as a commit on it.
Motion grammar: lanes draw out from the trunk once on load, sections commit onto the trunk as they enter, reduced-motion shows the final graph.
