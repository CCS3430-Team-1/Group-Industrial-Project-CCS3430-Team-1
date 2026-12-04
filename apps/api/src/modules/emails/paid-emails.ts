import type { PaidListener } from "../payments/payment-events.service.js";
import type { Mailer } from "./mailer.js";
import { donorConfirmation, staffNotification } from "./templates.js";

export interface PaidEmailSettings {
  /** The WE LEAD inbox. */
  notifyTo: string;
  cancelPageUrl: string;
}

/**
 * For every donation that becomes PAID (webhook or renewal): the donor's
 * confirmation and the WE LEAD notification. They are sent independently,
 * so one failing does not stop the other. Failures are logged by reference
 * only (no names or addresses) and never affect the payment.
 */
export function paidDonationEmails(mailer: Mailer, settings: PaidEmailSettings): PaidListener {
  return async (paid) => {
    const [donor, staff] = await Promise.allSettled([
      mailer.send({
        to: { name: paid.donor.fullName, address: paid.donor.email },
        ...donorConfirmation(paid, settings.cancelPageUrl),
      }),
      mailer.send({
        to: settings.notifyTo,
        replyTo: { name: paid.donor.fullName, address: paid.donor.email },
        ...staffNotification(paid),
      }),
    ]);

    if (donor.status === "rejected") {
      const lostLink = paid.subscription?.cancelToken
        ? " It held the cancel link, which cannot be sent again: the donor has to ask WE LEAD to cancel."
        : "";
      console.error(`Confirmation e-mail for donation ${paid.ref} was not sent.${lostLink}`, errorMessage(donor.reason));
    }
    if (staff.status === "rejected") {
      console.error(`WE LEAD notification for donation ${paid.ref} was not sent.`, errorMessage(staff.reason));
    }
  };
}

/** SMTP errors can quote the whole server reply; the message is enough. */
function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
