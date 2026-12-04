import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // @welead/ui is linked from packages/ui: use this app's single React copy.
    dedupe: ["react", "react-dom"],
  },
  server: {
    // The API's default page links (STUB_CHECKOUT_URL, CANCEL_PAGE_URL) point here.
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
