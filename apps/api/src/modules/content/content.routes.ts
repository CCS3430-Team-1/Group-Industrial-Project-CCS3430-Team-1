import { Router } from "express";
import { contentQuerySchema, contentUpdateSchema } from "./content.schema.js";
import type { ContentService } from "./content.service.js";

/** Public page content (operation `getContent` in the contract). */
export function contentRoutes(service: ContentService): Router {
  const router = Router();

  router.get("/content", async (req, res) => {
    const { locale } = contentQuerySchema.parse(req.query);
    const content = await service.getPageContent(locale);
    // Same for every visitor and changed rarely, so let browsers and the proxy
    // keep it briefly. An admin edit shows up within a minute.
    res.set("Cache-Control", "public, max-age=60").json(content);
  });

  return router;
}

/** Content editing for managers. Mounted under `/admin`, after the MANAGER-only guard in app.ts. */
export function adminContentRoutes(service: ContentService): Router {
  const router = Router();

  // getAdminContent
  router.get("/content", async (req, res) => {
    const { locale } = contentQuerySchema.parse(req.query);
    res.json(await service.getPageContent(locale));
  });

  // updateContent
  router.put("/content", async (req, res) => {
    const input = contentUpdateSchema.parse(req.body);
    // The guard has set req.user.
    res.json(await service.updatePageContent(input, req.user!.id));
  });

  return router;
}
