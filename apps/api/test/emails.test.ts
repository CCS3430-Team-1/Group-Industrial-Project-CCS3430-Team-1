import { createServer, type Server } from "node:net";
import { extractText, getMeta } from "unpdf";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as certificates from "../src/modules/emails/certificate.js";
import { describeEmailConfig, loadEmailConfig, type EmailConfig } from "../src/modules/emails/email-config.js";
import { CATALOGS, emailLocale, translator } from "../src/modules/emails/i18n.js";
import { en, type MessageKey, type Messages } from "../src/modules/emails/locales/en.js";
import { createSmtpMailer, type EmailMessage, type Mailer } from "../src/modules/emails/mailer.js";
import { paidDonationEmails } from "../src/modules/emails/paid-emails.js";
import { cancelLink, donorConfirmation, staffNotification } from "../src/modules/emails/templates.js";
import type { PaidDonation } from "../src/modules/payments/payment.types.js";

vi.mock("../src/modules/emails/certificate.js", { spy: true });

const CANCEL_PAGE = "http://localhost:5173/donation/cancel";
const TOKEN = "Ab3_-xYz0123456789Ab3_-xYz0123456789Ab3_-xY";

/** 4 December 2026, 15:31 UTC = 17:31 in Athens. */
const PAID_AT = new Date("2026-12-04T15:31:00Z");

function paidDonation(overrides: Partial<PaidDonation> = {}): PaidDonation {
  return {
    donationId: "00000000-0000-4000-8000-000000000010",
    ref: "d_7Hq2xK9pLm3N",
    type: "ONE_OFF",
    amountCents: 2000,
    currency: "EUR",
    paidAt: PAID_AT,
    locale: "en",
    donor: { fullName: "Maria Papadopoulou", email: "maria@example.com" },
    renewal: false,
    subscription: null,
    ...overrides,
  };
}

const firstMonthly = () =>
  paidDonation({
    type: "MONTHLY",
    subscription: { id: "sub-1", nextChargeOn: new Date("2027-01-04T00:00:00Z"), cancelToken: TOKEN },
  });

const renewal = (nextChargeOn: Date | null = new Date("2027-02-04T00:00:00Z")) =>
  paidDonation({ type: "MONTHLY", renewal: true, subscription: { id: "sub-1", nextChargeOn, cancelToken: null } });

const GREEK = { ...CATALOGS.el };

/** Replaces Greek texts for one test. */
function withGreek(messages: Partial<Messages>) {
  Object.assign(CATALOGS.el, messages);
}

afterEach(() => {
  Object.assign(CATALOGS.el, GREEK);
  vi.restoreAllMocks();
});

