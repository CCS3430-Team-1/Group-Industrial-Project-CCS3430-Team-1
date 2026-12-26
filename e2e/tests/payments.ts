import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { CONTROL_PORT, PUBLIC_URL } from "./environment";

/** The stand-ins for Viva and the mail server (apps/api/test/e2e/server.ts). */
const CONTROL = `http://127.0.0.1:${CONTROL_PORT}`;

/** A new donor each time: one-off names keep the tests apart in the shared database. */
export function newDonor(name: string) {
  const id = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  return { name: `${name} ${id}`, email: `donor-${id}@example.com` };
}

/**
 * Presses the donate button and follows the donor to the provider. Viva's own
 * page is replaced by an empty one, so nothing leaves this computer. Returns
 * the order code that Viva would show the donor's payment under.
 */
export async function goToCheckout(page: Page, button: string | RegExp): Promise<string> {
  await page.route("https://demo.vivapayments.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Viva checkout</title>" }),
  );
  await page.getByRole("button", { name: button }).click();
  await page.waitForURL("https://demo.vivapayments.com/web/checkout?ref=*");
  return new URL(page.url()).searchParams.get("ref")!;
}

/** The order as Viva received it. */
export async function orderAtViva(request: APIRequestContext, orderCode: string) {
  return (await request.get(`${CONTROL}/orders/${orderCode}`)).json();
}

/** Viva takes the payment, or refuses the card, and sends the API its webhook. */
export async function finishPayment(request: APIRequestContext, orderCode: string, outcome: "paid" | "declined") {
  const res = await request.post(`${CONTROL}/orders/${orderCode}/${outcome}`);
  expect(await res.json()).toEqual({ webhookStatus: 200 });
}

/** Viva sends the donor back to the success or failure URL, with the language of its page. */
export async function returnFromCheckout(page: Page, result: "success" | "failure", orderCode: string) {
  const { requestLang } = await orderAtViva(page.request, orderCode);
  await page.goto(`/donation/${result}?s=${orderCode}&lang=${requestLang}&eventId=0&eci=1`);
}

/** E-mails sent to an address, with the quoted-printable text made readable. */
export async function emailsTo(request: APIRequestContext, address: string): Promise<string[]> {
  const messages = (await (await request.get(`${CONTROL}/emails`, { params: { to: address } })).json()) as {
    data: string;
  }[];
  return messages.map(({ data }) =>
    data.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
  );
}

/** A paid donation without the browser, for the tests of the staff site. */
export async function donate(
  request: APIRequestContext,
  donor: { name: string; email: string },
  donation: { amountCents: number; type?: "ONE_OFF" | "MONTHLY"; newsletterOptIn?: boolean },
): Promise<{ ref: string }> {
  const res = await request.post(`${PUBLIC_URL}/api/v1/donations`, {
    data: { type: "ONE_OFF", fullName: donor.name, email: donor.email, ...donation },
  });
  expect(res.status()).toBe(201);
  const { ref, checkoutUrl } = (await res.json()) as { ref: string; checkoutUrl: string };
  await finishPayment(request, new URL(checkoutUrl).searchParams.get("ref")!, "paid");
  return { ref };
}
