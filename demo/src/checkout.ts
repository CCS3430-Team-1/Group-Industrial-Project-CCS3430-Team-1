import { addBar } from "./bar.js";
import { links } from "./base.js";
import "./page.css";
import { findOrder, settle } from "./payments.js";
import { withData } from "./store.js";

/** Stands in for Viva's checkout page, and sends the donor back the way Viva does. */
addBar();
const orderCode = new URLSearchParams(window.location.search).get("ref") ?? "";
const donation = await withData((data) => findOrder(data, orderCode));

if (donation?.status === "PENDING") {
  const amount = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(donation.amountCents / 100);
  document.querySelector(".amount")!.textContent = donation.type === "MONTHLY" ? `${amount} every month` : amount;
  document.querySelector<HTMLElement>("#pay")!.hidden = false;
} else {
  document.querySelector<HTMLElement>("#unknown")!.hidden = false;
}

document.querySelector(".actions")!.addEventListener("click", async (event) => {
  const outcome = (event.target as HTMLElement).closest("button")?.value;
  if (!outcome) return;
  if (outcome === "paid" || outcome === "declined") {
    await withData((data) => settle(data, findOrder(data, orderCode)!, outcome));
  }
  const query = new URLSearchParams({ s: orderCode, lang: donation!.locale === "el" ? "el-GR" : "en-GB" });
  window.location.assign(`${links.donate}donation/${outcome === "paid" ? "success" : "failure"}?${query}`);
});
