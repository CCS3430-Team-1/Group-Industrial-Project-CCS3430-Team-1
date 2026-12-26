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
- **Withdrawal:** when somebody unsubscribes, record it here too (query 1 below). Otherwise the next export adds them again. The [newsletter guide](newsletter.md) describes the export and import.

## How long it is kept

| Data | Kept until | Reason |
|---|---|---|
| Donors who never completed a payment | 90 days after their last attempt | Long enough to answer a question about a failed payment |
| Donors with a paid donation | 5 years after the end of the year of their last payment, then made anonymous. Amounts and dates stay for the totals | Greek accounting records must be kept for 5 years ([AADE](https://www.aade.gr/en/services-information/useful-guides/commencement-business-activity/keeping-accounting-books)) |
| Donation e-mails in the WE LEAD inbox | As long as the donation they are about. Delete them by hand | A copy must not outlive the original |
| Newsletter consent | Until it is withdrawn | Consent has no fixed end |
| Staff accounts | Turned off on the day somebody leaves | Access only while it is needed |
| Server logs | 30 days, set on the host | They hold the IP address of refused logins |
| Backups | 30 days, set on the host | Deleted data must disappear from backups too |

**If a donor asks** to see their data, send them their rows. If they ask for deletion, stop the newsletter at once and delete everything the 5-year rule does not cover. Answer within one month.

## Doing it by hand

The clean-up is not automatic yet (#70). Until it is, run queries 2 and 3 once a month, after a backup.

```sql
-- 1. Newsletter consent withdrawn
UPDATE donors SET newsletter_opt_in = false, opt_in_at = NULL, consent_text_version = NULL
WHERE lower(email) = lower('person@example.com');

-- 2. Donors who never completed a payment, 90 days after their last attempt
BEGIN;
CREATE TEMP TABLE expired ON COMMIT DROP AS
SELECT d.id FROM donors d
WHERE d.created_at < now() - interval '90 days'
  AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.donor_id = d.id)
  AND NOT EXISTS (
    SELECT 1 FROM donations o
    WHERE o.donor_id = d.id AND (o.status = 'PAID' OR o.created_at >= now() - interval '90 days'));
DELETE FROM donations WHERE donor_id IN (SELECT id FROM expired);
DELETE FROM donors WHERE id IN (SELECT id FROM expired);
COMMIT;

-- 3. Last payment more than 5 full calendar years ago, no newsletter, no running monthly donation
UPDATE donors d SET full_name = 'Deleted donor', email = 'deleted-' || d.id || '@example.invalid'
WHERE NOT d.newsletter_opt_in
  AND d.email NOT LIKE 'deleted-%@example.invalid'
  AND EXISTS (SELECT 1 FROM donations o WHERE o.donor_id = d.id AND o.status = 'PAID')
  AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.donor_id = d.id AND s.status = 'active')
  AND NOT EXISTS (
    SELECT 1 FROM donations o
    WHERE o.donor_id = d.id
      AND coalesce(o.paid_at, o.created_at) >= date_trunc('year', now()) - interval '5 years');
```