describe("donor confirmation", () => {
  it("thanks the donor for a one-off donation with amount, date and reference", () => {
    const email = donorConfirmation(paidDonation(), CANCEL_PAGE, false);

    expect(email.subject).toBe("Thank you for your donation to WE LEAD");
    expect(email.text).toBe(
      [
        "Dear Maria Papadopoulou,",
        "",
        "Thank you for your donation to WE LEAD. We have received your payment.",
        "",
        "Amount: €20.00",
        "Date: 4 December 2026",
        "Type: One-off",
        "Reference: d_7Hq2xK9pLm3N",
        "",
        "With thanks,",
        "The WE LEAD team",
        "",
      ].join("\n"),
    );
    expect(email.html).toContain('<html lang="en">');
    expect(email.html).toContain("<title>Thank you for your donation to WE LEAD</title>");
    expect(email.html).toContain(">€20.00</td>");
    expect(email.html).not.toContain("<a ");
  });

  it("gives a first monthly payment the cancel link and the next payment day", () => {
    const email = donorConfirmation(firstMonthly(), CANCEL_PAGE, false);
    const link = `${CANCEL_PAGE}?token=${TOKEN}`;

    expect(email.subject).toBe("Thank you for your monthly donation to WE LEAD");
    expect(email.text).toContain("We have received your first payment.");
    expect(email.text).toContain("Type: Monthly\n");
    expect(email.text).toContain("Next payment: 4 January 2027");
    expect(email.text).toContain(`Stop my monthly donation: ${link}`);
    expect(email.html).toContain(`<a href="${link}">Stop my monthly donation</a>`);
  });

  it("points a renewal back to the first e-mail's link, which only that e-mail has", () => {
    const email = donorConfirmation(renewal(), CANCEL_PAGE, false);

    expect(email.subject).toBe("Your monthly donation to WE LEAD");
    expect(email.text).toContain("We have received this month's payment");
    expect(email.text).toContain("Next payment: 4 February 2027");
    expect(email.text).toContain("use the link in the e-mail we sent after your first payment");
    expect(email.text).not.toContain("token=");
  });

  it("leaves out the next payment and the cancel hint once the subscription has stopped", () => {
    const email = donorConfirmation(renewal(null), CANCEL_PAGE, false);

    expect(email.text).not.toContain("Next payment");
    expect(email.text).not.toContain("To stop your monthly donation");
  });

  it("escapes the donor's name in the HTML", () => {
    const email = donorConfirmation(
      paidDonation({ donor: { fullName: `<img src=x onerror="alert(1)"> O'Brien & Co`, email: "x@example.com" } }),
      CANCEL_PAGE,
      false,
    );

    expect(email.html).toContain("Dear &lt;img src=x onerror=&quot;alert(1)&quot;&gt; O&#39;Brien &amp; Co,");
    expect(email.html).not.toContain("<img");
    expect(email.text).toContain(`Dear <img src=x onerror="alert(1)"> O'Brien & Co,`);
  });

  it("is in English for a Greek donor when a Greek text is missing", () => {
    delete CATALOGS.el["donor.closing"];

    const email = donorConfirmation(paidDonation({ locale: "el" }), CANCEL_PAGE, false);

    expect(email.text).toContain("Dear Maria Papadopoulou,");
    expect(email.text).toContain("Amount: €20.00");
    expect(email.html).toContain('<html lang="en">');
  });

  it("is in Greek, with Greek amounts and dates, once every key is translated", () => {
    // Stand-in translation: the English text marked, so every key is present.
    withGreek(Object.fromEntries(Object.entries(en).map(([key, text]) => [key, `[el] ${text}`])));

    const email = donorConfirmation(paidDonation({ locale: "el" }), CANCEL_PAGE, false);

    expect(email.subject).toBe("[el] Thank you for your donation to WE LEAD");
    expect(email.text).toContain("[el] Dear Maria Papadopoulou,");
    // Greek puts a no-break space before the euro sign.
    expect(email.text).toContain("[el] Amount: 20,00\u00a0€");
    expect(email.text).toContain("[el] Date: 4 Δεκεμβρίου 2026");
    expect(email.html).toContain('<html lang="el">');
  });

  it("thanks a Greek donor with the Greek texts", () => {
    const email = donorConfirmation(paidDonation({ locale: "el" }), CANCEL_PAGE, true);

    expect(email.subject).toBe("Σε ευχαριστούμε για τη δωρεά σου στη WE LEAD");
    expect(email.text).toBe(
      [
        "Γεια σου Maria Papadopoulou,",
        "",
        "Σε ευχαριστούμε για τη δωρεά σου στη WE LEAD. Λάβαμε την πληρωμή σου.",
        "",
        "Ποσό: 20,00\u00a0€",
        "Ημερομηνία: 4 Δεκεμβρίου 2026",
        "Τύπος: Εφάπαξ",
        "Κωδικός αναφοράς: d_7Hq2xK9pLm3N",
        "",
        "Θα βρεις τη βεβαίωση της δωρεάς σου συνημμένη σε αυτό το email.",
        "",
        "Με ευγνωμοσύνη,",
        "Η ομάδα της WE LEAD",
        "",
      ].join("\n"),
    );
  });
});

