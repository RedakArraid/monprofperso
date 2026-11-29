-- Up Migration
ALTER TABLE course_needs ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE course_needs
  ADD COLUMN lead_name TEXT,
  ADD COLUMN lead_phone TEXT,
  ADD COLUMN lead_consent_version TEXT,
  ADD COLUMN lead_consent_at TIMESTAMPTZ,
  ADD CONSTRAINT course_needs_guest_contact_chk CHECK (
    user_id IS NOT NULL OR (source = 'web' AND lead_name IS NOT NULL AND lead_phone IS NOT NULL
      AND lead_consent_version IS NOT NULL AND lead_consent_at IS NOT NULL)
  );

ALTER TABLE users ALTER COLUMN notifications_whatsapp SET DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS courses_user_id_idx ON courses(user_id);
CREATE INDEX IF NOT EXISTS notifications_user_id_idx ON notifications(user_id);
CREATE INDEX IF NOT EXISTS users_teacher_id_idx ON users(teacher_id) WHERE teacher_id IS NOT NULL;

CREATE TABLE revoked_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX revoked_sessions_expires_idx ON revoked_sessions(expires_at);

-- Down Migration
-- Les demandes publiques créées sans compte ne peuvent pas revenir dans l'ancien modèle.
ALTER TABLE course_needs ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE course_needs DROP CONSTRAINT course_needs_guest_contact_chk,
  DROP COLUMN lead_name, DROP COLUMN lead_phone, DROP COLUMN lead_consent_version, DROP COLUMN lead_consent_at;
ALTER TABLE users ALTER COLUMN notifications_whatsapp SET DEFAULT TRUE;
DROP INDEX IF EXISTS courses_user_id_idx, notifications_user_id_idx, users_teacher_id_idx;
DROP TABLE revoked_sessions;
