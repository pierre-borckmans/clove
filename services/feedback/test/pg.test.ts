import assert from "node:assert/strict";
import { test } from "node:test";
import { pgStore } from "../src/store.ts";

// Runs against a real database when TEST_DATABASE_URL is set; skipped otherwise.
const url = process.env.TEST_DATABASE_URL;

test("the Postgres store round-trips and triages", { skip: !url }, async () => {
  const store = await pgStore(url as string);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const id = await store.add({
    message: "hi",
    email: null,
    version: "0.1.66",
    os: "macOS",
    installId: "pg-test-install",
    details: "ok",
    screenshot: png,
    ipHash: "h",
  });
  const it = await store.get(id);
  assert.equal(it?.message, "hi");
  assert.equal(it?.hasScreenshot, true);
  assert.deepEqual(new Uint8Array((await store.screenshot(id)) ?? []), png);
  assert.ok((await store.recent("h", "other", new Date(Date.now() - 60_000))) >= 1);
  assert.ok((await store.total(new Date(Date.now() - 60_000))) >= 1);
  assert.ok((await store.list("new", 500)).some((i) => i.id === id));

  const filed = await store.triage(id, { status: "filed", issue: 7, note: "n" });
  assert.equal(filed?.status, "filed");
  assert.equal(filed?.issue, 7);
  // Leaving fields out keeps them.
  const kept = await store.triage(id, { status: "dismissed" });
  assert.equal(kept?.issue, 7);
  assert.equal(kept?.note, "n");
  const cleared = await store.triage(id, { issue: null });
  assert.equal(cleared?.issue, null);
  assert.equal(await store.triage(999_999, { status: "spam" }), null);
  await store.triage(id, { status: "acked" });
  assert.ok(((await store.counts()).acked ?? 0) >= 1);
  await store.close();
  // Schema creation is idempotent.
  await (await pgStore(url as string)).close();
});
