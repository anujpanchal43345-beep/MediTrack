import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonCards,
  renderSkeletonRows,
  renderEmptyState,
  renderErrorState
} from '../components/stateViews.js';
import { openMedicineModal } from '../components/medicineModal.js';
import {
  handleTakeDose,
  handleSkipDose,
  handleSnoozeDose,
  openAdhocDoseModal
} from '../components/doseActions.js';
import {
  escapeHtml,
  formatDisplayDate,
  formatTime12h,
  formatQty,
  formatQtyWithUnit,
  statusBadge,
  expiryBadge
} from '../utils/formatters.js';

let dashChart = null;
let lastSummaryData = null;

initShell({
  activePage: 'dashboard',
  title: 'Dashboard',
  subtitle: 'Daily overview, adherence & urgent alerts',
  actionsHtml: `
    <button type="button" class="btn btn-secondary btn-sm hide-sm" id="dash-adhoc-btn">+ Log PRN Dose</button>
    <button type="button" class="btn btn-primary btn-sm" id="dash-add-med-btn">+ Add Medicine</button>
  `
});

document.getElementById('dash-add-med-btn').addEventListener('click', () => {
  openMedicineModal({ onSaved: loadDashboard });
});
document.getElementById('dash-adhoc-btn').addEventListener('click', () => {
  openAdhocDoseModal(loadDashboard);
});

function renderKpis(kpis) {
  const container = document.getElementById('dashboard-kpis');
  container.innerHTML = `
    <div class="card kpi-card">
      <div class="kpi-top">
        <span>7-Day Adherence</span>
        <span class="kpi-icon">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>
        </span>
      </div>
      <div class="kpi-value tabular-nums">${kpis.adherence_7d_pct}%</div>
      <div class="kpi-meta">${kpis.streak_days > 0 ? `${kpis.streak_days}-day perfect streak` : 'Based on resolved doses'}</div>
    </div>

    <div class="card kpi-card">
      <div class="kpi-top">
        <span>Due Today</span>
        <span class="kpi-icon info">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
        </span>
      </div>
      <div class="kpi-value tabular-nums">${kpis.due_today_pending}</div>
      <div class="kpi-meta">${kpis.taken_today} of ${kpis.total_today} scheduled taken</div>
    </div>

    <div class="card kpi-card">
      <div class="kpi-top">
        <span>Low Stock</span>
        <span class="kpi-icon ${kpis.low_stock_count > 0 ? 'warning' : ''}">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/></svg>
        </span>
      </div>
      <div class="kpi-value tabular-nums">${kpis.low_stock_count}</div>
      <div class="kpi-meta">${kpis.active_medicines} active medicine(s) tracked</div>
    </div>

    <div class="card kpi-card">
      <div class="kpi-top">
        <span>Expiry Warnings</span>
        <span class="kpi-icon ${kpis.expiry_alert_count > 0 ? 'danger' : ''}">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4m0 4h.01"/></svg>
        </span>
      </div>
      <div class="kpi-value tabular-nums">${kpis.expiry_alert_count}</div>
      <div class="kpi-meta">${kpis.expiry_alert_count > 0 ? 'Review expired / soon items' : 'All tracked batches valid'}</div>
    </div>
  `;
}

function renderTimeline(data) {
  const container = document.getElementById('dashboard-timeline');
  const subtitle = document.getElementById('today-date-subtitle');
  subtitle.textContent = `${formatDisplayDate(data.date)} · ${data.kpis.taken_today}/${data.kpis.total_today} completed`;

  const slots = data.today_schedule || [];
  if (slots.length === 0) {
    renderEmptyState(container, {
      icon: 'calendar',
      title: 'No doses scheduled today',
      description: 'Add a medicine with reminder slots or log an ad-hoc intake.',
      actionLabel: '+ Add Medicine',
      onAction: () => openMedicineModal({ onSaved: loadDashboard })
    });
    return;
  }

  container.innerHTML = `<div class="dose-list">${slots
    .map((slot) => {
      const canAct = !slot.is_adhoc && (slot.status === 'pending' || slot.status === 'snoozed');
      const doseUnitText = formatQtyWithUnit(slot.dose_per_intake, slot.stock_unit);
      const strengthText = slot.dosage_amount
        ? `${formatQty(slot.dosage_amount)} ${escapeHtml(slot.dosage_unit)}`
        : escapeHtml(slot.dosage_snapshot || '');

      return `
        <div class="dose-row">
          <div class="dose-main">
            <span class="dose-time-pill tabular-nums">${formatTime12h(slot.scheduled_time)}</span>
            <div class="dose-info">
              <div class="dose-title">
                <span class="med-dot" style="background:${escapeHtml(slot.color_tag || '#10B981')};"></span>
                <span>${escapeHtml(slot.medicine_name)}</span>
                ${statusBadge(slot.display_status)}
              </div>
              <div class="dose-sub">
                ${doseUnitText} · ${strengthText}${slot.instructions ? ` · ${escapeHtml(slot.instructions)}` : ''}
              </div>
            </div>
          </div>
          <div class="dose-actions">
            ${
              canAct
                ? `
              <button type="button" class="btn btn-primary btn-sm act-take" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}">Take</button>
              <button type="button" class="btn btn-secondary btn-sm act-snooze" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}" data-snooze="${slot.snooze_minutes || 10}">Snooze</button>
              <button type="button" class="btn btn-ghost btn-sm act-skip" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}">Skip</button>
            `
                : `<span style="font-size:12px;color:var(--text-muted);">${slot.taken_at ? 'Logged' : ''}</span>`
            }
          </div>
        </div>
      `;
    })
    .join('')}</div>`;

  container.querySelectorAll('.act-take').forEach((btn) => {
    btn.addEventListener('click', () =>
      handleTakeDose({
        scheduleId: Number(btn.dataset.sched),
        scheduledDate: data.date,
        medicineName: btn.dataset.name,
        btn,
        onDone: loadDashboard
      })
    );
  });

  container.querySelectorAll('.act-snooze').forEach((btn) => {
    btn.addEventListener('click', () =>
      handleSnoozeDose({
        scheduleId: Number(btn.dataset.sched),
        scheduledDate: data.date,
        medicineName: btn.dataset.name,
        snoozeMinutes: Number(btn.dataset.snooze),
        btn,
        onDone: loadDashboard
      })
    );
  });

  container.querySelectorAll('.act-skip').forEach((btn) => {
    btn.addEventListener('click', () =>
      handleSkipDose({
        scheduleId: Number(btn.dataset.sched),
        scheduledDate: data.date,
        medicineName: btn.dataset.name,
        btn,
        onDone: loadDashboard
      })
    );
  });
}

