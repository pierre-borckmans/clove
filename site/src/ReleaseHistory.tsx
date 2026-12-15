import { REPO } from "./components";
import releases from "./data/releases.json";
import { Blade } from "./LeafArt";
import { Footer, Nav } from "./Product";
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

function Sprig({ latest }: { latest: boolean }) {
  return (
    <div className="release-sprig" aria-hidden="true">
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
      <div className="release-version">
        <a href={`#${tag}`} aria-label={`Link to ${tag}`}>
          {tag}
        </a>
        <time dateTime={published}>{when(published, true)}</time>
        {latest && <span>Latest</span>}
      </div>
      <Sprig latest={latest} />
      <article>
        <h2>{title || `Clove ${tag}`}</h2>
        {summary && (
          <p>
            {summary.split("`").map((part, i) => (i % 2 ? <code key={part}>{part}</code> : part))}
          </p>
        )}
        <div className="release-links">
          {pulls.length > 0 && (
            <details open={!summary}>
              <summary aria-label={`Pull requests in ${tag} (${pulls.length})`}>
                {pulls.length} pull request{pulls.length > 1 && "s"}
              </summary>
              <ul>
                {pulls.map(({ number, title, author }) => (
                  <li key={number}>
                    <a href={`${REPO}/pull/${number}`}>
                      <span>#{number}</span> {title}
                    </a>{" "}
                    <a href={`https://github.com/${author}`}>@{author}</a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <a href={`${REPO}/releases/tag/${tag}`} aria-label={`Release ${tag} on GitHub`}>
            Release on GitHub ↗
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
          <nav aria-label="Releases by month">
            {months.map(({ tag, published }) => (
              <a key={tag} href={`#${tag}`} data-toc={tag}>
                {when(published)}
              </a>
            ))}
            <a href={`${REPO}/releases.atom`}>Atom feed ↗</a>
          </nav>
        </header>
        <Growth />
        <ol>
          {releases.map((release, i) => (
            <Change key={release.tag} release={release} latest={i === 0} />
          ))}
        </ol>
      </main>
      <Footer />
    </div>
  );
}
