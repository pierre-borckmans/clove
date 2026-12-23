import { createHash, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { type AdminConfig, admin as adminPage } from "./admin.ts";
import { STATUSES, type Status, type Store, type Submission, type Triage } from "./store.ts";

export type Config = {
  store: Store;
  /** Bearer token for the admin endpoints. */
  adminToken: string;
  /** Mixed into IP hashes, so stored hashes can't be reversed by trying every IP. */
  ipSalt: string;
  now?: () => Date;
  /** The signed-in admin page at /admin; left out, there's none. */
  page?: Omit<AdminConfig, "store" | "now">;
};

const HOUR = 3600_000;
/** Per IP or install. */
export const PER_HOUR = 5;
export const PER_DAY = 20;
/** From everyone: past this, the service refuses new messages for a while. */
export const ALL_PER_HOUR = 300;

const MAX_MESSAGE = 5000;
const MAX_DETAILS = 20_000;
const MAX_SCREENSHOT = 4 * 1024 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

class Invalid extends Error {}

function text(v: unknown, name: string, max: number, required: true): string;
function text(v: unknown, name: string, max: number, required: false): string | null;
function text(v: unknown, name: string, max: number, required: boolean): string | null {
  if (v === undefined || v === null || (typeof v === "string" && v.trim() === "")) {
    if (required) throw new Invalid(`${name} is required`);
    return null;
  }
  if (typeof v !== "string") throw new Invalid(`${name} must be a string`);
  if (v.length > max) throw new Invalid(`${name} is longer than ${max} characters`);
  return v.trim();
}

function screenshot(v: unknown): Uint8Array | null {
  const b64 = text(v, "screenshot", Math.ceil((MAX_SCREENSHOT * 4) / 3) + 4, false);
  if (!b64) return null;
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length > MAX_SCREENSHOT) throw new Invalid("screenshot is larger than 4 MB");
  if (!PNG.every((b, i) => bytes[i] === b)) throw new Invalid("screenshot must be a PNG");
  return bytes;
}

/** Validates what the app sent; throws `Invalid` with a message for the user. */
export function parse(body: unknown, ipHash: string): Submission {
  if (typeof body !== "object" || body === null) throw new Invalid("expected a JSON object");
  const b = body as Record<string, unknown>;
  const email = text(b.email, "email", 254, false);
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) throw new Invalid("email doesn't look right");
  const installId = text(b.install_id, "install_id", 64, true);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(installId)) throw new Invalid("install_id is malformed");
  return {
    message: text(b.message, "message", MAX_MESSAGE, true),
    email,
    version: text(b.version, "version", 64, true),
    os: text(b.os, "os", 128, true),
    installId,
    details: text(b.details, "details", MAX_DETAILS, false),
    screenshot: screenshot(b.screenshot),
    ipHash,
  };
}

function clientIp(h: (name: string) => string | undefined): string {
  // Railway's proxy sets both; the first X-Forwarded-For entry is the client.
  return h("x-real-ip") ?? h("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

function sameToken(given: string, want: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(want).digest();
  return timingSafeEqual(a, b);
}

function triage(body: unknown): Triage {
  if (typeof body !== "object" || body === null) throw new Invalid("expected a JSON object");
  const b = body as Record<string, unknown>;
  const t: Triage = {};
  if (b.status !== undefined) {
    if (!STATUSES.includes(b.status as Status)) {
      throw new Invalid(`status must be one of ${STATUSES.join(", ")}`);
    }
    t.status = b.status as Status;
  }
  if (b.issue !== undefined) {
    if (b.issue !== null && !(Number.isInteger(b.issue) && (b.issue as number) > 0)) {
      throw new Invalid("issue must be a positive integer or null");
    }
    t.issue = b.issue as number | null;
  }
  if (b.note !== undefined) t.note = text(b.note, "note", 2000, false);
  return t;
}

export function app(c: Config): Hono {
  const now = c.now ?? (() => new Date());
  const api = new Hono();

  api.onError((err, ctx) => {
    if (err instanceof Invalid) return ctx.json({ error: err.message }, 400);
    console.error(err);
    return ctx.json({ error: "something went wrong on our side" }, 500);
  });

  api.get("/health", (ctx) => ctx.text("ok"));

  api.post(
    "/v1/feedback",
    bodyLimit({
      maxSize: 6 * 1024 * 1024,
      onError: (ctx) => ctx.json({ error: "too large" }, 413),
    }),
    async (ctx) => {
      const ip = clientIp((n) => ctx.req.header(n));
      const ipHash = createHash("sha256").update(`${c.ipSalt}:${ip}`).digest("hex");
      const body = await ctx.req.json().catch(() => {
        throw new Invalid("expected a JSON object");
      });
      const s = parse(body, ipHash);
      const t = now().getTime();
      if ((await c.store.total(new Date(t - HOUR))) >= ALL_PER_HOUR) {
        return ctx.json({ error: "feedback is busy right now, try again in an hour" }, 503);
      }
      if (
        (await c.store.recent(ipHash, s.installId, new Date(t - HOUR))) >= PER_HOUR ||
        (await c.store.recent(ipHash, s.installId, new Date(t - 24 * HOUR))) >= PER_DAY
      ) {
        return ctx.json({ error: "that's a lot of feedback at once, try again later" }, 429);
      }
      const id = await c.store.add(s);
      return ctx.json({ id }, 201);
    },
  );

  const admin = new Hono();
  admin.use(async (ctx, next) => {
    const auth = ctx.req.header("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!c.adminToken || !token || !sameToken(token, c.adminToken)) {
      return ctx.json({ error: "unauthorized" }, 401);
    }
    await next();
  });
  admin.get("/", async (ctx) => {
    const status = ctx.req.query("status") ?? null;
    if (status !== null && !STATUSES.includes(status as Status)) {
      throw new Invalid(`status must be one of ${STATUSES.join(", ")}`);
    }
    const limit = Math.min(Math.max(Number(ctx.req.query("limit") ?? 100) || 100, 1), 500);
    return ctx.json({ items: await c.store.list(status as Status | null, limit) });
  });
  admin.get("/:id{[0-9]+}", async (ctx) => {
    const it = await c.store.get(Number(ctx.req.param("id")));
    return it ? ctx.json(it) : ctx.json({ error: "not found" }, 404);
  });
  admin.get("/:id{[0-9]+}/screenshot", async (ctx) => {
    const png = await c.store.screenshot(Number(ctx.req.param("id")));
    if (!png) return ctx.json({ error: "not found" }, 404);
    return ctx.body(new Uint8Array(png), 200, { "content-type": "image/png" });
  });
  admin.patch("/:id{[0-9]+}", async (ctx) => {
    const body = await ctx.req.json().catch(() => {
      throw new Invalid("expected a JSON object");
    });
    const it = await c.store.triage(Number(ctx.req.param("id")), triage(body));
    return it ? ctx.json(it) : ctx.json({ error: "not found" }, 404);
  });
  api.route("/v1/admin/feedback", admin);
  if (c.page) api.route("/admin", adminPage({ ...c.page, store: c.store, now: c.now }));

  return api;
}
