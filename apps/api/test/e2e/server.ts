import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import pg from "pg";
import { startTestDatabase } from "../helpers/pglite.js";
import { startFakeSmtp } from "../helpers/smtp.js";
import { FakeViva } from "./fake-viva.js";

/**
 * The API for the end-to-end tests (e2e/, docs/test-plan.md): the real
 * src/index.ts, on an empty PGlite database with the seed data. Only Viva and
 * the mail server are stand-ins. The tests drive those through a small control
 * server that exists only here.
 */

const PORT = Number(process.env.PORT);
const CONTROL_PORT = Number(process.env.E2E_CONTROL_PORT);

const database = await startTestDatabase();
const smtp = await startFakeSmtp();
const viva = new FakeViva(`http://localhost:${PORT}/api/v1/webhooks/viva`);

Object.assign(process.env, {
  DATABASE_URL: database.url,
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(smtp.port),
  PAYMENT_PROVIDER: "viva",
  VIVA_ENV: "demo",
  VIVA_CLIENT_ID: "e2e",
  VIVA_CLIENT_SECRET: "e2e",
  VIVA_SOURCE_CODE: "0000",
  VIVA_MERCHANT_ID: "e2e",
  VIVA_API_KEY: "e2e",
});

await promisify(execFile)(process.execPath, ["--import", "tsx", "db/seed.ts"], { env: process.env });

// PGlite has a single session, so transactions on two connections would mix.
pg.Pool = class extends pg.Pool {
  constructor(config?: pg.PoolConfig) {
    super({ ...config, max: 1 });
  }
} as typeof pg.Pool;
viva.install();
await import("../../src/index.js");

createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const reply = (status: number, body: unknown) =>
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(body));

  const [, area, orderCode = "", outcome] = url.pathname.split("/");
  if (area === "emails") {
    const to = `<${url.searchParams.get("to")}>`;
    return reply(200, smtp.messages.filter((m) => m.envelope.some((line) => line.startsWith("RCPT TO:") && line.includes(to))));
  }
  if (area === "orders" && req.method === "GET") return reply(200, viva.orders.get(orderCode) ?? null);
  if (area === "orders" && (outcome === "paid" || outcome === "declined")) {
    return viva.finish(orderCode, outcome).then(
      (webhookStatus) => reply(200, { webhookStatus }),
      (error: unknown) => reply(500, { error: String(error) }),
    );
  }
  return reply(404, {});
}).listen(CONTROL_PORT, "127.0.0.1");
