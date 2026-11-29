-- Up Migration
ALTER TABLE group_courses ADD COLUMN published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE group_courses ADD COLUMN delivery_notes TEXT;
ALTER TABLE group_courses ADD CONSTRAINT published_group_capacity CHECK (NOT published OR (capacity IS NOT NULL AND capacity > 0 AND price >= 0));
ALTER TABLE subscription_plans ADD COLUMN published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE subscription_plans ADD COLUMN duration_days INTEGER CHECK (duration_days BETWEEN 1 AND 366);
ALTER TABLE subscription_plans ADD CONSTRAINT published_plan_duration CHECK (NOT published OR (duration_days IS NOT NULL AND price >= 0));

ALTER TABLE group_courses ADD COLUMN subscription_plan_id INTEGER REFERENCES subscription_plans(id);
ALTER TABLE group_courses ADD CONSTRAINT subscription_group_price CHECK (subscription_plan_id IS NULL OR price=0);

CREATE TABLE commerce_orders (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  group_id INTEGER REFERENCES group_courses(id),
  plan_id INTEGER REFERENCES subscription_plans(id),
  title TEXT NOT NULL,
  duration_days INTEGER,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'review')),
  reference TEXT NOT NULL UNIQUE,
  provider TEXT CHECK (provider IN ('paystack','pispi')),
  checkout_url TEXT,
  checkout_started_at TIMESTAMPTZ,
  provider_requested_at TIMESTAMPTZ,
  provider_reference TEXT,
  last_checked_at TIMESTAMPTZ,
  payer_fingerprint TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  confirmed_at TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  CHECK (num_nonnulls(group_id, plan_id) = 1),
  CHECK ((amount = 0 AND provider IS NULL) OR (amount > 0 AND provider IS NOT NULL))
);
CREATE UNIQUE INDEX commerce_orders_provider_reference_idx ON commerce_orders (provider,provider_reference) WHERE provider_reference IS NOT NULL;
CREATE INDEX commerce_orders_user_idx ON commerce_orders (user_id, created_at DESC);
CREATE INDEX commerce_orders_group_idx ON commerce_orders (group_id, status, expires_at);
CREATE UNIQUE INDEX commerce_orders_confirmed_group_idx ON commerce_orders (user_id, group_id)
  WHERE group_id IS NOT NULL AND status = 'confirmed';

-- Down Migration
DROP TABLE commerce_orders;
ALTER TABLE group_courses DROP COLUMN subscription_plan_id;
ALTER TABLE group_courses DROP COLUMN published;
ALTER TABLE group_courses DROP COLUMN delivery_notes;
ALTER TABLE subscription_plans DROP COLUMN published;
ALTER TABLE subscription_plans DROP COLUMN duration_days;
