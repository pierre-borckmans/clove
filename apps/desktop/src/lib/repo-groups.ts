// Repo groups are clove-core's (`set_repo_layout`): named sections of the
// repo list. Ungrouped repos come first, unlabelled, then each group. These
// turn the flat list into sections and back, for drags, menus and keys.

export type RepoSection = { group: string | null; roots: string[] };

/** The list as sections: ungrouped first (always there, maybe empty), then each group in list order. */
export function sectionsOf(rows: readonly { root: string; group?: string | null }[]): RepoSection[] {
  const out: RepoSection[] = [{ group: null, roots: [] }];
  for (const r of rows) {
    const g = r.group ?? null;
    let s = out.find((x) => x.group === g);
    if (!s) {
      s = { group: g, roots: [] };
      out.push(s);
    }
    s.roots.push(r.root);
  }
  return out;
}

/** What `set_repo_layout` takes. */
export function layoutOf(sections: readonly RepoSection[]) {
  return {
    ungrouped: sections.find((s) => s.group === null)?.roots ?? [],
    groups: sections.filter((s) => s.group !== null).map((s) => ({ name: s.group as string, repos: s.roots })),
  };
}

const clone = (sections: readonly RepoSection[]) => sections.map((s) => ({ group: s.group, roots: [...s.roots] }));
const tidy = (sections: RepoSection[]) => sections.filter((s) => s.group === null || s.roots.length > 0);

/** `root` moved into `group` (made, last, if new) at `index` (past the end: last). */
export function moveRepo(
  sections: readonly RepoSection[],
  root: string,
  group: string | null,
  index = Number.POSITIVE_INFINITY,
): RepoSection[] {
  const out = clone(sections);
  for (const s of out) s.roots = s.roots.filter((r) => r !== root);
  let to = out.find((s) => s.group === group);
  if (!to) {
    to = { group, roots: [] };
    out.push(to);
  }
  to.roots.splice(Math.max(0, Math.min(index, to.roots.length)), 0, root);
  return tidy(out);
}

/** Every repo of `roots` into `group` (null: out of theirs), keeping their order. */
export function fileRepos(sections: readonly RepoSection[], roots: readonly string[], group: string | null) {
  return roots.reduce((s, r) => moveRepo(s, r, group), sections as RepoSection[]);
}

/**
 * `root` one step up or down the visible list: within its section, or over a
 * section's edge into the next one, where it lands next to the edge it crossed.
 */
export function stepRepo(sections: readonly RepoSection[], root: string, dir: -1 | 1): RepoSection[] {
  const si = sections.findIndex((s) => s.roots.includes(root));
  if (si < 0) return clone(sections);
  const s = sections[si];
  const i = s.roots.indexOf(root);
  const j = i + dir;
  if (j >= 0 && j < s.roots.length) return moveRepo(sections, root, s.group, j);
  const next = sections[si + dir];
  if (!next) return clone(sections);
  return moveRepo(sections, root, next.group, dir < 0 ? next.roots.length : 0);
}

/** A group renamed; into `to` if it exists, which keeps its place. */
export function renameGroup(sections: readonly RepoSection[], from: string, to: string): RepoSection[] {
  const out = clone(sections);
  const src = out.find((s) => s.group === from);
  if (!src || from === to) return out;
  const into = out.find((s) => s.group === to);
  if (into) {
    into.roots.push(...src.roots);
    return out.filter((s) => s !== src);
  }
  src.group = to;
  return out;
}

/** A group's repos back among the ungrouped, after them. */
export function ungroup(sections: readonly RepoSection[], name: string): RepoSection[] {
  const out = clone(sections);
  const src = out.find((s) => s.group === name);
  if (!src) return out;
  out[0].roots.push(...src.roots);
  return out.filter((s) => s !== src);
}

/** A group moved one place among the groups. */
export function stepGroup(sections: readonly RepoSection[], name: string, dir: -1 | 1): RepoSection[] {
  const out = clone(sections);
  const i = out.findIndex((s) => s.group === name);
  const j = i + dir;
  // Index 0 is the ungrouped section, which stays first.
  if (i < 1 || j < 1 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** A group moved to `index` among the groups (past the end: last). */
export function moveGroup(sections: readonly RepoSection[], name: string, index: number): RepoSection[] {
  const out = clone(sections);
  const i = out.findIndex((s) => s.group === name);
  if (i < 1) return out;
  const [g] = out.splice(i, 1);
  // Index 0 is the ungrouped section, which stays first.
  out.splice(1 + Math.max(0, Math.min(index, out.length - 1)), 0, g);
  return out;
}

/** `rows` laid out as `sections` say: their order, and each one's group. */
export function applyLayout<T extends { root: string; group?: string | null }>(
  rows: readonly T[],
  sections: readonly RepoSection[],
): T[] {
  const by = new Map(rows.map((r) => [r.root, r]));
  const out: T[] = [];
  for (const s of sections) {
    for (const root of s.roots) {
      const r = by.get(root);
      if (!r) continue;
      out.push({ ...r, group: s.group });
      by.delete(root);
    }
  }
  return [...out, ...by.values()];
}

/**
 * Where a dragged repo lands, from the rows' places on screen. The middle of
 * a repo row takes it onto that repo (to group the two); its top quarter
 * puts it before the row. A group heading takes it into the group (open: at
 * its top; folded: at its end). Past a section's last row and above the
 * next heading, it stays at that section's end. Marks and sections leave the
 * dragged repo out.
 */
export type DropMark =
  | { kind: "repo"; root: string; group: string | null; index: number; top: number; bottom: number }
  | { kind: "head"; group: string; folded: boolean; top: number; bottom: number };

export type Drop = { group: string | null; index: number; onto?: undefined } | { onto: string; group: string | null };

export function dropTarget(marks: readonly DropMark[], y: number, sections: readonly RepoSection[]): Drop {
  const end = (group: string | null) => ({
    group,
    index: sections.find((s) => s.group === group)?.roots.length ?? 0,
  });
  let last: string | null = null;
  for (const m of marks) {
    if (m.kind === "head") {
      if (y >= m.top && y < m.bottom) return m.folded ? end(m.group) : { group: m.group, index: 0 };
      if (y < m.top) return end(last);
    } else {
      const edge = (m.bottom - m.top) / 4;
      if (y < m.top + edge) return { group: m.group, index: m.index };
      if (y < m.bottom - edge) return { onto: m.root, group: m.group };
    }
    last = m.group;
  }
  return end(last);
}

/**
 * The sections after dropping `root` onto `onto`: into its group, right after
 * it. Onto an ungrouped repo there is no group yet: null, and the caller
 * names one.
 */
export function dropOnto(sections: readonly RepoSection[], root: string, onto: string): RepoSection[] | null {
  const s = sections.find((x) => x.roots.includes(onto));
  if (!s || s.group === null) return null;
  const rest = s.roots.filter((r) => r !== root);
  return moveRepo(sections, root, s.group, rest.indexOf(onto) + 1);
}
