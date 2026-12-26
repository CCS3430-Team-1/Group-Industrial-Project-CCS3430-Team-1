import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __DEMO_BASE__: JSON.stringify("/demo/") },
  resolve: { alias: { "node:crypto": fileURLToPath(new URL("src/crypto.ts", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"] },
});
