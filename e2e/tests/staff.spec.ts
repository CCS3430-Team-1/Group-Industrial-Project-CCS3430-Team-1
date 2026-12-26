import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { MANAGER, PUBLIC_URL, REPORTER, STAFF_PASSWORD } from "./environment";
import { donate, newDonor } from "./payments";

async function signIn(page: Page, email: string, password = STAFF_PASSWORD) {
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Presses "Export CSV" and returns the text of the file. */
async function exportCsv(page: Page): Promise<string> {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  return readFile(await (await download).path(), "utf8");
}

test.describe("signing in", () => {
  test("a visitor signs in first, then gets the page they asked for", async ({ page }) => {
    await page.goto("/opt-ins");
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();

    await signIn(page, MANAGER, "Wrong-password-1");
    await expect(page.getByRole("alert")).toContainText("Unable to sign in");

    await signIn(page, MANAGER);
    await expect(page.getByRole("heading", { name: "Newsletter opt-ins" })).toBeVisible();
  });

  test("after signing out the pages are closed", async ({ page }) => {
    await page.goto("/");
    await signIn(page, MANAGER);
    await expect(page.getByRole("heading", { name: "Donations", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByText("You have been signed out.")).toBeVisible();
    await page.goto("/donations");
    await expect(page.getByRole("heading", { name: "Staff sign in" })).toBeVisible();
  });
});

test.describe("manager", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await signIn(page, MANAGER);
    await expect(page.getByRole("heading", { name: "Donations", exact: true })).toBeVisible();
  });

  test("finds a donation and exports it", async ({ page, request }) => {
    const donor = newDonor("Listed Donor");
    const { ref } = await donate(request, donor, { amountCents: 4200 });

    await page.getByLabel("Search").fill(donor.email);
    const row = page.getByRole("row").filter({ hasText: donor.name });
    await expect(row).toContainText(ref);
    await expect(row).toContainText("€42.00");
    await expect(row).toContainText("PAID");
    await expect(page.locator("tbody tr")).toHaveCount(1);

    const csv = await exportCsv(page);
    expect(csv).toContain(ref);
    expect(csv.trim().split("\n")).toHaveLength(2);

    await page.getByLabel("Status").selectOption("FAILED");
    await expect(page.getByText("No matching donations.")).toBeVisible();
  });

  test("stops a monthly donation for a donor", async ({ page, request }) => {
    const donor = newDonor("Monthly Donor");
    const oneOff = newDonor("One-off Donor");
    await donate(request, donor, { amountCents: 1500, type: "MONTHLY" });
    await donate(request, oneOff, { amountCents: 1500 });

    await page.getByRole("link", { name: "Monthly" }).click();
    const row = page.getByRole("row").filter({ hasText: donor.email });
    await expect(row).toContainText("€15.00");
    await expect(page.getByText(oneOff.email)).toHaveCount(0);

    await row.getByRole("button", { name: `Stop the monthly donation of ${donor.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Stop donation" }).click();
    await expect(page.getByText(`The monthly donation of ${donor.name} is stopped.`)).toBeVisible();
    await expect(row).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByText("Loading monthly donations...")).toHaveCount(0);
    await expect(row).toHaveCount(0);
  });

  test("sees who asked for the newsletter and removes somebody who left", async ({ page, request }) => {
    const reader = newDonor("Newsletter Reader");
    const other = newDonor("No Newsletter");
    await donate(request, reader, { amountCents: 500, newsletterOptIn: true });
    await donate(request, other, { amountCents: 500 });

    await page.getByRole("link", { name: "Opt-ins" }).click();
    await expect(page.getByRole("cell", { name: reader.email })).toBeVisible();
    await expect(page.getByText(other.email)).toHaveCount(0);
    expect(await exportCsv(page)).toContain(reader.email);

    await page.getByRole("button", { name: `Remove ${reader.name}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText(`${reader.name} is off the list.`)).toBeVisible();
    await expect(page.getByRole("cell", { name: reader.email })).toHaveCount(0);
    expect(await exportCsv(page)).not.toContain(reader.email);
  });

  test("changes the text of the donation page", async ({ page }) => {
    const text = `Changed by the end-to-end tests at ${Date.now()}.`;
    await page.getByRole("link", { name: "Content", exact: true }).click();
    await page.getByLabel("Why donate").fill(text);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.", { exact: false })).toBeVisible();

    await page.goto(PUBLIC_URL);
    await expect(page.getByText(text)).toBeVisible();
  });
});

test.describe("reporter", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await signIn(page, REPORTER);
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  });

  test("sees the totals grow with a donation, and exports them without names", async ({ page, request }) => {
    const total = page.locator(".report-total__value").first();
    const euros = async () => Number((await total.innerText()).replace(/[^\d.]/g, ""));
    const before = await euros();

    const donor = newDonor("Counted Donor");
    await donate(request, donor, { amountCents: 12_300 });
    await page.reload();
    await expect.poll(euros).toBe(before + 123);

    const csv = await exportCsv(page);
    expect(csv).not.toContain(donor.name);
    expect(csv).not.toContain("@");
  });

  test("cannot open anything with donor data", async ({ page }) => {
    await expect(page.getByRole("navigation").getByRole("link")).toHaveText(["Reports"]);
    for (const path of ["/donations", "/monthly", "/opt-ins", "/content"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "Access restricted" })).toBeVisible();
    }
    for (const path of ["donations", "donations/export", "subscriptions", "opt-ins", "opt-ins/export", "content?locale=en"]) {
      expect((await page.request.get(`/api/v1/admin/${path}`)).status(), path).toBe(403);
    }
  });
});
