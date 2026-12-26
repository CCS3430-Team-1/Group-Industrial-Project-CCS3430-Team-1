# Privacy note

What the donation platform stores about people, why, and for how long (T23, #34).

The project team set these rules on 2026-12-26, without input from WE LEAD, to give the strictest result that still meets Greek bookkeeping rules. This is not legal advice. WE LEAD would be the data controller, so its own adviser should confirm this note before real donations are taken.

Donors read these rules in plain words on the public site at `/privacy` (#68). If a rule changes here, change that page too.

## What is stored

| Data | Why | Where |
|---|---|---|
| Donor name and e-mail | To confirm the donation and keep a record of it | `donors` |
| Amount, dates, type, status, payment references | Bookkeeping, monthly charges | `donations`, `subscriptions` |
| Newsletter consent: yes or no, when, and which wording | To prove consent | `donors` |
| Payment messages from Viva, without name, e-mail, phone or card | To handle each payment once | `payment_events` |
| Staff e-mail, password hash, role, last login | Access to the admin area | `users` |

Card details never reach our servers: donors pay on Viva's page. The public site sets no tracking cookies. It keeps only the chosen language in the browser.

## Who can see it

- There is no public donor list, and no public endpoint returns a donor's name or e-mail. `apps/api/test/access-control.test.ts` checks this for every endpoint in the contract.
- Managers see donors and can export them. Reporters may see only totals.
- Viva gets the donor's name, e-mail and amount with each online donation, to handle the payment.
- The e-mail service passes on the e-mails to donors and to WE LEAD. The newsletter service gets the exported opt-ins.
- Each donation sends an e-mail with the donor's name, e-mail and amount to the WE LEAD inbox.
- The donation certificate in the donor's e-mail is made when the e-mail is sent. It is not stored.
- Each export is logged with the staff user's id. Delete an exported file as soon as it has been used.

## Newsletter consent

- The box is unticked by default and is separate from the donation: *"Keep me updated about WE LEAD's news and programs."*
- Ticking it stores the time and the version of the wording (`v1.0`). If the wording changes, `NEWSLETTER_CONSENT_VERSION` must change too.
- Donating again without the tick does not withdraw consent, and does not renew it.
- The opt-ins list and export contain only people who have paid at least once. The form does not check who owns an e-mail address, so this keeps out addresses typed by somebody else.
- **Withdrawal:** when somebody unsubscribes, record it here too (the query below). Otherwise the next export adds them again. The [newsletter guide](newsletter.md) describes the export and import.

## How long it is kept

| Data | Kept until | Reason |
|---|---|---|
| Donors who never completed a payment | 90 days after their last attempt | Long enough to answer a question about a failed payment |
| Donors with a paid donation | 5 years after the end of the year of their last payment, then made anonymous: name, e-mail and Viva's payment codes are removed. Amounts and dates stay for the totals. The years follow Greek time | Greek accounting records must be kept for 5 years ([AADE](https://www.aade.gr/en/services-information/useful-guides/commencement-business-activity/keeping-accounting-books)) |
| Donation e-mails in the WE LEAD inbox | As long as the donation they are about. Delete them by hand | A copy must not outlive the original |
| Newsletter consent | Until it is withdrawn | Consent has no fixed end |
| Staff accounts | Turned off on the day somebody leaves | Access only while it is needed |
| Server logs | 30 days, set on the host | They hold the IP address of refused logins |
| Backups | 30 days, set on the host | Deleted data must disappear from backups too |

**If a donor asks** to see their data, send them their rows. If they ask for deletion, stop the newsletter at once and delete everything the 5-year rule does not cover. Answer within one month.

The API removes old donor data by itself every day (#70, [how it works](../apps/api/README.md#clean-up-of-old-donor-data-70)). `DONOR_CLEANUP_ENABLED=false` turns that off, and then these limits are not kept. The WE LEAD inbox, the logs and the backups are outside the platform and need their own clean-up.

## Doing it by hand

Newsletter withdrawals are recorded with SQL until managers get a button for it (#69):

```sql
-- Newsletter consent withdrawn
UPDATE donors SET newsletter_opt_in = false, opt_in_at = NULL, consent_text_version = NULL
WHERE lower(email) = lower('person@example.com');
```
