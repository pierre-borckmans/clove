import { renderToStaticMarkup } from "react-dom/server";
import { App } from "./App";
import { Benchmarks } from "./Benchmarks";
import { Docs } from "./Docs";
import { pageFor, pages } from "./pages";
import { Workflows } from "./Workflows";

/** Every path the build writes, with its <title>. */
export const routes: { path: string; title: string }[] = [
  { path: "/", title: "Clove · Copy-on-write Git worktrees for coding agents" },
  { path: "/workflows/", title: "Workflows · clove" },
  { path: "/benchmarks/", title: "Benchmarks · clove" },
  ...pages.map((p) => ({
    path: p.slug ? `/docs/${p.slug}/` : "/docs/",
    title: `${p.title} · clove docs`,
  })),
];

export function render(path: string): string {
  if (path === "/workflows/") return renderToStaticMarkup(<Workflows />);
  if (path === "/benchmarks/") return renderToStaticMarkup(<Benchmarks />);
  const page = pageFor(path);
  return renderToStaticMarkup(page ? <Docs page={page} /> : <App />);
}
