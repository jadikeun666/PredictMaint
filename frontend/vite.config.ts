/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: "http://localhost:8000" },
      "/ws": { target: "ws://localhost:8001", ws: true },
    },
  },
  test: {
    environment: "happy-dom",
    globals: true,
    include: ["tests/**/*.test.{ts,tsx}"],
    // Vitest mengosongkan isi CSS secara bawaan; tes token perlu teks aslinya.
    css: { include: [/tokens\.css/] },
  },
});
