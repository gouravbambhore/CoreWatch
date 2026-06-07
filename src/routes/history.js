// src/routes/history.js
// GET /api/history          — paginated raw history
// GET /api/history/hourly   — hourly averages
// GET /api/history/range    — time-range query
// DELETE /api/history/old   — purge old records

const express = require('express');
const router  = express.Router();
const db      = require('../db');

// GET /api/history?limit=50&offset=0
// Returns paginated historical snapshots (newest first)
router.get('/', async (req, res) => {
  const limit  = Math.min(parseInt(req.query.limit  || '50'), 500);
  const offset = parseInt(req.query.offset || '0');

  try {
    const result = await db.query(`
      SELECT
        id, collected_at,
        cpu_usage_pct, mem_usage_pct, disk_usage_pct,
        mem_total, mem_used, mem_free,
        disk_total, disk_used, disk_free,
        load_avg_1m, load_avg_5m, load_avg_15m,
        uptime_seconds
      FROM metrics
      ORDER BY collected_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, offset]);

    const countResult = await db.query('SELECT COUNT(*) AS total FROM metrics');
    res.json({
      status: 'ok',
      pagination: { limit, offset, total: parseInt(countResult.rows[0].total) },
      data: result.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/history/hourly?limit=24
// Returns hourly averaged metrics
router.get('/hourly', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '24'), 168); // max 1 week
  try {
    const result = await db.query(`
      SELECT * FROM hourly_averages LIMIT $1
    `, [limit]);
    res.json({ status: 'ok', data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// GET /api/history/range?from=2024-01-01T00:00:00Z&to=2024-01-02T00:00:00Z
// Returns snapshots within a time window
router.get('/range', async (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) {
    return res.status(400).json({ status: 'error', message: 'from and to query params required (ISO 8601)' });
  }
  try {
    const result = await db.query(`
      SELECT
        id, collected_at,
        cpu_usage_pct, mem_usage_pct, disk_usage_pct,
        load_avg_1m, load_avg_5m, load_avg_15m, uptime_seconds
      FROM metrics
      WHERE collected_at BETWEEN $1 AND $2
      ORDER BY collected_at ASC
    `, [from, to]);
    res.json({ status: 'ok', count: result.rows.length, data: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// DELETE /api/history/old?days=7
// Purges records older than N days (default 30)
router.delete('/old', async (req, res) => {
  const days = parseInt(req.query.days || '30');
  try {
    const result = await db.query(`
      DELETE FROM metrics
      WHERE collected_at < NOW() - ($1 || ' days')::INTERVAL
    `, [days]);
    res.json({ status: 'ok', deleted: result.rowCount, message: `Deleted records older than ${days} days` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

module.exports = router;
