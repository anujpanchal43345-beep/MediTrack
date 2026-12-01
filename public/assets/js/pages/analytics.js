import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonCards,
  renderEmptyState,
  renderErrorState
} from '../components/stateViews.js';
import { escapeHtml } from '../utils/formatters.js';

initShell({
  activePage: 'analytics',
  title: 'Analytics & Insights',
  subtitle: 'Adherence trends, medicine comparisons & time-of-day patterns'
});

let currentRange = '30d';
let lastAnalytics = null;
const chartInstances = {};

const kpiEl = document.getElementById('analytics-kpis');
const errorEl = document.getElementById('analytics-error-area');
const gridEl = document.getElementById('analytics-charts-grid');

document.querySelectorAll('#analytics-range-tabs .segmented-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#analytics-range-tabs .segmented-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentRange = btn.dataset.range;
    loadAnalytics();
  });
});

function destroyChart(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

function getThemePalette() {
  const s = getComputedStyle(document.documentElement);
  return {
    accent: s.getPropertyValue('--accent').trim() || '#059669',
    warning: s.getPropertyValue('--warning').trim() || '#D97706',
    danger: s.getPropertyValue('--danger').trim() || '#DC2626',
    info: s.getPropertyValue('--info').trim() || '#0284C7',
    muted: s.getPropertyValue('--text-muted').trim() || '#64748B',
    text: s.getPropertyValue('--text-primary').trim() || '#0F172A',
    grid: s.getPropertyValue('--border-subtle').trim() || '#E2E8F0'
  };
}

function renderKpis(overview) {
  const bestSlot = overview.best_time_slot
    ? `${overview.best_time_slot.label} (${overview.best_time_slot.adherence_pct}%)`
    : 'Not enough data';

  kpiEl.innerHTML = `
    <div class="card kpi-card">
      <div class="kpi-top"><span>Overall Adherence</span></div>
      <div class="kpi-value tabular-nums">${overview.adherence_pct}%</div>
      <div class="kpi-meta">${overview.taken} of ${overview.total_doses} resolved doses</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Perfect Day Streak</span></div>
      <div class="kpi-value tabular-nums">${overview.streak_days}d</div>
      <div class="kpi-meta">Consecutive 100% completion days</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Skipped / Missed</span></div>
      <div class="kpi-value tabular-nums">${overview.skipped + overview.missed}</div>
      <div class="kpi-meta">${overview.skipped} skipped · ${overview.missed} missed</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Strongest Time Slot</span></div>
      <div class="kpi-value" style="font-size:21px;">${escapeHtml(bestSlot)}</div>
      <div class="kpi-meta">Highest on-time adherence window</div>
    </div>
  `;
}

function renderCharts(data) {
  if (!window.Chart) return;
  const p = getThemePalette();

  // 1. Trend Line Chart
  const trendWrap = document.getElementById('chart-wrap-trend');
  const hasTrend = (data.trend || []).some((d) => d.adherence_pct !== null);
  destroyChart('trend');
  if (!hasTrend) {
    renderEmptyState(trendWrap, {
      icon: 'chart',
      title: 'No trend data in this range',
      description: 'Log doses across days to visualize your adherence trajectory.'
    });
  } else {
    trendWrap.innerHTML = '<canvas id="chart-trend"></canvas>';
    chartInstances.trend = new Chart(document.getElementById('chart-trend'), {
      type: 'line',
      data: {
        labels: data.trend.map((d) => d.date.slice(5)),
        datasets: [
          {
            label: 'Adherence %',
            data: data.trend.map((d) => d.adherence_pct),
            borderColor: p.accent,
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            fill: true,
            tension: 0.32,
            spanGaps: true,
            pointRadius: 3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 0, max: 100, ticks: { color: p.muted, callback: (v) => `${v}%` }, grid: { color: p.grid } },
          x: { ticks: { color: p.muted, maxTicksLimit: 10 }, grid: { display: false } }
        }
      }
    });
  }

  // 2. Doughnut Breakdown Chart
  const breakdownWrap = document.getElementById('chart-wrap-breakdown');
  destroyChart('breakdown');
  if (data.overview.total_doses === 0) {
    renderEmptyState(breakdownWrap, {
      icon: 'chart',
      title: 'No dose records yet',
      description: 'Taken, skipped, and missed totals will appear here.'
    });
  } else {
    breakdownWrap.innerHTML = '<canvas id="chart-breakdown"></canvas>';
    chartInstances.breakdown = new Chart(document.getElementById('chart-breakdown'), {
      type: 'doughnut',
      data: {
        labels: ['Taken', 'Skipped', 'Missed'],
        datasets: [
          {
            data: [data.overview.taken, data.overview.skipped, data.overview.missed],
            backgroundColor: [p.accent, p.warning, p.danger],
            borderWidth: 0
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '66%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: p.text, padding: 16, usePointStyle: true }
          }
        }
      }
    });
  }

  // 3. By Medicine Horizontal Bar Chart
  const medWrap = document.getElementById('chart-wrap-medicine');
  destroyChart('medicine');
  if (!data.by_medicine || data.by_medicine.length === 0) {
    renderEmptyState(medWrap, {
      icon: 'chart',
      title: 'No medicine breakdown available',
      description: 'Adherence per medicine appears once doses are logged.'
    });
  } else {
    medWrap.innerHTML = '<canvas id="chart-medicine"></canvas>';
    chartInstances.medicine = new Chart(document.getElementById('chart-medicine'), {
      type: 'bar',
      data: {
        labels: data.by_medicine.map((m) => m.name),
        datasets: [
          {
            label: 'Adherence %',
            data: data.by_medicine.map((m) => m.adherence_pct),
            backgroundColor: data.by_medicine.map((m) => m.color_tag || p.accent),
            borderRadius: 6,
            barThickness: 18
          }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { min: 0, max: 100, ticks: { color: p.muted, callback: (v) => `${v}%` }, grid: { color: p.grid } },
          y: { ticks: { color: p.text }, grid: { display: false } }
        }
      }
    });
  }

  // 4. Time-of-Day Adherence Bar Chart
  const todWrap = document.getElementById('chart-wrap-tod');
  const hasTod = (data.by_time_of_day || []).some((b) => b.total > 0);
  destroyChart('tod');
  if (!hasTod) {
    renderEmptyState(todWrap, {
      icon: 'chart',
      title: 'No time-of-day pattern yet',
      description: 'Morning, afternoon, evening, and night adherence will populate here.'
    });
  } else {
    todWrap.innerHTML = '<canvas id="chart-tod"></canvas>';
    chartInstances.tod = new Chart(document.getElementById('chart-tod'), {
      type: 'bar',
      data: {
        labels: data.by_time_of_day.map((b) => b.label),
        datasets: [
          {
            label: 'Adherence %',
            data: data.by_time_of_day.map((b) => b.adherence_pct),
            backgroundColor: [p.accent, p.info, p.warning, '#6366F1'],
            borderRadius: 6,
            barThickness: 34
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { min: 0, max: 100, ticks: { color: p.muted, callback: (v) => `${v}%` }, grid: { color: p.grid } },
          x: { ticks: { color: p.text }, grid: { display: false } }
        }
      }
    });
  }
}

async function loadAnalytics() {
  errorEl.innerHTML = '';
  gridEl.style.display = 'grid';
  renderSkeletonCards(kpiEl, 4);

  try {
    const res = await api.get(`/analytics?range=${encodeURIComponent(currentRange)}`);
    lastAnalytics = res.data;
    renderKpis(lastAnalytics.overview);
    renderCharts(lastAnalytics);
  } catch (err) {
    gridEl.style.display = 'none';
    renderErrorState(errorEl, {
      title: 'Could not load analytics',
      message: err.message,
      onRetry: loadAnalytics
    });
  }
}

window.addEventListener('meditrack:theme-changed', () => {
  if (lastAnalytics) renderCharts(lastAnalytics);
});
window.addEventListener('meditrack:data-changed', loadAnalytics);
loadAnalytics();
