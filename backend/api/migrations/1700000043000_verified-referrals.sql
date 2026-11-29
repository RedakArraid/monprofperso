-- Up Migration
ALTER TABLE referrals ADD COLUMN active BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX referrals_active_holder_idx ON referrals (user_id) WHERE active;
CREATE UNIQUE INDEX referrals_active_code_idx ON referrals (code) WHERE active;

CREATE TABLE referral_redemptions (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  referral_id INTEGER NOT NULL REFERENCES referrals(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX referral_redemptions_referral_idx ON referral_redemptions (referral_id);

-- Down Migration
DROP TABLE referral_redemptions;
DROP INDEX referrals_active_code_idx;
DROP INDEX referrals_active_holder_idx;
ALTER TABLE referrals DROP COLUMN active;
