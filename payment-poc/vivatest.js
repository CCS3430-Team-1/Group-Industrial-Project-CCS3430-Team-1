require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const express = require("express");

const app = express();

// Donation Amounts
const PRESETS = [5, 20, 50];
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 1000;

// Viva demo API URLs
const TOKEN_URL = "https://demo-accounts.vivapayments.com/connect/token";
const ORDERS_URL = "https://demo-api.vivapayments.com/checkout/v2/orders";
const TRANSACTIONS_URL = "https://demo-api.vivapayments.com/api/transactions";
const CHECKOUT_URL = "https://demo.vivapayments.com/web/checkout";

// Get an access token from Viva
async function getAccessToken() {
  const credentials = Buffer.from(
    `${process.env.VIVA_CLIENT_ID}:${process.env.VIVA_CLIENT_SECRET}`
  ).toString("base64");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });

  const data = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(data));
  return data.access_token;
}

// Create a Viva Checkout session (supports allowRecurring)
async function createDonationSession(euros, allowRecurring = false) {
  const token = await getAccessToken();

  const response = await fetch(ORDERS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(euros * 100), // euros to cents
      sourceCode: process.env.VIVA_SOURCE_CODE,
      customerTrns: allowRecurring ? "Monthly Donation" : "Donation",
      customer: { requestLang: "en-GB" },
      allowRecurring,
    }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(data));

  return { url: `${CHECKOUT_URL}?ref=${data.orderCode}` };
}

// Charge an existing recurring-enabled transaction again via API
async function chargeRecurringTransaction(initialTransactionId, euros) {
  const token = await getAccessToken();

  const response = await fetch(`${TRANSACTIONS_URL}/${initialTransactionId}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(euros * 100),
      installments: 1,
      customerTrns: "Monthly Donation (Repeat Charge)",
    }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(data));
  return data;
}

// Handle one-time donation request
app.get("/donate/once", async (req, res) => {
  const euros = Number(req.query.amount);

  if (!Number.isFinite(euros) || euros < MIN_AMOUNT || euros > MAX_AMOUNT) {
    return res.status(400).send("Invalid amount");
  }

  try {
    const session = await createDonationSession(euros, false);
    res.redirect(session.url);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Something went wrong: " + err.message);
  }
});

// 1. Start initial donation with allowRecurring: true
app.get("/donate/recurring", async (req, res) => {
  const euros = Number(req.query.amount) || 5;

  if (!Number.isFinite(euros) || euros < MIN_AMOUNT || euros > MAX_AMOUNT) {
    return res.status(400).send("Invalid amount");
  }

  try {
    const session = await createDonationSession(euros, true);
    res.redirect(session.url);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Something went wrong: " + err.message);
  }
});

// 2. Trigger repeat charge via API using the Transaction ID from step 1
app.get("/donate/repeat", async (req, res) => {
  const { txId, amount } = req.query;
  const euros = Number(amount) || 5;

  if (!txId) return res.status(400).send("Missing txId query parameter");

  try {
    const result = await chargeRecurringTransaction(txId, euros);
    res.send(`<h3>Repeat Charge Result</h3><pre>${JSON.stringify(result, null, 2)}</pre>`);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Recurring charge failed: " + err.message);
  }
});

// Render the donation page
app.get("/", (req, res) => {
  const buttons = PRESETS.map(
    (p) => `<a href="/donate/once?amount=${p}"><button>€${p}</button></a>`
  ).join(" ");

  res.send(`
    <h2>Donate (Viva)</h2>
    <h3>One-Time</h3>
    <p>${buttons}</p>
    <form action="/donate/once" method="GET">
      <label>Other amount (€): <input name="amount" type="number" step="0.01" min="${MIN_AMOUNT}" max="${MAX_AMOUNT}" required></label>
      <button type="submit">Donate</button>
    </form>

    <hr />
    <h3>Monthly / Recurring Test</h3>
    <p><a href="/donate/recurring?amount=5"><button>1. Start Recurring (€5 with allowRecurring: true)</button></a></p>
    <form action="/donate/repeat" method="GET">
      <label>2. Initial Transaction ID: <input name="txId" type="text" placeholder="Paste Transaction ID" required></label>
      <label>Amount (€): <input name="amount" type="number" value="5" min="${MIN_AMOUNT}" max="${MAX_AMOUNT}" required></label>
      <button type="submit">Trigger Repeat Charge via API</button>
    </form>
  `);
});

// Viva redirects back with ?t=<transactionId>&s=<orderCode> if configured in Source
app.get("/success", (req, res) => {
  res.send(`Thank you! Transaction ID: <code>${req.query.t || "check Viva dashboard"}</code>`);
});
app.get("/cancel", (req, res) => res.send("Cancelled"));

app.listen(3001, () => console.log("Running on http://localhost:3001"));