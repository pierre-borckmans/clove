export type PrSpec = { number: number; repo: string | null };

// Mirrors clove-core's parse_pr_spec for the dialog's preview; the core
// parses it again and fetches it from the remote on a URL's repository.
export function prSpec(input: string): PrSpec | null {
  const q = input.trim();
  const short = /^pr:#?(\d+)$/.exec(q);
  if (short) return { number: Number(short[1]), repo: null };
  const url = /^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)\/([^/?#]+)\/pull\/(\d+)(?:[/?#].*)?$/i.exec(q);
  if (url) return { number: Number(url[3]), repo: `${url[1]}/${url[2]}` };
  return null;
}
