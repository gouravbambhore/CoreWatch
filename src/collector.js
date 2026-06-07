// src/collector.js
// Cross-platform metrics collector (Windows + Linux)
// Uses Node.js 'os' module + platform-specific commands

const os  = require('os');
const fs  = require('fs');
const { execSync } = require('child_process');
const db  = require('./db');

const isWindows = os.platform() === 'win32';

// ─── CPU Usage ───────────────────────────────────────────────────────────────

async function getCpuUsage(sampleMs = 500) {
  if (isWindows) {
    return getCpuUsageWindows();
  } else {
    return getCpuUsageLinux(sampleMs);
  }
}

// Windows: use wmic or PowerShell
async function getCpuUsageWindows() {
  try {
    // PowerShell one-liner — works on all modern Windows
    const out = execSync(
      'powershell -NoProfile -Command "Get-WmiObject Win32_Processor | Measure-Object -Property LoadPercentage -Average | Select-Object -ExpandProperty Average"',
      { encoding: 'utf8', timeout: 5000 }
    ).trim();
    return parseFloat(parseFloat(out).toFixed(2));
  } catch {
    // Fallback: sample os.cpus() idle times manually
    return getCpuUsageFromOsCpus(500);
  }
}

// Fallback using os.cpus() delta — works on all platforms
function getCpuUsageFromOsCpus(sampleMs) {
  return new Promise(resolve => {
    const start = os.cpus().map(c => ({ ...c.times }));
    setTimeout(() => {
      const end = os.cpus();
      let totalIdle = 0, totalTick = 0;
      end.forEach((cpu, i) => {
        const s = start[i];
        const idleDelta = cpu.times.idle - s.idle;
        const totalDelta = Object.values(cpu.times).reduce((a, b) => a + b, 0)
          - Object.values(s).reduce((a, b) => a + b, 0);
        totalIdle += idleDelta;
        totalTick += totalDelta;
      });
      const usage = totalTick === 0 ? 0 : (1 - totalIdle / totalTick) * 100;
      resolve(parseFloat(usage.toFixed(2)));
    }, sampleMs);
  });
}

// Linux: /proc/stat
function readCpuTimesLinux() {
  const stat  = fs.readFileSync('/proc/stat', 'utf8');
  const parts = stat.split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
  const idle  = parts[3] + (parts[4] || 0);
  const total = parts.reduce((a, b) => a + b, 0);
  return { idle, total };
}

async function getCpuUsageLinux(sampleMs) {
  const t1 = readCpuTimesLinux();
  await new Promise(r => setTimeout(r, sampleMs));
  const t2 = readCpuTimesLinux();
  const idleDelta  = t2.idle  - t1.idle;
  const totalDelta = t2.total - t1.total;
  const usage = totalDelta === 0 ? 0 : (1 - idleDelta / totalDelta) * 100;
  return parseFloat(usage.toFixed(2));
}

// ─── Memory ──────────────────────────────────────────────────────────────────

function getMemoryMetrics() {
  const total = os.totalmem();
  const free  = os.freemem();
  const used  = total - free;
  return {
    mem_total:     total,
    mem_free:      free,
    mem_used:      used,
    mem_usage_pct: parseFloat(((used / total) * 100).toFixed(2)),
  };
}

// ─── Disk ────────────────────────────────────────────────────────────────────

function getDiskMetrics() {
  try {
    if (isWindows) {
      // Query C: drive via PowerShell
      const out = execSync(
        'powershell -NoProfile -Command "Get-PSDrive C | Select-Object Used,Free | ConvertTo-Json"',
        { encoding: 'utf8', timeout: 5000 }
      ).trim();
      const { Used, Free } = JSON.parse(out);
      // PowerShell returns values in bytes
      const used  = Used;
      const free  = Free;
      const total = used + free;
      return {
        disk_total:     total,
        disk_free:      free,
        disk_used:      used,
        disk_usage_pct: parseFloat(((used / total) * 100).toFixed(2)),
      };
    } else {
      const dfOut = execSync('df -B1 / 2>/dev/null', { encoding: 'utf8' });
      const parts = dfOut.trim().split('\n')[1].trim().split(/\s+/);
      const total = parseInt(parts[1]);
      const used  = parseInt(parts[2]);
      const avail = parseInt(parts[3]);
      return {
        disk_total:     total,
        disk_free:      avail,
        disk_used:      used,
        disk_usage_pct: parseFloat(((used / total) * 100).toFixed(2)),
      };
    }
  } catch (e) {
    console.error('Disk metrics error:', e.message);
    return { disk_total: 0, disk_free: 0, disk_used: 0, disk_usage_pct: 0 };
  }
}

