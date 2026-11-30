-- ------------------------------------------------------------
-- PAYMENTS
-- ------------------------------------------------------------

CREATE TABLE donors (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name            text NOT NULL,
    email                text NOT NULL,
    newsletter_opt_in    boolean NOT NULL DEFAULT false,
    opt_in_at            timestamptz,
    consent_text_version text,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT donors_newsletter_opt_in_chk
        CHECK (NOT newsletter_opt_in OR opt_in_at IS NOT NULL)
);

-- Case-insensitive unique email (Maria@x.org and maria@x.org share one donor)
CREATE UNIQUE INDEX donors_email_lower_uidx
    ON donors (lower(email));

CREATE TABLE subscriptions (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    donor_id               uuid NOT NULL REFERENCES donors (id),
    amount_cents           integer NOT NULL,
    currency               char(3) NOT NULL,
    billing_interval       text NOT NULL,
    status                 text NOT NULL,
    initial_transaction_id text,
    next_charge_on         date,
    cancel_token_hash      text,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    cancelled_at           timestamptz,
    CONSTRAINT subscriptions_id_donor_uniq UNIQUE (id, donor_id),
    CONSTRAINT subscriptions_amount_chk CHECK (amount_cents BETWEEN 500 AND 1000000),
    CONSTRAINT subscriptions_currency_chk CHECK (currency = 'EUR'),
    CONSTRAINT subscriptions_interval_chk CHECK (billing_interval IN ('monthly')),
    CONSTRAINT subscriptions_status_chk CHECK (status IN ('active', 'cancelled')),
    CONSTRAINT subscriptions_cancelled_chk CHECK (
        (status = 'cancelled' AND cancelled_at IS NOT NULL AND next_charge_on IS NULL)
        OR (status <> 'cancelled' AND cancelled_at IS NULL)
    )
);

CREATE TABLE donations (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    public_ref              text NOT NULL UNIQUE,
    donor_id                uuid NOT NULL REFERENCES donors (id),
    subscription_id         uuid,
    amount_cents            integer NOT NULL,
    currency                char(3) NOT NULL,
    type                    text NOT NULL,
    status                  text NOT NULL,
    provider_order_code     text NOT NULL UNIQUE,
    provider_transaction_id text,
    locale                  text,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    paid_at                 timestamptz,
    CONSTRAINT donations_subscription_same_donor_fkey
        FOREIGN KEY (subscription_id, donor_id)
        REFERENCES subscriptions (id, donor_id),
    CONSTRAINT donations_amount_chk CHECK (amount_cents BETWEEN 500 AND 1000000),
    CONSTRAINT donations_currency_chk CHECK (currency = 'EUR'),
    CONSTRAINT donations_type_chk CHECK (type IN ('ONE_OFF', 'MONTHLY')),
    CONSTRAINT donations_status_chk CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED')),
    CONSTRAINT donations_paid_at_chk CHECK (status <> 'PAID' OR paid_at IS NOT NULL)
);

CREATE TABLE payment_events (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    donation_id             uuid REFERENCES donations (id),
    provider_order_code     text NOT NULL,
    event_type              text NOT NULL,
    provider_transaction_id text,
    payload                 jsonb NOT NULL,
    received_at             timestamptz NOT NULL DEFAULT now(),
    processed_at            timestamptz
);

-- Dedupe retried webhooks
CREATE UNIQUE INDEX payment_events_dedupe
    ON payment_events (provider_order_code, event_type, COALESCE(provider_transaction_id, ''));

-- ------------------------------------------------------------
-- ADMIN
-- ------------------------------------------------------------

CREATE TABLE users (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email         text NOT NULL,
    password_hash text NOT NULL,
    role          text NOT NULL,
    active        boolean NOT NULL,
    last_login_at timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_role_chk CHECK (role IN ('MANAGER', 'REPORTER'))
);

CREATE UNIQUE INDEX users_email_lower_uidx
    ON users (lower(email));

CREATE TABLE content_blocks (
    key        text NOT NULL,
    locale     text NOT NULL,
    value      jsonb NOT NULL,
    updated_by uuid REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (key, locale)
);

-- ------------------------------------------------------------
-- INDEXES (query & FK support)
-- ------------------------------------------------------------

CREATE INDEX subscriptions_donor_id_idx ON subscriptions (donor_id);
CREATE INDEX subscriptions_status_next_charge_idx ON subscriptions (status, next_charge_on);

CREATE INDEX donations_donor_id_idx ON donations (donor_id);
CREATE INDEX donations_subscription_id_idx ON donations (subscription_id) WHERE subscription_id IS NOT NULL;
CREATE INDEX donations_status_created_at_idx ON donations (status, created_at DESC);
CREATE INDEX donations_paid_at_idx ON donations (paid_at) WHERE paid_at IS NOT NULL;

CREATE INDEX payment_events_donation_id_idx ON payment_events (donation_id) WHERE donation_id IS NOT NULL;
CREATE INDEX payment_events_unprocessed_idx ON payment_events (processed_at) WHERE processed_at IS NULL;

CREATE INDEX content_blocks_locale_idx ON content_blocks (locale);
CREATE INDEX content_blocks_updated_by_idx ON content_blocks (updated_by) WHERE updated_by IS NOT NULL;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_donors_updated_at
    BEFORE UPDATE ON donors
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_subscriptions_updated_at
    BEFORE UPDATE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_donations_updated_at
    BEFORE UPDATE ON donations
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_content_blocks_updated_at
    BEFORE UPDATE ON content_blocks
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();