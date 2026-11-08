-- Align status values with FIX Protocol / Schwab / Fidelity industry standards
-- Order statuses: SUBMITTED → ACCEPTED, CANCELLED → CANCELED
-- Conviction ratings: UNDERWEIGHT → SELL, SELL → STRONG_SELL
-- Proposal statuses: INVALIDATED → CANCELED

-- Orders: SUBMITTED → ACCEPTED (FIX Tag 39 / Schwab ACCEPTED)
UPDATE orders SET status = 'ACCEPTED' WHERE status = 'SUBMITTED';

-- Orders: CANCELLED → CANCELED (American English per FIX/Schwab/Alpaca)
UPDATE orders SET status = 'CANCELED' WHERE status = 'CANCELLED';

-- Conviction ratings: rename in order to avoid collision
-- Step 1: SELL → STRONG_SELL (must run first)
UPDATE proposals SET conviction_rating = 'STRONG_SELL' WHERE conviction_rating = 'SELL';
UPDATE analysis_runs SET conviction_rating = 'STRONG_SELL' WHERE conviction_rating = 'SELL';

-- Step 2: UNDERWEIGHT → SELL
UPDATE proposals SET conviction_rating = 'SELL' WHERE conviction_rating = 'UNDERWEIGHT';
UPDATE analysis_runs SET conviction_rating = 'SELL' WHERE conviction_rating = 'UNDERWEIGHT';

-- Proposal statuses: INVALIDATED → CANCELED
UPDATE proposals SET status = 'CANCELED' WHERE status = 'INVALIDATED';

-- Analysis run statuses: CANCELLED → CANCELED
UPDATE analysis_runs SET status = 'CANCELED' WHERE status = 'CANCELLED';
