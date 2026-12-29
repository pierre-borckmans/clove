// A port of clove_core::repo's branch and clone name rules, so the new-clone
// palette can answer on every keystroke. branch-names.json holds the cases
// both sides test against.

const REFUSED = /[~^:?*[\\]/;

/** As clove_core::repo::sanitize_name: the clone name a branch gives. */
export function cloneName(branch: string): string {
  return branch.replace(/[^A-Za-z0-9._-]/g, "-").replace(/^[-.]+|[-.]+$/g, "");
}

/** As clove_core::repo::is_valid_branch: git takes it as a new branch name. */
export function validBranch(b: string): boolean {
  return (
    b !== "" &&
    b !== "@" &&
    b !== "HEAD" &&
    !b.startsWith("-") &&
    !b.endsWith(".") &&
    !b.includes("..") &&
    !b.includes("@{") &&
    ![...b].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f || c === " ") &&
    !REFUSED.test(b) &&
    b.split("/").every((p) => p !== "" && !p.startsWith(".") && !p.endsWith(".lock"))
  );
}

/** As clove_core::repo::branch_suggestion: a valid branch close to `raw`, or "". */
export function branchSuggestion(raw: string): string {
  let s = "";
  for (const c of raw.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "")) {
    if (/\p{White_Space}/u.test(c)) s += "-";
    else if (!/\p{Cc}/u.test(c) && !REFUSED.test(c)) s += c;
  }
  s = s.replaceAll("@{", "@");
  const out = s
    .split("/")
    .map(tidyPart)
    .filter((p) => p !== "")
    .join("/");
  return out === "@" || out === "HEAD" ? "" : out;
}

function tidyPart(part: string): string {
  let p = part;
  for (;;) {
    const before = p;
    for (const [from, to] of [
      ["..", "."],
      ["--", "-"],
      [".-", "-"],
      ["-.", "-"],
    ]) {
      while (p.includes(from)) p = p.replaceAll(from, to);
    }
    p = p.replace(/^[-.]+|[-.]+$/g, "");
    if (p.endsWith(".lock")) p = p.slice(0, -".lock".length);
    if (p === before) return p;
  }
}
