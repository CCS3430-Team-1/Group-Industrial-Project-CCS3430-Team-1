import type { Locale } from "../donations/donation.types.js";
import type { PaidDonation } from "../payments/payment.types.js";
import { translator, type Translator } from "./i18n.js";

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

/** What an e-mail is made of. Each part becomes plain text and simple HTML. */
type Block =
  | { kind: "paragraph"; lines: string[] }
  | { kind: "details"; rows: [label: string, value: string][] }
  | { kind: "link"; label: string; href: string };

/**
 * The donor's confirmation. A first monthly payment carries the cancel
 * link (the only time the token exists); a renewal points back to it.
 * `hasCertificate` says that the donation certificate is attached.
 */
export function donorConfirmation(paid: PaidDonation, cancelPageUrl: string, hasCertificate: boolean): RenderedEmail {
  const tr = translator(paid.locale);
  const { t } = tr;
  const kind = paid.type === "ONE_OFF" ? "oneOff" : paid.renewal ? "renewal" : "monthlyStart";
  const nextChargeOn = paid.subscription?.nextChargeOn ?? null;
  const cancelToken = paid.subscription?.cancelToken ?? null;

  const blocks: Block[] = [
    { kind: "paragraph", lines: [t("donor.greeting", { name: paid.donor.fullName })] },
    { kind: "paragraph", lines: [t(`donor.intro.${kind}`)] },
    {
      kind: "details",
      rows: [
        [t("field.amount"), tr.money(paid.amountCents, paid.currency)],
        [t("field.date"), tr.date(paid.paidAt)],
        [t("field.type"), t(paid.type === "ONE_OFF" ? "type.oneOff" : "type.monthly")],
        [t("field.reference"), paid.ref],
        ...(nextChargeOn ? [[t("field.nextPayment"), tr.calendarDay(nextChargeOn)] as [string, string]] : []),
      ],
    },
  ];

  if (hasCertificate) blocks.push({ kind: "paragraph", lines: [t("donor.certificate")] });

  if (cancelToken) {
    blocks.push(
      { kind: "paragraph", lines: [t("donor.cancel.intro")] },
      { kind: "link", label: t("donor.cancel.link"), href: cancelLink(cancelPageUrl, cancelToken) },
    );
  } else if (paid.renewal && nextChargeOn) {
    // Without a next charge day the subscription has stopped: nothing to cancel.
    blocks.push({ kind: "paragraph", lines: [t("donor.cancel.renewal")] });
  }

  blocks.push({ kind: "paragraph", lines: [t("donor.closing"), t("donor.signature")] });

  return render(tr.locale, t(`donor.subject.${kind}`), blocks);
}

/** The notice to the WE LEAD inbox: who gave how much, and when. */
export function staffNotification(paid: PaidDonation, locale: Locale = "en"): RenderedEmail {
  const tr = translator(locale);
  const { t } = tr;
  const amount = tr.money(paid.amountCents, paid.currency);
  const type =
    paid.type === "ONE_OFF" ? t("type.oneOff") : t(paid.renewal ? "staff.type.renewal" : "staff.type.monthlyStart");

  return render(tr.locale, t("staff.subject", { amount, name: paid.donor.fullName }), [
    { kind: "paragraph", lines: [t("staff.intro")] },
    {
      kind: "details",
      rows: [
        [t("field.name"), paid.donor.fullName],
        [t("field.email"), paid.donor.email],
        [t("field.amount"), amount],
        [t("field.date"), tr.dateTime(paid.paidAt)],
        [t("field.type"), type],
        [t("field.reference"), paid.ref],
      ],
    },
  ]);
}

/** The public app's cancel page, with the token as `?token=`. */
export function cancelLink(cancelPageUrl: string, token: string): string {
  const url = new URL(cancelPageUrl);
  url.searchParams.set("token", token);
  return url.toString();
}

function render(locale: Locale, subject: string, blocks: Block[]): RenderedEmail {
  return { subject, text: renderText(blocks), html: renderHtml(locale, subject, blocks) };
}

function renderText(blocks: Block[]): string {
  const parts = blocks.map((block) => {
    switch (block.kind) {
      case "paragraph":
        return block.lines.join("\n");
      case "details":
        return block.rows.map(([label, value]) => `${label}: ${value}`).join("\n");
      case "link":
        return `${block.label}: ${block.href}`;
    }
  });
  return `${parts.join("\n\n")}\n`;
}

const FONT = "font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a";

function renderHtml(locale: Locale, subject: string, blocks: Block[]): string {
  const body = blocks.map((block) => {
    switch (block.kind) {
      case "paragraph":
        return `<p style="margin:0 0 16px">${block.lines.map(escapeHtml).join("<br>")}</p>`;
      case "details":
        return (
          `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;border-collapse:collapse">` +
          block.rows
            .map(
              ([label, value]) =>
                `<tr><td style="padding:4px 16px 4px 0;color:#555555">${escapeHtml(label)}</td>` +
                `<td style="padding:4px 0;font-weight:bold">${escapeHtml(value)}</td></tr>`,
            )
            .join("") +
          `</table>`
        );
      case "link":
        return `<p style="margin:0 0 16px"><a href="${escapeHtml(block.href)}">${escapeHtml(block.label)}</a></p>`;
    }
  });

  return [
    `<!DOCTYPE html>`,
    `<html lang="${locale}">`,
    `<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>`,
    `<body style="margin:0;padding:24px;background:#ffffff;${FONT}">`,
    `<div style="max-width:600px;margin:0 auto">`,
    ...body,
    `</div>`,
    `</body>`,
    `</html>`,
    ``,
  ].join("\n");
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]!);
}
