import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const migrationsDir = fileURLToPath(new URL("../../db/migrations/", import.meta.url));

export interface TestDatabase {
  pglite: PGlite;
  prisma: PrismaClient;
  /** For another client. Use one connection at a time: PGlite has a single session. */
  url: string;
  /** Empties every table. */
  reset(): Promise<void>;
  close(): Promise<void>;
}

/**
 * Real PostgreSQL (PGlite, in process) with the committed migrations applied,
 * reached by Prisma over a local socket, so no Docker is needed in CI.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  const pglite = await PGlite.create();
  // PGlite takes the time zone of the computer; the API requires UTC (src/db.ts).
  await pglite.exec("SET TIME ZONE 'UTC'");
  const dirs = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const dir of dirs) {
    await pglite.exec(readFileSync(`${migrationsDir}${dir}/migration.sql`, "utf8"));
  }
  const port = 40_000 + Math.floor(Math.random() * 10_000);
  // More than one, so that a client can reconnect while its old connection is closing.
  const server = new PGLiteSocketServer({ db: pglite, port, host: "127.0.0.1", maxConnections: 5 });
  await server.start();
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
  // One connection: PGlite is single-session, and transactions must not interleave.
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, max: 1 }),
  });

  return {
    pglite,
    prisma,
    url,
    reset: () => pglite.exec("TRUNCATE payment_events, donations, subscriptions, donors, content_blocks, users CASCADE").then(() => {}),
    async close() {
      await prisma.$disconnect();
      await server.stop();
      await pglite.close();
    },
  };
}
