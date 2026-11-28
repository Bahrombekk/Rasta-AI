CREATE TABLE IF NOT EXISTS site_content (
    name TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL,
    updated_by INTEGER REFERENCES users(id)
);
