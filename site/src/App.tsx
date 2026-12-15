import { INSTALL } from "./components";
import { Leaves } from "./Leaves";
import { Footer, Nav, Product } from "./Product";
import { VideoDialog } from "./video";

function Install() {
  return (
    <div className="install">
      <div className="brew">
        <span aria-hidden="true">$</span>
        <code>{INSTALL}</code>
        <button type="button" aria-label="Copy Homebrew command" data-copy={INSTALL} hidden>
          <svg
            width="19"
            height="19"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <rect x="8" y="8" width="13" height="13" rx="3" />
            <path d="M15 5V4a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v8a2 2 0 0 0 2 2h1" />
          </svg>
        </button>
      </div>
      <div className="options">
        <a href="/docs/#install">Other install options</a>
        <button data-watch type="button" hidden>
          <svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5" fill="none" />
            <path d="M8 5.9v8.2l6-4.1Z" />
          </svg>
          Watch demo <span>2:56</span>
        </button>
      </div>
    </div>
  );
}

export function App() {
  return (
    <div className="home">
      <div className="sky">
        <Nav />
        <Leaves>
          <header id="introduction" className="lead-in">
            <h1>
              Git worktrees,
              <br />
              ready <em>in a second.</em>
            </h1>
            <p>
              Give each coding agent a copy-on-write worktree with dependencies installed and caches
              warm.
            </p>
            <p>Run them in parallel right away, without duplicating gigabytes on disk.</p>
            <Install />
          </header>
        </Leaves>
      </div>
      <Product />
      <VideoDialog />
      <Footer />
    </div>
  );
}
