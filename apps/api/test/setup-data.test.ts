import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addDemoData, addMissingContent } from "../db/setup-data.js";
import { PrismaAdminRepository } from "../src/modules/admin/admin.repository.js";
import { PrismaContentRepository } from "../src/modules/content/content.repository.js";
import { ContentService } from "../src/modules/content/content.service.js";
import { PrismaReportRepository } from "../src/modules/reports/reports.repository.js";
import { ReportService } from "../src/modules/reports/reports.service.js";
import { expectSchema } from "./helpers/openapi.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";

/** What a new server gets (deploy/compose.yml): page content, and demo data on request. */

let db: TestDatabase;

beforeAll(async () => {
  db = await startTestDatabase();
});

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.reset();
});

describe("addMissingContent", () => {
  it("fills an empty database, so the donation page works in both languages", async () => {
    expect(await addMissingContent(db.prisma)).toBe(8);
    const content = new ContentService(new PrismaContentRepository(db.prisma));
    for (const locale of ["en", "el"] as const) {
      expectSchema("PageContent", await content.getPageContent(locale));
    }
  });

  it("never changes what a manager wrote", async () => {
    await db.prisma.contentBlock.create({ data: { key: "whyDonate", locale: "en", value: { text: "Ours" } } });
    expect(await addMissingContent(db.prisma)).toBe(7);
    expect(await addMissingContent(db.prisma)).toBe(0);
    const content = new ContentService(new PrismaContentRepository(db.prisma));
    expect((await content.getPageContent("en")).whyDonate).toBe("Ours");
  });
});

describe("addDemoData", () => {
  it("gives the staff site something to show, and nothing to charge", async () => {
    const now = new Date("2026-12-26T12:00:00Z");
    const added = await addDemoData(db.prisma, "demo", now);

    expect(await db.prisma.donation.count()).toBe(added);
    expect(await db.prisma.donation.count({ where: { createdAt: { gt: now } } })).toBe(0);
    expect(await db.prisma.subscription.count({ where: { status: "active" } })).toBe(0);
    expect(await db.prisma.donor.count({ where: { NOT: { email: { endsWith: "@example.com" } } } })).toBe(0);
    expect((await new PrismaAdminRepository(db.prisma).findOptIns()).length).toBeGreaterThan(3);

    const reports = new ReportService(new PrismaReportRepository(db.prisma));
    expect((await reports.monthlyTrend({})).months.length).toBeGreaterThanOrEqual(8);
  });

  it("refuses a live site and a database with donations", async () => {
    await expect(addDemoData(db.prisma, "live")).rejects.toThrow(/VIVA_ENV=demo/);
    await expect(addDemoData(db.prisma, undefined)).rejects.toThrow(/VIVA_ENV=demo/);
    await addDemoData(db.prisma, "demo");
    await expect(addDemoData(db.prisma, "demo")).rejects.toThrow(/empty database/);
  });
});
