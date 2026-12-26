export interface RepeatingJob {
  stop(): void;
}

/**
 * Runs a job in the API process: once after `firstRunMs`, then every
 * `intervalMs`. Runs never overlap, a failed run is logged and the next one
 * still happens, and the timers do not keep the process alive.
 */
export function startRepeatingJob(
  name: string,
  job: () => Promise<void>,
  { firstRunMs, intervalMs }: { firstRunMs: number; intervalMs: number },
): RepeatingJob {
  let running = false;

  const run = async () => {
    if (running) return;
    running = true;
    try {
      await job();
    } catch (err) {
      console.error(`${name} run failed:`, err);
    } finally {
      running = false;
    }
  };

  const first = setTimeout(() => void run(), firstRunMs);
  const timer = setInterval(() => void run(), intervalMs);
  first.unref();
  timer.unref();

  return {
    stop() {
      clearTimeout(first);
      clearInterval(timer);
    },
  };
}
