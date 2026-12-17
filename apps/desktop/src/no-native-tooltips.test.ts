import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Tooltips in the app are `Tip` (components/tip.tsx): one look, and only
// where they say something. A `title` attribute is the browser's own
// tooltip, slow and unstyled, so the app has none. A `title` prop on our own
// components (Empty, Section, Col…) is a heading, not a tooltip, and is fine.

/** Our components that pass `title` on to a DOM element: a tooltip there too. */
const FORWARDS = new Set([
  "Button",
  "Link",
  "Input",
  "Textarea",
  "DropdownMenuItem",
  "DropdownMenuSubTrigger",
  "CommandItem",
  "SelectItem",
  "Menu.Item",
  "Menu.RadioItem",
]);

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return files(p);
    return /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [p] : [];
  });
}

/** Comments blanked, newlines kept, so an apostrophe in one can't open a quote. */
const uncomment = (src: string) => src.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, (c) => c.replace(/[^\n]/g, " "));

/** Each JSX opening tag's name and its attributes, with `{…}` values blanked. */
export function tags(raw: string): { name: string; attrs: string; line: number }[] {
  const src = uncomment(raw);
  const out: { name: string; attrs: string; line: number }[] = [];
  const open = /<([A-Za-z][\w.]*)(?=[\s/>])/g;
  for (let m = open.exec(src); m; m = open.exec(src)) {
    let i = m.index + m[0].length;
    let depth = 0;
    let attrs = "";
    let quote: string | null = null;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === quote) quote = null;
        if (depth === 0) attrs += c;
        continue;
      }
      if (depth === 0 && (c === '"' || c === "'")) quote = c;
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
      if (depth === 0 && c !== "}") attrs += c;
    }
    out.push({ name: m[1], attrs, line: src.slice(0, m.index).split("\n").length });
  }
  return out;
}

describe("tooltips", () => {
  it("finds title attributes only on DOM elements and the components that forward them", () => {
    const found = tags(
      '<div className="a" title={x}>\n<Empty title="Hi" /><Button\n title="Copy">\n<a // doesn\'t\n href={u}>\n<b title="t">',
    );
    expect(found.filter((t) => /\stitle=/.test(t.attrs)).map((t) => t.name)).toEqual(["div", "Empty", "Button", "b"]);
  });

  it("uses Tip, never the browser's title tooltip", () => {
    const root = join(__dirname);
    const native = files(root).flatMap((f) =>
      tags(readFileSync(f, "utf8"))
        .filter((t) => (/^[a-z]/.test(t.name) || FORWARDS.has(t.name)) && /\stitle=/.test(t.attrs))
        .map((t) => `${relative(root, f)}:${t.line} <${t.name} title=…>`),
    );
    expect(native, "use <Tip> (components/tip.tsx) instead").toEqual([]);
  });
});
