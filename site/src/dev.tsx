import "./introDebug.css";
// Dev server only: the production build ships prerendered HTML and no React.
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Benchmarks } from "./Benchmarks";
import { Docs } from "./Docs";
import { pageFor } from "./pages";
import { Workflows } from "./Workflows";

export function mountDev() {
  const el = document.getElementById("root");
  if (!el) return;
  const page = pageFor(location.pathname);
  const root = createRoot(el);
  const bench = /^\/benchmarks\/?$/.test(location.pathname);
  const workflows = /^\/workflows\/?$/.test(location.pathname);
  const title = workflows ? "Workflows" : bench ? "Benchmarks" : page?.title;
  if (title) document.title = `${title} · clove`;
  flushSync(() =>
    root.render(
      workflows ? <Workflows /> : bench ? <Benchmarks /> : page ? <Docs page={page} /> : <App />,
    ),
  );
}
