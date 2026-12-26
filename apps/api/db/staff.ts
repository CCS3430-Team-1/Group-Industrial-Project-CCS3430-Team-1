import "dotenv/config";
import { ZodError } from "zod";
import { createPrismaClient } from "../src/db.js";
import { deactivateStaffAccount, setStaffAccount } from "../src/modules/auth/staff-accounts.js";

const USAGE = `Usage:
  npm run staff -- set <e-mail> <MANAGER|REPORTER>   create an account, or reset its password and role
  npm run staff -- deactivate <e-mail>               turn an account off`;

async function main() {
  const [command, email, role] = process.argv.slice(2);
  const isSet = command === "set" && email && role;
  if (!isSet && !(command === "deactivate" && email)) throw new Error(USAGE);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set.");
  const prisma = createPrismaClient(connectionString);
  try {
    if (isSet) {
      const account = await setStaffAccount(prisma, email, role);
      console.log(`${account.created ? "Created" : "Updated"} ${account.email} (${role}).`);
      console.log(`Password: ${account.password}`);
      console.log("It is shown only this once. Send it over a safe channel and keep it in a password manager.");
    } else if (await deactivateStaffAccount(prisma, email)) {
      console.log(`Deactivated ${email}.`);
    } else {
      throw new Error(`There is no staff account for ${email}.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof ZodError ? err.issues.map((i) => i.message).join("\n") : err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
