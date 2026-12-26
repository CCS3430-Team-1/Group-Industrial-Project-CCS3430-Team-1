import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { PrismaAdminRepository } from "../src/modules/admin/admin.repository.js";
import { AdminService } from "../src/modules/admin/admin.service.js";
import { PrismaDonationRepository } from "../src/modules/donations/donation.repository.js";
import { signSession } from "../src/modules/auth/session.js";
import { PrismaContentRepository } from "../src/modules/content/content.repository.js";
import { ContentService } from "../src/modules/content/content.service.js";
import { MANAGER_ID, MemoryUserStore, REPORTER_ID, TEST_SECRET, testConfig } from "./helpers/auth.js";
import { publicTestDeps } from "./helpers/fakes.js";
import { expectSchema } from "./helpers/openapi.js";
import { startTestDatabase, type TestDatabase } from "./helpers/pglite.js";

/** The admin endpoints through the whole app, on real PostgreSQL (PGlite, in process). */

const API = "/api/v1";
const managerCookie = `wl_session=${signSession({ userId: MANAGER_ID, role: "MANAGER" }, TEST_SECRET)}`;
const reporterCookie = `wl_session=${signSession({ userId: REPORTER_ID, role: "REPORTER" }, TEST_SECRET)}`;

let db: TestDatabase;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  db = await startTestDatabase();
  app = createApp({
    config: testConfig,
    users: await MemoryUserStore.create(),
    ...publicTestDeps().deps,
    content: new ContentService(new PrismaContentRepository(db.prisma)),
    admin: new AdminService(new PrismaAdminRepository(db.prisma)),
  });
});

afterAll(async () => {
  await db?.close();
});

beforeEach(async () => {
  await db.reset();
});

const get = (path: string) => request(app).get(`${API}${path}`).set("Cookie", managerCookie);
const put = (body: object) => request(app).put(`${API}/admin/content`).set("Cookie", managerCookie).send(body);

interface DonorSeed {
  fullName: string;
  email: string;
  optInAt?: string;
}

const MARIA: DonorSeed = { fullName: "Maria Papadopoulou", email: "maria_p@example.com", optInAt: "2026-11-01T08:00:00Z" };
const ELENI: DonorSeed = { fullName: "Ελένη Γεωργίου", email: "eleni@example.com", optInAt: "2026-11-03T08:00:00Z" };
const NIKOS: DonorSeed = { fullName: "Nikos Ioannou", email: "nikos@example.org" };

async function addDonor({ fullName, email, optInAt }: DonorSeed): Promise<string> {
  const donor = await db.prisma.donor.create({
    data: { fullName, email, newsletterOptIn: optInAt !== undefined, optInAt, consentTextVersion: optInAt && "v1.0" },
  });
  return donor.id;
}

async function addDonation(
  donorId: string,
  ref: string,
  createdAt: string,
  fields: { status?: string; type?: string; amountCents?: number; paidAt?: string } = {},
) {
  await db.prisma.donation.create({
    data: {
      publicRef: ref,
      donorId,
      createdAt,
      amountCents: 2000,
      currency: "EUR",
      type: "ONE_OFF",
      status: "PENDING",
      providerOrderCode: `order-${ref}`,
      ...fields,
    },
  });
}

/** Four donations from three donors, oldest first. */
async function seedDonations() {
  const maria = await addDonor(MARIA);
  const eleni = await addDonor(ELENI);
  const nikos = await addDonor(NIKOS);
  await addDonation(maria, "d_admin000001", "2026-11-01T00:00:00.000Z", { status: "PAID", paidAt: "2026-11-01T00:05:00Z" });
  await addDonation(eleni, "d_admin000002", "2026-11-10T12:00:00.000Z", { type: "MONTHLY", status: "PAID", amountCents: 500, paidAt: "2026-11-10T12:05:00Z" });
  await addDonation(nikos, "d_admin000003", "2026-11-30T23:59:59.999Z", { status: "CANCELLED" });
  await addDonation(maria, "d_admin000004", "2026-12-01T00:00:00.000Z", { type: "MONTHLY" });
}

