-- Posts table. Tags are stored as a JSON array string.
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  tags TEXT NOT NULL DEFAULT '[]',
  layout TEXT NOT NULL DEFAULT 'post',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX posts_date_idx ON posts (date DESC);
