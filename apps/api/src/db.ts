import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/**
 * Text to match literally in a case-insensitive Prisma filter. Prisma turns
 * those into ILIKE and passes the wildcards `%` and `_` through.
 */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

export async function isDatabaseUp(prisma: PrismaClient): Promise<boolean> {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}

/**
 * Prisma writes times without their zone, so on a database that is not in
 * UTC they are stored shifted: a payment around midnight would be reported
 * in the wrong month. Throws in that case.
 */
export async function assertDatabaseInUtc(prisma: PrismaClient): Promise<void> {
  const [row] = await prisma.$queryRaw<{ zone: string }[]>`SELECT current_setting('TimeZone') AS zone`;
  if (!/^(Etc\/)?(UTC|UCT|GMT|Universal|Zulu)$/i.test(row?.zone ?? "")) {
    throw new DatabaseTimeZoneError(row?.zone ?? "unknown");
  }
}

export class DatabaseTimeZoneError extends Error {
  constructor(zone: string) {
    super(
      `The database time zone is "${zone}" and must be UTC. ` +
        "Run: ALTER DATABASE <name> SET timezone TO 'UTC'; then restart the API. Times stored before that are shifted.",
    );
    this.name = "DatabaseTimeZoneError";
  }
}
