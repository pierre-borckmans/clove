import { serve } from "@hono/node-server";
import { app } from "./app.ts";
import { memoryStore, pgStore } from "./store.ts";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set`);
  return v;
}

// Without DATABASE_URL (local runs) messages live in memory until exit.
const url = process.env.DATABASE_URL;
const store = url ? await pgStore(url) : memoryStore();
const port = Number(process.env.PORT ?? 8787);
const server = serve({
  fetch: app({
    store,
    adminToken: url ? need("ADMIN_TOKEN") : (process.env.ADMIN_TOKEN ?? "dev"),
    ipSalt: url ? need("IP_SALT") : "dev",
  }).fetch,
  port,
});
console.log(`feedback on :${port}${url ? "" : " (in memory)"}`);

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => server.close(() => void store.close().then(() => process.exit(0))));
}
