import type { DonorCleanup } from "../modules/donors/donor-cleanup.js";
import { startRepeatingJob, type RepeatingJob } from "./repeat.js";

const CLEANUP_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Runs the clean-up of old donor data a minute after start-up, then every day. Logs counts, never who. */
export function startDonorCleanupScheduler(
  cleanup: DonorCleanup,
  options: { intervalMs?: number; firstRunMs?: number } = {},
): RepeatingJob {
  const run = async () => {
    const { deleted, anonymised } = await cleanup.run();
    if (deleted || anonymised) console.log(`Donor clean-up: ${deleted} deleted, ${anonymised} made anonymous.`);
  };

  return startRepeatingJob("Donor clean-up", run, {
    firstRunMs: options.firstRunMs ?? 60_000,
    intervalMs: options.intervalMs ?? CLEANUP_INTERVAL_MS,
  });
}
