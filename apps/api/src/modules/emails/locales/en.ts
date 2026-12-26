/**
 * English e-mail texts, by translation key. `{name}` and similar are filled
 * in when the e-mail is sent; a translation must keep them as they are.
 * Plain text only: the templates escape it and add the HTML.
 */
export const en = {
  // Donor confirmation
  "donor.subject.oneOff": "Thank you for your donation to WE LEAD",
  "donor.subject.monthlyStart": "Thank you for your monthly donation to WE LEAD",
  "donor.subject.renewal": "Your monthly donation to WE LEAD",
  "donor.greeting": "Dear {name},",
  "donor.intro.oneOff": "Thank you for your donation to WE LEAD. We have received your payment.",
  "donor.intro.monthlyStart":
    "Thank you for becoming a monthly donor to WE LEAD. We have received your first payment.",
  "donor.intro.renewal":
    "We have received this month's payment of your monthly donation to WE LEAD. Thank you for your continued support.",
  "donor.cancel.intro":
    "You can stop your monthly donation at any time with the link below. Please keep this e-mail: the link is not sent again.",
  "donor.cancel.link": "Stop my monthly donation",
  "donor.cancel.renewal": "To stop your monthly donation, use the link in the e-mail we sent after your first payment.",
  "donor.certificate": "Your donation certificate is attached to this e-mail.",
  "donor.closing": "With thanks,",
  "donor.signature": "The WE LEAD team",

  // Donation certificate (PDF attached to the donor confirmation)
  "certificate.title": "Certificate of donation",
  "certificate.intro": "This certifies that",
  "certificate.donated": "donated {amount} to WE LEAD on {date}.",
  "certificate.thanks": "Thank you for helping women enter, grow and lead in tech and innovation in Greece.",
  "certificate.organisation": "WE LEAD NON PROFIT CIVIL COMPANY",
  "certificate.notTax": "This certificate is not a tax receipt and cannot be used for a tax deduction.",

  // WE LEAD notification
  "staff.subject": "New donation: {amount} from {name}",
  "staff.intro": "A donation has been paid.",
  "staff.type.monthlyStart": "Monthly, first payment",
  "staff.type.renewal": "Monthly, renewal",

  // Shared
  "field.name": "Name",
  "field.email": "E-mail",
  "field.amount": "Amount",
  "field.date": "Date",
  "field.type": "Type",
  "field.reference": "Reference",
  "field.nextPayment": "Next payment",
  "type.oneOff": "One-off",
  "type.monthly": "Monthly",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;
