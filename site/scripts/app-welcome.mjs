// Builds the desktop app's welcome window into apps/desktop/public/welcome/:
// index.html is the landing page without the site's links (Welcome app),
// intro.html the explore page's intro alone (the site's ?embed mode), and
// meet.html that intro opening on a title card. All leave for the app's main
// window through src/appWindow.ts.
import { execFileSync } from "node:child_process";
import { cp, readFile, rm, writeFile } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const client = new URL(".app-welcome/", root);
const server = new URL(".app-welcome-ssr/", root);
const out = new URL("../apps/desktop/public/welcome/", root);
const vite = (...args) =>
  execFileSync("npx", ["vite", "build", "--mode", "app-welcome", "--base", "/welcome/", ...args], {
    cwd: root,
    stdio: "inherit",
  });

vite("--outDir", ".app-welcome");
vite("--ssr", "src/entry-server.tsx", "--outDir", ".app-welcome-ssr");
const { render, renderAppWelcome } = await import(new URL("entry-server.js", server).href);
const shell = (await readFile(new URL("index.html", client), "utf8"))
  // The app's CSP blocks inline scripts and Google Fonts: the classes the boot
  // script would set go on <html>, and src/appFonts.ts loads the faces.
  .replace(/\s*<script>.*?<\/script>/s, "")
  .replace(/\s*<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>/gs, "")
  .replace(/<title>[^<]*<\/title>/, "<title>Welcome to clove</title>")
  // The window has no title bar: this strip moves it.
  .replace(
    /<body>/,
    '<body>\n    <div data-tauri-drag-region style="position:fixed;inset:0 0 auto;height:40px;z-index:10"></div>',
  );
const page = (classes, body) =>
  shell.replace("<html", `<html class="${classes}"`).replace("<!--app-->", body);
await writeFile(new URL("index.html", client), page("js app-window", renderAppWelcome()));
const intro = render("/explore/");
await writeFile(new URL("intro.html", client), page("js app-window cold-start embed", intro));
// "Watch the intro" in the app: the same page, opening on a title card.
await writeFile(
  new URL("meet.html", client),
  page("js app-window cold-start embed title-card", intro),
);
// The only media these pages show; the rest of public/ stays out of the app.
await cp(new URL("public/git.png", root), new URL("git.png", client));
await cp(new URL("public/agents/", root), new URL("agents/", client), { recursive: true });

await rm(out, { recursive: true, force: true });
await cp(client, out, { recursive: true });
await rm(client, { recursive: true });
await rm(server, { recursive: true });
console.log(`wrote ${out.pathname}`);
