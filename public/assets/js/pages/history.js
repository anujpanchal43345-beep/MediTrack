import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonRows,
  renderEmptyState,
  renderErrorState
} from '../components/stateViews.js';
import { openAdhocDoseModal } from '../components/doseActions.js';
import {
  escapeHtml,
  formatDisplayDate,
  formatTime12h,
  formatQtyWithUnit,
  statusBadge
} from '../utils/formatters.js';

initShell({
  activePage: 'history',
  title: 'Intake History',
  subtitle: 'Filterable audit log of taken, skipped, missed & archived records'
});

const fromInput = document.getElementById('hist-from');
const toInput = document.getElementById('hist-to');
const medSelect = document.getElementById('hist-med');
const statusSelect = document.getElementById('hist-status');
const summaryStrip = document.getElementById('hist-summary-strip');
const tableWrap = document.getElementById('hist-table-wrap');
const paginationEl = document.getElementById('hist-pagination');

let currentPage = 1;

const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('status')) {
  statusSelect.value = urlParams.get('status');
}

document.getElementById('hist-adhoc-btn').addEventListener('click', () => {
  openAdhocDoseModal(loadHistory);
});

document.getElementById('hist-export-btn').addEventListener('click', () => {
  const qs = buildQueryParams({ includePaging: false });
  window.location.href = `/api/v1/logs/export?${qs.toString()}`;
});

[fromInput, toInput, medSelect, statusSelect].forEach((el) => {
  el.addEventListener('change', () => {
    currentPage = 1;
    loadHistory();
  });
});

function buildQueryParams({ includePaging = true } = {}) {
  const qs = new URLSearchParams();
  if (fromInput.value) qs.set('from', fromInput.value);
  if (toInput.value) qs.set('to', toInput.value);
  if (medSelect.value !== 'all') qs.set('medicineId', medSelect.value);
  if (statusSelect.value !== 'all') qs.set('status', statusSelect.value);
  if (includePaging) {
    qs.set('page', String(currentPage));
    qs.set('limit', '15');
  }
  return qs;
}

async function populateMedicineOptions() {
  try {
    const res = await api.get('/medicines?status=all');
    const items = res.data?.items || [];
    medSelect.innerHTML =
      '<option value="all">All Medicines (incl. Archived)</option>' +
      items
        .map(
          (m) =>
            `<option value="${m.id}">${escapeHtml(m.name)}${m.status === 'archived' ? ' [Archived]' : ''}</option>`
        )
        .join('');
  } catch {
    // Non-blocking
  }
}

async function loadHistory() {
  renderSkeletonRows(tableWrap, 6);
  paginationEl.innerHTML = '';

  try {
    const qs = buildQueryParams({ includePaging: true });
    const res = await api.get(`/logs?${qs.toString()}`);
    const items = res.data?.items || [];
    const summary = res.data?.summary || { taken: 0, skipped: 0, missed: 0, pending: 0 };
    const meta = res.meta || { page: 1, totalPages: 1, total: 0 };

    const resolved = summary.taken + summary.skipped + summary.missed;
    const pct = resolved > 0 ? Math.round((summary.taken / resolved) * 100) : 0;

    summaryStrip.innerHTML = `
      <span class="badge badge-neutral">${meta.total} total record(s)</span>
      <span class="badge badge-success">${summary.taken} Taken</span>
      <span class="badge badge-neutral">${summary.skipped} Skipped</span>
      <span class="badge badge-danger">${summary.missed} Missed</span>
      <span class="badge badge-info">${pct}% Adherence (filtered)</span>
    `;

    if (items.length === 0) {
      renderEmptyState(tableWrap, {
        title: 'No intake history matches your filters',
        description: 'Adjust the date range, medicine, or status filter, or log a dose.',
        actionLabel: 'Clear Filters',
        onAction: () => {
          fromInput.value = '';
          toInput.value = '';
          medSelect.value = 'all';
          statusSelect.value = 'all';
          currentPage = 1;
          loadHistory();
        }
      });
      return;
    }

    tableWrap.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date & Time</th>
              <th>Medicine</th>
              <th>Dosage</th>
              <th>Status</th>
              <th>Stock Deducted</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((row) => {
                const isArchived = row.current_medicine_status === 'archived';
                return `
                  <tr>
                    <td class="tabular-nums">
                      <div style="font-weight:600;">${formatDisplayDate(row.scheduled_date)}</div>
                      <div style="font-size:12px;color:var(--text-muted);">${formatTime12h(row.scheduled_time)}${row.schedule_id === null ? ' · PRN' : ''}</div>
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:8px;font-weight:600;">
                        <span class="med-dot" style="background:${escapeHtml(row.color_tag || '#64748B')};"></span>
                        <span>${escapeHtml(row.medicine_name_snapshot)}</span>
                        ${isArchived ? '<span class="badge badge-neutral">Archived</span>' : ''}
                      </div>
                    </td>
                    <td>${escapeHtml(row.dosage_snapshot)}</td>
                    <td>${statusBadge(row.status)}</td>
                    <td class="tabular-nums">
                      ${row.quantity_deducted > 0 ? formatQtyWithUnit(row.quantity_deducted, row.stock_unit_snapshot) : '—'}
                    </td>
                    <td style="color:var(--text-muted);max-width:260px;">${escapeHtml(row.notes || '—')}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    paginationEl.innerHTML = `
      <span style="font-size:12.5px;color:var(--text-muted);">Page ${meta.page} of ${meta.totalPages}</span>
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-secondary btn-sm" id="hist-prev" ${meta.page <= 1 ? 'disabled' : ''}>Previous</button>
        <button type="button" class="btn btn-secondary btn-sm" id="hist-next" ${meta.page >= meta.totalPages ? 'disabled' : ''}>Next</button>
      </div>
    `;

    paginationEl.querySelector('#hist-prev').addEventListener('click', () => {
      if (currentPage > 1) {
        currentPage -= 1;
        loadHistory();
      }
    });
    paginationEl.querySelector('#hist-next').addEventListener('click', () => {
      if (currentPage < meta.totalPages) {
        currentPage += 1;
        loadHistory();
      }
    });
  } catch (err) {
    renderErrorState(tableWrap, {
      title: 'Could not load intake history',
      message: err.message,
      onRetry: loadHistory
    });
  }
}

window.addEventListener('meditrack:data-changed', loadHistory);
populateMedicineOptions().then(loadHistory);
