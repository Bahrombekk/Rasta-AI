CREATE TABLE IF NOT EXISTS platform_settings (
    name TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL,
    updated_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS organization_ai (
    org_id INTEGER PRIMARY KEY REFERENCES organizations(id),
    enabled INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_usage (
    org_id INTEGER NOT NULL REFERENCES organizations(id), day TEXT NOT NULL,
    images INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (org_id, day)
)
