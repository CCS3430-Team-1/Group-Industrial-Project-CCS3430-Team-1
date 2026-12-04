import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPrismaClient, isDatabaseUp } from "./db.js";
import { createPrismaUserStore } from "./modules/auth/user-store.js";
import { PrismaContentRepository } from "./modules/content/content.repository.js";
import { ContentService } from "./modules/content/content.service.js";
import { PrismaDonationRepository } from "./modules/donations/donation.repository.js";
import { DonationService } from "./modules/donations/donation.service.js";
import { StubPaymentProvider } from "./providers/stub/stub-provider.js";

const config = loadConfig();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}
const prisma = createPrismaClient(connectionString);

// Until the Viva provider exists (T11, #22) only the stub is available, and
// it must never take real donations.
if (config.production) {
  throw new Error("No payment provider is configured for production (the stub provider is development-only).");
}
console.warn("Using the stub payment provider: no real payments will be taken.");
const payments = new StubPaymentProvider(config.stubCheckoutUrl);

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
