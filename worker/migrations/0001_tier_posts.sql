CREATE TABLE tier_posts (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  game TEXT NOT NULL CHECK (game IN ('ssbu', 'melee', 'roa2')),
  author TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  fighter_id TEXT,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX tier_posts_feed ON tier_posts(game, hidden, created_at DESC, id DESC);
CREATE INDEX tier_posts_owner ON tier_posts(owner_id, created_at DESC, id DESC);
