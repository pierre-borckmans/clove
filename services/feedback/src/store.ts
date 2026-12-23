import postgres from "postgres";

export const STATUSES = ["new", "acked", "filed", "duplicate", "dismissed", "spam"] as const;
export type Status = (typeof STATUSES)[number];

/** What the app sends. */
export type Submission = {
  message: string;
  email: string | null;
  version: string;
  os: string;
  installId: string;
  details: string | null;
  screenshot: Uint8Array | null;
  ipHash: string;
};

/** A stored message, as the admin endpoints return it (the screenshot has its own). */
export type Item = Omit<Submission, "screenshot" | "ipHash"> & {
  id: number;
  createdAt: string;
  hasScreenshot: boolean;
  status: Status;
  issue: number | null;
  note: string | null;
};

export type Triage = { status?: Status; issue?: number | null; note?: string | null };

export interface Store {
  add(s: Submission): Promise<number>;
  /** Messages since `since` from this IP or this install. */
  recent(ipHash: string, installId: string, since: Date): Promise<number>;
  /** Messages since `since` from anyone. */
  total(since: Date): Promise<number>;
  list(status: Status | null, limit: number): Promise<Item[]>;
  get(id: number): Promise<Item | null>;
  screenshot(id: number): Promise<Uint8Array | null>;
  triage(id: number, t: Triage): Promise<Item | null>;
  /** How many messages have each status. */
  counts(): Promise<Partial<Record<Status, number>>>;
  close(): Promise<void>;
}

const SCHEMA = `
create table if not exists feedback (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  message text not null,
  email text,
  version text not null,
  os text not null,
  install_id text not null,
  details text,
  screenshot bytea,
  ip_hash text not null,
  status text not null default 'new',
  issue integer,
  note text,
  updated_at timestamptz
);
create index if not exists feedback_status on feedback (status, created_at);
create index if not exists feedback_ip on feedback (ip_hash, created_at);
create index if not exists feedback_install on feedback (install_id, created_at);
`;

type Row = {
  id: string;
  created_at: Date;
  message: string;
  email: string | null;
  version: string;
  os: string;
  install_id: string;
  details: string | null;
  has_screenshot: boolean;
  status: Status;
  issue: number | null;
  note: string | null;
};

function item(r: Row): Item {
  return {
    id: Number(r.id),
    createdAt: r.created_at.toISOString(),
    message: r.message,
    email: r.email,
    version: r.version,
    os: r.os,
    installId: r.install_id,
    details: r.details,
    hasScreenshot: r.has_screenshot,
    status: r.status,
    issue: r.issue,
    note: r.note,
  };
}

export async function pgStore(url: string): Promise<Store> {
  const sql = postgres(url, { max: 5 });
  await sql.unsafe(SCHEMA);
  const select = () => sql`id, created_at, message, email, version, os, install_id, details,
    screenshot is not null as has_screenshot, status, issue, note`;
  return {
    async add(s) {
      const [r] = await sql`insert into feedback
        (message, email, version, os, install_id, details, screenshot, ip_hash)
        values (${s.message}, ${s.email}, ${s.version}, ${s.os}, ${s.installId},
          ${s.details}, ${s.screenshot}, ${s.ipHash})
        returning id`;
      return Number(r.id);
    },
    async recent(ipHash, installId, since) {
      const [r] = await sql`select count(*)::int as n from feedback
        where (ip_hash = ${ipHash} or install_id = ${installId}) and created_at > ${since}`;
      return r.n;
    },
    async total(since) {
      const [r] = await sql`select count(*)::int as n from feedback where created_at > ${since}`;
      return r.n;
    },
    async list(status, limit) {
      const rows = status
        ? await sql<Row[]>`select ${select()} from feedback where status = ${status}
            order by created_at limit ${limit}`
        : await sql<
            Row[]
          >`select ${select()} from feedback order by created_at desc limit ${limit}`;
      return rows.map(item);
    },
    async get(id) {
      const [r] = await sql<Row[]>`select ${select()} from feedback where id = ${id}`;
      return r ? item(r) : null;
    },
    async screenshot(id) {
      const [r] = await sql`select screenshot from feedback where id = ${id}`;
      return r?.screenshot ?? null;
    },
    async triage(id, t) {
      const [r] = await sql<Row[]>`update feedback set
          status = coalesce(${t.status ?? null}, status),
          issue = ${t.issue === undefined ? sql`issue` : t.issue},
          note = ${t.note === undefined ? sql`note` : t.note},
          updated_at = now()
        where id = ${id}
        returning ${select()}`;
      return r ? item(r) : null;
    },
    async counts() {
      const rows = await sql<{ status: Status; n: number }[]>`select status, count(*)::int as n
        from feedback group by status`;
      return Object.fromEntries(rows.map((r) => [r.status, r.n]));
    },
    async close() {
      await sql.end();
    },
  };
}

/** For the tests: the same behaviour, in memory. */
export function memoryStore(): Store {
  type Stored = Submission & { id: number; createdAt: Date } & Required<Triage>;
  const rows: Stored[] = [];
  const view = (r: Stored): Item => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    message: r.message,
    email: r.email,
    version: r.version,
    os: r.os,
    installId: r.installId,
    details: r.details,
    hasScreenshot: r.screenshot !== null,
    status: r.status as Status,
    issue: r.issue ?? null,
    note: r.note ?? null,
  });
  return {
    async add(s) {
      const id = rows.length + 1;
      rows.push({ ...s, id, createdAt: new Date(), status: "new", issue: null, note: null });
      return id;
    },
    async recent(ipHash, installId, since) {
      return rows.filter(
        (r) => (r.ipHash === ipHash || r.installId === installId) && r.createdAt > since,
      ).length;
    },
    async total(since) {
      return rows.filter((r) => r.createdAt > since).length;
    },
    async list(status, limit) {
      const all = status ? rows.filter((r) => r.status === status) : [...rows].reverse();
      return all.slice(0, limit).map(view);
    },
    async get(id) {
      const r = rows.find((x) => x.id === id);
      return r ? view(r) : null;
    },
    async screenshot(id) {
      return rows.find((x) => x.id === id)?.screenshot ?? null;
    },
    async triage(id, t) {
      const r = rows.find((x) => x.id === id);
      if (!r) return null;
      if (t.status) r.status = t.status;
      if (t.issue !== undefined) r.issue = t.issue;
      if (t.note !== undefined) r.note = t.note;
      return view(r);
    },
    async counts() {
      const out: Partial<Record<Status, number>> = {};
      for (const r of rows) out[r.status as Status] = (out[r.status as Status] ?? 0) + 1;
      return out;
    },
    async close() {},
  };
}