const refs = (body: { items: { ref: string }[] }) => body.items.map((d) => Number(d.ref.slice(-1)));

describe("access", () => {
  const endpoints = ["/admin/donations", "/admin/donations/export", "/admin/opt-ins", "/admin/opt-ins/export", "/admin/subscriptions", "/admin/content"];

  it.each(endpoints)("GET %s is for managers only", async (path) => {
    expect((await request(app).get(`${API}${path}`)).status).toBe(401);
    expect((await request(app).get(`${API}${path}`).set("Cookie", reporterCookie)).status).toBe(403);
  });

  it("PUT /admin/content is for managers only, and changes nothing otherwise", async () => {
    expect((await request(app).put(`${API}/admin/content`).send(CONTENT)).status).toBe(401);
    expect((await request(app).put(`${API}/admin/content`).set("Cookie", reporterCookie).send(CONTENT)).status).toBe(403);
    expect(await db.prisma.contentBlock.count()).toBe(0);
  });

  it.each(endpoints.slice(0, 5))("GET %s is never cached", async (path) => {
    expect((await get(path)).headers["cache-control"]).toBe("no-store");
  });
});

describe("GET /admin/donations", () => {
  it("lists donations newest first, as in the contract", async () => {
    await seedDonations();

    const res = await get("/admin/donations");

    expect(res.status).toBe(200);
    expectSchema("DonationPage", res.body);
    expect(res.body).toMatchObject({ page: 1, pageSize: 25, total: 4 });
    expect(refs(res.body)).toEqual([4, 3, 2, 1]);
    // Exactly the contract's fields: no database ids or provider codes.
    expect(res.body.items[2]).toEqual({
      ref: "d_admin000002",
      createdAt: "2026-11-10T12:00:00.000Z",
      paidAt: "2026-11-10T12:05:00.000Z",
      fullName: "Ελένη Γεωργίου",
      email: "eleni@example.com",
      amountCents: 500,
      type: "MONTHLY",
      status: "PAID",
      newsletterOptIn: true,
    });
    expect(res.body.items[1]).toMatchObject({ paidAt: null, newsletterOptIn: false });
  });

  it("is an empty page when there are no donations", async () => {
    const res = await get("/admin/donations");
    expect(res.body).toEqual({ items: [], page: 1, pageSize: 25, total: 0 });
  });

  it.each([
    ["status=PAID", [2, 1]],
    ["type=MONTHLY", [4, 2]],
    ["status=PAID&type=MONTHLY", [2]],
    ["from=2026-11-10", [4, 3, 2]],
    ["to=2026-11-30", [3, 2, 1]], // inclusive: up to the last millisecond of the day
    ["from=2026-11-01&to=2026-11-01", [1]],
    ["q=maria", [4, 1]],
    ["q=EXAMPLE.ORG", [3]],
    ["q=ελένη", [2]],
    ["q=ΓΕΩΡΓ", [2]],
    ["q=%20nikos%20", [3]],
    ["q=", [4, 3, 2, 1]],
    ["q=maria&status=PENDING", [4]],
    ["q=maria_p", [4, 1]],
    ["q=_", [4, 1]], // a literal underscore, not the LIKE wildcard
    ["q=%25", []],
    ["q=%5C", []],
    ["q='%20OR%201=1", []],
  ])("filters by %s", async (query, expected) => {
    await seedDonations();
    const res = await get(`/admin/donations?${query}`);
    expect(res.status).toBe(200);
    expect(refs(res.body)).toEqual(expected);
    expect(res.body.total).toBe(expected.length);
  });

  it("pages through the filtered list without repeating rows made at the same moment", async () => {
    const donor = await addDonor(NIKOS);
    for (let i = 1; i <= 5; i++) await addDonation(donor, `d_paging00000${i}`, "2026-11-10T12:00:00Z", { status: "PAID" });
    await addDonation(donor, "d_paging000006", "2026-11-10T12:00:00Z");

    const pages = [];
    for (const page of [1, 2, 3, 4]) pages.push((await get(`/admin/donations?status=PAID&pageSize=2&page=${page}`)).body);

    expect(pages.map((p) => p.items.length)).toEqual([2, 2, 1, 0]);
    expect(pages.every((p) => p.total === 5 && p.pageSize === 2)).toBe(true);
    expect(pages.flatMap(refs).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("answers an empty page for a page number far past the end", async () => {
    await seedDonations();
    const res = await get(`/admin/donations?page=${Number.MAX_SAFE_INTEGER}&pageSize=100`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ items: [], total: 4 });
  });

  it.each([
    ["page=0", "page"],
    ["page=1.5", "page"],
    ["page=", "page"],
    ["page=1&page=2", "page"],
    ["page=99999999999999999999", "page"],
    ["pageSize=0", "pageSize"],
    ["pageSize=101", "pageSize"],
    ["pageSize=1e1", "pageSize"],
    ["status=paid", "status"],
    ["type=YEARLY", "type"],
    ["from=2026-02-30", "from"],
    ["from=01/11/2026", "from"],
    ["from=0000-01-01", "from"],
    ["to=9999-12-31", "to"],
    ["to=2026-11-30T10:00:00Z", "to"],
    ["from=2026-11-02&to=2026-11-01", "to"],
    [`q=${"x".repeat(101)}`, "q"],
    ["q=%00", "q"],
  ])("rejects %s", async (query, field) => {
    const res = await get(`/admin/donations?${query}`);
    expect(res.status).toBe(400);
    expectSchema("Error", res.body);
    expect(res.body.error.details).toHaveLength(1);
    expect(res.body.error.details[0].field).toBe(field);
  });
});

const BOM = "\uFEFF";
const today = () => new Date().toISOString().slice(0, 10);

describe("GET /admin/donations/export", () => {
  const header = "ref,createdAt,paidAt,fullName,email,amountCents,type,status,newsletterOptIn";

  it("downloads the filtered donations as CSV", async () => {
    await seedDonations();

    const res = await get("/admin/donations/export?from=2026-11-10&to=2026-11-30");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe(`attachment; filename="donations-${today()}.csv"`);
    expect(res.text).toBe(
      `${BOM}${header}\r\n` +
        "d_admin000003,2026-11-30T23:59:59.999Z,,Nikos Ioannou,nikos@example.org,2000,ONE_OFF,CANCELLED,false\r\n" +
        "d_admin000002,2026-11-10T12:00:00.000Z,2026-11-10T12:05:00.000Z,Ελένη Γεωργίου,eleni@example.com,500,MONTHLY,PAID,true\r\n",
    );
  });

  it("contains every row, not one page", async () => {
    const donor = await addDonor(NIKOS);
    await db.prisma.donation.createMany({
      data: Array.from({ length: 130 }, (_, i) => ({
        publicRef: `d_export${String(i).padStart(6, "0")}`,
        donorId: donor,
        amountCents: 500,
        currency: "EUR",
        type: "ONE_OFF",
        status: "PAID",
        providerOrderCode: `export-${i}`,
      })),
    });
    const res = await get("/admin/donations/export");
    expect(res.text.trimEnd().split("\r\n")).toHaveLength(131);
  });

  it("quotes separators and turns formulas in donor names into text", async () => {
    const names = ['=HYPERLINK("http://evil.test","Click")', "+1", "-1", "@SUM(A1)", 'Doe, "JD" John', "Line\nbreak"];
    for (const [i, fullName] of names.entries()) {
      const donor = await addDonor({ fullName, email: `d${i}@example.com` });
      await addDonation(donor, `d_csv0000000${i}`, `2026-11-0${9 - i}T00:00:00Z`);
    }

    const { text } = await get("/admin/donations/export");

    for (const cell of [
      `,"'=HYPERLINK(""http://evil.test"",""Click"")",d0@`,
      ",'+1,d1@",
      ",'-1,d2@",
      ",'@SUM(A1),d3@",
      ',"Doe, ""JD"" John",d4@',
      ',"Line\nbreak",d5@',
    ]) {
      expect(text).toContain(cell);
    }
  });

  it("is only the header when nothing matches", async () => {
    expect((await get("/admin/donations/export")).text).toBe(`${BOM}${header}\r\n`);
  });

  it("rejects a bad filter instead of exporting everything", async () => {
    const res = await get("/admin/donations/export?status=paid");
    expect(res.status).toBe(400);
    expectSchema("Error", res.body);
  });
});

describe("newsletter opt-ins", () => {
  beforeEach(async () => {
    for (const [i, donor] of [MARIA, ELENI, NIKOS].entries()) {
      await addDonation(await addDonor(donor), `d_optin00000${i}`, "2026-11-01T00:00:00Z", { status: "PAID" });
    }
  });

  it("lists only donors who opted in, latest first", async () => {
    const res = await get("/admin/opt-ins");
    expect(res.status).toBe(200);
    expectSchema("OptInPage", res.body);
    expect(res.body).toEqual({
      items: [
        { fullName: "Ελένη Γεωργίου", email: "eleni@example.com", optInAt: "2026-11-03T08:00:00.000Z" },
        { fullName: "Maria Papadopoulou", email: "maria_p@example.com", optInAt: "2026-11-01T08:00:00.000Z" },
      ],
      page: 1,
      pageSize: 25,
      total: 2,
    });
  });

  it("leaves out people who never paid: anyone can type somebody else's e-mail", async () => {
    const typed = await addDonor({ fullName: "Not Me", email: "victim@example.com", optInAt: "2026-11-05T08:00:00Z" });
    for (const status of ["PENDING", "FAILED", "CANCELLED"]) {
      await addDonation(typed, `d_unpaid_${status}`, "2026-11-05T08:00:00Z", { status });
    }
    expect((await get("/admin/opt-ins")).body.total).toBe(2);
    expect((await get("/admin/opt-ins/export")).text).not.toContain("victim@example.com");

    await addDonation(typed, "d_paid_later", "2026-11-06T08:00:00Z", { status: "PAID" });
    // Listed once, however many donations there are.
    expect((await get("/admin/opt-ins")).body.items.map((o: { email: string }) => o.email)).toEqual([
      "victim@example.com",
      "eleni@example.com",
      "maria_p@example.com",
    ]);
  });

  it("searches and pages", async () => {
    const found = await get("/admin/opt-ins?q=MARIA");
    expect(found.body.items.map((o: { email: string }) => o.email)).toEqual(["maria_p@example.com"]);
    // Nikos has not opted in, so a search must not reveal him here.
    expect((await get("/admin/opt-ins?q=nikos")).body.total).toBe(0);

    const second = await get("/admin/opt-ins?pageSize=1&page=2");
    expect(second.body).toMatchObject({ items: [{ email: "maria_p@example.com" }], page: 2, pageSize: 1, total: 2 });
    expect((await get("/admin/opt-ins?pageSize=500")).status).toBe(400);
  });

  it("exports them as CSV", async () => {
    const res = await get("/admin/opt-ins/export");
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe(`attachment; filename="opt-ins-${today()}.csv"`);
    expect(res.text).toBe(
      `${BOM}fullName,email,optInAt\r\n` +
        "Ελένη Γεωργίου,eleni@example.com,2026-11-03T08:00:00.000Z\r\n" +
        "Maria Papadopoulou,maria_p@example.com,2026-11-01T08:00:00.000Z\r\n",
    );
  });
});

describe("POST /admin/opt-ins/withdraw", () => {
  const withdraw = (body: object, cookie = managerCookie) =>
    request(app).post(`${API}/admin/opt-ins/withdraw`).set("Cookie", cookie).send(body);
  const listed = async () => (await get("/admin/opt-ins")).body.items.map((o: { email: string }) => o.email);

  beforeEach(async () => {
    for (const [i, donor] of [MARIA, ELENI].entries()) {
      await addDonation(await addDonor(donor), `d_leave00000${i}`, "2026-11-01T00:00:00Z", { status: "PAID" });
    }
  });

  it("takes the donor off the list and the export, and keeps their donations", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await withdraw({ email: " Maria_P@Example.com " });

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await listed()).toEqual(["eleni@example.com"]);
    expect((await get("/admin/opt-ins/export")).text).not.toContain("maria_p");
    expect((await get("/admin/donations?q=maria_p")).body.items).toMatchObject([{ status: "PAID", newsletterOptIn: false }]);
    expect(await db.prisma.donor.findFirstOrThrow({ where: { email: MARIA.email } })).toMatchObject({
      newsletterOptIn: false,
      optInAt: null,
      consentTextVersion: null,
    });
    // The log says who did it, not whose consent it was.
    expect(log).toHaveBeenCalledWith(`Newsletter consent withdrawn by staff user ${MANAGER_ID}.`);
    log.mockRestore();
  });

  it("can be repeated, and changes nobody else", async () => {
    await addDonation(
      await addDonor({ fullName: "Similar", email: "mariaXp@example.com", optInAt: "2026-11-02T08:00:00Z" }),
      "d_similar0001",
      "2026-11-02T00:00:00Z",
      { status: "PAID" },
    );
    for (const email of [MARIA.email, MARIA.email, "nobody@example.com"]) {
      expect((await withdraw({ email })).status).toBe(204);
    }
    expect(await listed()).toEqual(["eleni@example.com", "mariaXp@example.com"]);
  });

  it("lets the donor back in only when they tick the box again", async () => {
    const donate = (ref: string, newsletterOptIn: boolean) =>
      new PrismaDonationRepository(db.prisma).createPending({
        publicRef: ref,
        placeholderOrderCode: ref,
        amountCents: 2000,
        type: "ONE_OFF",
        locale: "en",
        donor: { fullName: MARIA.fullName, email: MARIA.email, newsletterOptIn, consentTextVersion: "v1.0" },
      });
    await withdraw({ email: MARIA.email });

    await donate("d_noticks0001", false);
    expect(await listed()).toEqual(["eleni@example.com"]);
    await donate("d_ticked00001", true);
    expect(await listed()).toEqual(["maria_p@example.com", "eleni@example.com"]);
  });

  it("refuses reporters and bad e-mails, and changes nothing", async () => {
    expect((await withdraw({ email: MARIA.email }, reporterCookie)).status).toBe(403);
    const bad = await withdraw({ email: "maria" });
    expect(bad.status).toBe(400);
    expectSchema("Error", bad.body);
    expect(bad.body.error.details[0].field).toBe("email");
    expect(await listed()).toHaveLength(2);
  });
});

