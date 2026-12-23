import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { html, raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import { STATUSES, type Status, type Store, type Triage } from "./store.ts";

/** Talks to GitHub; the tests swap in a fake. */
export type GitHub = {
  /** Trades the OAuth code for the login of whoever signed in, or null. */
  login(code: string, redirectUri: string): Promise<string | null>;
};

export type AdminConfig = {
  store: Store;
  clientId: string;
  /** Signs the session cookie. */
  secret: string;
  /** GitHub logins allowed in, compared case-insensitively. */
  logins: string[];
  /** Where GitHub sends people back, e.g. https://feedback.clove.fast. */
  baseUrl: string;
  /** The repo issues are filed in, owner/name. */
  repo: string;
  github: GitHub;
  now?: () => Date;
};

const SESSION = "fb_session";
const STATE = "fb_state";
const DAY = 24 * 3600;
const SESSION_DAYS = 30;

export function githubOAuth(clientId: string, clientSecret: string): GitHub {
  return {
    async login(code, redirectUri) {
      const t = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: redirectUri,
        }),
      });
      const { access_token } = (await t.json()) as { access_token?: string };
      if (!access_token) return null;
      const u = await fetch("https://api.github.com/user", {
        headers: {
          authorization: `Bearer ${access_token}`,
          accept: "application/vnd.github+json",
          "user-agent": "clove-feedback",
        },
      });
      if (!u.ok) return null;
      const { login } = (await u.json()) as { login?: string };
      return login ?? null;
    },
  };
}

function sign(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("base64url");
}

/** `login.expiry.signature`, or null when it's forged or stale. */
function sessionLogin(secret: string, cookie: string | undefined, now: Date): string | null {
  if (!cookie) return null;
  const parts = cookie.split(".");
  if (parts.length !== 3) return null;
  const [login, exp, sig] = parts as [string, string, string];
  const want = Buffer.from(sign(secret, `${login}.${exp}`));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) * 1000 < now.getTime()) return null;
  return login;
}

const LABELS: Record<Status, string> = {
  new: "New",
  acked: "Acked",
  filed: "Filed",
  duplicate: "Duplicate",
  dismissed: "Dismissed",
  spam: "Spam",
};

function ago(iso: string, now: Date): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < DAY) return `${Math.floor(s / 3600)}h ago`;
  if (s < 30 * DAY) return `${Math.floor(s / DAY)}d ago`;
  return new Date(iso).toISOString().slice(0, 10);
}

