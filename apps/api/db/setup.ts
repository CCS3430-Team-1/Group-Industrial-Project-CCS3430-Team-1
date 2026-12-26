import "dotenv/config";
import { createPrismaClient } from "../src/db.js";
import { addDemoData, addMissingContent } from "./setup-data.js";

/**
 * Prepares a new database after the migrations (deploy/compose.yml runs it at every start):
 *   npm run setup                  adds the page content that is missing
 *   npm run setup -- --demo-data   also adds invented donors and donations, for the demo only
 */
async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  const prisma = createPrismaClient(connectionString);
  try {
    console.log(`Page content: ${await addMissingContent(prisma)} blocks added.`);
    if (process.argv.includes("--demo-data")) {
      console.log(`Demo data: ${await addDemoData(prisma, process.env.VIVA_ENV)} donations added.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
