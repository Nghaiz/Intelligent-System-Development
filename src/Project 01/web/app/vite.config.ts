import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const API = "http://127.0.0.1:8097";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/static/" : "/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "three"],
  },
  // Gộp sẵn mọi thư viện để trang đang mở không bị nạp lại mỗi khi một trang khác nhập thêm gói mới
  optimizeDeps: { include: [
    "zod", "motion/react", "radix-ui", "cmdk", "vaul", "sonner", "lucide-react", "recharts", "@number-flow/react",
    "three", "@react-three/fiber", "@react-three/drei", "@tanstack/react-query", "react-router",
  ] },
  server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy: { "/api": API, "/static": API } },
  build: {
    outDir: "../static",
    emptyOutDir: true,
    assetsInlineLimit: 0, // CSP không cho phông dạng data:
    chunkSizeWarningLimit: 1600,
  },
}));
