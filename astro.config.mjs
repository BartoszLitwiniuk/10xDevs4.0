// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import vercel from "@astrojs/vercel";

// https://astro.build/config
export default defineConfig({
  output: "server",
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
  },
  adapter: vercel({ maxDuration: 60 }),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // OpenAI API key for plan import; without it the app runs and import is unavailable.
      OPENAI_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      // Password API (POST /api/auth/signup|signin) is for CI/local smoke only; off unless set to true.
      ALLOW_PASSWORD_AUTH: envField.boolean({ context: "server", access: "secret", default: false }),
    },
  },
});
