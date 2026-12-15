import "./styles";
import "./introDebug.css";
// Dev server only: the production build ships prerendered HTML and no React.
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { App, Welcome } from "./App";
import { Benchmarks } from "./Benchmarks";
import { Docs } from "./Docs";
import { enhance } from "./enhance";
import { pageFor } from "./pages";
import { ReleaseHistory } from "./ReleaseHistory";
import { Workflows } from "./Workflows";

function mountDev() {
  const el = document.getElementById("root");
  if (!el) return;
  const page = pageFor(location.pathname);
  const root = createRoot(el);
  const welcome = location.pathname === "/" && !new URLSearchParams(location.search).has("t");
  const bench = /^\/benchmarks\/?$/.test(location.pathname);
  const workflows = /^\/workflows\/?$/.test(location.pathname);
  const releases = /^\/releases\/?$/.test(location.pathname);
  const title = releases
    ? "Release notes"
    : workflows
      ? "Workflows"
      : bench
        ? "Benchmarks"
        : page?.title;
  if (title) document.title = `${title} · clove`;
  flushSync(() =>
    root.render(
      welcome ? (
        <Welcome />
      ) : releases ? (
        <ReleaseHistory />
      ) : workflows ? (
        <Workflows />
      ) : bench ? (
        <Benchmarks />
      ) : page ? (
        <Docs page={page} />
      ) : (
        <App />
      ),
    ),
  );
}

mountDev();
enhance();

if (location.hash) {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('input[name="feature"]')) target?.scrollIntoView();
}
