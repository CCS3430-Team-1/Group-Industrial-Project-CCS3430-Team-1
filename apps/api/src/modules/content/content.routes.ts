import { Router } from "express";
import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES } from "../donations/donation.types.js";
import type { ContentService } from "./content.service.js";

const contentQuerySchema = z.object({
  locale: z.enum(LOCALES, { error: `Must be one of ${LOCALES.join(", ")}.` }).default(DEFAULT_LOCALE),
});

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
