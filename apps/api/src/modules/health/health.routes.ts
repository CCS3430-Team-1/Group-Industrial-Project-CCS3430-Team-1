import { Router } from "express";
import { ApiError } from "../../http/errors.js";

/** `getHealth` in the contract: 200 when the API and the database are up. */
export function healthRoutes(isDatabaseUp: () => Promise<boolean>): Router {
  const router = Router();

  router.get("/health", async (_req, res) => {
    const up = await isDatabaseUp().catch(() => false);
    if (!up) throw new ApiError(503, "DATABASE_UNAVAILABLE", "The database is not reachable.");
    res.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  return router;
}
