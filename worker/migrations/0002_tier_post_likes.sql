ALTER TABLE tier_posts ADD COLUMN likes INTEGER NOT NULL DEFAULT 0;

CREATE TABLE tier_post_likes (
  post_id TEXT NOT NULL REFERENCES tier_posts(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL,
  PRIMARY KEY (post_id, account_id)
) WITHOUT ROWID;

CREATE TRIGGER tier_post_liked AFTER INSERT ON tier_post_likes
BEGIN
  UPDATE tier_posts SET likes = likes + 1 WHERE id = NEW.post_id;
END;

CREATE TRIGGER tier_post_unliked AFTER DELETE ON tier_post_likes
BEGIN
  UPDATE tier_posts SET likes = likes - 1 WHERE id = OLD.post_id;
END;