const CSS = `
:root{color-scheme:dark;--bg:#121514;--panel:#1a1d1b;--line:#ffffff1a;--ink:#e9eee8;--dim:#9aa89f;--accent:#b5ed9f;--warn:#f1ce88;--bad:#f19a88;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Inter","Helvetica Neue",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink)}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
header{display:flex;align-items:center;gap:16px;padding:14px 24px;border-bottom:1px solid var(--line)}
header h1{font-size:15px;margin:0;font-weight:600}header h1 a{color:inherit}header h1 span,.brand{color:var(--accent)}button.small{padding:4px 10px;font-size:13px}
header .who{margin-left:auto;color:var(--dim);font-size:13px;display:flex;gap:12px;align-items:center}
main{max-width:980px;margin:0 auto;padding:24px}
nav.tabs{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:20px}
nav.tabs a{padding:5px 12px;border-radius:999px;color:var(--dim);font-size:13px;border:1px solid transparent}
nav.tabs a:hover{color:var(--ink);text-decoration:none}
nav.tabs a.on{color:var(--ink);border-color:var(--line);background:var(--panel)}
nav.tabs .n{opacity:.6;margin-left:6px;font-variant-numeric:tabular-nums}
ul.list{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:12px;overflow:hidden}
ul.list li+li{border-top:1px solid var(--line)}
ul.list a{display:grid;grid-template-columns:52px 1fr auto;gap:14px;padding:14px 18px;color:var(--ink)}
ul.list a:hover{background:var(--panel);text-decoration:none}
.id{color:var(--dim);font-variant-numeric:tabular-nums}
.msg{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.meta{color:var(--dim);font-size:13px;white-space:nowrap}
.pill{display:inline-block;font-size:12px;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--dim)}
.pill.new{color:var(--accent);border-color:#b5ed9f55}.pill.acked{color:var(--warn);border-color:#f1ce8855}.pill.spam{color:var(--bad)}
.empty{color:var(--dim);padding:48px;text-align:center;border:1px dashed var(--line);border-radius:12px}
.back{display:inline-block;margin-bottom:16px;font-size:13px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px 22px;margin-bottom:16px}
.card h2{font-size:13px;font-weight:600;color:var(--dim);margin:0 0 10px;text-transform:uppercase;letter-spacing:.04em}
.body{white-space:pre-wrap;word-wrap:break-word;font-size:16px;margin:0}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px;margin:0;font-size:14px}dt{color:var(--dim)}dd{margin:0}
pre{margin:0;font:13px/1.5 "SFMono-Regular",Menlo,monospace;color:var(--dim);white-space:pre-wrap}
img.shot{max-width:100%;border-radius:8px;border:1px solid var(--line)}
form.triage{display:grid;gap:14px}
.choices{display:flex;flex-wrap:wrap;gap:6px}
.choices label{cursor:pointer}.choices input{position:absolute;opacity:0;pointer-events:none}
.choices span{display:inline-block;padding:6px 14px;border-radius:8px;border:1px solid var(--line);font-size:14px}
.choices input:checked+span{border-color:var(--accent);color:var(--accent);background:#b5ed9f14}
.choices input:focus-visible+span{outline:2px solid var(--accent);outline-offset:2px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
input[type=number],textarea{background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:inherit}
input[type=number]{width:120px}textarea{width:100%;min-height:70px;resize:vertical}
button,.button{background:var(--accent);color:#102c1c;border:0;border-radius:8px;padding:8px 16px;font:inherit;font-weight:600;cursor:pointer}
.button.ghost,button.ghost{background:transparent;color:var(--ink);border:1px solid var(--line);font-weight:500}
.hint{color:var(--dim);font-size:13px}
.login{max-width:360px;margin:18vh auto;text-align:center}.login h1{font-size:20px;margin:0 0 8px}.login p{color:var(--dim);margin:0 0 24px}
`;