describe("monthly donations", () => {
  const UNKNOWN_ID = "33333333-3333-4333-8333-333333333333";
  const stop = (id: string, cookie = managerCookie) =>
    request(app).post(`${API}/admin/subscriptions/${id}/cancel`).set("Cookie", cookie);
  const listed = async (query = "") =>
    (await get(`/admin/subscriptions${query}`)).body.items.map((s: { email: string }) => s.email);
  const stored = (id: string) => db.prisma.subscription.findUniqueOrThrow({ where: { id } });

  async function addSubscription(donorId: string, createdAt: string, fields: { status?: string; nextChargeOn?: string | null } = {}) {
    const { nextChargeOn = "2026-12-31", status = "active" } = fields;
    const { id } = await db.prisma.subscription.create({
      data: {
        donorId,
        createdAt,
        amountCents: 500,
        currency: "EUR",
        billingInterval: "month",
        status,
        nextChargeOn: nextChargeOn && new Date(nextChargeOn),
      },
    });
    return id;
  }

  let mariaId: string;
  let maria: string;
  let eleni: string;
  beforeEach(async () => {
    mariaId = await addDonor(MARIA);
    maria = await addSubscription(mariaId, "2026-10-31T08:00:00Z");
    eleni = await addSubscription(await addDonor(ELENI), "2026-11-10T08:00:00Z");
  });

  it("lists the running ones, newest first", async () => {
    const nikos = await addDonor(NIKOS);
    await addSubscription(nikos, "2026-11-20T08:00:00Z", { status: "cancelled", nextChargeOn: null });
    await addSubscription(nikos, "2026-11-21T08:00:00Z", { status: "failed", nextChargeOn: null });

    const res = await get("/admin/subscriptions");

    expect(res.status).toBe(200);
    expectSchema("AdminSubscriptionPage", res.body);
    expect(res.body).toMatchObject({ page: 1, pageSize: 25, total: 2 });
    expect(res.body.items.map((s: { id: string }) => s.id)).toEqual([eleni, maria]);
    expect(res.body.items[1]).toEqual({
      id: maria,
      fullName: MARIA.fullName,
      email: MARIA.email,
      amountCents: 500,
      startedAt: "2026-10-31T08:00:00.000Z",
      nextChargeOn: "2026-12-31",
    });
  });

  it("searches by name or e-mail, page by page", async () => {
    expect(await listed("?q=PAPADO")).toEqual([MARIA.email]);
    expect(await listed("?q=eleni@")).toEqual([ELENI.email]);
    expect(await listed("?q=nobody")).toEqual([]);
    expect(await listed("?pageSize=1&page=2")).toEqual([MARIA.email]);
    expect(await listed("?pageSize=1&page=3")).toEqual([]);
    expect((await get("/admin/subscriptions?page=0")).status).toBe(400);
  });

  it("stops one, and leaves every other alone, also of the same donor", async () => {
    const second = await addSubscription(mariaId, "2026-11-15T08:00:00Z");
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    const res = await stop(maria);

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect(await stored(maria)).toMatchObject({ status: "cancelled", nextChargeOn: null, cancelledAt: expect.any(Date) });
    expect((await get("/admin/subscriptions")).body.items.map((s: { id: string }) => s.id)).toEqual([second, eleni]);
    // The log says who did it, without the donor's name or e-mail.
    expect(log).toHaveBeenCalledWith(`Monthly donation ${maria} stopped by staff user ${MANAGER_ID}.`);
    log.mockRestore();
  });

  it("can be stopped twice, and keeps the first time", async () => {
    await stop(maria).expect(204);
    const first = await stored(maria);
    await stop(maria).expect(204);
    expect(await stored(maria)).toEqual(first);
  });

  it("refuses reporters, visitors, bad ids and unknown ids, and stops nothing", async () => {
    expect((await stop(maria, reporterCookie)).status).toBe(403);
    expect((await stop(maria, "")).status).toBe(401);
    const bad = await stop("1");
    expect(bad.status).toBe(400);
    expectSchema("Error", bad.body);
    expect(bad.body.error.details[0].field).toBe("id");
    const unknown = await stop(UNKNOWN_ID);
    expect(unknown.status).toBe(404);
    expectSchema("Error", unknown.body);
    expect(await listed()).toHaveLength(2);
  });
});

