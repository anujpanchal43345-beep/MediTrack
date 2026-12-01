import { api } from '../api/client.js';
import { escapeHtml, formatQty } from '../utils/formatters.js';
import { showToast } from './toast.js';
import { openModal, closeModal, confirmDialog } from './modal.js';
import { setButtonLoading } from './stateViews.js';

export async function handleTakeDose({ scheduleId, scheduledDate, medicineName, btn, onDone }) {
  setButtonLoading(btn, true, 'Logging...');
  try {
    await api.post('/logs/take', {
      schedule_id: scheduleId,
      scheduled_date: scheduledDate
    });
    showToast({
      title: 'Dose taken',
      message: `${medicineName} logged and stock deducted.`
    });
    window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
    if (onDone) await onDone();
  } catch (err) {
    if (err.code === 'INSUFFICIENT_STOCK') {
      const d = err.details || {};
      const proceed = await confirmDialog({
        title: 'Insufficient stock',
        message: `${medicineName} has only ${formatQty(d.available)} ${d.stock_unit || 'units'} left (scheduled dose is ${formatQty(d.required)}). Log intake anyway and set stock to 0?`,
        confirmLabel: 'Log & Set Stock to 0',
        danger: true
      });
      if (proceed) {
        try {
          await api.post('/logs/take', {
            schedule_id: scheduleId,
            scheduled_date: scheduledDate,
            allow_partial_clamp: true
          });
          showToast({
            title: 'Dose taken (stock depleted)',
            message: `${medicineName} stock is now 0. Consider refilling soon.`,
            type: 'warning'
          });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          if (onDone) await onDone();
        } catch (innerErr) {
          showToast({ title: 'Action failed', message: innerErr.message, type: 'error' });
        }
      }
    } else {
      showToast({ title: 'Could not log dose', message: err.message, type: 'error' });
    }
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleSkipDose({ scheduleId, scheduledDate, medicineName, btn, onDone }) {
  setButtonLoading(btn, true, 'Skipping...');
  try {
    await api.post('/logs/skip', {
      schedule_id: scheduleId,
      scheduled_date: scheduledDate,
      notes: 'Skipped by user'
    });
    showToast({
      title: 'Dose skipped',
      message: `${medicineName} marked as skipped.`,
      type: 'warning'
    });
    window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
    if (onDone) await onDone();
  } catch (err) {
    showToast({ title: 'Could not skip dose', message: err.message, type: 'error' });
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleSnoozeDose({ scheduleId, scheduledDate, medicineName, snoozeMinutes = 10, btn, onDone }) {
  setButtonLoading(btn, true, 'Snoozing...');
  try {
    await api.post('/logs/snooze', {
      schedule_id: scheduleId,
      scheduled_date: scheduledDate,
      snooze_minutes: snoozeMinutes
    });
    showToast({
      title: 'Reminder snoozed',
      message: `${medicineName} snoozed for ${snoozeMinutes} minutes.`
    });
    window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
    if (onDone) await onDone();
  } catch (err) {
    showToast({ title: 'Could not snooze dose', message: err.message, type: 'error' });
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function openAdhocDoseModal(onDone) {
  let activeMeds = [];
  try {
    const res = await api.get('/medicines?status=active');
    activeMeds = res.data?.items || [];
  } catch (err) {
    showToast({ title: 'Failed to load medicines', message: err.message, type: 'error' });
    return;
  }

  if (activeMeds.length === 0) {
    showToast({
      title: 'No active medicines',
      message: 'Add an active medicine first before logging an ad-hoc intake.',
      type: 'warning'
    });
    return;
  }

  const optionsHtml = activeMeds
    .map(
      (m) =>
        `<option value="${m.id}" data-unit="${escapeHtml(m.stock_unit)}" data-stock="${m.stock_quantity}">${escapeHtml(m.name)} (${formatQty(m.dosage_amount)} ${escapeHtml(m.dosage_unit)} · ${formatQty(m.stock_quantity)} ${escapeHtml(m.stock_unit)} left)</option>`
    )
    .join('');

  openModal({
    title: 'Log Ad-Hoc (PRN) Dose',
    maxWidth: '480px',
    bodyHtml: `
      <form id="adhoc-form" class="form-grid">
        <div class="form-field full">
          <label class="form-label" for="adhoc-med">Medicine</label>
          <select class="form-control" id="adhoc-med" required>${optionsHtml}</select>
        </div>
        <div class="form-field">
          <label class="form-label" for="adhoc-qty">Quantity Taken (<span id="adhoc-unit-label">${escapeHtml(activeMeds[0].stock_unit)}</span>)</label>
          <input type="number" step="0.01" min="0.01" value="1" class="form-control" id="adhoc-qty" required />
        </div>
        <div class="form-field">
          <label class="form-label">Available Stock</label>
          <div class="form-control" style="display:flex;align-items:center;background:var(--bg-subtle);" id="adhoc-avail">
            ${formatQty(activeMeds[0].stock_quantity)} ${escapeHtml(activeMeds[0].stock_unit)}
          </div>
        </div>
        <div class="form-field full">
          <label class="form-label" for="adhoc-notes">Notes (optional)</label>
          <textarea class="form-control" id="adhoc-notes" placeholder="e.g., Taken for headache"></textarea>
        </div>
        <div class="form-field full" id="adhoc-error" style="display:none;color:var(--danger);font-size:12.5px;"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="adhoc-cancel">Cancel</button>
      <button type="submit" form="adhoc-form" class="btn btn-primary" id="adhoc-submit">Log Intake</button>
    `,
    onMount: (el) => {
      const medSelect = el.querySelector('#adhoc-med');
      const unitLabel = el.querySelector('#adhoc-unit-label');
      const availEl = el.querySelector('#adhoc-avail');
      const errorEl = el.querySelector('#adhoc-error');
      const submitBtn = el.querySelector('#adhoc-submit');

      medSelect.addEventListener('change', () => {
        const opt = medSelect.selectedOptions[0];
        const unit = opt.dataset.unit || 'units';
        unitLabel.textContent = unit;
        availEl.textContent = `${formatQty(opt.dataset.stock)} ${unit}`;
      });

      el.querySelector('#adhoc-cancel').addEventListener('click', closeModal);

      el.querySelector('#adhoc-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errorEl.style.display = 'none';
        const medicineId = Number(medSelect.value);
        const qty = Number(el.querySelector('#adhoc-qty').value);
        const notes = el.querySelector('#adhoc-notes').value.trim();

        setButtonLoading(submitBtn, true, 'Logging...');
        try {
          await api.post('/logs/adhoc', { medicine_id: medicineId, quantity: qty, notes });
          closeModal();
          showToast({ title: 'Ad-hoc dose logged', message: 'Intake recorded and stock updated.' });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          if (onDone) await onDone();
        } catch (err) {
          if (err.code === 'INSUFFICIENT_STOCK') {
            await api.post('/logs/adhoc', {
              medicine_id: medicineId,
              quantity: qty,
              notes,
              allow_partial_clamp: true
            });
            closeModal();
            showToast({
              title: 'Ad-hoc dose logged (stock depleted)',
              message: 'Stock clamped to 0. Please refill soon.',
              type: 'warning'
            });
            window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
            if (onDone) await onDone();
          } else {
            errorEl.textContent = err.message;
            errorEl.style.display = 'block';
          }
        } finally {
          setButtonLoading(submitBtn, false);
        }
      });
    }
  });
}
