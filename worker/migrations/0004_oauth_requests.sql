CREATE TABLE oauth_requests (
  state TEXT PRIMARY KEY,
  proof_hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  code TEXT
);
CREATE INDEX oauth_requests_expiry ON oauth_requests(expires);
