import { REPO } from "./components";
import { Footer, Nav } from "./Product";
import { type DocPage, groups, pages } from "./pages";
import { CLOVE_PATH } from "./visuals";

const href = (slug: string) => (slug ? `/docs/${slug}/` : "/docs/");

function Links({ current }: { current: DocPage }) {
  return (
    <>
      {groups.map(([group, slugs]) => (
        <div key={group} className="guide-group">
          <p>{group}</p>
          {slugs.map((slug) => {
            const entry = pages.find((p) => p.slug === slug);
            return (
              entry && (
                <a
                  key={slug}
                  href={href(slug)}
                  aria-current={current === entry ? "page" : undefined}
                >
                  {current === entry && (
                    <svg width="11" height="16" viewBox="15 0 70 100" aria-hidden="true">
                      <path d={CLOVE_PATH} fill="currentColor" transform="rotate(32 50 50)" />
                    </svg>
                  )}
                  {entry.label}
                </a>
              )
            );
          })}
        </div>
      ))}
    </>
  );
}

function GuideNav({ page }: { page: DocPage }) {
  return (
    <nav className="guide-nav" aria-label="Documentation">
      <div className="guide-search">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="M16 16l5 5" strokeLinecap="round" />
        </svg>
        <input
          hidden
          data-guide-search
          type="search"
          placeholder="Search docs"
          aria-label="Find a guide or command"
        />
      </div>
      <div className="guide-results" hidden data-guide-results>
        {pages.map((p) => (
          <div key={p.slug}>
            <a href={href(p.slug)}>{p.label}</a>
            {p.headings
              .filter((h) => h.depth === 2)
              .map((h) => (
                <a key={h.id} href={`${href(p.slug)}#${h.id}`}>
                  {h.text}
                </a>
              ))}
          </div>
        ))}
        <p hidden role="status">
          No matches. Try a command like “new” or “fork”.
        </p>
      </div>
      <div className="guide-desktop">
        <Links current={page} />
      </div>
      <details className="guide-mobile">
        <summary>Browse docs</summary>
        <Links current={page} />
      </details>
    </nav>
  );
}

export function Docs({ page }: { page: DocPage }) {
  const index = pages.indexOf(page);
  const prev = pages[index - 1],
    next = pages[index + 1];
  const sections = page.headings.filter((h) => h.depth === 2);
  const source = page.slug ? `docs/${page.slug}.md` : "README.md";
  return (
    <div className="home reference library">
      <Nav current="docs" />
      <div className="guide-layout">
        <GuideNav page={page} />
        <main>
          <h1>
            {page.slug ? (
              page.title
            ) : (
              <>
                Get <em>started</em>
              </>
            )}
          </h1>
          {/* biome-ignore lint/security/noDangerouslySetInnerHtml: repository Markdown rendered at build time */}
          <article className="doc" dangerouslySetInnerHTML={{ __html: page.html }} />
          <nav className="pager" aria-label="Related docs">
            {prev && (
              <a href={href(prev.slug)}>
                ← Previous <strong>{prev.label}</strong>
              </a>
            )}
            {next && (
              <a rel="next" href={href(next.slug)}>
                Next → <strong>{next.label}</strong>
              </a>
            )}
          </nav>
          <a className="source-link" href={`${REPO}/blob/main/${source}`}>
            {page.slug ? "View source on GitHub" : "Read the project README"}
          </a>
        </main>
        {sections.length > 1 && (
          <aside>
            <p>On this page</p>
            {sections.map((h) => (
              <a key={h.id} href={`#${h.id}`} data-toc={h.id}>
                {h.text}
              </a>
            ))}
          </aside>
        )}
      </div>
      <Footer />
    </div>
  );
}
