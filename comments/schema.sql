-- D1 schema for site comments. Reject = delete the row.
CREATE TABLE IF NOT EXISTS comments (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  page    TEXT NOT NULL,            -- route, for example /buddhism/
  parent  TEXT,                     -- id of the comment replied to: "28393" (old WordPress) or "d12" (D1)
  name    TEXT NOT NULL,
  body    TEXT NOT NULL,            -- plain text, shown with textContent
  status  TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  created TEXT NOT NULL             -- ISO time, UTC
);
CREATE INDEX IF NOT EXISTS idx_comments_page ON comments (page, status, created);
