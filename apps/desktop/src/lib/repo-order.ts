// The order repos are listed in is clove-core's (`set_repo_order`); the mock
// keeps its lists in it the same way.

/** `items` in the order of `roots`; ones it doesn't name after, as they came. */
export function arrange<T extends { root: string }>(items: readonly T[], roots: readonly string[]): T[] {
  const at = new Map(roots.map((r, i) => [r, i]));
  const rank = (t: T) => at.get(t.root) ?? roots.length;
  return items
    .map((t, i) => [t, i] as const)
    .sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j)
    .map(([t]) => t);
}
