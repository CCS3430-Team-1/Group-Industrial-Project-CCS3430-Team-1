import { DEMO_PASSWORD, DEMO_USERS } from "./api.js";
import { links } from "./base.js";
import "./demo.css";
import { startAgain } from "./store.js";

/** The strip above every page that says this is a demo. */
export function addBar(): void {
  const bar = document.createElement("aside");
  bar.className = "demo-bar";
  bar.lang = "en";
  bar.setAttribute("aria-label", "About this demo");

  const text = document.createElement("p");
  text.textContent = "Student project demo. No real donations: everything you enter stays in this browser.";
  bar.append(text);

  if (window.location.pathname.startsWith(links.staff)) {
    const accounts = document.createElement("p");
    accounts.textContent = `Sign in as ${DEMO_USERS.map(({ email }) => email).join(" or ")}, password ${DEMO_PASSWORD}`;
    bar.append(accounts);
  }

  const nav = document.createElement("p");
  for (const [label, href] of [["Donation site", links.donate], ["Staff site", links.staff], ["Inbox", links.inbox]] as const) {
    const link = document.createElement("a");
    Object.assign(link, { href, textContent: label });
    nav.append(link);
  }
  const reset = document.createElement("button");
  Object.assign(reset, { type: "button", textContent: "Start again" });
  reset.addEventListener("click", () => {
    if (!window.confirm("Delete everything you entered in this demo?")) return;
    startAgain();
    window.location.assign(links.donate);
  });
  nav.append(reset);
  bar.append(nav);
  document.body.prepend(bar);
}
