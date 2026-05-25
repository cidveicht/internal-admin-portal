-- Read-only view that drives the report builder. Joining at query time was
-- fast enough at the volumes we saw (around 80k entries/year); revisit if
-- that changes.

CREATE OR REPLACE VIEW time_summary_v AS
SELECT
  te.id              AS time_entry_id,
  te.worked_on,
  te.hours,
  te.billable,
  te.description,
  u.id               AS user_id,
  u.full_name        AS user_name,
  u.role             AS user_role,
  e.id               AS engagement_id,
  e.title            AS engagement_title,
  e.status           AS engagement_status,
  c.id               AS client_id,
  c.name             AS client_name,
  c.is_archived      AS client_archived
FROM time_entries te
JOIN users u       ON u.id = te.user_id
JOIN engagements e ON e.id = te.engagement_id
JOIN clients c     ON c.id = e.client_id;
