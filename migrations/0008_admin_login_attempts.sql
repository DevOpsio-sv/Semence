-- SEM-DEV-02: login rate limiting for administrator authentication.
CREATE TABLE admin_login_attempts (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL COLLATE NOCASE CHECK (length(trim(email)) BETWEEN 3 AND 320),
  ip TEXT NOT NULL CHECK (length(ip) BETWEEN 1 AND 64),
  attempted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  succeeded INTEGER NOT NULL DEFAULT 0 CHECK (succeeded IN (0, 1))
) STRICT;
CREATE INDEX admin_login_attempts_lookup ON admin_login_attempts(email, ip, attempted_at);
