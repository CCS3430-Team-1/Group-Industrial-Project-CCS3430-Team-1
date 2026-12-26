import { donorConfirmation, staffNotification } from "../../apps/api/src/modules/emails/templates.js";
import type { PaidDonation } from "../../apps/api/src/modules/payments/payment.types.js";
import { nextChargeDay, utcDay } from "../../apps/api/src/modules/subscriptions/schedule.js";
import { CURRENCY } from "../../apps/api/src/modules/donations/donation.types.js";
import { absolute, links } from "./base.js";
import { randomBytes } from "./crypto.js";
import type { Data, Donation } from "./store.js";

const STAFF_INBOX = "WE LEAD <team@welead.example>";

export const findOrder = (data: Data, orderCode: string) => data.donations.find((row) => row.orderCode === orderCode);

/** What Viva's webhook does on a server: settles the donation, and a paid one sends its two e-mails. */
export function settle(data: Data, donation: Donation, outcome: "paid" | "declined"): void {
  if (donation.status === "PAID") return;
  if (outcome === "declined") {
    donation.status = "FAILED";
    return;
  }

  const now = new Date();
  Object.assign(donation, { status: "PAID", paidAt: now.toISOString() });
  let subscription: PaidDonation["subscription"] = null;
  if (donation.type === "MONTHLY") {
    const today = utcDay(now);
    const nextChargeOn = nextChargeDay(today.getUTCDate(), today);
    const cancelToken = randomBytes(32).toString("base64url");
    const id = crypto.randomUUID();
    data.subscriptions.push({
      id,
      donorId: donation.donorId,
      amountCents: donation.amountCents,
      status: "active",
      createdAt: now.toISOString(),
      nextChargeOn: nextChargeOn.toISOString(),
      cancelledAt: null,
      cancelToken,
    });
    donation.subscriptionId = id;
    subscription = { id, nextChargeOn, cancelToken };
  }

  const { fullName, email } = data.donors.find(({ id }) => id === donation.donorId)!;
  const paid: PaidDonation = {
    donationId: donation.id,
    ref: donation.ref,
    type: donation.type,
    amountCents: donation.amountCents,
    currency: CURRENCY,
    paidAt: now,
    locale: donation.locale,
    donor: { fullName, email },
    renewal: false,
    subscription,
  };
  const send = (to: string, { subject, html }: { subject: string; html: string }) =>
    data.emails.push({ to, subject, html, sentAt: now.toISOString() });
  send(STAFF_INBOX, staffNotification(paid));
  // No certificate: the code that draws the PDF needs a server.
  send(`${fullName} <${email}>`, donorConfirmation(paid, absolute(`${links.donate}donation/cancel`), false));
}
