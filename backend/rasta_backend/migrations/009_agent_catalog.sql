CREATE TABLE IF NOT EXISTS organization_agent_catalog (
    org_id INTEGER PRIMARY KEY REFERENCES organizations(id),
    enabled INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL
)
