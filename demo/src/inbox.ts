import { addBar } from "./bar.js";
import "./page.css";
import { withData } from "./store.js";

addBar();
const emails = await withData((data) => data.emails.toReversed());
const list = document.querySelector("#emails")!;
if (emails.length > 0) list.replaceChildren();

for (const [i, email] of emails.entries()) {
  const item = document.createElement("details");
  item.open = i === 0;
  const summary = document.createElement("summary");
  const subject = document.createElement("strong");
  subject.textContent = email.subject;
  const to = document.createElement("span");
  to.className = "note";
  to.textContent = ` to ${email.to}`;
  summary.append(subject, to);
  const frame = document.createElement("iframe");
  frame.title = email.subject;
  // Links open in a new tab; scripts never run.
  frame.setAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
  frame.srcdoc = email.html.replace("<head>", '<head><base target="_blank">');
  item.append(summary, frame);
  list.append(item);
}
