import { REPO } from "./components";
import releases from "./data/releases.json";
import { Blade } from "./LeafArt";
import { Footer, Nav } from "./Product";
import { SectionNav } from "./SectionNav";
import { CLOVE_PATH } from "./visuals";

type Release = (typeof releases)[number];

const when = (published: string, day = false) =>
  new Date(published).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: day ? "short" : "long",
    day: day ? "numeric" : undefined,
    year: "numeric",
  });

function Growth() {
  return (
    <svg aria-hidden="true" width="0" height="0">
      <defs>
        <linearGradient id="tissue" x1="0" x2=".95" y1=".1" y2=".9">
          <stop stopColor="#d3ffa5" stopOpacity=".84" />
          <stop offset=".45" stopColor="#69eaac" stopOpacity=".44" />
          <stop offset=".8" stopColor="#087751" stopOpacity=".35" />
          <stop offset="1" stopColor="#7fde88" stopOpacity=".7" />
        </linearGradient>
        <Blade feature="agent" />
        <Blade feature="forks" />
        <Blade feature="worktrees" />
      </defs>
    </svg>
  );
}

function Sprig({ latest, release }: { latest: boolean; release: Release }) {
  return (
    <div className="release-sprig">
      <svg
        aria-hidden="true"
        className="release-stem"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <path
          d="M50 0 C67 32 67 68 50 100"
          stroke="currentColor"
          strokeWidth="1.7"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {release.pulls.length > 0 && (
        <button
          type="button"
          className="release-toggle"
          hidden
          aria-label={`Pull requests for ${release.tag}`}
          aria-expanded="false"
          aria-controls={`pulls-${release.tag}`}
        />
      )}
      <svg aria-hidden="true" className="release-bud" viewBox="-60 -65 120 90">
        <g className="release-shoot">
          {latest ? (
            <>
              <use href="#blade-forks" transform="rotate(-64) scale(.34)" color="#1e9859" />
              <use href="#blade-agent" transform="rotate(61) scale(.34)" color="#2aa968" />
              <use href="#blade-worktrees" transform="scale(.37)" color="#b4e864" />
            </>
          ) : (
            <use href="#blade-agent" transform="rotate(56) scale(.29)" color="#13714c" />
          )}
        </g>
        <circle r={latest ? 14 : 6} fill="var(--paper)" stroke="currentColor" />
        {latest ? (
          <path
            d={CLOVE_PATH}
            transform="rotate(28) scale(.22) translate(-50 -50)"
            fill="currentColor"
          />
        ) : (
          <circle r="3" fill="currentColor" />
        )}
      </svg>
    </div>
  );
}

function Change({ release, latest }: { release: Release; latest: boolean }) {
  const { tag, title, summary, pulls, published } = release;
  return (
    <li id={tag} className="release">
      <Sprig latest={latest} release={release} />
      <article>
        <div className="release-copy">
          <svg
            className="release-branch"
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <path d="M0 0 C8 28 100 8 100 100" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="release-version">
            <a href={`#${tag}`} aria-label={`Link to ${tag}`}>
              {tag}
            </a>
            <time dateTime={published}>{when(published, true)}</time>
            {latest && <span>Latest</span>}
          </div>
          <h2>{title || `Clove ${tag}`}</h2>
          {summary && (
            <p>
              {summary.split("`").map((part, i) => (i % 2 ? <code key={part}>{part}</code> : part))}
            </p>
          )}
        </div>
        <div className="release-links">
          {pulls.length > 0 && (
            <details id={`pulls-${tag}`}>
              <summary aria-label={`Pull requests in ${tag} (${pulls.length})`}>
                {pulls.length} pull request{pulls.length > 1 && "s"}
              </summary>
              <ul>
                {pulls.map(({ number, title, author, commit }, index) => (
                  <li key={number}>
                    <a
                      className="pull-link"
                      href={`${REPO}/pull/${number}`}
                      title={`Pull request by @${author}`}
                    >
                      <svg aria-hidden="true" className="pull-leaf">
                        {index < pulls.length - 1 && <line x1="0" x2="0" y1="0" y2="100%" />}
                        <g className="pull-shoot">
                          <path vectorEffect="non-scaling-stroke" d="M0 0 C0 19 10 27 19 25" />
                          <g transform="translate(19 25) rotate(67) scale(.17)">
                            <use href={index % 2 ? "#blade-forks" : "#blade-agent"} />
                          </g>
                        </g>
                      </svg>
                      <span>#{number}</span>
                      <span>{title.replace(/^[a-z]+(?:\([^)]+\))?!?:\s+/, "")}</span>
                    </a>
                    <a
                      className="pull-commit"
                      href={`${REPO}/commit/${commit}`}
                      aria-label={`View commit ${commit.slice(0, 7)} for PR #${number}`}
                    >
                      {commit.slice(0, 7)}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <a href={`${REPO}/releases/tag/${tag}`} aria-label={`Release ${tag} on GitHub`}>
            <span>Release on </span>GitHub ↗
          </a>
        </div>
      </article>
    </li>
  );
}

export function ReleaseHistory() {
  const months = releases.filter(
    (r, i) => r.published.slice(0, 7) !== releases[i - 1]?.published.slice(0, 7),
  );
  return (
    <div className="home reference">
      <Nav current="releases" />
      <main className="releases wrap">
        <header className="reference-head">
          <h1>
            Release <em>notes</em>
          </h1>
          <a className="release-feed" href={`${REPO}/releases.atom`}>
            Atom feed ↗
          </a>
        </header>
        <Growth />
        <div className="chapter-layout">
          <SectionNav
            title="By month"
            links={months.map(({ tag, published }) => [tag, when(published)])}
          />
          <ol>
            {releases.map((release, i) => (
              <Change key={release.tag} release={release} latest={i === 0} />
            ))}
          </ol>
        </div>
      </main>
      <Footer />
    </div>
  );
}
