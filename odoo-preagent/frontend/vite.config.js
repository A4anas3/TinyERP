import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  optimizeDeps: {
    entries: ["index.html"],
    include: ["@a2ui/react", "@a2ui/web_core", "@a2ui/web_core/catalogs/basic/v1", "@a2ui/web_core/v1_0"],
  },
});