describe("donation certificate", () => {
  const { donationCertificate } = certificates;
  const read = async (content: Buffer) => {
    const { totalPages, text } = await extractText(new Uint8Array(content), { mergePages: true });
    return { totalPages, text: text.replace(/\s+/g, " ") };
  };

  it("names the donor, amount, date and reference, and is not a tax receipt", async () => {
    const { filename, content } = await donationCertificate(paidDonation());

    expect(filename).toBe("WE-LEAD-donation-certificate-d_7Hq2xK9pLm3N.pdf");
    const { totalPages, text } = await read(content);
    expect(totalPages).toBe(1);
    expect(text).toContain("Certificate of donation");
    expect(text).toContain("This certifies that Maria Papadopoulou donated €20.00 to WE LEAD on 4 December 2026.");
    expect(text).toContain("Reference: d_7Hq2xK9pLm3N");
    expect(text).toContain("This certificate is not a tax receipt and cannot be used for a tax deduction.");
    expect(text).not.toContain("maria@example.com");
    const { info } = await getMeta(new Uint8Array(content));
    expect(info).toMatchObject({ Title: "Certificate of donation d_7Hq2xK9pLm3N", Author: "WE LEAD", Language: "en" });
  });

  it("uses the day in Greece", async () => {
    // 22:30 UTC on the 31st is already the new year in Athens.
    const { content } = await donationCertificate(paidDonation({ paidAt: new Date("2026-12-31T22:30:00Z") }));
    expect((await read(content)).text).toContain("on 1 January 2027.");
  });

  it.each([
    ["Greek", "Ελένη Παπαδοπούλου-Γεωργίου"],
    ["accents and apostrophes", "Zoë O'Brien-Müller Şahin"],
    ["the longest name", `${"Maria Konstantina ".repeat(6)}Papadopo`.padEnd(120, "u")],
    ["the longest name without spaces", "W".repeat(120)],
    ["line breaks", "Maria\nPapadopoulou"],
  ])("fits a name with %s on one page", async (_name, fullName) => {
    const { content } = await donationCertificate(paidDonation({ donor: { fullName, email: "x@example.com" } }));
    const { totalPages, text } = await read(content);
    expect(totalPages).toBe(1);
    expect(text.replace(/ /g, "")).toContain(fullName.replace(/\s/g, ""));
    expect(text).toContain("cannot be used for a tax deduction.");
  });

  it("is in Greek once every key is translated", async () => {
    withGreek({ ...en, "certificate.title": "Βεβαίωση δωρεάς", "certificate.donated": "{amount} – {date}" });
    const { text } = await read((await donationCertificate(paidDonation({ locale: "el" }))).content);
    expect(text).toContain("Βεβαίωση δωρεάς");
    expect(text).toContain("20,00 € – 4 Δεκεμβρίου 2026");
  });

  it("fits the Greek texts on one page", async () => {
    const { totalPages, text } = await read((await donationCertificate(paidDonation({ locale: "el" }))).content);
    expect(totalPages).toBe(1);
    expect(text).toContain("δώρισε 20,00 € στη WE LEAD στις 4 Δεκεμβρίου 2026.");
    expect(text).toContain("δεν είναι φορολογική απόδειξη");
  });
});

