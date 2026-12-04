import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/**
 * /api goes to the API in development, as the Nginx web container does in
 * Docker Compose. `npm run dev` uses the real API (apps/api, port 3000);
 * `npm run dev:mock` uses the Prism mock server (port 4010), which serves the
 * contract's examples without the /api/v1 prefix. API_PROXY_TARGET overrides either.
 */
export default defineConfig(({ mode }) => {
  const mock = mode === "mock";
  const target = process.env.API_PROXY_TARGET ?? (mock ? "http://localhost:4010" : "http://localhost:3000");

  return {
    plugins: [react()],
    resolve: {
      // @welead/ui is linked from packages/ui: use this app's single React copy.
      dedupe: ["react", "react-dom"],
    },
    server: {
      // The API's default page links (STUB_CHECKOUT_URL, CANCEL_PAGE_URL) point here.
      port: 5173,
      strictPort: true,
      proxy: {
        "/api": {
          target,
          changeOrigin: true,
          rewrite: mock ? (path) => path.replace(/^\/api\/v1/, "") : undefined,
        },
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test/setup.ts"],
    },
  };
});
