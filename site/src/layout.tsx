// What every page shares: the header with the current page as HEAD, and the footer links.
import type { ReactNode } from "react";
import { REPO } from "./components";
import { BookIcon, ChartIcon, GithubIcon } from "./icons";
import { Mark } from "./visuals";

function IconLink({
  href,
  icon,
  children,
}: {
  href: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <a
      className="inline-flex min-h-[44px] items-center gap-2 leading-none text-ink-2 no-underline transition-colors hover:text-ink hover:underline"
      href={href}
    >
      <span className="link-icon flex max-[480px]:hidden">{icon}</span>
      {children}
    </a>
  );
}

export function DocsLink() {
  return (
    <IconLink href="/docs/" icon={<BookIcon />}>
      docs
    </IconLink>
  );
}

export function BenchLink({ label = "benchmarks" }: { label?: string }) {
  return (
    <IconLink href="/benchmarks/" icon={<ChartIcon />}>
      {label}
    </IconLink>
  );
}

export function GithubLink({ label = "github" }: { label?: string }) {
  return (
    <IconLink href={REPO} icon={<GithubIcon />}>
      {label}
    </IconLink>
  );
}

/** Light or dark, once JS runs. Shows the mode it switches to. */
function ThemeSwitch() {
  return (
    <button
      type="button"
      data-theme-switch
      hidden
      aria-label="Dark mode"
      aria-pressed="false"
      className="theme-switch -mr-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-ink-2 hover:text-ink"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
      </svg>
    </button>
  );
}

/** The header. `head` names the page as a ref, the way git names HEAD. */
export function Nav({ wide = false, head = "main" }: { wide?: boolean; head?: string }) {
  return (
    <header className="site-head">
      <nav
        className={`mx-auto flex min-h-[60px] items-center justify-between gap-4 px-4 sm:px-8 ${wide ? "max-w-[90rem]" : "max-w-[84rem]"}`}
      >
        <div className="flex min-w-0 items-center gap-4">
          <a
            href="/"
            className="flex min-h-[44px] items-center gap-2 text-[1.3rem] font-bold tracking-[-0.02em] text-ink"
          >
            <Mark size={26} /> clove
          </a>
          <span className="ref text-[0.75rem] text-ink max-sm:hidden">HEAD → {head}</span>
        </div>
        <div className="flex items-center gap-4 font-mono text-[0.85rem] sm:gap-7">
          <DocsLink />
          <BenchLink />
          <GithubLink />
          <ThemeSwitch />
        </div>
      </nav>
    </header>
  );
}

export function FooterLinks() {
  return (
    <div className="flex flex-wrap justify-center gap-x-8 gap-y-1 font-mono text-[0.85rem]">
      <GithubLink label="github.com/pierre-borckmans/clove" />
      <DocsLink />
      <BenchLink />
      <span className="flex items-center text-muted">MIT</span>
    </div>
  );
}
