import type { PaidDonation } from "../payments/payment.types.js";
import type { PaidListener } from "../payments/payment-events.service.js";
import { donationCertificate } from "./certificate.js";
import type { EmailMessage, Mailer } from "./mailer.js";
import { donorConfirmation, staffNotification } from "./templates.js";

export interface PaidEmailSettings {
  /** The WE LEAD inbox. */
  notifyTo: string;
  cancelPageUrl: string;
}

/**
 * For every donation that becomes PAID (webhook or renewal): the donor's
 * confirmation, with the donation certificate attached, and the WE LEAD
 * notification. They are sent independently, so one failing does not stop the
 * other. Failures are logged by reference only (no names or addresses) and
 * never affect the payment.
 */
export function paidDonationEmails(mailer: Mailer, settings: PaidEmailSettings): PaidListener {
  return async (paid) => {
    const [donor, staff] = await Promise.allSettled([
      donorMessage(paid, settings.cancelPageUrl).then((message) => mailer.send(message)),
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

/** Without a certificate the confirmation still goes out: it can hold the donor's only cancel link. */
async function donorMessage(paid: PaidDonation, cancelPageUrl: string): Promise<EmailMessage> {
  const certificate = await donationCertificate(paid).catch((err: unknown) => {
    console.error(`The certificate for donation ${paid.ref} could not be made.`, errorMessage(err));
    return null;
  });
  return {
    to: { name: paid.donor.fullName, address: paid.donor.email },
    ...donorConfirmation(paid, cancelPageUrl, certificate !== null),
    ...(certificate && { attachments: [{ ...certificate, contentType: "application/pdf" }] }),
  };
}

/** SMTP errors can quote the whole server reply; the message is enough. */
function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}
