import { REPO } from "./components";
import { FooterLinks, Nav } from "./layout";
import type { DocPage } from "./pages";
import { pages } from "./pages";

const href = (slug: string) => (slug ? `/docs/${slug}/` : "/docs/");

function PageList({ current }: { current: string }) {
  return (
    <ul className="doc-nav m-0 grid list-none p-0">
      {pages.map((p) => {
        const on = p.slug === current;
        return (
          <li key={p.slug}>
            <a href={href(p.slug)} aria-current={on ? "page" : undefined}>
              {p.label}
              {on && <span className="ref ref-fill ml-2 text-[0.7rem]">HEAD</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** The docs pages as a short trunk. On a phone it folds to the open page, so
 * the page's title comes first. */
function Sidebar({ current }: { current: string }) {
  const label = pages.find((p) => p.slug === current)?.label ?? "docs";
  return (
    <>
      <nav aria-label="Docs" className="hidden font-mono text-[0.85rem] lg:block">
        <p className="m-0 mb-2 text-[0.8rem] font-semibold text-ink">docs</p>
        <PageList current={current} />
      </nav>
      <details className="doc-fold font-mono text-[0.85rem] lg:hidden">
        <summary className="flex min-h-[44px] cursor-pointer items-center gap-2 text-ink">
          <span className="ref ref-fill text-[0.7rem]">HEAD</span>
          <span className="font-semibold">{label}</span>
          <span className="ml-auto text-muted">all docs pages</span>
        </summary>
        <nav aria-label="Docs" className="mt-2">
          <PageList current={current} />
        </nav>
      </details>
    </>
  );
}

function OnThisPage({ page }: { page: DocPage }) {
  const hs = page.headings.filter((h) => h.depth === 2);
  if (hs.length < 2) return null;
  return (
    <aside className="hidden font-mono text-[0.75rem] xl:block">
      <div className="sticky top-20">
        <p className="mb-3 font-semibold text-ink">on this page</p>
        <ul className="m-0 grid list-none gap-2 p-0">
          {hs.map((h) => (
            <li key={h.id}>
              <a href={`#${h.id}`} data-toc={h.id} className="toc-link text-ink-2 hover:text-ink">
                {h.text}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

export function Docs({ page }: { page: DocPage }) {
  const i = pages.indexOf(page);
  const prev = pages[i - 1];
  const next = pages[i + 1];
  const source = page.slug ? `docs/${page.slug}.md` : "README.md";
  return (
    <>
      <Nav wide head={page.slug ? `docs/${page.slug}` : "docs"} />
      <div className="mx-auto grid max-w-[90rem] gap-10 px-4 pt-8 pb-24 sm:px-8 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_12rem]">
        <div className="lg:sticky lg:top-20 lg:self-start">
          <Sidebar current={page.slug} />
        </div>
        <main className="min-w-0">
          <h1 className="m-0 max-w-[15ch] text-[2.2rem] leading-[1.03] font-bold tracking-[-0.03em] lg:text-[clamp(3rem,4.6vw,4.3rem)]">
            {page.title}
          </h1>
          {/* Rendered from the repo's own Markdown at build time. */}
          {/* biome-ignore lint/security/noDangerouslySetInnerHtml: our own docs, rendered at build time */}
          <article className="doc mt-8" dangerouslySetInnerHTML={{ __html: page.html }} />
          <div className="mt-16 flex flex-wrap items-center justify-between gap-4 border-t-[1.5px] border-ink pt-4 font-mono text-[0.85rem]">
            {prev ? (
              <a
                className="inline-flex min-h-[44px] items-center text-ink-2 hover:text-ink"
                href={href(prev.slug)}
              >
                ← {prev.label}
              </a>
            ) : (
              <span />
            )}
            <a
              className="inline-flex min-h-[44px] items-center text-muted hover:text-ink"
              href={`${REPO}/edit/main/${source}`}
            >
              edit this page
            </a>
            {next ? (
              <a
                className="inline-flex min-h-[44px] items-center text-ink-2 hover:text-ink"
                href={href(next.slug)}
              >
                {next.label} →
              </a>
            ) : (
              <span />
            )}
          </div>
        </main>
        <OnThisPage page={page} />
      </div>
      <footer className="pb-14">
        <FooterLinks />
      </footer>
    </>
  );
}
