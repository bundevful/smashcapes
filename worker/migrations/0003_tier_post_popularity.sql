CREATE INDEX tier_posts_popularity ON tier_posts(game, hidden, likes DESC, created_at DESC, id DESC);
