import { createApp } from "../../src/app.js";
import type { ContentBlockRow, ContentRepository } from "../../src/modules/content/content.service.js";
import { ContentService } from "../../src/modules/content/content.service.js";
import { DonationService } from "../../src/modules/donations/donation.service.js";
import type {
  DonationRepository,
  DonationSummary,
  NewPendingDonation,
} from "../../src/modules/donations/donation.types.js";
import type { CheckoutOrder, CheckoutRequest, PaymentProvider } from "../../src/providers/payment-provider.js";
import type { UserStore } from "../../src/modules/auth/user-store.js";
import { testConfig } from "./auth.js";

export interface StoredDonation extends DonationSummary {
  providerOrderCode: string;
  locale: string;
  donorEmail: string;
}

export interface StoredDonor {
  fullName: string;
  email: string;
  newsletterOptIn: boolean;
  consentTextVersion: string | null;
}

/** In-memory stand-in for PrismaDonationRepository, with the same donor rules. */
export class InMemoryDonationRepository implements DonationRepository {
  readonly donations: StoredDonation[] = [];
  readonly donors = new Map<string, StoredDonor>();

  async createPending(input: NewPendingDonation): Promise<DonationSummary> {
    const key = input.donor.email.toLowerCase();
    const existing = this.donors.get(key);
    const optedIn = existing?.newsletterOptIn || input.donor.newsletterOptIn;
    this.donors.set(key, {
      fullName: input.donor.fullName,
      email: existing?.email ?? input.donor.email,
      newsletterOptIn: optedIn,
      consentTextVersion: existing?.newsletterOptIn
        ? existing.consentTextVersion
        : input.donor.newsletterOptIn
          ? input.donor.consentTextVersion
          : null,
    });
    const donation: StoredDonation = {
      id: `id-${this.donations.length + 1}`,
      publicRef: input.publicRef,
      amountCents: input.amountCents,
      currency: "EUR",
      type: input.type,
      status: "PENDING",
      providerOrderCode: input.placeholderOrderCode,
      locale: input.locale,
      donorEmail: key,
    };
    this.donations.push(donation);
    return { ...donation };
  }

  async attachOrder(donationId: string, orderCode: string): Promise<void> {
    const donation = this.donations.find((d) => d.id === donationId);
    if (!donation) throw new Error(`No donation ${donationId}`);
    donation.providerOrderCode = orderCode;
  }

  async findByRef(publicRef: string): Promise<DonationSummary | null> {
    const found = this.donations.find((d) => d.publicRef === publicRef);
    return found ? { ...found } : null;
  }

  async findByOrderCode(orderCode: string): Promise<DonationSummary | null> {
    const found = this.donations.find((d) => d.providerOrderCode === orderCode);
    return found ? { ...found } : null;
  }

  async cancelIfPending(orderCode: string): Promise<DonationSummary | null> {
    const found = this.donations.find((d) => d.providerOrderCode === orderCode);
    if (found?.status === "PENDING") found.status = "CANCELLED";
    return found ? { ...found } : null;
  }
}

/** Hands out order codes 1234567890123456, 1234567890123457, ... */
export class FakePaymentProvider implements PaymentProvider {
  readonly requests: CheckoutRequest[] = [];
  failWith: Error | null = null;

  async createOrder(request: CheckoutRequest): Promise<CheckoutOrder> {
    this.requests.push(request);
    if (this.failWith) throw this.failWith;
    const orderCode = String(1234567890123456n + BigInt(this.requests.length - 1));
    return {
      orderCode,
      checkoutUrl: `https://demo.vivapayments.com/web/checkout?ref=${orderCode}`,
    };
  }
}

export class InMemoryContentRepository implements ContentRepository {
  constructor(public rows: ContentBlockRow[] = []) {}

  async findByLocales(locales: readonly string[]): Promise<ContentBlockRow[]> {
    return this.rows.filter((r) => locales.includes(r.locale));
  }
}

const at = (iso: string) => new Date(iso);

/** Content shaped like db/seed.ts (values from the #6 content update). */
export function seedContentRows(): ContentBlockRow[] {
  return [
    { key: "whyDonate", locale: "en", value: { text: "Your donation funds free tech training for women." }, updatedAt: at("2026-12-01T10:00:00Z") },
    { key: "whyDonate", locale: "el", value: { text: "Η δωρεά σας χρηματοδοτεί δωρεάν εκπαίδευση." }, updatedAt: at("2026-12-01T10:00:00Z") },
    {
      key: "impactNumbers",
      locale: "en",
      value: [
        { value: "3 in 4", label: "bootcamp graduates secured tech roles" },
        { value: "9,500+", label: "people in our online community" },
      ],
      updatedAt: at("2026-12-02T09:30:00Z"),
    },
    { key: "iban", locale: "en", value: { iban: "GR08 0140 6610 6610 0200 2033 847" }, updatedAt: at("2026-12-01T10:00:00Z") },
    { key: "iban", locale: "el", value: { iban: "GR0801406610661002002033847" }, updatedAt: at("2026-12-01T10:00:00Z") },
    { key: "accountHolder", locale: "en", value: { name: "WE LEAD NON PROFIT CIVIL COMPANY" }, updatedAt: at("2026-12-01T10:00:00Z") },
    { key: "accountHolder", locale: "el", value: { name: "WE LEAD ΑΣΤΙΚΗ ΜΗ ΚΕΡΔΟΣΚΟΠΙΚΗ ΕΤΑΙΡΕΙΑ" }, updatedAt: at("2026-12-01T10:00:00Z") },
  ];
}

const noStaffUsers: UserStore = {
  findByEmail: async () => null,
  findById: async () => null,
  recordLogin: async () => {},
};

/**
 * The public (donation, content, health) dependencies of `createApp`, backed
 * by in-memory fakes. Tests that only care about auth spread these in.
 */
export function publicTestDeps(options: { contentRows?: ContentBlockRow[]; databaseUp?: boolean } = {}) {
  const donationRepo = new InMemoryDonationRepository();
  const provider = new FakePaymentProvider();
  const contentRepo = new InMemoryContentRepository(options.contentRows ?? seedContentRows());
  let refCounter = 0;
  return {
    deps: {
      donations: new DonationService(donationRepo, provider, () => `d_testref${String(++refCounter).padStart(6, "0")}`),
      content: new ContentService(contentRepo),
      isDatabaseUp: async () => options.databaseUp ?? true,
    },
    donationRepo,
    provider,
    contentRepo,
  };
}

/** The app wired with in-memory fakes and no staff users. */
export function buildTestApp(options: { contentRows?: ContentBlockRow[]; databaseUp?: boolean } = {}) {
  const { deps, ...fakes } = publicTestDeps(options);
  const app = createApp({ config: testConfig, users: noStaffUsers, ...deps });
  return { app, ...fakes };
}
