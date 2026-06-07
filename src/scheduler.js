// src/scheduler.js
// Runs collectAndStore() on a fixed interval

const { collectAndStore } = require('./collector');

let timer = null;

function start(intervalMs = 10000) {
  if (timer) return; // already running
  console.log(`[Scheduler] Collecting metrics every ${intervalMs / 1000}s`);

  const run = async () => {
    try {
      const snap = await collectAndStore();
      console.log(
        `[Scheduler] Stored snapshot — CPU: ${snap.cpu_usage_pct}% | ` +
        `MEM: ${snap.mem_usage_pct}% | DISK: ${snap.disk_usage_pct}%`
      );
    } catch (err) {
      console.error('[Scheduler] Collection error:', err.message);
    }
  };

  run(); // run immediately on startup
  timer = setInterval(run, intervalMs);
}

function stop() {
  if (timer) { clearInterval(timer); timer = null; }
}

module.exports = { start, stop };
