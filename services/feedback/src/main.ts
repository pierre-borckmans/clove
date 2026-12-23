import { createHmac } from "node:crypto";
import { serve } from "@hono/node-server";
import { githubOAuth } from "./admin.ts";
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
const adminToken = url ? need("ADMIN_TOKEN") : (process.env.ADMIN_TOKEN ?? "dev");
const clientId = process.env.GITHUB_CLIENT_ID ?? "";
const server = serve({
  fetch: app({
    store,
    adminToken,
    ipSalt: url ? need("IP_SALT") : "dev",
    page: {
      clientId,
      github: githubOAuth(clientId, process.env.GITHUB_CLIENT_SECRET ?? ""),
      // Rotating ADMIN_TOKEN signs everyone out of the page too.
      secret: createHmac("sha256", adminToken).update("admin-session").digest("hex"),
      logins: (process.env.ADMIN_LOGINS ?? "pierre-borckmans").split(",").map((l) => l.trim()),
      baseUrl: process.env.BASE_URL ?? `http://localhost:${port}`,
      repo: "pierre-borckmans/clove",
    },
  }).fetch,
  port,
});
console.log(`feedback on :${port}${url ? "" : " (in memory)"}`);

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => server.close(() => void store.close().then(() => process.exit(0))));
}
