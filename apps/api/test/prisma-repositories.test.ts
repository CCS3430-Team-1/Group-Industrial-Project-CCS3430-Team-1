import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaContentRepository } from "../src/modules/content/content.repository.js";
import { ContentService } from "../src/modules/content/content.service.js";
import { assertDatabaseInUtc } from "../src/db.js";
import { PrismaDonationRepository } from "../src/modules/donations/donation.repository.js";
import type { NewPendingDonation } from "../src/modules/donations/donation.types.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";

/**
 * Runs the Prisma repositories against real PostgreSQL (PGlite, in process)
 * with the committed migrations applied, so no Docker is needed in CI.
 */

let db: TestDatabase;
let prisma: PrismaClient;

beforeAll(async () => {
  db = await startTestDatabase();
  prisma = db.prisma;
});

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.reset();
});

const pending = (overrides: Partial<NewPendingDonation> & { ref: string }): NewPendingDonation => ({
  publicRef: overrides.ref,
  placeholderOrderCode: `pending:${overrides.ref}`,
  amountCents: 2000,
  type: "ONE_OFF",
  locale: "en",
  ...overrides,
  donor: {
    fullName: "Maria Papadopoulou",
    email: "maria@example.com",
    newsletterOptIn: false,
    consentTextVersion: "v1.0",
    ...overrides.donor,
  },
});

describe("assertDatabaseInUtc", () => {
  it("accepts UTC and refuses anything else", async () => {
    await expect(assertDatabaseInUtc(prisma)).resolves.toBeUndefined();
    try {
      for (const zone of ["Europe/Athens", "Europe/London", "Etc/GMT-2"]) {
        await db.pglite.exec(`SET TIME ZONE '${zone}'`);
        await expect(assertDatabaseInUtc(prisma)).rejects.toThrow(`"${zone}" and must be UTC`);
      }
    } finally {
      await db.pglite.exec("SET TIME ZONE 'UTC'");
    }
  });
});

