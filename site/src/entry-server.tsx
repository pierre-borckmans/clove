import { renderToStaticMarkup } from "react-dom/server";
import { App, Welcome } from "./App";
import { Benchmarks } from "./Benchmarks";
import { Docs } from "./Docs";
import { pageFor, pages } from "./pages";
import { ReleaseHistory } from "./ReleaseHistory";
import { Workflows } from "./Workflows";

/** Every path the build writes, with its <title>. */
export const routes: { path: string; title: string }[] = [
  { path: "/", title: "Clove · Copy-on-write Git worktrees for coding agents" },
  { path: "/explore/", title: "Explore Clove · Git worktrees for coding agents" },
  { path: "/workflows/", title: "Workflows · clove" },
  { path: "/benchmarks/", title: "Benchmarks · clove" },
  { path: "/releases/", title: "Release notes · clove" },
  ...pages.map((p) => ({
    path: p.slug ? `/docs/${p.slug}/` : "/docs/",
    title: `${p.title} · clove docs`,
  })),
];

/** The desktop app's welcome window (scripts/app-welcome.mjs). */
export const renderAppWelcome = () => renderToStaticMarkup(<Welcome app />);

export function render(path: string): string {
  if (path === "/") return renderToStaticMarkup(<Welcome />);
  if (path === "/workflows/") return renderToStaticMarkup(<Workflows />);
  if (path === "/benchmarks/") return renderToStaticMarkup(<Benchmarks />);
  if (path === "/releases/") return renderToStaticMarkup(<ReleaseHistory />);
  const page = pageFor(path);
  return renderToStaticMarkup(page ? <Docs page={page} /> : <App />);
}
