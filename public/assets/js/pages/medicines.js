import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonCards,
  renderEmptyState,
  renderErrorState,
  setButtonLoading
} from '../components/stateViews.js';
import { openMedicineModal } from '../components/medicineModal.js';
import { openModal, closeModal, confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import {
  escapeHtml,
  formatQty,
  formatTime12h,
  statusBadge,
  expiryBadge,
  getTodayLocalStr
} from '../utils/formatters.js';

initShell({
  activePage: 'medicines',
  title: 'Medicines',
  subtitle: 'Manage prescriptions, dosages, schedules & archive status'
});

const searchInput = document.getElementById('med-search');
const statusFilter = document.getElementById('med-filter-status');
const formFilter = document.getElementById('med-filter-form');
const container = document.getElementById('medicines-container');

document.getElementById('btn-add-medicine').addEventListener('click', () => {
  openMedicineModal({ onSaved: loadMedicines });
});

let searchDebounce = null;
searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(loadMedicines, 220);
});
statusFilter.addEventListener('change', loadMedicines);
formFilter.addEventListener('change', loadMedicines);

async function openScheduleManager(medId) {
  let detail;
  try {
    const res = await api.get(`/medicines/${medId}`);
    detail = res.data;
  } catch (err) {
    showToast({ title: 'Could not load schedules', message: err.message, type: 'error' });
    return;
  }

  const today = getTodayLocalStr();

  function renderSchedulesBody(el) {
    const listEl = el.querySelector('#sched-mgr-list');
    const schedules = detail.schedules || [];
    if (schedules.length === 0) {
      listEl.innerHTML =
        '<div style="padding:14px;text-align:center;color:var(--text-muted);border:1px dashed var(--border-subtle);border-radius:8px;">No reminder slots configured yet.</div>';
    } else {
      listEl.innerHTML = schedules
        .map(
          (s) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border-subtle);border-radius:8px;margin-bottom:8px;">
            <div>
              <div style="font-weight:600;font-size:13.5px;">${formatTime12h(s.scheduled_time)} · ${formatQty(s.dose_per_intake)} ${escapeHtml(detail.stock_unit)}</div>
              <div style="font-size:12px;color:var(--text-muted);">
                ${escapeHtml(s.frequency_type.replace('_', ' '))} · Starts ${escapeHtml(s.start_date)} ${s.is_active ? '' : '· Inactive'}
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm sched-del-btn" data-id="${s.id}" style="color:var(--danger);">Delete</button>
          </div>
        `
        )
        .join('');

      listEl.querySelectorAll('.sched-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          setButtonLoading(btn, true, '...');
          try {
            await api.delete(`/schedules/${btn.dataset.id}`);
            const refreshed = await api.get(`/medicines/${medId}`);
            detail = refreshed.data;
            renderSchedulesBody(el);
            window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
            showToast({ title: 'Schedule slot removed' });
          } catch (err) {
            showToast({ title: 'Delete failed', message: err.message, type: 'error' });
          }
        });
      });
    }
  }

  openModal({
    title: `Schedules — ${detail.name}`,
    maxWidth: '560px',
    bodyHtml: `
      <div id="sched-mgr-list" style="margin-bottom:16px;"></div>
      ${
        detail.status === 'archived'
          ? '<div class="banner banner-info"><div class="banner-content">Archived medicines cannot add new schedules. Reactivate first if needed.</div></div>'
          : `
        <form id="add-sched-form" class="form-grid" style="padding-top:12px;border-top:1px solid var(--border-subtle);">
          <div class="form-field">
            <label class="form-label" for="new-sched-time">Time *</label>
            <input type="time" id="new-sched-time" class="form-control" value="08:00" required />
          </div>
          <div class="form-field">
            <label class="form-label" for="new-sched-qty">Dose (${escapeHtml(detail.stock_unit)}) *</label>
            <input type="number" step="0.01" min="0.01" id="new-sched-qty" class="form-control" value="1" required />
          </div>
          <div class="form-field">
            <label class="form-label" for="new-sched-freq">Frequency</label>
            <select id="new-sched-freq" class="form-control">
              <option value="daily">Daily</option>
              <option value="specific_days">Specific Days (Mon/Wed/Fri)</option>
              <option value="interval_days">Every 2 Days</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label" for="new-sched-start">Start Date</label>
            <input type="date" id="new-sched-start" class="form-control" value="${today}" required />
          </div>
          <div class="form-field full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm" id="add-sched-submit">+ Add Schedule Slot</button>
          </div>
        </form>
      `
      }
    `,
    footerHtml: `<button type="button" class="btn btn-secondary" id="sched-mgr-close">Done</button>`,
    onMount: (el) => {
      renderSchedulesBody(el);
      el.querySelector('#sched-mgr-close').addEventListener('click', () => {
        closeModal();
        loadMedicines();
      });

      const addForm = el.querySelector('#add-sched-form');
      if (addForm) {
        addForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const submitBtn = el.querySelector('#add-sched-submit');
          const freq = el.querySelector('#new-sched-freq').value;
          const payload = {
            medicine_id: medId,
            scheduled_time: el.querySelector('#new-sched-time').value,
            dose_per_intake: Number(el.querySelector('#new-sched-qty').value),
            frequency_type: freq,
            days_of_week: freq === 'specific_days' ? [1, 3, 5] : undefined,
            interval_days: freq === 'interval_days' ? 2 : undefined,
            start_date: el.querySelector('#new-sched-start').value
          };
          setButtonLoading(submitBtn, true, 'Adding...');
          try {
            await api.post('/schedules', payload);
            const refreshed = await api.get(`/medicines/${medId}`);
            detail = refreshed.data;
            renderSchedulesBody(el);
            window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
            showToast({ title: 'Schedule added' });
          } catch (err) {
            showToast({ title: 'Could not add schedule', message: err.message, type: 'error' });
          } finally {
            setButtonLoading(submitBtn, false);
          }
        });
      }
    }
  });
}

async function loadMedicines() {
  container.className = 'med-cards-grid';
  renderSkeletonCards(container, 6);

  const params = new URLSearchParams({
    status: statusFilter.value,
    form: formFilter.value,
    search: searchInput.value.trim()
  });

  try {
    const res = await api.get(`/medicines?${params.toString()}`);
    const items = res.data?.items || [];

    if (items.length === 0) {
      container.className = 'card';
      renderEmptyState(container, {
        title: 'No medicines match your filters',
        description:
          statusFilter.value === 'active'
            ? 'Add a medicine to track dosages, schedules, stock, and expiry.'
            : 'Try switching status filters or clearing your search query.',
        actionLabel: '+ Add Medicine',
        onAction: () => openMedicineModal({ onSaved: loadMedicines })
      });
      return;
    }

    container.className = 'med-cards-grid';
    container.innerHTML = items
      .map((med) => {
        const pct = med.low_stock_threshold > 0
          ? Math.min(100, Math.round((med.stock_quantity / (med.low_stock_threshold * 2)) * 100))
          : 100;
        const barCls = med.is_out_of_stock ? 'danger' : med.is_low_stock ? 'warning' : '';

        return `
          <article class="card med-card">
            <div class="med-card-header">
              <div style="min-width:0;">
                <div class="med-card-title">
                  <span class="med-dot" style="background:${escapeHtml(med.color_tag)};"></span>
                  <span>${escapeHtml(med.name)}</span>
                </div>
                <div class="med-card-meta">
                  ${formatQty(med.dosage_amount)} ${escapeHtml(med.dosage_unit)} · ${escapeHtml(med.form)}${med.category ? ` · ${escapeHtml(med.category)}` : ''}
                </div>
              </div>
              ${statusBadge(med.status)}
            </div>

            ${med.instructions ? `<div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(med.instructions)}</div>` : ''}

            <div class="med-card-stats">
              <div>
                <div style="color:var(--text-muted);font-size:11px;">Stock</div>
                <div class="tabular-nums" style="font-weight:600;">${formatQty(med.stock_quantity)} ${escapeHtml(med.stock_unit)}</div>
                <div class="progress-track" style="margin-top:5px;">
                  <div class="progress-fill ${barCls}" style="width:${pct}%;"></div>
                </div>
              </div>
              <div>
                <div style="color:var(--text-muted);font-size:11px;">Schedules</div>
                <div class="tabular-nums" style="font-weight:600;">${med.active_schedule_count || 0} active</div>
                <div style="margin-top:4px;">${expiryBadge(med)}</div>
              </div>
            </div>

            <div class="med-card-footer">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm btn-med-edit" data-id="${med.id}">Edit</button>
                <button type="button" class="btn btn-secondary btn-sm btn-med-sched" data-id="${med.id}">Schedules</button>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${
                  med.status === 'active'
                    ? `<button type="button" class="btn btn-ghost btn-sm btn-med-status" data-id="${med.id}" data-status="paused">Pause</button>`
                    : `<button type="button" class="btn btn-ghost btn-sm btn-med-status" data-id="${med.id}" data-status="active">Activate</button>`
                }
                ${
                  med.status !== 'archived'
                    ? `<button type="button" class="btn btn-ghost btn-sm btn-med-archive" data-id="${med.id}" data-name="${escapeHtml(med.name)}">Archive</button>`
                    : `<button type="button" class="btn btn-ghost btn-sm btn-med-delete" data-id="${med.id}" data-name="${escapeHtml(med.name)}" style="color:var(--danger);">Delete</button>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    const medById = new Map(items.map((m) => [m.id, m]));

    container.querySelectorAll('.btn-med-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        openMedicineModal({ medicine: medById.get(Number(btn.dataset.id)), onSaved: loadMedicines });
      });
    });

    container.querySelectorAll('.btn-med-sched').forEach((btn) => {
      btn.addEventListener('click', () => openScheduleManager(Number(btn.dataset.id)));
    });

    container.querySelectorAll('.btn-med-status').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.patch(`/medicines/${btn.dataset.id}/status`, { status: btn.dataset.status });
          showToast({ title: 'Medicine status updated' });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          loadMedicines();
        } catch (err) {
          showToast({ title: 'Update failed', message: err.message, type: 'error' });
        }
      });
    });

    container.querySelectorAll('.btn-med-archive').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: `Archive ${btn.dataset.name}?`,
          message:
            'Archiving stops future reminders while preserving all intake history, stock logs, and analytics records.',
          confirmLabel: 'Archive Medicine'
        });
        if (!ok) return;
        try {
          await api.patch(`/medicines/${btn.dataset.id}/status`, { status: 'archived' });
          showToast({
            title: 'Medicine archived',
            message: `${btn.dataset.name} moved to Archived with history preserved.`
          });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          loadMedicines();
        } catch (err) {
          showToast({ title: 'Archive failed', message: err.message, type: 'error' });
        }
      });
    });

    container.querySelectorAll('.btn-med-delete').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: `Delete ${btn.dataset.name}?`,
          message:
            'Medicines with intake history cannot be permanently deleted and should remain archived. Proceed only if this medicine has no history.',
          confirmLabel: 'Delete Permanently',
          danger: true
        });
        if (!ok) return;
        try {
          await api.delete(`/medicines/${btn.dataset.id}`);
          showToast({ title: 'Medicine deleted' });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          loadMedicines();
        } catch (err) {
          showToast({ title: 'Cannot delete', message: err.message, type: 'warning' });
        }
      });
    });
  } catch (err) {
    container.className = 'card';
    renderErrorState(container, {
      title: 'Failed to load medicines',
      message: err.message,
      onRetry: loadMedicines
    });
  }
}

window.addEventListener('meditrack:data-changed', loadMedicines);
loadMedicines();
