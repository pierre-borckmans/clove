import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const repo = "pierre-borckmans/clove";
const file = new URL("../src/data/releases.json", import.meta.url);

export function releaseHistory(releases, previous) {
  const notes = new Map(previous.map((entry) => [entry.tag, entry]));
  const history = releases
    .filter((r) => !r.draft && !r.prerelease && /^v\d+\.\d+\.\d+$/.test(r.tag_name))
    .sort((a, b) => b.published_at.localeCompare(a.published_at))
    .map(({ tag_name: tag, published_at: published, body }) => {
      const pulls = [];
      for (const line of (body ?? "").split(/\r?\n/)) {
        const match = line.match(
          /^[-*] (.+) by @([\w-]+) in https:\/\/github\.com\/pierre-borckmans\/clove\/pull\/(\d+)\s*$/,
        );
        if (match) pulls.push({ number: Number(match[3]), title: match[1], author: match[2] });
      }
      const { title, summary } = notes.get(tag) ?? {};
      return { tag, published, title, summary, pulls };
    });
  if (!history.length) throw new Error("No published Clove releases found");
  return history;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const releases = execFileSync(
    "gh",
    [
      "api",
      "--paginate",
      `repos/${repo}/releases?per_page=100`,
      "--jq",
      ".[] | {tag_name,published_at,body,draft,prerelease} | @json",
    ],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );
  const history = releaseHistory(
    releases
      .trim()
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line)),
    JSON.parse(await readFile(file, "utf8")),
  );
  await writeFile(file, `${JSON.stringify(history, null, 2)}\n`);
  console.log(
    `Synced ${history.length} releases. Add a title and summary in src/data/releases.json for editorial highlights.`,
  );
}
