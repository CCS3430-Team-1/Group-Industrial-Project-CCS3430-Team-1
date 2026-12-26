# Deployment guide

How to put the platform on a server (T25, #36). It is written for somebody who has not worked on the project but can use a Linux command line. Plan about an hour.

The same setup serves the course demo (Viva in test mode, no real money) and a real site later. [Going live](#from-demo-to-the-real-site) lists the differences.

## What runs

Everything is in [`deploy/`](../deploy) and runs with Docker Compose on one server.

| Service | What it does | Reachable from |
|---|---|---|
| `web` | Caddy. Serves the donation site and the staff site, passes `/api` on, gets and renews the HTTPS certificates | The internet, ports 80 and 443 |
| `api` | The API, the monthly charges and the daily clean-up of old donor data | `web` only |
| `setup` | Runs at every start, then stops: updates the database and adds the page content if there is none | |
| `db` | PostgreSQL | The other services only |
| `backup` | Copies the database every day and keeps the copies for 30 days | |
| `mail` | Demo only: a test inbox that keeps every e-mail | The server itself only |

The API must run all the time, because it charges the monthly donations. Free hosting that puts an app to sleep when nobody visits is not suitable.

## What you need

- A server with **Ubuntu 24.04**, at least 2 GB of memory and 20 GB of disk, and a public IP address.
- In the provider's firewall: ports **80** and **443** open to everybody, port **22** (SSH) open to you.
- **Two host names** that point to the server's IP address (DNS type A), one for donors and one for staff, for example `donate.example.org` and `staff.example.org`. For a demo, two free names from a service such as DuckDNS are enough.
- A **Viva** account. For the demo: a free one at [demo.vivapayments.com](https://demo.vivapayments.com).

## 1. Prepare the server

Log in with SSH, then:

```bash
# Docker
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"

# Delete log entries after 30 days (they hold IP addresses)
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nStorage=persistent\nMaxRetentionSec=30day\nMaxFileSec=1day\n' | sudo tee /etc/systemd/journald.conf.d/30-days.conf
sudo systemctl restart systemd-journald
```

Log out and in again, so that you can use Docker without `sudo`. Then get the code:

```bash
git clone https://github.com/CCS3430-Team-1/Group-Industrial-Project-CCS3430-Team-1.git welead
cd welead/deploy
```

All commands below are run in this `deploy` folder.

## 2. Set up Viva

In the Viva dashboard (the demo one for a demo):

1. **Settings > API Access:** note the Merchant ID and the API key, and create Smart Checkout credentials (client ID and client secret). Tick "Allow recurring payments and pre-auth captures via API", which monthly donations need.
2. **Sales > Online payments > Websites/Apps:** add a payment source with the donors' host name, the success page `/donation/success` and the failure page `/donation/failure`. Note its 4-digit code.

The webhooks come in step 5, because Viva checks that the site answers.

## 3. Fill in the settings

```bash
cp .env.example .env
chmod 600 .env
# Random secrets for the database and the staff sessions
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/; s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env
nano .env
```

Fill in the two host names and the five Viva values. For the demo leave the e-mail settings as they are.

| Variable | Meaning |
|---|---|
| `PUBLIC_SITE`, `ADMIN_SITE` | The two host names, without `https://` |
| `ROBOTS` | `noindex` keeps the donation site out of search engines. `all` for the real site. The staff site is never listed. |
| `POSTGRES_PASSWORD`, `JWT_SECRET` | Made by the command above. Do not change the database password after the first start: the database keeps the first one. A new `JWT_SECRET` only logs all staff out. |
| `VIVA_ENV` | `demo` (test mode) or `live` (real money) |
| `VIVA_CLIENT_ID`, `VIVA_CLIENT_SECRET`, `VIVA_SOURCE_CODE`, `VIVA_MERCHANT_ID`, `VIVA_API_KEY` | From step 2 |
| `COMPOSE_PROFILES` | `test-inbox` starts the test inbox. Empty for real e-mail. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | The mail server. Your e-mail provider gives you these. `SMTP_SECURE=true` can be added if it asks for TLS from the start on a port other than 465. |
| `MAIL_FROM` | Sender of all e-mails, for example `WE LEAD <donations@example.org>` |
| `WELEAD_NOTIFY_EMAIL` | The inbox that is told about every donation |
| `RENEWALS_ENABLED` | `false` stops the monthly charges |
| `DONOR_CLEANUP_ENABLED` | `false` stops the deletion of old donor data. The limits in the [privacy note](privacy.md) are then not kept. |

`.env` holds secrets. It stays on the server and is never committed.

## 4. Start

```bash
docker compose up -d --build
docker compose ps -a
```

The first start takes a few minutes. Then `web`, `api`, `db` and `backup` should be up (and `mail` on a demo), and `setup` should say `Exited (0)`.

Make a staff account for each person. `MANAGER` sees and changes everything, `REPORTER` sees only totals. The password is shown once.

```bash
docker compose exec api npm run staff -- set ana@example.org MANAGER
```

**Demo only:** add invented donors and eight months of donations. This works once, on an empty database, and never with `VIVA_ENV=live`.

```bash
docker compose exec api npm run setup -- --demo-data
```

## 5. Add the webhooks in Viva

Viva tells the platform about payments through webhooks. Without them every donation stays "pending".

In **Settings > API Access > Webhooks** add `https://<donors' host name>/api/v1/webhooks/viva` twice: for **Transaction Payment Created** and for **Transaction Failed**. Viva checks the address when you save it.

## 6. Check it

```bash
./check.sh donate.example.org staff.example.org
```

Every line should say `ok`. It checks HTTPS, the security headers, the page content, the API and the Viva account. Then try by hand:

1. Donate once with one of Viva's test cards (they are in Viva's developer documentation). The thank-you page should appear within seconds.
2. Start a donation and cancel it on Viva's page. The "Donation cancelled" page should appear.
3. Log in to the staff site and find both donations.
4. Read the confirmation e-mail. On the demo, open the test inbox: run `ssh -L 8025:localhost:8025 <user>@<server>` on your own computer and go to <http://localhost:8025>.

## Looking after it

**Update** to the newest version. The database is updated by itself:

```bash
git pull
docker compose up -d --build
```

**Logs:** `docker compose logs -f api`

**Staff who leave:** `docker compose exec api npm run staff -- deactivate ana@example.org`

**Requests from donors** that staff cannot handle on their site. Open the database with `docker compose exec db psql -U welead welead_donations` (leave it with `\q`), then replace the e-mail address and run:

```sql
-- Stop a monthly donation, when the donor has lost the e-mail with the link
UPDATE subscriptions SET status = 'cancelled', cancelled_at = now(), next_charge_on = NULL
WHERE status <> 'cancelled' AND donor_id = (SELECT id FROM donors WHERE lower(email) = lower('person@example.com'));
```

```sql
-- Delete somebody who never paid. It leaves people alone who have a paid or an open donation.
BEGIN;
CREATE TEMP TABLE leaving ON COMMIT DROP AS SELECT id FROM donors d WHERE lower(email) = lower('person@example.com')
  AND NOT EXISTS (SELECT 1 FROM donations WHERE donor_id = d.id AND status IN ('PAID', 'PENDING'))
  AND NOT EXISTS (SELECT 1 FROM subscriptions WHERE donor_id = d.id);
DELETE FROM payment_events WHERE donation_id IN (SELECT id FROM donations WHERE donor_id IN (SELECT id FROM leaving));
DELETE FROM donations WHERE donor_id IN (SELECT id FROM leaving);
DELETE FROM donors WHERE id IN (SELECT id FROM leaving);
COMMIT;
```

The first one should answer `UPDATE 1`. In the second one, `SELECT 0` means that nobody was deleted: the address is unknown, or there is a paid or an open donation.

**Backups** are in `deploy/backups`, one a day (readable with `sudo`). They are on the same server, so copy them to another safe place as well, and delete those copies after 30 days too: they hold donor data. To make one now: `docker compose exec backup bash /backup.sh once`

**Restore a backup.** This replaces everything in the database:

```bash
docker compose stop api
docker compose exec backup pg_restore --clean --if-exists --no-owner --dbname welead_donations /backups/<file>.dump
docker compose up -d
```

Afterwards compare with Viva's dashboard: payments and cancellations made after the backup are missing. Newsletter removals and deletions made after it have to be done again.

## If something is wrong

| What you see | What to look at |
|---|---|
| No HTTPS, or a certificate warning | `docker compose logs web`. Both names must point to this server, and ports 80 and 443 must be open. |
| "502" on `/api`, or `api` keeps restarting | `docker compose logs api`. The API stops with a clear message when a setting is missing or unsafe. |
| `setup` did not exit with 0 | `docker compose logs setup`. If it says the password is wrong, `POSTGRES_PASSWORD` was changed after the first start. |
| Donations stay `PENDING` | The webhooks (step 5). `docker compose logs api` shows refused events. |
| "Our payment provider isn't responding" on the form | The Viva client ID, client secret or source code, or `VIVA_ENV` does not match the account. |
| `check.sh` fails only for Viva | The merchant ID or the API key. |
| No e-mails | `docker compose logs api` says why an e-mail was not sent. |

## From demo to the real site

Taking real donations is WE LEAD's decision. Start with a new, empty database: do not reuse the demo's.

- [ ] Every box in the [security checklist](security.md#before-the-site-is-public) and in the [hand-off note](soul-handoff.md#before-sending) is ticked.
- [ ] `VIVA_ENV=live`, with the values of WE LEAD's own live Viva account and its own payment source and webhooks (steps 2 and 5).
- [ ] `ROBOTS=all`.
- [ ] `COMPOSE_PROFILES=` (empty) and the settings of a real mail server.
- [ ] No demo data and no accounts from the demo.
- [ ] One real donation made, checked and refunded in Viva.

If the demo ran on the same server, `docker compose down --volumes` deletes its database for good. Delete the files in `deploy/backups` too.
