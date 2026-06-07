-- schema.sql
-- Run this once to set up the database

CREATE TABLE IF NOT EXISTS metrics (
  id          SERIAL PRIMARY KEY,
  collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- CPU
  cpu_model       TEXT,
  cpu_cores       INTEGER,
  cpu_usage_pct   NUMERIC(5, 2),   -- 0.00 to 100.00

  -- Memory (bytes)
  mem_total       BIGINT,
  mem_free        BIGINT,
  mem_used        BIGINT,
  mem_usage_pct   NUMERIC(5, 2),

  -- Disk (bytes for root /)
  disk_total      BIGINT,
  disk_free       BIGINT,
  disk_used       BIGINT,
  disk_usage_pct  NUMERIC(5, 2),

  -- System
  uptime_seconds  BIGINT,
  load_avg_1m     NUMERIC(8, 4),
  load_avg_5m     NUMERIC(8, 4),
  load_avg_15m    NUMERIC(8, 4),
  hostname        TEXT,
  platform        TEXT,
  os_release      TEXT
);

-- Index for fast time-range queries
CREATE INDEX IF NOT EXISTS idx_metrics_collected_at ON metrics(collected_at DESC);

-- Helpful view: latest single snapshot
CREATE OR REPLACE VIEW latest_metrics AS
  SELECT * FROM metrics ORDER BY collected_at DESC LIMIT 1;

-- Helpful view: hourly averages
CREATE OR REPLACE VIEW hourly_averages AS
  SELECT
    date_trunc('hour', collected_at) AS hour,
    ROUND(AVG(cpu_usage_pct)::numeric, 2)  AS avg_cpu_pct,
    ROUND(AVG(mem_usage_pct)::numeric, 2)  AS avg_mem_pct,
    ROUND(AVG(disk_usage_pct)::numeric, 2) AS avg_disk_pct,
    ROUND(AVG(load_avg_1m)::numeric, 4)    AS avg_load_1m,
    COUNT(*)                               AS sample_count
  FROM metrics
  GROUP BY 1
  ORDER BY 1 DESC;
