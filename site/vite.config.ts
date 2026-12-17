import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  // The desktop app's welcome window (scripts/app-welcome.mjs) ships none of the site's media.
  publicDir: mode === "app-welcome" ? false : "public",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "clove-dev-entry",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html.replace('src="/src/main.ts"', 'src="/src/dev.tsx" blocking="render"'),
      },
    },
  ],
  build: { target: "es2022" },
  // The docs pages read the repo's README.md and docs/, one level up.
  server: { fs: { allow: [".."] } },
}));