function renderAlertsPanel(alerts) {
  const container = document.getElementById('dashboard-alerts');
  const combined = [];

  for (const med of alerts.expired || []) {
    combined.push({
      title: med.name,
      sub: `Expired batch${med.batch_number ? ` (${med.batch_number})` : ''}`,
      badge: expiryBadge(med)
    });
  }
  for (const med of alerts.expiring_soon || []) {
    combined.push({
      title: med.name,
      sub: `Expires ${formatDisplayDate(med.expiry_date)}`,
      badge: expiryBadge(med)
    });
  }
  for (const med of alerts.low_stock || []) {
    combined.push({
      title: med.name,
      sub: `Remaining: ${formatQty(med.stock_quantity)} ${med.stock_unit}`,
      badge: `<span class="badge ${med.is_out_of_stock ? 'badge-danger' : 'badge-warning'}">${med.is_out_of_stock ? 'Out of Stock' : 'Low Stock'}</span>`
    });
  }

  if (combined.length === 0) {
    renderEmptyState(container, {
      icon: 'check',
      title: 'All inventory healthy',
      description: 'No low-stock or expiry warnings right now.'
    });
    return;
  }

  container.innerHTML = combined
    .slice(0, 6)
    .map(
      (item) => `
      <div class="alert-item">
        <div style="min-width:0;">
          <div style="font-weight:600;font-size:13.5px;">${escapeHtml(item.title)}</div>
          <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(item.sub)}</div>
        </div>
        ${item.badge}
      </div>
    `
    )
    .join('');
}

function renderMiniChart(trend) {
  const wrap = document.getElementById('dash-chart-wrap');
  if (!window.Chart) return;
  const hasAny = trend.some((d) => d.adherence_pct !== null);

  if (!hasAny) {
    renderEmptyState(wrap, {
      icon: 'chart',
      title: 'No adherence history yet',
      description: 'Log doses over a few days to see your 7-day trend.'
    });
    return;
  }

  if (!document.getElementById('dash-adherence-chart')) {
    wrap.innerHTML = '<canvas id="dash-adherence-chart"></canvas>';
  }
  const ctx = document.getElementById('dash-adherence-chart');
  if (dashChart) dashChart.destroy();

  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue('--accent').trim() || '#059669';
  const muted = styles.getPropertyValue('--text-muted').trim() || '#64748B';
  const gridColor = styles.getPropertyValue('--border-subtle').trim() || '#E2E8F0';

  dashChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.map((d) => d.date.slice(5)),
      datasets: [
        {
          label: 'Adherence %',
          data: trend.map((d) => d.adherence_pct),
          borderColor: accent,
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
          fill: true,
          tension: 0.35,
          spanGaps: true,
          pointRadius: 3.5,
          pointHoverRadius: 5
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: {
          min: 0,
          max: 100,
          ticks: { color: muted, callback: (v) => `${v}%` },
          grid: { color: gridColor }
        },
        x: {
          ticks: { color: muted },
          grid: { display: false }
        }
      }
    }
  });
}

async function loadDashboard() {
  const kpiEl = document.getElementById('dashboard-kpis');
  const timelineEl = document.getElementById('dashboard-timeline');
  const alertsEl = document.getElementById('dashboard-alerts');
  const bannerEl = document.getElementById('dashboard-banner-area');

  if (!lastSummaryData) {
    renderSkeletonCards(kpiEl, 4);
    renderSkeletonRows(timelineEl, 5);
  }

  try {
    const res = await api.get('/dashboard/summary');
    const data = res.data;
    lastSummaryData = data;

    if (data.reconciled_missed_count > 0) {
      bannerEl.innerHTML = `
        <div class="banner banner-warning">
          <div class="banner-content">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>
            <div>
              <strong>Missed While Away:</strong> ${data.reconciled_missed_count} scheduled dose(s) passed the grace window while the browser was closed and were marked as missed.
            </div>
          </div>
          <a href="/history.html?status=missed" class="btn btn-secondary btn-sm">Review</a>
        </div>
      `;
    } else {
      bannerEl.innerHTML = '';
    }

    renderKpis(data.kpis);
    renderTimeline(data);
    renderAlertsPanel(data.alerts);
    renderMiniChart(data.adherence_7d_trend || []);
  } catch (err) {
    renderErrorState(timelineEl, {
      title: 'Could not load dashboard',
      message: err.message,
      onRetry: loadDashboard
    });
    alertsEl.innerHTML = '';
  }
}

window.addEventListener('meditrack:data-changed', loadDashboard);
window.addEventListener('meditrack:theme-changed', () => {
  if (lastSummaryData) renderMiniChart(lastSummaryData.adherence_7d_trend || []);
});

loadDashboard();
