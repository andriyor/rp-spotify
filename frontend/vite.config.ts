import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1", // Spotify redirect URIs must use a loopback IP, not "localhost"
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
