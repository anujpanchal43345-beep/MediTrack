# MediTrack – Smart Medicine & Health Reminder System

MediTrack is a local-first, single-user full-stack web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, SQLite (`node:sqlite`), and Chart.js**.

## Key Features
- **Dashboard**: Real-time KPI summary cards, today's medication timeline with 1-click Take / Snooze / Skip, urgent stock & expiry alerts, "Missed While Away" reconciliation notices, and a 7-day adherence Chart.js visualization.
- **Medicine Management**: Full CRUD for prescriptions and supplements with dosage strength, form, instructions, color tags, schedule slot builder (`daily`, `specific_days`, `interval_days`), Pause/Resume, and **Archive (preserving full intake history & analytics)**.
- **Daily Schedule & Reminders**: Morning/Afternoon/Evening/Night chronological timeline, date switcher, Web `Notification API` desktop popups, Web Audio gentle chime, and transparent open-tab reminder disclosure.
- **Stock Tracking & Expiry Alerts**: Unit-accurate stock deduction (e.g. `tablets`, `capsules`, `ml`, `puffs`), low-stock thresholds, expiry countdowns (`Expired`, `Expiring Soon`, `Valid`), Restock & Adjust/Discard workflows, and full Stock Ledger history.
- **Intake History & CSV Export**: Multi-filter history table (date range, medicine including archived records, status), ad-hoc (PRN) intake logging, and formula-safe CSV export.
- **Analytics (Chart.js)**: 4 interactive charts across `7D`, `30D`, and `90D` windows — Adherence Trend, Status Breakdown, Adherence by Medicine, and Time-of-Day Adherence.
- **Settings & Backup**: Light/Dark theme, notification & grace-window preferences, downloadable JSON backup, and 1-click Demo Data reset.

## Installation & Running

1. **Prerequisites**: Node.js `v22.5+` (verified on `v26.13.1`, uses native `node:sqlite`).
2. **Install dependencies**:
   ```bash
   npm install
   # On Windows PowerShell if npm.ps1 is restricted:
   npm.cmd install
   ```
3. **Initialize & seed demo data** (also runs automatically on first start when `SEED_DEMO_DATA=true`):
   ```bash
   npm run seed
   # To force-reset demo data:
   node src/db/seed.js --reset
   ```
4. **Start the server**:
   ```bash
   npm start
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Running Automated Tests
```bash
npm test
# On Windows PowerShell if npm.ps1 is restricted:
npm.cmd test
```

## Browser Notification Note
Standard browser `Notification API` alerts and audio chimes fire only while MediTrack is open in an active browser tab. Whenever MediTrack is closed, the local server's missed-dose reconciler detects doses that passed their grace window and updates adherence records automatically on next check.
