export function SectionNav({ title, links }: { title: string; links: string[][] }) {
  return (
    <nav className="section-nav stem-nav" aria-label={title}>
      <p>{title}</p>
      {links.map(([id, label]) => (
        <a key={id} href={`#${id}`} data-toc={id}>
          {label}
        </a>
      ))}
    </nav>
  );
}
