import { INSTALL } from "./components";
import { Laptop } from "./Laptop";
import { LeafDefinitions, Leaves } from "./Leaves";
import { Footer, Nav, Product } from "./Product";
import { VideoDialog } from "./video";
import { Mark } from "./visuals";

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
            <p>
              Run them in parallel without duplicating gigabytes on disk or rebuilding everything
              from scratch.
            </p>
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

/** The landing page. `app`: the desktop app's welcome window (scripts/app-welcome.mjs),
 * with no site links and a way into the app instead. */
export function Welcome({ app = false }: { app?: boolean }) {
  return (
    <div className="home sky welcome">
      {!app && <Nav />}
      <main>
        {app ? (
          <header className="welcome-app">
            <h1 className="meet-name">
              Welcome to{" "}
              <span className="wordmark">
                <Mark size={39} />
                <span>clove</span>
              </span>
            </h1>
            <p>
              Your agents’ <strong>new best friend.</strong>
            </p>
          </header>
        ) : (
          <header>
            <h1>
              More agents. <em>Same laptop.</em>
            </h1>
            <p>
              Every agent wants its own worktree.
              <br />
              Your laptop wants a break.
            </p>
            <p className="welcome-payoff">
              clove makes worktrees <strong>fast to create and cheap to keep.</strong>
            </p>
          </header>
        )}
        <div className="welcome-art">
          <LeafDefinitions />
          <div className="welcome-laptop">
            <svg viewBox="-300 -265 600 470" fill="none" aria-hidden="true">
              <Laptop quiet />
            </svg>
            <a className="watch-intro" href={app ? "intro.html" : "/explore/?intro"}>
              Watch intro
            </a>
          </div>
        </div>
        <a className="explore" href={app ? "#open" : "/explore/"} data-open-app={app || undefined}>
          {app ? "Open Clove" : "Explore Clove"}
          <svg width="29" height="22" viewBox="0 0 32 24" color="#20633d" aria-hidden="true">
            <path
              d="M3 15C11 15 11 12 19 12H29M23 6L29 12 23 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              className="arrow-leaf"
              d="M7 14.5C3 10 8 5 15 4Q15 12 7 14.5Z"
              fill="currentColor"
            />
          </svg>
        </a>
      </main>
    </div>
  );
}
