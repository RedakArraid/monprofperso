-- Up Migration
CREATE TABLE course_messages (
  id SERIAL PRIMARY KEY,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  sender_id INTEGER NOT NULL REFERENCES users(id),
  request_key TEXT NOT NULL,
  body TEXT NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (course_id, sender_id, request_key)
);
CREATE INDEX course_messages_reader_idx ON course_messages (course_id, id DESC);
CREATE INDEX course_messages_sender_idx ON course_messages (sender_id);

-- Down Migration
DROP TABLE course_messages;
