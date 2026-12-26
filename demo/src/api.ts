// The same copy that the API code uses, so that `instanceof ZodError` works.
import { ZodError, z } from "../../apps/api/node_modules/zod/index.js";
import { ApiError, forbidden, notFoundError, unauthorized, validationError, zodIssuesToDetails } from "../../apps/api/src/http/errors.js";
import { datesInOrder, datesInOrderError, periodFields } from "../../apps/api/src/http/period.js";
import {
  donationExportQuerySchema,
  donationListQuerySchema,
  donorListQuerySchema,
  optInWithdrawSchema,
  subscriptionParamsSchema,
} from "../../apps/api/src/modules/admin/admin.schema.js";
import { AdminService } from "../../apps/api/src/modules/admin/admin.service.js";
import { contentQuerySchema, contentUpdateSchema } from "../../apps/api/src/modules/content/content.schema.js";
import { ContentService } from "../../apps/api/src/modules/content/content.service.js";
import { donationCreateSchema, paymentReturnSchema } from "../../apps/api/src/modules/donations/donation.schema.js";
import { DonationService } from "../../apps/api/src/modules/donations/donation.service.js";
import { ReportService } from "../../apps/api/src/modules/reports/reports.service.js";
import { subscriptionCancelSchema } from "../../apps/api/src/modules/subscriptions/subscription.schema.js";
import type { PaymentProvider } from "../../apps/api/src/providers/payment-provider.js";
import { absolute, links } from "./base.js";
import { DemoAdmin, DemoContent, DemoDonations, DemoReports, stop } from "./repositories.js";
import { withData, type Data } from "./store.js";

/**
 * The API of openapi/openapi.yaml, in the browser. Validation, services and
 * texts are the real ones from apps/api; only the routes and the database are
 * replaced. There is no security here: it is all one visitor's own data.
 */

const PREFIX = "/api/v1";

/** Public on purpose: they open only the visitor's own copy of the demo. */
export const DEMO_PASSWORD = "ChangeMe123!";
export const DEMO_USERS = [
  { id: "11111111-1111-4111-8111-111111111111", email: "manager@welead.org", role: "MANAGER" },
  { id: "22222222-2222-4222-8222-222222222222", email: "reporter@welead.org", role: "REPORTER" },
] as const;

const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});
const periodSchema = z.object(periodFields).refine(datesInOrder, datesInOrderError);

interface Call {
  data: Data;
  query: Record<string, string>;
  body: unknown;
  params: string[];
}
type Access = "PUBLIC" | "STAFF" | "MANAGER";

const user = (data: Data) => DEMO_USERS.find(({ id }) => id === data.session);
const admin = (data: Data) => new AdminService(new DemoAdmin(data));
const reports = (data: Data) => new ReportService(new DemoReports(data));
const content = (data: Data) => new ContentService(new DemoContent(data));
const donations = (data: Data) =>
  new DonationService(new DemoDonations(data), {
    createOrder: async () => {
      const orderCode = String(data.nextOrder++);
      return { orderCode, checkoutUrl: absolute(`${links.checkout}?ref=${orderCode}`) };
    },
  } as Pick<PaymentProvider, "createOrder"> as PaymentProvider);

const json = (body: unknown, status = 200) => Response.json(body, { status });
const empty = () => new Response(null, { status: 204 });
const csv = (name: string, text: string) =>
  new Response(text, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });

