import type { Prisma, PrismaClient } from "@prisma/client";

const IBAN = "GR0801406610661002002033847";

/**
 * The first content of the donation page. Managers change it on the Content page.
 * English copy, IBAN and holder come from WE LEAD's donate PDF and About Us page (#6).
 * Greek copy is our translation, pending review by WE LEAD.
 */
export const DEFAULT_CONTENT: { key: string; locale: string; value: Prisma.InputJsonValue }[] = [
  {
    key: "whyDonate",
    locale: "en",
    value: {
      text: "Thank you for being part of our mission and helping us empower all women to shape the future of everything! Our work is driven by the belief that a more diverse and inclusive tech industry is not only the right thing to do but also the smart thing to do. With your donation, we can continue our efforts to inspire, educate, and support women, equipping them with the necessary tools, resources, and opportunities for success.",
    },
  },
  {
    key: "whyDonate",
    locale: "el",
    value: {
      text: "Σας ευχαριστούμε που είστε μέρος της αποστολής μας και μας βοηθάτε να ενδυναμώσουμε όλες τις γυναίκες να διαμορφώσουν το μέλλον των πάντων! Η δουλειά μας βασίζεται στην πεποίθηση ότι μια πιο ποικιλόμορφη και συμπεριληπτική βιομηχανία τεχνολογίας δεν είναι μόνο το σωστό αλλά και το έξυπνο. Με τη δωρεά σας, μπορούμε να συνεχίσουμε να εμπνέουμε, να εκπαιδεύουμε και να στηρίζουμε γυναίκες, δίνοντάς τους τα εργαλεία, τους πόρους και τις ευκαιρίες που χρειάζονται για να πετύχουν.",
    },
  },
  {
    key: "impactNumbers",
    locale: "en",
    value: [
      { label: "bootcamp graduates secured tech roles", value: "3 in 4" },
      { label: "people in our online community", value: "9,500+" },
    ],
  },
  {
    key: "impactNumbers",
    locale: "el",
    value: [
      { label: "των αποφοίτων των bootcamp εργάζονται στην τεχνολογία", value: "3 στις 4" },
      { label: "μέλη στην online κοινότητά μας", value: "9.500+" },
    ],
  },
  {
    key: "iban",
    locale: "en",
    value: { iban: IBAN },
  },
  {
    key: "iban",
    locale: "el",
    value: { iban: IBAN },
  },
  {
    key: "accountHolder",
    locale: "en",
    value: { name: "WE LEAD NON PROFIT CIVIL COMPANY" },
  },
  {
    key: "accountHolder",
    locale: "el",
    value: { name: "WE LEAD ΑΣΤΙΚΗ ΜΗ ΚΕΡΔΟΣΚΟΠΙΚΗ ΕΤΑΙΡΕΙΑ" },
  },
];

/** Adds the content blocks that do not exist yet. Existing ones are never changed. */
export async function addMissingContent(prisma: PrismaClient): Promise<number> {
  const { count } = await prisma.contentBlock.createMany({ data: DEFAULT_CONTENT, skipDuplicates: true });
  return count;
}

const DAY_MS = 24 * 60 * 60 * 1000;

const DEMO_NAMES = [
  "Maria Papadopoulou",
  "Ελένη Γεωργίου",
  "Nikos Ioannou",
  "Κατερίνα Δημητρίου",
  "Sofia Karagianni",
  "Γιώργος Αντωνίου",
  "Anna Schmidt",
  "Δέσποινα Νικολάου",
  "James Miller",
  "Ιωάννα Παππά",
  "Eva Rossi",
  "Χρήστος Βασιλείου",
];

/**
 * Invented donors and eight months of donations, so that the staff site has
 * something to show in the demo. Refuses to touch a database that takes real
 * payments or already has donations.
 */
export async function addDemoData(prisma: PrismaClient, vivaEnv: string | undefined, now = new Date()): Promise<number> {
  if (vivaEnv !== "demo") throw new Error("Demo data is only for VIVA_ENV=demo.");
  if ((await prisma.donation.count()) > 0) throw new Error("There are donations already. Demo data goes only into an empty database.");

  const daysAgo = (days: number) => new Date(now.getTime() - days * DAY_MS);
  return prisma.$transaction(async (tx) => {
    const donors: { id: string }[] = [];
    for (const [i, fullName] of DEMO_NAMES.entries()) {
      const since = daysAgo(235 - i * 5);
      const optedIn = i % 3 !== 2;
      donors.push(
        await tx.donor.create({
          data: {
            fullName,
            email: `demo.donor${i + 1}@example.com`,
            newsletterOptIn: optedIn,
            optInAt: optedIn ? since : null,
            consentTextVersion: optedIn ? "v1.0" : null,
            createdAt: since,
          },
        }),
      );
    }

    const donations: Omit<Prisma.DonationCreateManyInput, "publicRef" | "providerOrderCode" | "currency">[] = [];
    // One-off: every five days, a little more each month, now and then one that did not go through.
    for (let i = 0; i < 47; i++) {
      const at = daysAgo(235 - i * 5);
      const status = i % 13 === 5 ? "FAILED" : i % 11 === 7 ? "CANCELLED" : "PAID";
      donations.push({
        donorId: donors[i % donors.length]!.id,
        type: "ONE_OFF",
        status,
        amountCents: [500, 2000, 5000, 2000, 1500, 10_000, 2500][i % 7]! + Math.floor(i / 12) * 500,
        locale: i % 2 === 0 ? "en" : "el",
        createdAt: at,
        paidAt: status === "PAID" ? at : null,
      });
    }
    // Monthly: already stopped, so the renewal job never tries to charge them.
    for (const [i, months] of [7, 5, 4].entries()) {
      const donorId = donors[i]!.id;
      const amountCents = [2000, 1000, 5000][i]!;
      const subscription = await tx.subscription.create({
        data: {
          donorId,
          amountCents,
          currency: "EUR",
          billingInterval: "monthly",
          status: "cancelled",
          createdAt: daysAgo(months * 30),
          cancelledAt: daysAgo(3),
        },
      });
      for (let month = months; month > 0; month--) {
        const at = daysAgo(month * 30 - 2);
        donations.push({
          donorId, subscriptionId: subscription.id, type: "MONTHLY", status: "PAID", amountCents, locale: "en", createdAt: at, paidAt: at,
        });
      }
    }

    const { count } = await tx.donation.createMany({
      data: donations.map((donation, i) => {
        const number = String(i + 1).padStart(4, "0");
        return { ...donation, currency: "EUR", publicRef: `demo-donation-${number}`, providerOrderCode: `demo-order-${number}` };
      }),
    });
    return count;
  });
}
