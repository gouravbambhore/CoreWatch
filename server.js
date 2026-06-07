// server.js
// Linux System Monitoring Platform — Entry Point

require('dotenv').config();

const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const scheduler = require('./src/scheduler');

const app  = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/api/metrics', require('./src/routes/metrics'));
app.use('/api/history', require('./src/routes/history'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), timestamp: new Date() });
});

// Root → dashboard
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ status: 'error', message: `Route not found: ${req.method} ${req.path}` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ status: 'error', message: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🖥  Linux Monitor running at http://localhost:${PORT}`);
  console.log(`   Dashboard   → http://localhost:${PORT}/`);
  console.log(`   Live API    → http://localhost:${PORT}/api/metrics/live`);
  console.log(`   History API → http://localhost:${PORT}/api/history\n`);

  // Start collecting metrics every N ms (default 10s)
  const interval = parseInt(process.env.COLLECT_INTERVAL_MS || '10000');
  scheduler.start(interval);
});

// Graceful shutdown
process.on('SIGTERM', () => { scheduler.stop(); process.exit(0); });
process.on('SIGINT',  () => { scheduler.stop(); process.exit(0); });
