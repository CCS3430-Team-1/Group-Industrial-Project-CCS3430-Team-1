import { addDemoData, DEFAULT_CONTENT } from "../../apps/api/db/setup-data.js";
import { nextChargeDay } from "../../apps/api/src/modules/subscriptions/schedule.js";
import type { DonationStatus, DonationType, Locale } from "../../apps/api/src/modules/donations/donation.types.js";

/** The demo's tables, kept in this browser's local storage. Times are ISO texts. */
export interface Donor {
  id: string;
  fullName: string;
  email: string;
  newsletterOptIn: boolean;
  optInAt: string | null;
}

export interface Donation {
  id: string;
  ref: string;
  donorId: string;
  subscriptionId: string | null;
  amountCents: number;
  type: DonationType;
  status: DonationStatus;
  orderCode: string;
  locale: Locale;
  createdAt: string;
  paidAt: string | null;
}

export interface Subscription {
  id: string;
  donorId: string;
  amountCents: number;
  status: string;
  createdAt: string;
  nextChargeOn: string | null;
  cancelledAt: string | null;
  cancelToken: string | null;
}

export interface Email {
  to: string;
  subject: string;
  html: string;
  sentAt: string;
}

export interface Data {
  donors: Donor[];
  donations: Donation[];
  subscriptions: Subscription[];
  content: { key: string; locale: string; value: unknown; updatedAt: string }[];
  emails: Email[];
  /** Id of the staff user who is signed in. */
  session: string | null;
  nextOrder: number;
}

/** Change the number when the shape of `Data` changes: visitors then start with new data. */
const KEY = "welead-demo-1";

/** A made-up account, so that nobody sends money because of the demo. */
const DEMO_BANK: Record<string, unknown> = {
  iban: { iban: "GR1601101250000000012300695" },
  accountHolder: { name: "DEMO ACCOUNT, DO NOT USE" },
};

const iso = (when: Date | string | null | undefined) => (when ? new Date(when).toISOString() : null);

/** The same invented donors as on a demo server (`npm run setup -- --demo-data`). */
async function firstData(): Promise<Data> {
  const now = new Date().toISOString();
  const data: Data = {
    donors: [],
    donations: [],
    subscriptions: [],
    content: DEFAULT_CONTENT.map((block) => ({ ...block, value: DEMO_BANK[block.key] ?? block.value, updatedAt: now })),
    emails: [],
    session: null,
    nextOrder: 1_000_000_000_000_001,
  };

  type Row = Record<string, any>;
  const tables = {
    donor: {
      create: async ({ data: row }: { data: Row }) => {
        const donor = { ...(row as Donor), id: crypto.randomUUID(), optInAt: iso(row.optInAt) };
        data.donors.push(donor);
        return donor;
      },
    },
    subscription: {
      create: async ({ data: row }: { data: Row }) => {
        // On a server these have stopped, because the renewal job would charge them. There is none here.
        const createdAt = new Date(row.createdAt);
        const subscription: Subscription = {
          id: crypto.randomUUID(),
          donorId: row.donorId,
          amountCents: row.amountCents,
          status: "active",
          createdAt: createdAt.toISOString(),
          nextChargeOn: nextChargeDay(createdAt.getUTCDate(), new Date()).toISOString(),
          cancelledAt: null,
          cancelToken: null,
        };
        data.subscriptions.push(subscription);
        return subscription;
      },
    },
    donation: {
      count: async () => 0,
      createMany: async ({ data: rows }: { data: Row[] }) => {
        for (const row of rows) {
          data.donations.push({
            id: crypto.randomUUID(),
            ref: row.publicRef,
            donorId: row.donorId,
            subscriptionId: row.subscriptionId ?? null,
            amountCents: row.amountCents,
            type: row.type,
            status: row.status,
            orderCode: row.providerOrderCode,
            locale: row.locale,
            createdAt: iso(row.createdAt)!,
            paidAt: iso(row.paidAt),
          });
        }
        return { count: rows.length };
      },
    },
  };
  const database = { ...tables, $transaction: (run: (tx: typeof tables) => unknown) => run(tables) };
  await addDemoData(database as unknown as Parameters<typeof addDemoData>[0], "demo");
  return data;
}

let queue: Promise<unknown> = Promise.resolve();

/** Runs `work` on the newest data and saves the result, one at a time. Nothing is saved if it throws. */
export function withData<T>(work: (data: Data) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const saved = localStorage.getItem(KEY);
    const data = saved ? (JSON.parse(saved) as Data) : await firstData();
    const result = await work(data);
    localStorage.setItem(KEY, JSON.stringify(data));
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

export function startAgain(): void {
  localStorage.removeItem(KEY);
}
