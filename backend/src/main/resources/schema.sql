CREATE TABLE IF NOT EXISTS reports (
    id UUID PRIMARY KEY,
    tenant_id VARCHAR(80) NOT NULL,
    title VARCHAR(160) NOT NULL,
    description VARCHAR(4000) NOT NULL,
    reporter_contact VARCHAR(240),
    page_url VARCHAR(2048),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
    triage_state VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (triage_state IN ('PENDING', 'CLASSIFIED', 'FALLBACK')),
    category VARCHAR(32) CHECK (category IN
        ('BUG', 'UI_FRICTION', 'FEATURE_REQUEST', 'BOOKING_PAYMENT', 'OTHER', 'UNCATEGORIZED')),
    priority VARCHAR(12) CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH')),
    summary VARCHAR(400),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS reports_by_storefront ON reports(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS reports_by_triage_state ON reports(triage_state, created_at);
