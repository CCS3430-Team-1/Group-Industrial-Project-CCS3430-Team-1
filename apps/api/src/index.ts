import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPrismaUserStore } from "./modules/auth/user-store.js";

const config = loadConfig();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const app = createApp({ config, users: createPrismaUserStore(prisma) });

app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
});
