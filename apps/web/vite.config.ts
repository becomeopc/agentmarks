import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/agentmarks/",
  plugins: [tailwindcss(), react()],
  build: {
    outDir: resolve(__dirname, "../relay/public/agentmarks"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        privacy: resolve(__dirname, "privacy/index.html"),
        install: resolve(__dirname, "install/index.html"),
      },
    },
  },
});
