import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createPrismaClient, isDatabaseUp } from "./db.js";
import { PrismaAdminRepository } from "./modules/admin/admin.repository.js";
import { AdminService } from "./modules/admin/admin.service.js";
import { createPrismaUserStore } from "./modules/auth/user-store.js";
import { PrismaContentRepository } from "./modules/content/content.repository.js";
import { ContentService } from "./modules/content/content.service.js";
import { PrismaDonationRepository } from "./modules/donations/donation.repository.js";
import { DonationService } from "./modules/donations/donation.service.js";
import { startRenewalScheduler } from "./jobs/renewal-scheduler.js";
import { describeEmailConfig } from "./modules/emails/email-config.js";
import { createSmtpMailer } from "./modules/emails/mailer.js";
import { paidDonationEmails } from "./modules/emails/paid-emails.js";
import { PaymentEventService } from "./modules/payments/payment-events.service.js";
import { PrismaPaymentRepository } from "./modules/payments/payment.repository.js";
import { SubscriptionService } from "./modules/subscriptions/subscription.service.js";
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

console.log(describeEmailConfig(config.email));
// Donor confirmation and WE LEAD notification for every donation that becomes PAID.
const onPaid = paidDonationEmails(createSmtpMailer(config.email), config.email);

const paymentRepository = new PrismaPaymentRepository(prisma);
const paymentEvents = new PaymentEventService(paymentRepository, payments, onPaid);
const subscriptions = new SubscriptionService(paymentRepository, payments, onPaid);

const renewals = config.renewalsEnabled ? startRenewalScheduler(subscriptions) : null;
if (!renewals) console.warn("Renewals: off (RENEWALS_ENABLED=false), monthly donations will not be charged.");

const app = createApp({
  config,
  users: createPrismaUserStore(prisma),
  donations: new DonationService(new PrismaDonationRepository(prisma), payments),
  paymentEvents,
  subscriptions,
  content: new ContentService(new PrismaContentRepository(prisma)),
  admin: new AdminService(new PrismaAdminRepository(prisma)),
  isDatabaseUp: () => isDatabaseUp(prisma),
});

const server = app.listen(config.port, () => {
  console.log(`API running on http://localhost:${config.port}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    renewals?.stop();
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