describe("WE LEAD notification", () => {
  it("has the donor's name, e-mail, amount and date", () => {
    const email = staffNotification(paidDonation());

    expect(email.subject).toBe("New donation: €20.00 from Maria Papadopoulou");
    expect(email.text).toBe(
      [
        "A donation has been paid.",
        "",
        "Name: Maria Papadopoulou",
        "E-mail: maria@example.com",
        "Amount: €20.00",
        "Date: 4 December 2026 at 17:31 EET",
        "Type: One-off",
        "Reference: d_7Hq2xK9pLm3N",
        "",
      ].join("\n"),
    );
    expect(email.html).toContain(">maria@example.com</td>");
  });

  it("tells a first monthly payment from a renewal", () => {
    expect(staffNotification(firstMonthly()).text).toContain("Type: Monthly, first payment");
    expect(staffNotification(renewal()).text).toContain("Type: Monthly, renewal");
  });

  it("shows summer time in summer", () => {
    expect(staffNotification(paidDonation({ paidAt: new Date("2026-07-01T09:05:00Z") })).text).toContain(
      "Date: 1 July 2026 at 12:05 EEST",
    );
  });

  it("is never the donor's language: WE LEAD reads it", () => {
    withGreek(Object.fromEntries(Object.entries(en).map(([key, text]) => [key, `[el] ${text}`])));

    expect(staffNotification(paidDonation({ locale: "el" })).subject).toBe("New donation: €20.00 from Maria Papadopoulou");
  });
});

describe("translations", () => {
  const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it("keep the English placeholders in every translated text", () => {
    for (const [locale, catalog] of Object.entries(CATALOGS)) {
      for (const [key, text] of Object.entries(catalog)) {
        expect(placeholders(text), `${locale} ${key}`).toEqual(placeholders(en[key as MessageKey]));
      }
    }
  });

  it("fill in placeholders and leave unknown ones visible", () => {
    const { t } = translator("en");
    expect(t("donor.greeting", { name: "A $& B" })).toBe("Dear A $& B,");
    expect(t("donor.greeting")).toBe("Dear {name},");
  });

  it("use English when a language is incomplete", () => {
    expect(emailLocale("en")).toBe("en");
    expect(emailLocale("el")).toBe("el");
    delete CATALOGS.el["donor.closing"];
    expect(emailLocale("el")).toBe("en");
  });

  it("build the cancel link with the token encoded", () => {
    expect(cancelLink("https://donate.welead.gr/donation/cancel?from=email", "a+b/c=")).toBe(
      "https://donate.welead.gr/donation/cancel?from=email&token=a%2Bb%2Fc%3D",
    );
  });
});

class RecordingMailer implements Mailer {
  readonly sent: EmailMessage[] = [];
  readonly failFor = new Set<string>();

  async send(message: EmailMessage): Promise<void> {
    const to = typeof message.to === "string" ? message.to : message.to.address;
    if (this.failFor.has(to)) throw new Error(`550 mailbox ${to} unavailable`);
    this.sent.push(message);
  }
}

const settings = { notifyTo: "team@welead.test", cancelPageUrl: CANCEL_PAGE };

