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
        <div className="flex items-center gap-5 font-mono text-[0.85rem] sm:gap-7">
          <DocsLink />
          <BenchLink />
          <GithubLink />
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
