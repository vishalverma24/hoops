-- Server-kept game clock, so every screen shows the same time.
-- clock_remaining_ms: time left when the clock was last paused/set (null = full period).
-- clock_started_at: when the clock was last started (null = paused).
alter table game add column clock_remaining_ms bigint;
alter table game add column clock_started_at timestamptz;
