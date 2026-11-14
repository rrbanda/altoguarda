ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS automation_level text NOT NULL DEFAULT 'assisted';
ALTER TABLE trading_plans ADD COLUMN IF NOT EXISTS byos_config jsonb;
