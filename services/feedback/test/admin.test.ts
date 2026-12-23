import assert from "node:assert/strict";
import { test } from "node:test";
import { app } from "../src/app.ts";
import { memoryStore } from "../src/store.ts";

const BASE = "https://feedback.example";

function setup(githubLogin: string | null = "Pierre-Borckmans") {
  const store = memoryStore();
  let clock = new Date("2026-12-23T12:00:00Z");
  const a = app({
    store,
    adminToken: "secret",
    ipSalt: "salt",
    now: () => clock,
    page: {
      clientId: "client",
      secret: "session-secret",
      logins: ["pierre-borckmans"],
      baseUrl: BASE,
      repo: "owner/repo",
      github: { login: async (code) => (code === "good" ? githubLogin : null) },
    },
  });
  const req = (path: string, init: RequestInit = {}) => a.request(`${BASE}${path}`, init);
  /** Runs the whole GitHub round trip and returns the session cookie. */
  const signIn = async (code = "good") => {
    const start = await req("/admin/login");
    assert.equal(start.status, 302);
    const to = new URL(start.headers.get("location") ?? "");
    assert.equal(to.origin, "https://github.com");
    assert.equal(to.searchParams.get("redirect_uri"), `${BASE}/admin/callback`);
    const state = to.searchParams.get("state") ?? "";
    const stateCookie = (start.headers.get("set-cookie") ?? "").split(";")[0];
    const back = await req(`/admin/callback?code=${code}&state=${state}`, {
      headers: { cookie: stateCookie ?? "" },
    });
    const session = back.headers.getSetCookie().find((c) => c.startsWith("fb_session=")) ?? "";
    return { back, cookie: session.split(";")[0] ?? "", setCookie: session };
  };
  const later = (ms: number) => {
    clock = new Date(clock.getTime() + ms);
  };
  return { store, req, signIn, later };
}

const sub = {
  message: "<script>alert(1)</script> the list is slow",
  email: "someone@example.com",
  version: "0.1.66",
  os: "macOS",
  installId: "abcd1234",
  details: null,
  screenshot: null,
  ipHash: "h",
};

test("the page asks to sign in, and the API stays bearer-only", async () => {
  const { req } = setup();
  const r = await req("/admin");
  assert.equal(r.status, 401);
  assert.match(await r.text(), /Sign in with GitHub/);
  assert.equal(r.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(r.headers.get("content-security-policy") ?? "", /default-src 'none'/);
  assert.equal((await req("/admin/1/screenshot")).status, 401);
});

test("an allowed GitHub login gets in and sees the inbox, escaped", async () => {
  const { req, signIn, store } = setup();
  await store.add(sub);
  const { back, cookie, setCookie } = await signIn();
  assert.equal(back.status, 302);
  assert.equal(back.headers.get("location"), "/admin");
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  const inbox = await req("/admin", { headers: { cookie } });
  assert.equal(inbox.status, 200);
  const body = await inbox.text();
  assert.match(body, /&lt;script&gt;/);
  assert.doesNotMatch(body, /<script>/);
  const one = await req("/admin/1", { headers: { cookie } });
  assert.match(await one.text(), /someone@example\.com/);
});

test("other GitHub logins, bad codes and bad state are turned away", async () => {
  const other = setup("someone-else");
  const r = await other.signIn();
  assert.equal(r.back.status, 403);
  assert.equal(r.cookie.startsWith("fb_session="), false);

  const { req, signIn } = setup();
  assert.equal((await signIn("bad")).back.status, 403);
  const start = await req("/admin/login");
  const cookie = (start.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const forged = await req("/admin/callback?code=good&state=nope", { headers: { cookie } });
  assert.equal(forged.status, 403);
  const noCookie = await req(
    `/admin/callback?code=good&state=${new URL(start.headers.get("location") ?? "").searchParams.get("state")}`,
  );
  assert.equal(noCookie.status, 403);
});

test("forged and expired sessions don't work", async () => {
  const { req, signIn, later } = setup();
  const { cookie } = await signIn();
  const [name, value] = cookie.split("=") as [string, string];
  const [login, exp, sig] = value.split(".") as [string, string, string];
  const tries = [
    `${name}=${login}.${Number(exp) + 999999}.${sig}`,
    `${name}=someone-else.${exp}.${sig}`,
    `${name}=${login}.${exp}.${sig.slice(0, -2)}xx`,
    `${name}=${login}.${exp}`,
  ];
  for (const c of tries)
    assert.equal((await req("/admin", { headers: { cookie: c } })).status, 401, c);
  later(31 * 24 * 3600 * 1000);
  assert.equal((await req("/admin", { headers: { cookie } })).status, 401);
});

test("triage works from the page, and only from the same origin", async () => {
  const { req, signIn, store } = setup();
  await store.add(sub);
  const { cookie } = await signIn();
  const form = new URLSearchParams({ status: "filed", issue: "#42", note: "dup of the perf one" });
  const post = (origin?: string) =>
    req("/admin/1", {
      method: "POST",
      body: form,
      headers: {
        cookie,
        "content-type": "application/x-www-form-urlencoded",
        ...(origin ? { origin } : {}),
      },
    });
  assert.equal((await post("https://evil.example")).status, 403);
  assert.equal((await post()).status, 403);
  assert.equal((await store.get(1))?.status, "new");
  const ok = await post(BASE);
  assert.equal(ok.status, 303);
  const it = await store.get(1);
  assert.equal(it?.status, "filed");
  assert.equal(it?.issue, 42);
  assert.equal(it?.note, "dup of the perf one");
  const page = await (await req("/admin/1", { headers: { cookie } })).text();
  assert.match(page, /issues\/42/);
});

test("acked is a status, and the tabs count each one", async () => {
  const { req, signIn, store } = setup();
  await store.add(sub);
  await store.add(sub);
  await store.triage(2, { status: "acked" });
  const { cookie } = await signIn();
  const body = await (await req("/admin?status=acked", { headers: { cookie } })).text();
  assert.match(body, /New<span class="n">1<\/span>/);
  assert.match(body, /Acked<span class="n">1<\/span>/);
  const api = await req("/v1/admin/feedback/1", {
    method: "PATCH",
    body: JSON.stringify({ status: "acked" }),
    headers: { authorization: "Bearer secret", "content-type": "application/json" },
  });
  assert.equal(api.status, 200);
});

test("signing out clears the session cookie", async () => {
  const { req, signIn } = setup();
  const { cookie } = await signIn();
  const out = await req("/admin/logout", { method: "POST", headers: { cookie, origin: BASE } });
  assert.equal(out.status, 303);
  assert.match(out.headers.get("set-cookie") ?? "", /fb_session=;/);
});
