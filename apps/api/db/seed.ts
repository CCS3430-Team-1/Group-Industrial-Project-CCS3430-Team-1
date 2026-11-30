import "dotenv/config";
import * as argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run seed script when NODE_ENV=production.");
  }

  console.log("Starting seed...");
  const now = new Date();

  // 1. Seed MANAGER and REPORTER users
  const passwordHash = await argon2.hash("ChangeMe123!");
  const seedUsers = [
    { email: "manager@welead.org", role: "MANAGER", active: true },
    { email: "reporter@welead.org", role: "REPORTER", active: true },
  ];

  let managerUserId: string | null = null;

  for (const u of seedUsers) {
    const existing = await prisma.user.findFirst({
      where: { email: u.email },
    });

    const record = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            passwordHash,
            role: u.role,
            active: u.active,
          },
        })
      : await prisma.user.create({
          data: {
            email: u.email,
            passwordHash,
            role: u.role,
            active: u.active,
          },
        });

    if (u.role === "MANAGER") {
      managerUserId = record.id;
    }
  }

  // 2. Seed donor
  const donorEmail = "donor.demo@example.org";
  const existingDonor = await prisma.donor.findFirst({
    where: { email: donorEmail },
  });

  const donor = existingDonor
    ? await prisma.donor.update({
        where: { id: existingDonor.id },
        data: {
          fullName: "Demo Donor",
          newsletterOptIn: true,
          optInAt: now,
          consentTextVersion: "v1.0",
        },
      })
    : await prisma.donor.create({
        data: {
          fullName: "Demo Donor",
          email: donorEmail,
          newsletterOptIn: true,
          optInAt: now,
          consentTextVersion: "v1.0",
        },
      });

  // 3. Seed one-off donation matching contract enums & amount range (500..1000000)
  const donation = await prisma.donation.upsert({
    where: { publicRef: "WL-SEED-0001" },
    update: {
      donorId: donor.id,
      amountCents: 2500,
      currency: "EUR",
      type: "ONE_OFF",
      status: "PAID",
      providerOrderCode: "ORD-SEED-0001",
      providerTransactionId: "TXN-SEED-0001",
      locale: "en",
      paidAt: now,
    },
    create: {
      publicRef: "WL-SEED-0001",
      donorId: donor.id,
      amountCents: 2500,
      currency: "EUR",
      type: "ONE_OFF",
      status: "PAID",
      providerOrderCode: "ORD-SEED-0001",
      providerTransactionId: "TXN-SEED-0001",
      locale: "en",
      paidAt: now,
    },
  });

  // 4. Seed payment event idempotently by deterministic UUID
  const seedEventId = "11111111-1111-4111-8111-111111111101";
  await prisma.paymentEvent.upsert({
    where: { id: seedEventId },
    update: {
      donationId: donation.id,
      providerOrderCode: "ORD-SEED-0001",
      eventType: "payment.succeeded",
      providerTransactionId: "TXN-SEED-0001",
      payload: { source: "seed", currency: "EUR", amountCents: 2500 },
      processedAt: now,
    },
    create: {
      id: seedEventId,
      donationId: donation.id,
      providerOrderCode: "ORD-SEED-0001",
      eventType: "payment.succeeded",
      providerTransactionId: "TXN-SEED-0001",
      payload: { source: "seed", currency: "EUR", amountCents: 2500 },
      processedAt: now,
    },
  });

  // 5. Seed PageContent blocks in 'en' and 'el' (jsonb values)
  const blocks = [
    {
      key: "whyDonate",
      locale: "en",
      value: {
        text: "Your contribution directly supports leadership, mentorship, and community programs across Greece.",
      },
    },
    {
      key: "whyDonate",
      locale: "el",
      value: {
        text: "Η συνεισφορά σας στηρίζει άμεσα προγράμματα καθοδήγησης και δράσεις κοινότητας σε όλη την Ελλάδα.",
      },
    },
    {
      key: "impactNumbers",
      locale: "en",
      value: [
        { label: "Community Initiatives", value: "120+" },
        { label: "Participants Reached", value: "4,500+" },
      ],
    },
    {
      key: "impactNumbers",
      locale: "el",
      value: [
        { label: "Δράσεις Κοινότητας", value: "120+" },
        { label: "Συμμετέχοντες", value: "4.500+" },
      ],
    },
    {
      key: "iban",
      locale: "en",
      value: { iban: "GR0000000000000000000000000" },
    },
    {
      key: "iban",
      locale: "el",
      value: { iban: "GR0000000000000000000000000" },
    },
    {
      key: "accountHolder",
      locale: "en",
      value: { name: "WeLead" },
    },
    {
      key: "accountHolder",
      locale: "el",
      value: { name: "WeLead" },
    },
  ];

  for (const block of blocks) {
    await prisma.contentBlock.upsert({
      where: {
        key_locale: {
          key: block.key,
          locale: block.locale,
        },
      },
      update: {
        value: block.value,
        updatedBy: managerUserId,
      },
      create: {
        key: block.key,
        locale: block.locale,
        value: block.value,
        updatedBy: managerUserId,
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });