import { expect, test, type Page } from "@playwright/test";
import { emailsTo, finishPayment, goToCheckout, newDonor, orderAtViva, returnFromCheckout } from "./payments";

async function fillForm(page: Page, donor: { name: string; email: string }) {
  await page.goto("/");
  await page.getByLabel("Full name").fill(donor.name);
  await page.getByLabel("Email address").fill(donor.email);
}

test("one-off donation: paid, thanked and confirmed by e-mail", async ({ page, request }) => {
  const donor = newDonor("Paid Donor");
  await fillForm(page, donor);
  await page.getByRole("radio", { name: "€50" }).check();

  const order = await goToCheckout(page, "Donate €50");
  expect(await orderAtViva(request, order)).toMatchObject({ amountCents: 5000, allowRecurring: false });
  expect(await emailsTo(request, donor.email)).toHaveLength(0);

  await finishPayment(request, order, "paid");
  await returnFromCheckout(page, "success", order);

  await expect(page.getByRole("heading", { name: "Thank you for supporting WE LEAD!" })).toBeVisible();
  await expect(page.getByText("One-off donation of €50")).toBeVisible();
  const [email, ...others] = await emailsTo(request, donor.email);
  expect(others).toHaveLength(0);
  expect(email).toContain("application/pdf");

  await page.reload();
  await expect(page.getByText("One-off donation of €50")).toBeVisible();
});

test("one-off donation: the page waits for a late confirmation", async ({ page, request }) => {
  await fillForm(page, newDonor("Early Donor"));
  await page.getByLabel("Other amount").fill("12.50");

  const order = await goToCheckout(page, "Donate €12.50");
  await returnFromCheckout(page, "success", order);
  await expect(page.getByRole("heading", { name: "Confirming your donation…" })).toBeVisible();

  await finishPayment(request, order, "paid");
  await expect(page.getByRole("heading", { name: "Thank you for supporting WE LEAD!" })).toBeVisible();
});

test("failed donation: explained, and the donor can try again", async ({ page, request }) => {
  const donor = newDonor("Declined Donor");
  await fillForm(page, donor);
  await page.getByLabel("Other amount").fill("35");

  const order = await goToCheckout(page, "Donate €35");
  await finishPayment(request, order, "declined");
  await returnFromCheckout(page, "failure", order);

  await expect(page.getByRole("heading", { name: "Payment could not be completed" })).toBeVisible();
  await expect(page.getByText("GR08")).toBeVisible();
  expect(await emailsTo(request, donor.email)).toHaveLength(0);

  await page.getByRole("link", { name: "Try payment again" }).click();
  await expect(page.getByLabel("Other amount")).toHaveValue("35");
});

test("cancelled donation: nothing is charged", async ({ page, request }) => {
  const donor = newDonor("Cancelled Donor");
  await fillForm(page, donor);

  const order = await goToCheckout(page, "Donate €20");
  await returnFromCheckout(page, "failure", order);

  await expect(page.getByRole("heading", { name: "Donation cancelled" })).toBeVisible();
  expect(await emailsTo(request, donor.email)).toHaveLength(0);
});

test("monthly donation: started, then stopped with the link in the e-mail", async ({ page, request }) => {
  const donor = newDonor("Monthly Donor");
  await fillForm(page, donor);
  await page.getByRole("radio", { name: "Monthly" }).check();

  const order = await goToCheckout(page, "Donate €20 a month");
  expect(await orderAtViva(request, order)).toMatchObject({ amountCents: 2000, allowRecurring: true });
  await finishPayment(request, order, "paid");
  await returnFromCheckout(page, "success", order);
  await expect(page.getByText("Monthly donation of €20")).toBeVisible();

  const [email] = await emailsTo(request, donor.email);
  const link = /http:\/\/localhost:\d+\/donation\/cancel\?token=[\w-]+/.exec(email ?? "")?.[0];
  expect(link).toBeDefined();
  await page.goto(link!);
  await page.getByRole("button", { name: "Stop monthly donation" }).click();
  await expect(page.getByRole("heading", { name: "Your monthly donation has stopped" })).toBeVisible();
});

test("a form with mistakes is explained and not sent", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Other amount").fill("2");
  await page.getByLabel("Email address").fill("maria");
  await page.getByRole("button", { name: "Donate", exact: true }).click();

  const summary = page.getByRole("alert").filter({ hasText: "Please check the following:" });
  await expect(summary).toContainText("The smallest donation is €5.");
  await expect(summary).toContainText("Enter your full name.");
  await expect(summary).toContainText("Enter an email address like name@example.com.");
  await expect(page).toHaveURL(/\/donation$/);
});

test("the site works in Greek", async ({ page, request }) => {
  const donor = newDonor("Ελένη");
  await fillForm(page, donor);
  await page.getByRole("button", { name: "Ελληνικά" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "el");

  const order = await goToCheckout(page, /^Δώρισε/);
  await finishPayment(request, order, "paid");
  await returnFromCheckout(page, "success", order);
  await expect(page.getByRole("heading", { name: "Σε ευχαριστούμε που στηρίζεις τη WE LEAD!" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "el");
});
