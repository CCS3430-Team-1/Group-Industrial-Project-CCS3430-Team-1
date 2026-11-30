-- CreateTable
CREATE TABLE "donors" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "newsletter_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "opt_in_at" TIMESTAMPTZ(6),
    "consent_text_version" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "donors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "donor_id" UUID NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "billing_interval" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "initial_transaction_id" TEXT,
    "next_charge_on" DATE,
    "cancel_token_hash" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(6),

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "donations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "public_ref" TEXT NOT NULL,
    "donor_id" UUID NOT NULL,
    "subscription_id" UUID,
    "amount_cents" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "provider_order_code" TEXT NOT NULL,
    "provider_transaction_id" TEXT,
    "locale" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paid_at" TIMESTAMPTZ(6),

    CONSTRAINT "donations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "donation_id" UUID,
    "provider_order_code" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "provider_transaction_id" TEXT,
    "payload" JSONB NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "content_blocks" (
    "key" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_blocks_pkey" PRIMARY KEY ("key","locale")
);

-- CreateIndex
CREATE INDEX "subscriptions_donor_id_idx" ON "subscriptions"("donor_id");

-- CreateIndex
CREATE INDEX "subscriptions_status_next_charge_idx" ON "subscriptions"("status", "next_charge_on");

-- CreateIndex
CREATE UNIQUE INDEX "subscriptions_id_donor_uniq" ON "subscriptions"("id", "donor_id");

-- CreateIndex
CREATE UNIQUE INDEX "donations_public_ref_key" ON "donations"("public_ref");

-- CreateIndex
CREATE UNIQUE INDEX "donations_provider_order_code_key" ON "donations"("provider_order_code");

-- CreateIndex
CREATE INDEX "donations_donor_id_idx" ON "donations"("donor_id");

-- CreateIndex
CREATE INDEX "donations_subscription_id_idx" ON "donations"("subscription_id");

-- CreateIndex
CREATE INDEX "donations_status_created_at_idx" ON "donations"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "donations_paid_at_idx" ON "donations"("paid_at");

-- CreateIndex
CREATE INDEX "payment_events_donation_id_idx" ON "payment_events"("donation_id");

-- CreateIndex
CREATE INDEX "payment_events_unprocessed_idx" ON "payment_events"("processed_at");

-- CreateIndex
CREATE INDEX "content_blocks_locale_idx" ON "content_blocks"("locale");

-- CreateIndex
CREATE INDEX "content_blocks_updated_by_idx" ON "content_blocks"("updated_by");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_id_fkey" FOREIGN KEY ("donor_id") REFERENCES "donors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "donations" ADD CONSTRAINT "donations_subscription_same_donor_fkey" FOREIGN KEY ("subscription_id", "donor_id") REFERENCES "subscriptions"("id", "donor_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_donation_id_fkey" FOREIGN KEY ("donation_id") REFERENCES "donations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "content_blocks" ADD CONSTRAINT "content_blocks_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- Custom PostgreSQL constraints, indexes, and triggers
-- ============================================================================

-- 1. Case-insensitive unique email indexes
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx
  ON "users" (LOWER("email"));

CREATE UNIQUE INDEX IF NOT EXISTS donors_email_lower_idx
  ON "donors" (LOWER("email"));

-- 2. Partial unique index for payment event deduplication
CREATE UNIQUE INDEX IF NOT EXISTS payment_events_dedupe
  ON "payment_events" ("provider_order_code", "event_type", "provider_transaction_id")
  WHERE "provider_transaction_id" IS NOT NULL;

-- 3. CHECK constraints
ALTER TABLE "donations"
  ADD CONSTRAINT "donations_amount_cents_positive_chk" CHECK ("amount_cents" > 0);

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_amount_cents_positive_chk" CHECK ("amount_cents" > 0);

-- 4. updated_at trigger function and triggers
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW."updated_at" = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_donors_set_updated_at
BEFORE UPDATE ON "donors"
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_subscriptions_set_updated_at
BEFORE UPDATE ON "subscriptions"
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_donations_set_updated_at
BEFORE UPDATE ON "donations"
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_content_blocks_set_updated_at
BEFORE UPDATE ON "content_blocks"
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();