describe("paidDonationEmails", () => {
  it("sends the donor confirmation and the WE LEAD notification", async () => {
    const mailer = new RecordingMailer();

    await paidDonationEmails(mailer, settings)(firstMonthly());

    expect(mailer.sent).toHaveLength(2);
    const staff = mailer.sent.find((m) => m.to === settings.notifyTo);
    const donor = mailer.sent.find((m) => m !== staff);
    expect(donor).toMatchObject({
      to: { name: "Maria Papadopoulou", address: "maria@example.com" },
      subject: "Thank you for your monthly donation to WE LEAD",
    });
    expect(donor?.text).toContain(`token=${TOKEN}`);
    expect(donor?.text).toContain("Your donation certificate is attached to this e-mail.");
    expect(donor?.attachments).toEqual([
      { filename: "WE-LEAD-donation-certificate-d_7Hq2xK9pLm3N.pdf", contentType: "application/pdf", content: expect.any(Buffer) },
    ]);
    expect(staff?.attachments).toBeUndefined();
    expect(staff).toMatchObject({
      to: "team@welead.test",
      replyTo: { name: "Maria Papadopoulou", address: "maria@example.com" },
      subject: "New donation: €20.00 from Maria Papadopoulou",
    });
    expect(staff?.text).not.toContain(TOKEN);
  });

  it("still sends one e-mail when the other fails, and logs no personal data", async () => {
    const mailer = new RecordingMailer();
    mailer.failFor.add("maria@example.com");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(paidDonationEmails(mailer, settings)(firstMonthly())).resolves.toBeUndefined();

    expect(mailer.sent.map((m) => m.to)).toEqual(["team@welead.test"]);
    expect(errors).toHaveBeenCalledTimes(1);
    const logged = String(errors.mock.calls[0]?.[0]);
    expect(logged).toContain("d_7Hq2xK9pLm3N");
    expect(logged).toContain("cancel link");
    expect(logged).not.toContain("Maria");
    expect(logged).not.toContain(TOKEN);
  });

  it("makes a certificate for every monthly payment", async () => {
    const mailer = new RecordingMailer();
    await paidDonationEmails(mailer, settings)(renewal());
    expect(mailer.sent.find((m) => m.to !== settings.notifyTo)?.attachments).toHaveLength(1);
  });

  it("sends the confirmation without a certificate if that fails: it holds the only cancel link", async () => {
    const mailer = new RecordingMailer();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(certificates.donationCertificate).mockRejectedValueOnce(new Error("font missing"));

    await paidDonationEmails(mailer, settings)(firstMonthly());

    const donor = mailer.sent.find((m) => m.to !== settings.notifyTo);
    expect(donor?.text).toContain(`token=${TOKEN}`);
    expect(donor?.text).not.toContain("certificate");
    expect(donor?.attachments).toBeUndefined();
    expect(mailer.sent).toHaveLength(2);
    expect(errors.mock.calls).toEqual([["The certificate for donation d_7Hq2xK9pLm3N could not be made.", "font missing"]]);
  });

  it("logs a failed WE LEAD notification", async () => {
    const mailer = new RecordingMailer();
    mailer.failFor.add("team@welead.test");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    await paidDonationEmails(mailer, settings)(paidDonation());

    expect(mailer.sent).toHaveLength(1);
    expect(String(errors.mock.calls[0]?.[0])).toBe("WE LEAD notification for donation d_7Hq2xK9pLm3N was not sent.");
  });
});

describe("loadEmailConfig", () => {
  it("points at the Mailpit test inbox in development", () => {
    const config = loadEmailConfig({}, false);
    expect(config).toEqual({
      smtp: { host: "localhost", port: 1025, secure: false, user: null, password: null },
      from: "WE LEAD <donations@welead.test>",
      notifyTo: "team@welead.test",
      cancelPageUrl: "http://localhost:5173/donation/cancel",
    });
    expect(describeEmailConfig(config)).toBe("E-mail: SMTP localhost:1025, WE LEAD notifications to team@welead.test.");
  });

  const productionEnv = {
    SMTP_HOST: "smtp.example.org",
    SMTP_USER: "apikey",
    SMTP_PASSWORD: "smtp-secret",
    MAIL_FROM: "WE LEAD <donations@welead.gr>",
    WELEAD_NOTIFY_EMAIL: "info@welead.gr",
    CANCEL_PAGE_URL: "https://donate.welead.gr/donation/cancel",
  };

  it("reads the production settings, with port 587 and STARTTLS by default", () => {
    const config = loadEmailConfig(productionEnv, true);
    expect(config.smtp).toEqual({ host: "smtp.example.org", port: 587, secure: false, user: "apikey", password: "smtp-secret" });
    expect(describeEmailConfig(config)).not.toContain("smtp-secret");
  });

  it("uses TLS from the start on port 465 unless told otherwise", () => {
    expect(loadEmailConfig({ SMTP_PORT: "465" }, false).smtp.secure).toBe(true);
    expect(loadEmailConfig({ SMTP_PORT: "465", SMTP_SECURE: "false" }, false).smtp.secure).toBe(false);
  });

  it.each(["SMTP_HOST", "MAIL_FROM", "WELEAD_NOTIFY_EMAIL", "CANCEL_PAGE_URL"])(
    "refuses to start in production without %s",
    (name) => {
      expect(() => loadEmailConfig({ ...productionEnv, [name]: "" }, true)).toThrow(name);
    },
  );

  it("refuses bad settings", () => {
    expect(() => loadEmailConfig({ SMTP_PORT: "smtp" }, false)).toThrow(/SMTP_PORT/);
    expect(() => loadEmailConfig({ SMTP_USER: "apikey" }, false)).toThrow(/SMTP_USER and SMTP_PASSWORD/);
    expect(() => loadEmailConfig({ CANCEL_PAGE_URL: "/donation/cancel" }, false)).toThrow(/CANCEL_PAGE_URL/);
    expect(() =>
      loadEmailConfig({ ...productionEnv, CANCEL_PAGE_URL: "http://donate.welead.gr/donation/cancel" }, true),
    ).toThrow(/https/);
  });
});

