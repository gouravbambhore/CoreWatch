# Linux System Monitoring Platform

A production-grade system monitoring service built with **Node.js**, **Linux OS interfaces**, and **PostgreSQL**.

Collects CPU, memory, disk, and uptime metrics from the OS on a scheduled interval, exposes them via REST APIs, and stores historical data in PostgreSQL for infrastructure observability.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js |
| Framework | Express.js |
| Database | PostgreSQL |
| OS APIs | `os` module + `/proc/stat` + `df` |
| Frontend | Vanilla JS dashboard |

---

## Project Structure

```
linux-monitor/
├── server.js                  # Entry point
├── schema.sql                 # PostgreSQL schema
├── package.json
├── .env.example
├── public/
│   └── dashboard.html         # Web dashboard
└── src/
    ├── collector.js            # OS metric collection
    ├── db.js                   # PostgreSQL pool
    ├── scheduler.js            # Auto-collection timer
    └── routes/
        ├── metrics.js          # Real-time API routes
        └── history.js          # Historical data routes
```

---

## Setup Steps

### 1. Prerequisites

```bash
# Node.js 18+
node --version

# PostgreSQL
psql --version
```

### 2. Clone / Copy the project

```bash
cd linux-monitor
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment

```bash
cp .env.example .env
# Edit .env with your PostgreSQL credentials
nano .env
```

**.env contents:**
```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=linux_monitor
DB_USER=postgres
DB_PASSWORD=your_password
COLLECT_INTERVAL_MS=10000
```

### 5. Create the PostgreSQL database

```bash
# Connect as postgres superuser
psql -U postgres

# Inside psql:
CREATE DATABASE linux_monitor;
\q
```

### 6. Run the schema

```bash
psql -U postgres -d linux_monitor -f schema.sql
```

This creates:
- `metrics` table
- `latest_metrics` view
- `hourly_averages` view

### 7. Start the server

```bash
# Production
npm start

# Development (auto-restart)
npm run dev
```

You'll see:
```
🖥  Linux Monitor running at http://localhost:3000
   Dashboard   → http://localhost:3000/
   Live API    → http://localhost:3000/api/metrics/live
   History API → http://localhost:3000/api/history
```

---

## REST API Reference

### Real-time Metrics

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/metrics/live` | Live OS snapshot (not stored in DB) |
| GET | `/api/metrics/latest` | Last stored snapshot from PostgreSQL |
| GET | `/api/metrics/summary` | Aggregated stats, averages, max values |
| GET | `/api/health` | Server health check |

### Historical Data

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/history?limit=50&offset=0` | Paginated historical records |
| GET | `/api/history/hourly?limit=24` | Hourly averaged metrics |
| GET | `/api/history/range?from=ISO&to=ISO` | Time-range query |
| DELETE | `/api/history/old?days=30` | Purge old records |

### Example Responses

**GET /api/metrics/live**
```json
{
  "status": "ok",
  "data": {
    "cpu_usage_pct": 12.45,
    "cpu_model": "Intel Core i7-10700",
    "cpu_cores": 8,
    "mem_total": 16777216000,
    "mem_used": 8234567890,
    "mem_free": 8542648110,
    "mem_usage_pct": 49.08,
    "disk_total": 500107862016,
    "disk_used": 234567890432,
    "disk_free": 265539971584,
    "disk_usage_pct": 46.90,
    "uptime_seconds": 345600,
    "load_avg_1m": 0.72,
    "load_avg_5m": 0.61,
    "load_avg_15m": 0.58,
    "hostname": "my-server",
    "platform": "linux",
    "os_release": "Ubuntu 22.04.3 LTS",
    "collected_at": "2024-01-15T10:30:00.000Z"
  }
}
```

---

## How Metrics Are Collected

| Metric | Source |
|--------|--------|
| CPU usage % | `/proc/stat` — sampled twice 500ms apart |
| Memory (total/free/used) | Node.js `os.totalmem()`, `os.freemem()` |
| Disk (total/used/free) | `df -B1 /` subprocess |
| Uptime | Node.js `os.uptime()` |
| Load average (1m/5m/15m) | Node.js `os.loadavg()` |
| CPU model, cores | Node.js `os.cpus()` |
| Hostname, platform | Node.js `os.hostname()`, `os.platform()` |
| OS release | `/etc/os-release` |

---

## Dashboard

Open **http://localhost:3000** for the live dashboard with:
- Real-time gauges for CPU, Memory, Disk, Uptime
- Load average indicators
- System info panel
- CPU sparkline chart (last 20 readings)
- API endpoint reference

---

## Resume Talking Points

- **OS Interfaces**: Used Node.js `os` module and Linux `/proc/stat` filesystem to collect real-time CPU, memory, disk, and uptime metrics
- **REST APIs**: Built 8 REST endpoints with Express.js for real-time stats, paginated history, time-range queries, and data purging
- **PostgreSQL**: Designed normalized schema with indexes and views for efficient time-series queries and aggregations
- **Scheduled Collection**: Implemented a configurable scheduler that collects and persists metrics every N seconds
- **Infrastructure Observability**: Supports hourly aggregation, summary statistics, and time-range analysis for trend monitoring
