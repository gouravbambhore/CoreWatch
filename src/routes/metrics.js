// src/routes/metrics.js
// GET /api/metrics/live  — real-time snapshot (no DB)
// GET /api/metrics/latest — last stored snapshot from DB
// GET /api/metrics/summary — aggregated system info

const express   = require('express');
const router    = express.Router();
const collector = require('../collector');
const db        = require('../db');

// GET /api/metrics/live
// Returns a fresh real-time reading directly from OS (not stored)
router.get('/live', async (req, res) => {
  try {
    const snapshot = await collector.getLiveSnapshot();
    res.json({ status: 'ok', data: snapshot });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/metrics/latest
// Returns the most recently stored snapshot from PostgreSQL
router.get('/latest', async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM latest_metrics');
    if (result.rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'No data collected yet' });
    }
    res.json({ status: 'ok', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/metrics/summary
// Returns aggregated stats: total snapshots, uptime, averages
router.get('/summary', async (req, res) => {
  try {
    const result = await db.query(`
      SELECT
        COUNT(*)                            AS total_snapshots,
        MIN(collected_at)                   AS monitoring_since,
        MAX(collected_at)                   AS last_collected,
        ROUND(AVG(cpu_usage_pct)::numeric, 2)  AS avg_cpu_pct,
        ROUND(MAX(cpu_usage_pct)::numeric, 2)  AS max_cpu_pct,
        ROUND(AVG(mem_usage_pct)::numeric, 2)  AS avg_mem_pct,
        ROUND(MAX(mem_usage_pct)::numeric, 2)  AS max_mem_pct,
        ROUND(AVG(disk_usage_pct)::numeric, 2) AS avg_disk_pct,
        ROUND(AVG(load_avg_1m)::numeric, 4)    AS avg_load_1m,
        MAX(hostname)                       AS hostname,
        MAX(cpu_model)                      AS cpu_model,
        MAX(cpu_cores)                      AS cpu_cores
      FROM metrics
    `);
    res.json({ status: 'ok', data: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