const CONTENT = {
  locale: "en",
  whyDonate: "Your donation funds free tech training for women.",
  impactNumbers: [{ value: "3 in 4", label: "bootcamp graduates secured tech roles" }],
  iban: "GR0801406610661002002033847",
  accountHolder: "WE LEAD NON PROFIT CIVIL COMPANY",
};

describe("/admin/content", () => {
  beforeEach(async () => {
    // content_blocks.updated_by points to a real staff user.
    await db.prisma.user.create({
      data: { id: MANAGER_ID, email: "manager@welead.org", passwordHash: "x", role: "MANAGER", active: true },
    });
  });

  it("saves the content, records the editor and shows it on the donation page", async () => {
    const saved = await put(CONTENT);

    expect(saved.status).toBe(200);
    expectSchema("PageContent", saved.body);
    expect(saved.body).toEqual({ ...CONTENT, updatedAt: expect.any(String) });
    expect((await get("/admin/content")).body).toEqual(saved.body);
    expect((await request(app).get(`${API}/content`)).body).toEqual(saved.body);

    const blocks = await db.prisma.contentBlock.findMany();
    expect(blocks).toHaveLength(4);
    expect(blocks.every((b) => b.updatedBy === MANAGER_ID)).toBe(true);
  });

  it("replaces one language and leaves the other alone", async () => {
    await put(CONTENT);
    await put({ ...CONTENT, locale: "el", whyDonate: "Η δωρεά σας χρηματοδοτεί δωρεάν εκπαίδευση." });
    const greek = (await get("/admin/content?locale=el")).body;

    await put({ ...CONTENT, whyDonate: "New text.", impactNumbers: [] });

    expect((await get("/admin/content?locale=en")).body).toMatchObject({ whyDonate: "New text.", impactNumbers: [] });
    expect((await get("/admin/content?locale=el")).body).toEqual(greek);
  });

  it("accepts back what GET returned, ignoring read-only updatedAt", async () => {
    await put(CONTENT);
    const current = (await get("/admin/content")).body;
    const res = await put({ ...current, updatedAt: "2020-01-01T00:00:00.000Z" });
    expect(res.status).toBe(200);
    expect(Date.parse(res.body.updatedAt)).toBeGreaterThanOrEqual(Date.parse(current.updatedAt));
  });

  it("accepts the longest allowed Greek text", async () => {
    const whyDonate = "Ω".repeat(2000);
    const res = await put({ ...CONTENT, whyDonate });
    expect(res.status).toBe(200);
    expect(res.body.whyDonate).toBe(whyDonate);
  });

  it.each([
    ["unsupported language", { locale: "fr" }, "locale"],
    ["missing language", { locale: undefined }, "locale"],
    ["blank text", { whyDonate: "  " }, "whyDonate"],
    ["text too long", { whyDonate: "x".repeat(2001) }, "whyDonate"],
    ["NUL character", { whyDonate: "a\0b" }, "whyDonate"],
    ["three impact numbers", { impactNumbers: Array(3).fill({ value: "1", label: "x" }) }, "impactNumbers"],
    ["impact number without label", { impactNumbers: [{ value: "1" }] }, "impactNumbers.0.label"],
    ["IBAN with spaces", { iban: "GR08 0140 6610 6610 0200 2033 847" }, "iban"],
    ["IBAN with two digits swapped", { iban: "GR0801406610661002002038347" }, "iban"],
    ["missing account holder", { accountHolder: undefined }, "accountHolder"],
  ])("rejects %s and saves nothing", async (_name, change, field) => {
    const res = await put({ ...CONTENT, ...change });
    expect(res.status).toBe(400);
    expectSchema("Error", res.body);
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toEqual([field]);
    expect(await db.prisma.contentBlock.count()).toBe(0);
  });

  it("saves all blocks or none", async () => {
    await put(CONTENT);
    await db.pglite.exec(
      "ALTER TABLE content_blocks ADD CONSTRAINT test_no_holder CHECK (key <> 'accountHolder' OR value->>'name' <> 'FAIL')",
    );
    try {
      const res = await put({ ...CONTENT, whyDonate: "Half saved?", accountHolder: "FAIL" });
      expect(res.status).toBe(500);
      expect((await get("/admin/content")).body.whyDonate).toBe(CONTENT.whyDonate);
    } finally {
      await db.pglite.exec("ALTER TABLE content_blocks DROP CONSTRAINT test_no_holder");
    }
  });
});
