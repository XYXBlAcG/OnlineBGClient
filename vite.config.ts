import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { developmentPorts } from "./src/shared/development";
const page = (name: string) => fileURLToPath(new URL(name, import.meta.url));
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    port: mode === "phone" ? developmentPorts.phone : developmentPorts.desktop,
    strictPort: true,
  },
  clearScreen: false,
  build: {
    rollupOptions: {
      input: {
        main: page("./index.html"),
        "diorama-editor": page("./diorama-editor.html"),
      },
    },
  },
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", ".tmp/**", ".delegate-dev/**"],
  },
}));