function page(title: string, body: HtmlEscapedString | Promise<HtmlEscapedString>, who?: string) {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} · clove feedback</title>
<link rel="stylesheet" href="/admin/style.css">
</head>
<body>
${
  who
    ? html`<header><h1><a href="/admin"><span>clove</span> feedback</a></h1>
<div class="who">${who}<form method="post" action="/admin/logout"><button class="ghost small">Sign out</button></form></div></header>`
    : ""
}
${body}
</body>
</html>`;
}

function parseTriage(form: Record<string, string | File | (string | File)[]>): Triage {
  const t: Triage = {};
  const s = form.status;
  if (typeof s === "string" && STATUSES.includes(s as Status)) t.status = s as Status;
  const issue = typeof form.issue === "string" ? form.issue.trim().replace(/^#/, "") : "";
  if (issue === "") t.issue = null;
  else if (/^[0-9]{1,9}$/.test(issue) && Number(issue) > 0) t.issue = Number(issue);
  const note = typeof form.note === "string" ? form.note.trim().slice(0, 2000) : "";
  t.note = note === "" ? null : note;
  return t;
}

export function admin(c: AdminConfig) {
  const now = c.now ?? (() => new Date());
  const a = new Hono<{ Variables: { login: string } }>();
  const secure = c.baseUrl.startsWith("https://");
  const callback = `${c.baseUrl}/admin/callback`;
  const allowed = new Set(c.logins.map((l) => l.toLowerCase()));

  a.use(async (ctx, next) => {
    await next();
    ctx.header(
      "content-security-policy",
      "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    ctx.header("x-robots-tag", "noindex, nofollow");
    ctx.header("referrer-policy", "same-origin");
    ctx.header("x-content-type-options", "nosniff");
    ctx.header("cache-control", "no-store");
  });

  a.get("/style.css", (ctx) => ctx.body(CSS, 200, { "content-type": "text/css; charset=utf-8" }));

  a.get("/login", (ctx) => {
    if (!c.clientId) {
      return ctx.html(
        page(
          "Sign in",
          html`<div class="login"><h1>Not set up</h1><p>Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.</p></div>`,
        ),
        503,
      );
    }
    const state = randomBytes(24).toString("base64url");
    setCookie(ctx, STATE, state, {
      httpOnly: true,
      secure,
      sameSite: "Lax",
      path: "/admin",
      maxAge: 600,
    });
    const u = new URL("https://github.com/login/oauth/authorize");
    u.searchParams.set("client_id", c.clientId);
    u.searchParams.set("redirect_uri", callback);
    u.searchParams.set("state", state);
    u.searchParams.set("allow_signup", "false");
    return ctx.redirect(u.toString());
  });

  a.get("/callback", async (ctx) => {
    const state = getCookie(ctx, STATE);
    deleteCookie(ctx, STATE, { path: "/admin" });
    const code = ctx.req.query("code");
    const given = ctx.req.query("state") ?? "";
    const fail = (why: string) =>
      ctx.html(
        page(
          "Sign in",
          html`<div class="login"><h1>Can't sign in</h1><p>${why}</p><a class="button" href="/admin/login">Try again</a></div>`,
        ),
        403,
      );
    if (!code || !state || state.length !== given.length) return fail("The sign-in link expired.");
    if (!timingSafeEqual(Buffer.from(state), Buffer.from(given))) {
      return fail("The sign-in link expired.");
    }
    const login = await c.github.login(code, callback);
    if (!login) return fail("GitHub didn't confirm who you are.");
    if (!allowed.has(login.toLowerCase())) return fail(`${login} can't read feedback.`);
    const exp = Math.floor(now().getTime() / 1000) + SESSION_DAYS * DAY;
    setCookie(ctx, SESSION, `${login}.${exp}.${sign(c.secret, `${login}.${exp}`)}`, {
      httpOnly: true,
      secure,
      sameSite: "Lax",
      path: "/admin",
      maxAge: SESSION_DAYS * DAY,
    });
    return ctx.redirect("/admin");
  });

  a.post("/logout", (ctx) => {
    deleteCookie(ctx, SESSION, { path: "/admin" });
    return ctx.redirect("/admin/login", 303);
  });

  // Everything below needs a session from an allowed login.
  a.use(async (ctx, next) => {
    const login = sessionLogin(c.secret, getCookie(ctx, SESSION), now());
    if (!login || !allowed.has(login.toLowerCase())) {
      if (ctx.req.method !== "GET") return ctx.text("unauthorized", 401);
      return ctx.html(
        page(
          "Sign in",
          html`<div class="login"><h1><span class="brand">clove</span> feedback</h1><p>What people send from the app, the TUI and the CLI.</p><a class="button" href="/admin/login">Sign in with GitHub</a></div>`,
        ),
        401,
      );
    }
    // Cookies are SameSite=Lax already; refuse cross-site posts outright too.
    if (ctx.req.method === "POST") {
      const origin = ctx.req.header("origin");
      if (origin !== new URL(c.baseUrl).origin) return ctx.text("bad origin", 403);
    }
    ctx.set("login", login);
    await next();
  });

  a.get("/", async (ctx) => {
    const q = ctx.req.query("status") ?? "new";
    const status = q === "all" ? null : STATUSES.includes(q as Status) ? (q as Status) : "new";
    const [items, counts] = await Promise.all([c.store.list(status, 200), c.store.counts()]);
    const total = Object.values(counts).reduce((x, y) => x + y, 0);
    const tab = (key: string, label: string, n: number) =>
      html`<a href="/admin?status=${key}" class="${(status ?? "all") === key ? "on" : ""}">${label}<span class="n">${n}</span></a>`;
    const t = now();
    return ctx.html(
      page(
        "Inbox",
        html`<main>
<nav class="tabs">${STATUSES.map((s) => tab(s, LABELS[s], counts[s] ?? 0))}${tab("all", "All", total)}</nav>
${
  items.length === 0
    ? html`<div class="empty">${status === "new" ? "Inbox zero. Nothing new." : "Nothing here."}</div>`
    : html`<ul class="list">${items.map(
        (it) =>
          html`<li><a href="/admin/${it.id}"><span class="id">#${it.id}</span><span class="msg">${it.message}</span><span class="meta">${
            status === null
              ? html`<span class="pill ${it.status}">${LABELS[it.status]}</span> `
              : ""
          }${it.issue ? html`#${it.issue} · ` : ""}${it.hasScreenshot ? "📎 " : ""}${ago(it.createdAt, t)}</span></a></li>`,
      )}</ul>`
}
</main>`,
        ctx.get("login"),
      ),
    );
  });

  a.get("/:id{[0-9]+}", async (ctx) => {
    const id = Number(ctx.req.param("id"));
    const it = await c.store.get(id);
    if (!it)
      return ctx.html(
        page(
          "Not found",
          html`<main><div class="empty">No feedback #${id}.</div></main>`,
          ctx.get("login"),
        ),
        404,
      );
    const issueUrl = new URL(`https://github.com/${c.repo}/issues/new`);
    issueUrl.searchParams.set("labels", "feedback");
    issueUrl.searchParams.set(
      "body",
      `\n\n---\nFrom in-app feedback #${it.id} (clove ${it.version}, ${it.os}).`,
    );
    const choice = (s: Status) =>
      html`<label><input type="radio" name="status" value="${s}"${it.status === s ? raw(" checked") : ""}><span>${LABELS[s]}</span></label>`;
    return ctx.html(
      page(
        `#${it.id}`,
        html`<main>
<a class="back" href="/admin?status=${it.status}">← ${LABELS[it.status]}</a>
<div class="card"><h2>#${it.id} · ${ago(it.createdAt, now())}</h2><p class="body">${it.message}</p></div>
<div class="card"><dl>
<dt>From</dt><dd>${it.email ? html`<a href="mailto:${it.email}">${it.email}</a>` : html`<span class="hint">no email</span>`}</dd>
<dt>Version</dt><dd>${it.version}</dd>
<dt>OS</dt><dd>${it.os}</dd>
<dt>Install</dt><dd><span class="hint">${it.installId}</span></dd>
<dt>Sent</dt><dd>${new Date(it.createdAt).toUTCString()}</dd>
</dl></div>
${it.details ? html`<div class="card"><h2>Details</h2><pre>${it.details}</pre></div>` : ""}
${it.hasScreenshot ? html`<div class="card"><h2>Screenshot</h2><img class="shot" src="/admin/${it.id}/screenshot" alt="Screenshot"></div>` : ""}
<div class="card"><h2>Triage</h2>
<form class="triage" method="post" action="/admin/${it.id}">
<div class="choices">${STATUSES.map(choice)}</div>
<div class="row"><input type="number" name="issue" min="1" placeholder="Issue #" value="${it.issue ?? ""}">
${it.issue ? html`<a href="https://github.com/${c.repo}/issues/${it.issue}" target="_blank" rel="noopener">Open #${it.issue} ↗</a>` : html`<a class="button ghost" href="${issueUrl.toString()}" target="_blank" rel="noopener">Draft an issue ↗</a>`}</div>
<textarea name="note" placeholder="Note to self">${it.note ?? ""}</textarea>
<div class="row"><button>Save</button><span class="hint">Issues are public: write them in your own words, no names or emails.</span></div>
</form></div>
</main>`,
        ctx.get("login"),
      ),
    );
  });

  a.get("/:id{[0-9]+}/screenshot", async (ctx) => {
    const png = await c.store.screenshot(Number(ctx.req.param("id")));
    if (!png) return ctx.text("not found", 404);
    return ctx.body(new Uint8Array(png), 200, { "content-type": "image/png" });
  });

  a.post("/:id{[0-9]+}", async (ctx) => {
    const id = Number(ctx.req.param("id"));
    const it = await c.store.triage(id, parseTriage(await ctx.req.parseBody()));
    if (!it) return ctx.text("not found", 404);
    return ctx.redirect(`/admin/${id}`, 303);
  });

  return a;
}