describe("PrismaDonationRepository", () => {
  it("saves a pending donation and its donor, then attaches the order code", async () => {
    const repo = new PrismaDonationRepository(prisma);

    const saved = await repo.createPending(pending({ ref: "d_repo00000001", type: "MONTHLY", locale: "el" }));
    expect(saved).toMatchObject({ publicRef: "d_repo00000001", status: "PENDING", type: "MONTHLY", amountCents: 2000, currency: "EUR" });

    await repo.attachOrder(saved.id, "1234567890123456");

    const row = await prisma.donation.findUniqueOrThrow({ where: { publicRef: "d_repo00000001" }, include: { donor: true } });
    expect(row).toMatchObject({
      providerOrderCode: "1234567890123456",
      locale: "el",
      subscriptionId: null,
      paidAt: null,
      donor: { fullName: "Maria Papadopoulou", email: "maria@example.com", newsletterOptIn: false, optInAt: null, consentTextVersion: null },
    });
  });

  it("records the opt-in time and consent version", async () => {
    const repo = new PrismaDonationRepository(prisma);

    await repo.createPending(pending({ ref: "d_repo00000002", donor: { newsletterOptIn: true } as NewPendingDonation["donor"] }));

    const donor = await prisma.donor.findFirstOrThrow();
    expect(donor.newsletterOptIn).toBe(true);
    expect(donor.optInAt).toBeInstanceOf(Date);
    expect(donor.consentTextVersion).toBe("v1.0");
  });

  it("reuses the donor for the same e-mail in any case and keeps the first opt-in", async () => {
    const repo = new PrismaDonationRepository(prisma);

    await repo.createPending(pending({ ref: "d_repo00000003", donor: { newsletterOptIn: true } as NewPendingDonation["donor"] }));
    const first = await prisma.donor.findFirstOrThrow();

    await repo.createPending(
      pending({
        ref: "d_repo00000004",
        donor: { fullName: "Maria P.", email: "MARIA@Example.com", newsletterOptIn: false, consentTextVersion: "v2.0" },
      }),
    );

    const donors = await prisma.donor.findMany();
    expect(donors).toHaveLength(1);
    expect(donors[0]).toMatchObject({
      id: first.id,
      fullName: "Maria P.",
      email: "maria@example.com",
      newsletterOptIn: true,
      optInAt: first.optInAt,
      consentTextVersion: "v1.0",
    });
    expect(await prisma.donation.count({ where: { donorId: first.id } })).toBe(2);
  });

  it("opts in an existing donor who ticks the box later", async () => {
    const repo = new PrismaDonationRepository(prisma);

    await repo.createPending(pending({ ref: "d_repo00000005" }));
    await repo.createPending(pending({ ref: "d_repo00000006", donor: { newsletterOptIn: true } as NewPendingDonation["donor"] }));

    const donor = await prisma.donor.findFirstOrThrow();
    expect(donor.newsletterOptIn).toBe(true);
    expect(donor.optInAt).toBeInstanceOf(Date);
    expect(donor.consentTextVersion).toBe("v1.0");
  });

  it("finds a donation by ref", async () => {
    const repo = new PrismaDonationRepository(prisma);
    await repo.createPending(pending({ ref: "d_repo00000007" }));

    expect(await repo.findByRef("d_repo00000007")).toMatchObject({ publicRef: "d_repo00000007", status: "PENDING" });
    expect(await repo.findByRef("d_missing000000")).toBeNull();
  });

  it("finds a donation by order code and cancels it only while it is pending", async () => {
    const repo = new PrismaDonationRepository(prisma);
    const first = await repo.createPending(pending({ ref: "d_repo00000008" }));
    await repo.attachOrder(first.id, "1111111111111111");
    const second = await repo.createPending(pending({ ref: "d_repo00000009" }));
    await repo.attachOrder(second.id, "2222222222222222");
    await prisma.donation.update({ where: { id: second.id }, data: { status: "PAID", paidAt: new Date() } });

    expect(await repo.findByOrderCode("1111111111111111")).toMatchObject({ publicRef: "d_repo00000008", status: "PENDING" });
    expect(await repo.findByOrderCode("9999999999999999")).toBeNull();

    expect(await repo.cancelIfPending("1111111111111111")).toMatchObject({ publicRef: "d_repo00000008", status: "CANCELLED" });
    expect(await repo.cancelIfPending("1111111111111111")).toMatchObject({ status: "CANCELLED" });
    expect(await repo.cancelIfPending("2222222222222222")).toMatchObject({ publicRef: "d_repo00000009", status: "PAID" });
    expect(await repo.cancelIfPending("9999999999999999")).toBeNull();
  });
});

describe("PrismaContentRepository", () => {
  it("serves seed-shaped content with English fallback", async () => {
    await prisma.contentBlock.createMany({
      data: [
        { key: "whyDonate", locale: "en", value: { text: "Why donate (en)" } },
        { key: "whyDonate", locale: "el", value: { text: "Γιατί να δωρίσετε" } },
        { key: "impactNumbers", locale: "en", value: [{ value: "9,500+", label: "people in our online community" }] },
        { key: "iban", locale: "en", value: { iban: "GR0801406610661002002033847" } },
        { key: "accountHolder", locale: "en", value: { name: "WE LEAD NON PROFIT CIVIL COMPANY" } },
        { key: "accountHolder", locale: "de", value: { name: "ignored" } },
      ],
    });
    const service = new ContentService(new PrismaContentRepository(prisma));

    const content = await service.getPageContent("el");

    expect(content).toMatchObject({
      locale: "el",
      whyDonate: "Γιατί να δωρίσετε",
      impactNumbers: [{ value: "9,500+", label: "people in our online community" }],
      iban: "GR0801406610661002002033847",
      accountHolder: "WE LEAD NON PROFIT CIVIL COMPANY",
    });
    expect(Date.parse(content.updatedAt)).not.toBeNaN();
  });
});
