CREATE TABLE IF NOT EXISTS demo_requests (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, company TEXT NOT NULL, phone TEXT NOT NULL,
    message TEXT NOT NULL, client TEXT NOT NULL, created INTEGER NOT NULL,
    handled INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS demo_requests_time ON demo_requests(created DESC);
CREATE INDEX IF NOT EXISTS demo_requests_client ON demo_requests(client, created)
