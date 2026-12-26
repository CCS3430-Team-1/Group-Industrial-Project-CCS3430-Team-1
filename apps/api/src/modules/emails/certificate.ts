import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import type { PaidDonation } from "../payments/payment.types.js";
import { translator } from "./i18n.js";

/** Same depth in `src` and `dist`, so this finds apps/api/assets from both. */
const LOGO = fileURLToPath(new URL("../../../assets/welead-logo.png", import.meta.url));
/** Has Greek and Cyrillic; the fonts built into PDF readers have neither. */
const fonts = createRequire(import.meta.url);
const REGULAR = fonts.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf");
const BOLD = fonts.resolve("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf");

/** Brand colours (#5). */
const GREEN = "#143727";
const YELLOW = "#FFCF07";
const GREY = "#555555";

const MARGIN = 72;
const NAME_SIZES = [30, 26, 22, 18, 15];
/** The name is centred in this band, whether it takes one line or two. */
const NAME_BAND = { top: 244, height: 76 };

/** A joined "fi" is read aloud and copied as "f". fontkit takes a map to switch it off; the types only know lists. */
const NO_LIGATURES = { liga: false } as unknown as PDFKit.Mixins.OpenTypeFeatures[];

export interface Certificate {
  filename: string;
  content: Buffer;
}

/**
 * The donor's donation certificate (T27, #38): one A4 page in the language
 * of the confirmation e-mail it is attached to. WE LEAD chose a certificate
 * and not a tax receipt (#8), and the page says so.
 */
export function donationCertificate(paid: PaidDonation): Promise<Certificate> {
  const { locale, t, money, date } = translator(paid.locale);
  const title = t("certificate.title");

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: MARGIN,
      lang: locale,
      displayTitle: true,
      info: { Title: `${title} ${paid.ref}`, Author: "WE LEAD", CreationDate: paid.paidAt },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () =>
      resolve({ filename: `WE-LEAD-donation-certificate-${paid.ref}.pdf`, content: Buffer.concat(chunks) }),
    );

    const { width, height } = doc.page;
    const textWidth = width - 2 * MARGIN;
    const line = (text: string, y: number, font: string, size: number, color = GREEN) =>
      doc.font(font).fontSize(size).fillColor(color).text(text, MARGIN, y, { width: textWidth, align: "center", features: NO_LIGATURES });

    doc.rect(24, 24, width - 48, height - 48).lineWidth(3).stroke(GREEN);
    doc.rect(32, 32, width - 64, height - 64).lineWidth(1).stroke(YELLOW);
    doc.image(LOGO, (width - 200) / 2, 80, { width: 200 });
    line(title, 148, BOLD, 28);
    doc.rect(width / 2 - 40, 194, 80, 4).fill(YELLOW);

    line(t("certificate.intro"), 222, REGULAR, 14);
    // A name can be 120 characters: the largest size that needs at most two lines.
    const name = paid.donor.fullName.replace(/\s+/g, " ").trim();
    const nameHeight = (size: number) => doc.font(BOLD).fontSize(size).heightOfString(name, { width: textWidth });
    const nameSize =
      NAME_SIZES.find((size) => nameHeight(size) <= 2 * doc.currentLineHeight(true) + 1) ?? NAME_SIZES.at(-1)!;
    line(name, NAME_BAND.top + (NAME_BAND.height - nameHeight(nameSize)) / 2, BOLD, nameSize);

    line(t("certificate.donated", { amount: money(paid.amountCents, paid.currency), date: date(paid.paidAt) }), 332, REGULAR, 14);
    line(t("certificate.thanks"), 362, REGULAR, 12);

    line(t("certificate.organisation"), 430, BOLD, 11);
    line(`${t("field.reference")}: ${paid.ref}`, 448, REGULAR, 10, GREY);
    line(t("certificate.notTax"), 490, REGULAR, 9, GREY);
    doc.end();
  });
}