const routes: [route: string, access: Access, answer: (call: Call) => Promise<Response>][] = [
  ["GET /health", "PUBLIC", async () => json({ status: "ok", database: "up" })],
  ["GET /content", "PUBLIC", async ({ data, query }) => json(await content(data).getPageContent(contentQuerySchema.parse(query).locale))],
  ["POST /donations", "PUBLIC", async ({ data, body }) => json(await donations(data).create(donationCreateSchema.parse(body)), 201)],
  ["GET /donations/{ref}/status", "PUBLIC", async ({ data, params }) => json(await donations(data).getStatus(params[0]!))],
  ["POST /payments/return", "PUBLIC", async ({ data, body }) => json(await donations(data).handleReturn(paymentReturnSchema.parse(body)))],
  ["POST /subscriptions/cancel", "PUBLIC", async ({ data, body }) => {
    const { token } = subscriptionCancelSchema.parse(body);
    const subscription = data.subscriptions.find(({ cancelToken }) => cancelToken === token);
    if (!subscription) throw notFoundError();
    return json({ status: "CANCELLED", cancelledAt: stop(subscription, new Date()) });
  }],

  ["POST /auth/login", "PUBLIC", async ({ data, body }) => {
    const { email, password } = loginSchema.parse(body);
    const found = DEMO_USERS.find((staff) => staff.email === email);
    if (!found || password !== DEMO_PASSWORD) throw unauthorized("Wrong e-mail or password.");
    data.session = found.id;
    return json(found);
  }],
  ["POST /auth/logout", "STAFF", async ({ data }) => {
    data.session = null;
    return empty();
  }],
  ["GET /auth/me", "STAFF", async ({ data }) => json(user(data))],

  ["GET /admin/donations", "MANAGER", async ({ data, query }) => json(await admin(data).listDonations(donationListQuerySchema.parse(query)))],
  ["GET /admin/donations/export", "MANAGER", async ({ data, query }) =>
    csv("donations", await admin(data).exportDonations(donationExportQuerySchema.parse(query)))],
  ["GET /admin/opt-ins", "MANAGER", async ({ data, query }) => json(await admin(data).listOptIns(donorListQuerySchema.parse(query)))],
  ["GET /admin/opt-ins/export", "MANAGER", async ({ data }) => csv("opt-ins", await admin(data).exportOptIns())],
  ["POST /admin/opt-ins/withdraw", "MANAGER", async ({ data, body }) => {
    await admin(data).withdrawOptIn(optInWithdrawSchema.parse(body).email);
    return empty();
  }],
  ["GET /admin/subscriptions", "MANAGER", async ({ data, query }) =>
    json(await admin(data).listSubscriptions(donorListQuerySchema.parse(query)))],
  ["POST /admin/subscriptions/{id}/cancel", "MANAGER", async ({ data, params }) => {
    await admin(data).cancelSubscription(subscriptionParamsSchema.parse({ id: params[0] }).id);
    return empty();
  }],
  ["GET /admin/content", "MANAGER", async ({ data, query }) => json(await content(data).getPageContent(contentQuerySchema.parse(query).locale))],
  ["PUT /admin/content", "MANAGER", async ({ data, body }) =>
    json(await content(data).updatePageContent(contentUpdateSchema.parse(body), data.session!))],

  ["GET /reports/totals", "STAFF", async ({ data, query }) => json(await reports(data).totals(periodSchema.parse(query)))],
  ["GET /reports/monthly-trend", "STAFF", async ({ data, query }) => json(await reports(data).monthlyTrend(periodSchema.parse(query)))],
  ["GET /reports/split", "STAFF", async ({ data, query }) => json(await reports(data).split(periodSchema.parse(query)))],
  ["GET /reports/export", "STAFF", async ({ data, query }) => csv("monthly-report", await reports(data).exportCsv(periodSchema.parse(query)))],
];

export const ROUTES = routes.map(([route]) => route);

const patterns = routes.map(([route, access, answer]) => ({
  pattern: new RegExp(`^${route.replace(/\{\w+\}/g, "([^/]+)")}$`),
  access,
  answer,
}));

export const isApiCall = (url: URL) => url.origin === window.location.origin && url.pathname.startsWith(`${PREFIX}/`);

export async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const text = await request.text();
  try {
    return await withData(async (data) => {
      const call = `${request.method} ${url.pathname.slice(PREFIX.length)}`;
      for (const route of patterns) {
        const found = route.pattern.exec(call);
        if (!found) continue;
        if (route.access !== "PUBLIC") {
          const staff = user(data);
          if (!staff) throw unauthorized();
          if (route.access === "MANAGER" && staff.role !== "MANAGER") throw forbidden();
        }
        const params = found.slice(1).map(decodeURIComponent);
        return route.answer({ data, params, query: Object.fromEntries(url.searchParams), body: text ? JSON.parse(text) : undefined });
      }
      throw notFoundError();
    });
  } catch (cause) {
    return errorResponse(cause);
  }
}

function errorResponse(cause: unknown): Response {
  let error = cause instanceof ZodError ? validationError(zodIssuesToDetails(cause.issues)) : cause;
  if (!(error instanceof ApiError)) {
    console.error(cause);
    error = new ApiError(500, "INTERNAL_ERROR", "Something went wrong.");
  }
  const { status, code, message, details } = error as ApiError;
  return json({ error: { code, message, ...(details?.length ? { details } : {}) } }, status);
}
