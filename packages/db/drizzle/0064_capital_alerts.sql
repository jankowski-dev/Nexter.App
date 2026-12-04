-- ADR 0103: Viber capital-change alerts. Additive only.
ALTER TABLE settings
  ADD COLUMN viber_capital_change_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE settings
  ADD COLUMN capital_alert_state jsonb NOT NULL DEFAULT '{}'::jsonb;
