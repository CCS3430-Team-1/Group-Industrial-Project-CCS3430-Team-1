# Guide for WE LEAD staff

How to use the staff site: see donations, export lists, keep the newsletter list right and change the donation page. No technical knowledge is needed. Some tasks need the person who looks after the server, called "your technical contact" here. They use the [deployment guide](deployment.md).

The pictures show invented donors.

## Who can do what

| | Manager | Reporter |
|---|---|---|
| Reports: totals and charts, without names | Yes | Yes |
| Donations, with donors' names and e-mails | Yes | No |
| Monthly donations, and stopping them | Yes | No |
| Newsletter opt-ins | Yes | No |
| Texts and bank account on the donation page | Yes | No |

Give people the reporter role unless they need to see donors.

## Signing in

Open the staff address, for example `https://staff.example.org`, and sign in with your work e-mail and password.

- You are signed out after 8 hours. Choose **Sign out** when you leave a shared computer.
- After 5 wrong passwords you have to wait 15 minutes.
- **Forgot your password, or a new colleague?** Ask your technical contact. There is no page for this. A new password is shown to them once, and they give it to you over a safe channel.
- **Somebody leaves WE LEAD?** Tell your technical contact on the same day, so that the account is turned off.

## Donations

![The donation list with its filters](assets/screenshot-admin-donations.png)

Every attempt to donate online is listed, newest first.

| Status | Meaning |
|---|---|
| **PAID** | Viva has confirmed the payment. |
| **PENDING** | The donor went to the payment page and there is no result yet. Most of these donors closed the page. |
| **FAILED** | The payment was refused. Nothing was charged. |
| **CANCELLED** | The donor went back without paying. Nothing was charged. |

**Find a donation:** type part of the name or e-mail in **Search**, or use the filters. The dates are the days on which the donation was started.

**Export:** **Export CSV** downloads the donations that match your search and filters, all pages of them. Clear the filters first if you want everything. The file opens in Excel. `amountCents` is in cents, so `2000` is €20.00. It holds personal data: delete it when you are done, also from the downloads folder and the bin.

**Bank transfers are not listed.** They go directly to the bank account.

## Monthly donations

![The list of running monthly donations](assets/screenshot-admin-monthly.png)

The first payment starts a monthly donation. After that the platform charges the same amount every month by itself, and each payment appears on **Donations** as a new donation of type "Monthly". If a payment is refused, it tries again 3 days later and 4 days after that. After three refusals the monthly donation stops.

The **Monthly** page lists the monthly donations that are running now, with the day of the next payment. One that has stopped is no longer on it.

**When a donor wants to stop:** they can do it themselves with the link in their **first** confirmation e-mail. If they cannot find that e-mail:

1. Open **Monthly** and search for their name or e-mail.
2. Check the e-mail address and the amount. One donor can have more than one monthly donation.
3. Choose **Stop**, then **Stop donation**.
4. Tell the donor. The platform sends no e-mail about it.

No more payments are taken after that. Earlier payments stay on the list and are not refunded. You cannot start a stopped donation again; the donor has to make a new one.

## Refunds

Refunds are made in Viva's dashboard, not here. **The donation stays PAID on this site and still counts in the reports.** Keep a note of refunds, and subtract them when you use the totals.

## Newsletter opt-ins

![The list of newsletter opt-ins](assets/screenshot-admin-opt-ins.png)

This page lists donors who ticked the newsletter box and have paid at least once. The platform does not send newsletters: export the list and import it into your newsletter service, as the [newsletter guide](newsletter.md) explains.

**When somebody unsubscribes,** choose **Remove** next to their name and confirm. They leave this list and every later export. Unsubscribe them in the newsletter service too, because the two are not connected.

## The donation page

![The form for the content of the donation page](assets/screenshot-admin-content.png)

On **Content** you change the "Why donate" text, the two impact numbers and the bank account.

- Each language is saved separately. Choose the language at the top, and change both.
- Changes are on the donation page within a minute.
- **The bank account:** donors send money to it, so compare every digit with a bank document. The page asks you to confirm a new IBAN. Change it in both languages, then open the donation page and check it there.

The other texts on the site, such as the buttons and the privacy notice, can only be changed by a developer.

## Reports

![The reports page](assets/screenshot-admin-reports.png)

- Only paid donations are counted, by the day of the payment.
- Each month of a monthly donation counts as one donation.
- The percentage under **Total donated** compares this month so far with the whole of last month. It is usually negative early in the month.
- Months start and end in UTC, so a payment in the first two or three hours of a month in Greece counts in the month before.
- **Export CSV** has the figures of every month and no names, so it can be shared.

## Questions from donors

| The donor says | What to do |
|---|---|
| "I did not get an e-mail." | Ask them to look in the spam folder. Find the donation. If it is PAID, the payment is fine and you can confirm that in your answer. The e-mail and certificate cannot be sent again from here. If the address has a typing mistake, that is the reason. |
| "It failed. Was I charged?" | FAILED and CANCELLED mean that nothing was charged. A bank can show a reserved amount for a few days. If they still see a charge, look in Viva's dashboard. |
| "I paid, but it says PENDING." | Look in Viva's dashboard. If the payment is there, tell your technical contact: the confirmation from Viva did not arrive. |
| "Can I have a receipt for my taxes?" | The certificate is **not** a tax receipt. WE LEAD has to decide how donors get one before it takes real donations. See the [hand-off note](soul-handoff.md#before-sending). |
| "What do you know about me?" | Search for their e-mail, export the result and send it to them. Answer within one month. |
| "Delete my data." | Choose **Remove** on the Opt-ins page if they are there. Donations that were paid must be kept for the bookkeeping, for 5 years, and are then made anonymous automatically. If they never paid, ask your technical contact to delete them. Answer within one month. The [privacy note](privacy.md) has the rules. |

## If the site does not work

| What you see | What to do |
|---|---|
| "Can't reach the server" | Check your internet connection and try again. If the donation page does not open either, call your technical contact. |
| "Access restricted" | Your account is a reporter account. Ask for the manager role if you need it. |
| You are asked to sign in again | The 8 hours are over. Sign in again. |
