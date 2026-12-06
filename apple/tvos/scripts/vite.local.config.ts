import path from "node:path";
import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      remoteBindings: false,
      inspectorPort: false,
      persistState: { path: process.env.CLUE_TV_WORKER_STATE ?? "../build-tv/worker-state" },
    }),
  ],
  resolve: { alias: { "@": path.resolve("src") } },
});