/** Just enough of an SMTP server to accept one message and keep its text. */
function fakeSmtpServer(): Promise<{ server: Server; port: number; received: Promise<{ envelope: string[]; data: string }> }> {
  let deliver: (message: { envelope: string[]; data: string }) => void;
  const received = new Promise<{ envelope: string[]; data: string }>((resolve) => (deliver = resolve));

  const server = createServer((socket) => {
    const envelope: string[] = [];
    let buffer = "";
    let inData = false;
    socket.write("220 fake ESMTP\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          deliver({ envelope, data: buffer.slice(0, end) });
          buffer = buffer.slice(end + 5);
          inData = false;
          socket.write("250 queued\r\n");
          continue;
        }
        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const command = line.slice(0, 4).toUpperCase();
        if (command === "EHLO" || command === "HELO") socket.write("250 fake\r\n");
        else if (command === "MAIL" || command === "RCPT") {
          envelope.push(line);
          socket.write("250 ok\r\n");
        } else if (command === "DATA") {
          inData = true;
          socket.write("354 go ahead\r\n");
        } else if (command === "QUIT") socket.end("221 bye\r\n");
        else socket.write("250 ok\r\n");
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: typeof address === "object" && address ? address.port : 0, received });
    });
  });
}

describe("createSmtpMailer", () => {
  it("delivers a text and HTML e-mail over SMTP from MAIL_FROM", async () => {
    const { server, port, received } = await fakeSmtpServer();
    const config: EmailConfig = { ...loadEmailConfig({ SMTP_HOST: "127.0.0.1", SMTP_PORT: String(port) }, false) };
    try {
      await createSmtpMailer(config).send({
        to: { name: "Maria Papadopoulou", address: "maria@example.com" },
        ...donorConfirmation(firstMonthly(), CANCEL_PAGE, true),
        attachments: [{ ...(await certificates.donationCertificate(firstMonthly())), contentType: "application/pdf" }],
      });

      const { envelope, data } = await received;
      expect(envelope).toEqual(["MAIL FROM:<donations@welead.test>", "RCPT TO:<maria@example.com>"]);
      expect(data).toContain("From: WE LEAD <donations@welead.test>");
      expect(data).toContain("To: Maria Papadopoulou <maria@example.com>");
      expect(data).toContain("Subject: Thank you for your monthly donation to WE LEAD");
      expect(data).toContain("Content-Type: multipart/alternative");
      expect(data).toContain("Content-Type: text/plain");
      expect(data).toContain("Content-Type: text/html");
      expect(data).toContain("Content-Type: application/pdf");
      expect(data).toContain("filename=WE-LEAD-donation-certificate-d_7Hq2xK9pLm3N.pdf");
      expect(data).toContain(Buffer.from("%PDF-1.").toString("base64").slice(0, 8));
    } finally {
      server.close();
    }
  });
});
