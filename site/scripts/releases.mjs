import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const repo = "pierre-borckmans/clove";
const file = new URL("../src/data/releases.json", import.meta.url);

function github(path, query) {
  return execFileSync(
    "gh",
    ["api", "--paginate", `repos/${repo}/${path}`, "--jq", `.[] | ${query} | @json`],
    { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  )
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function commits(tag, older) {
  return execFileSync("git", ["rev-list", older ? `${older}..${tag}` : tag], { encoding: "utf8" })
    .trim()
    .split("\n");
}

export function releaseHistory(releases, previous, merged, range = commits) {
  const notes = new Map(previous.map((entry) => [entry.tag, entry]));
  const history = releases
    .filter((r) => !r.draft && !r.prerelease && /^v\d+\.\d+\.\d+$/.test(r.tag_name))
    .sort((a, b) => a.published_at.localeCompare(b.published_at));
  if (!history.length) throw new Error("No published Clove releases found");
  const pending = new Map(merged.map((p) => [p.commit, p]));
  return history
    .map(({ tag_name: tag, published_at: published }, i) => {
      const pulls = [];
      for (const sha of range(tag, history[i - 1]?.tag_name)) {
        const pull = pending.get(sha);
        if (!pull) continue;
        pulls.push(pull);
        pending.delete(sha);
      }
      const { title, summary } = notes.get(tag) ?? {};
      return { tag, published, title, summary, pulls };
    })
    .reverse();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (
    execFileSync("git", ["rev-parse", "--is-shallow-repository"], { encoding: "utf8" }).trim() ===
    "true"
  )
    throw new Error("Release history requires a full checkout with release tags.");
  const history = releaseHistory(
    github("releases?per_page=100", "{tag_name,published_at,draft,prerelease}"),
    JSON.parse(await readFile(file, "utf8")),
    github(
      "pulls?state=closed&per_page=100",
      "select(.merged_at!=null) | {number,title,author:.user.login,commit:.merge_commit_sha}",
    ),
  );
  await writeFile(file, `${JSON.stringify(history, null, 2)}\n`);
  console.log(
    `Synced ${history.length} releases. Add a title and summary in src/data/releases.json for editorial highlights.`,
  );
}
