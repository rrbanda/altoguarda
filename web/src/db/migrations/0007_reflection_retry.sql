ALTER TABLE trade_reflections ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0;
ALTER TABLE trade_reflections ADD COLUMN IF NOT EXISTS failed_reason text;
