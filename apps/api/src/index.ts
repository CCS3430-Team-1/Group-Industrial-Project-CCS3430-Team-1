import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPrismaClient, isDatabaseUp } from "./db.js";
import { createPrismaUserStore } from "./modules/auth/user-store.js";
import { PrismaContentRepository } from "./modules/content/content.repository.js";
import { ContentService } from "./modules/content/content.service.js";
import { PrismaDonationRepository } from "./modules/donations/donation.repository.js";
import { DonationService } from "./modules/donations/donation.service.js";
import { createPaymentProvider, describePaymentConfig } from "./providers/index.js";

const config = loadConfig();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}
const prisma = createPrismaClient(connectionString);

// loadConfig has already refused the stub provider in production.
const payments = createPaymentProvider(config.payments);
(config.payments.provider === "stub" ? console.warn : console.log)(describePaymentConfig(config.payments));

const app = createApp({
  config,
  users: createPrismaUserStore(prisma),
  donations: new DonationService(new PrismaDonationRepository(prisma), payments),
  content: new ContentService(new PrismaContentRepository(prisma)),
  isDatabaseUp: () => isDatabaseUp(prisma),
});

const server = app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