// ─── System Info ─────────────────────────────────────────────────────────────

function getOsRelease() {
  if (isWindows) {
    try {
      const out = execSync(
        'powershell -NoProfile -Command "(Get-WmiObject Win32_OperatingSystem).Caption"',
        { encoding: 'utf8', timeout: 5000 }
      ).trim();
      return out;
    } catch { return 'Windows'; }
  } else {
    try {
      return fs.readFileSync('/etc/os-release', 'utf8')
        .split('\n')
        .find(l => l.startsWith('PRETTY_NAME='))
        ?.replace('PRETTY_NAME=', '').replace(/"/g, '').trim() || 'Linux';
    } catch { return 'Linux'; }
  }
}

function getSystemInfo() {
  // os.loadavg() returns [0,0,0] on Windows — that's fine for display
  const loadAvg = os.loadavg();
  return {
    cpu_model:      os.cpus()[0]?.model || 'Unknown',
    cpu_cores:      os.cpus().length,
    uptime_seconds: Math.floor(os.uptime()),
    load_avg_1m:    parseFloat(loadAvg[0].toFixed(4)),
    load_avg_5m:    parseFloat(loadAvg[1].toFixed(4)),
    load_avg_15m:   parseFloat(loadAvg[2].toFixed(4)),
    hostname:       os.hostname(),
    platform:       os.platform(),
    os_release:     getOsRelease(),
  };
}

// ─── Collect & Persist ───────────────────────────────────────────────────────

async function collectAndStore() {
  const [cpu_usage_pct, mem, disk, sys] = await Promise.all([
    getCpuUsage(),
    Promise.resolve(getMemoryMetrics()),
    Promise.resolve(getDiskMetrics()),
    Promise.resolve(getSystemInfo()),
  ]);

  const snapshot = { cpu_usage_pct, ...mem, ...disk, ...sys };

  await db.query(`
    INSERT INTO metrics (
      cpu_model, cpu_cores, cpu_usage_pct,
      mem_total, mem_free, mem_used, mem_usage_pct,
      disk_total, disk_free, disk_used, disk_usage_pct,
      uptime_seconds, load_avg_1m, load_avg_5m, load_avg_15m,
      hostname, platform, os_release
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18
    )
  `, [
    snapshot.cpu_model, snapshot.cpu_cores, snapshot.cpu_usage_pct,
    snapshot.mem_total, snapshot.mem_free, snapshot.mem_used, snapshot.mem_usage_pct,
    snapshot.disk_total, snapshot.disk_free, snapshot.disk_used, snapshot.disk_usage_pct,
    snapshot.uptime_seconds, snapshot.load_avg_1m, snapshot.load_avg_5m, snapshot.load_avg_15m,
    snapshot.hostname, snapshot.platform, snapshot.os_release,
  ]);

  return snapshot;
}

// ─── Live snapshot (no DB write) ─────────────────────────────────────────────

async function getLiveSnapshot() {
  const [cpu_usage_pct, mem, disk, sys] = await Promise.all([
    getCpuUsage(),
    Promise.resolve(getMemoryMetrics()),
    Promise.resolve(getDiskMetrics()),
    Promise.resolve(getSystemInfo()),
  ]);
  return { cpu_usage_pct, ...mem, ...disk, ...sys, collected_at: new Date() };
}

module.exports = { collectAndStore, getLiveSnapshot };
