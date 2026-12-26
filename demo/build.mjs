// Builds the online demo into dist/, for GitHub Pages: DEMO_FOLDER=<repository> npm run build
import { cp, mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build, normalizePath } from "vite";

const here = (path) => normalizePath(fileURLToPath(new URL(path, import.meta.url)));
const base = process.env.DEMO_FOLDER ? `/${process.env.DEMO_FOLDER}/` : "/";
const dist = here("dist");

const shared = {
  configFile: false,
  logLevel: "warn",
  define: { __DEMO_BASE__: JSON.stringify(base) },
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: { "node:crypto": here("src/crypto.ts") },
  },
};

const demo = {
  name: "welead-demo",
  // The demo API must be in place before the site starts.
  transform: (code, id) => (id.endsWith("/src/main.tsx") ? `import ${JSON.stringify(here("src/install.ts"))};\n${code}` : undefined),
  // It looks like WE LEAD's own site, so keep it out of search results.
  transformIndexHtml: () => [{ tag: "meta", attrs: { name: "robots", content: "noindex" }, injectTo: "head" }],
};

/** GitHub Pages serves `donation.html` for `/donation`, so every page of a site gets its own copy of index.html. */
async function addPages(site, folder) {
  const routes = await readFile(here(`../apps/${site}/src/routes.ts`), "utf8");
  const paths = [...routes.matchAll(/^ {2}\w+: "\/([\w/-]+)"/gm)].map(([, path]) => path);
  if (paths.length === 0) throw new Error(`No paths found in ${site}.`);
  for (const path of paths) {
    const file = `${folder}/${path}.html`;
    await mkdir(dirname(file), { recursive: true });
    await cp(`${folder}/index.html`, file);
  }
}

async function buildSite(site, sitePath) {
  const folder = `${dist}${sitePath && `/${sitePath}`}`;
  await build({
    ...shared,
    root: here(`../apps/${site}`),
    base: `${base}${sitePath && `${sitePath}/`}`,
    plugins: [demo, react()],
    build: { outDir: folder, emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  });
  await addPages(site, folder);
}

await buildSite("public-web", "");
await buildSite("admin-web", "staff");
await build({
  ...shared,
  root: here("."),
  base,
  plugins: [demo],
  build: {
    outDir: dist,
    emptyOutDir: false,
    target: "es2023",
    rollupOptions: { input: [here("checkout/index.html"), here("inbox/index.html")] },
  },
});
// Any other address: the donation site, which says that the page does not exist.
await cp(`${dist}/index.html`, `${dist}/404.html`);
