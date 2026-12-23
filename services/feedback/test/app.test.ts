import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_PER_HOUR, app, PER_HOUR } from "../src/app.ts";
import { memoryStore } from "../src/store.ts";

const ADMIN = { authorization: "Bearer secret" };
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

function setup() {
  const store = memoryStore();
  const a = app({ store, adminToken: "secret", ipSalt: "salt" });
  const req = (path: string, init: RequestInit & { ip?: string } = {}) =>
    a.request(path, {
      ...init,
      headers: {
        "content-type": "application/json",
        "x-real-ip": init.ip ?? "1.2.3.4",
        ...(init.headers as Record<string, string>),
      },
    });
  const send = (body: Record<string, unknown>, ip?: string) =>
    req("/v1/feedback", { method: "POST", body: JSON.stringify({ ...ok, ...body }), ip });
  return { store, req, send };
}

const ok = {
  message: "the map view is great",
  version: "0.1.66",
  os: "macOS 26.3 arm64",
  install_id: "abcd1234-ef",
};

test("stores a message and returns its id", async () => {
  const { send, req } = setup();
  const r = await send({
    email: "a@b.co",
    details: "doctor: ok",
    screenshot: PNG.toString("base64"),
  });
  assert.equal(r.status, 201);
  const { id } = (await r.json()) as { id: number };
  const it = (await (await req(`/v1/admin/feedback/${id}`, { headers: ADMIN })).json()) as Record<
    string,
    unknown
  >;
  assert.equal(it.message, "the map view is great");
  assert.equal(it.email, "a@b.co");
  assert.equal(it.status, "new");
  assert.equal(it.hasScreenshot, true);
  assert.equal(it.ipHash, undefined);
  const png = await req(`/v1/admin/feedback/${id}/screenshot`, { headers: ADMIN });
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await png.arrayBuffer()), PNG);
});

test("rejects what isn't feedback", async () => {
  const { send, req } = setup();
  for (const [body, msg] of [
    [{ message: "  " }, "message is required"],
    [{ message: "x".repeat(5001) }, "message is longer"],
    [{ email: "nope" }, "email"],
    [{ install_id: "x" }, "install_id"],
    [{ version: undefined }, "version is required"],
    [{ screenshot: Buffer.from("GIF89a").toString("base64") }, "PNG"],
  ] as const) {
    const r = await send(body);
    assert.equal(r.status, 400, msg);
    assert.match(((await r.json()) as { error: string }).error, new RegExp(msg));
  }
  const bad = await req("/v1/feedback", { method: "POST", body: "{" });
  assert.equal(bad.status, 400);
});

test("limits each IP and each install", async () => {
  const { send } = setup();
  for (let i = 0; i < PER_HOUR; i++) assert.equal((await send({})).status, 201);
  assert.equal((await send({})).status, 429);
  // Another IP, same install: still limited.
  assert.equal((await send({}, "5.6.7.8")).status, 429);
  // Another IP and install: fine.
  assert.equal((await send({ install_id: "zzzz9999" }, "5.6.7.8")).status, 201);
});

test("stops taking messages when everyone sends too many", async () => {
  const { send, store } = setup();
  for (let i = 0; i < ALL_PER_HOUR; i++) {
    await store.add({
      ...ok,
      installId: `install-${i}`,
      email: null,
      details: null,
      screenshot: null,
      ipHash: `${i}`,
    });
  }
  assert.equal((await send({})).status, 503);
});

test("admin endpoints need the token", async () => {
  const { req } = setup();
  assert.equal((await req("/v1/admin/feedback")).status, 401);
  assert.equal(
    (await req("/v1/admin/feedback", { headers: { authorization: "Bearer nope" } })).status,
    401,
  );
  assert.equal((await req("/v1/admin/feedback", { headers: ADMIN })).status, 200);
});

test("triage moves messages between lists", async () => {
  const { send, req } = setup();
  await send({ message: "one" });
  await send({ message: "two" });
  const list = async (s: string) =>
    (
      (await (await req(`/v1/admin/feedback?status=${s}`, { headers: ADMIN })).json()) as {
        items: { id: number; message: string; issue: number | null; note: string | null }[];
      }
    ).items;
  assert.deepEqual(
    (await list("new")).map((i) => i.message),
    ["one", "two"],
  );

  const r = await req("/v1/admin/feedback/1", {
    method: "PATCH",
    headers: ADMIN,
    body: JSON.stringify({ status: "filed", issue: 210, note: "same as the map bug" }),
  });
  assert.equal(r.status, 200);
  assert.deepEqual(
    (await list("new")).map((i) => i.message),
    ["two"],
  );
  const [filed] = await list("filed");
  assert.equal(filed.issue, 210);
  assert.equal(filed.note, "same as the map bug");

  const bad = await req("/v1/admin/feedback/2", {
    method: "PATCH",
    headers: ADMIN,
    body: JSON.stringify({ status: "done" }),
  });
  assert.equal(bad.status, 400);
  const missing = await req("/v1/admin/feedback/99", {
    method: "PATCH",
    headers: ADMIN,
    body: JSON.stringify({ status: "spam" }),
  });
  assert.equal(missing.status, 404);
});
