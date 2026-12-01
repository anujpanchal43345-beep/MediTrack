import { api } from '../api/client.js';
import { escapeHtml, getTodayLocalStr } from '../utils/formatters.js';
import { openModal, closeModal } from './modal.js';
import { showToast } from './toast.js';
import { setButtonLoading } from './stateViews.js';

const FORMS = ['tablet', 'capsule', 'syrup', 'drops', 'inhaler', 'injection', 'ointment', 'other'];
const DOSAGE_UNITS = ['mg', 'mcg', 'g', 'ml', 'IU', '%', 'drops', 'units'];
const STOCK_UNITS = ['tablets', 'capsules', 'ml', 'drops', 'puffs', 'vials', 'sachets', 'units'];
const COLORS = ['#10B981', '#0EA5E9', '#6366F1', '#F59E0B', '#EC4899', '#8B5CF6'];
const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const DEFAULT_STOCK_UNIT_BY_FORM = {
  tablet: 'tablets',
  capsule: 'capsules',
  syrup: 'ml',
  drops: 'drops',
  inhaler: 'puffs',
  injection: 'vials',
  ointment: 'units',
  other: 'units'
};

export function openMedicineModal({ medicine = null, onSaved = null } = {}) {
  const isEdit = Boolean(medicine);
  const today = getTodayLocalStr();

  const initialSlots = isEdit
    ? []
    : [
        {
          scheduled_time: '08:00',
          dose_per_intake: 1,
          frequency_type: 'daily',
          days_of_week: [1, 3, 5],
          interval_days: 2,
          start_date: today
        }
      ];

  openModal({
    title: isEdit ? `Edit ${medicine.name}` : 'Add New Medicine',
    maxWidth: '680px',
    bodyHtml: `
      <form id="med-modal-form" class="form-grid" novalidate>
        <div class="form-field">
          <label class="form-label" for="med-name">Medicine Name *</label>
          <input class="form-control" id="med-name" required maxlength="120" value="${escapeHtml(medicine?.name || '')}" placeholder="e.g., Metformin" />
        </div>
        <div class="form-field">
          <label class="form-label" for="med-generic">Generic Name</label>
          <input class="form-control" id="med-generic" maxlength="120" value="${escapeHtml(medicine?.generic_name || '')}" placeholder="e.g., Metformin Hydrochloride" />
        </div>

        <div class="form-field">
          <label class="form-label" for="med-dosage-amt">Strength / Dosage *</label>
          <div class="input-group">
            <input type="number" step="0.01" min="0.01" class="form-control" id="med-dosage-amt" required value="${medicine?.dosage_amount ?? 500}" />
            <select class="form-control" id="med-dosage-unit" style="max-width:110px;">
              ${DOSAGE_UNITS.map((u) => `<option value="${u}" ${(medicine?.dosage_unit || 'mg') === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="med-form">Form *</label>
          <select class="form-control" id="med-form">
            ${FORMS.map((f) => `<option value="${f}" ${(medicine?.form || 'tablet') === f ? 'selected' : ''}>${f.charAt(0).toUpperCase() + f.slice(1)}</option>`).join('')}
          </select>
        </div>

        <div class="form-field">
          <label class="form-label" for="med-category">Category</label>
          <input class="form-control" id="med-category" maxlength="60" value="${escapeHtml(medicine?.category || '')}" placeholder="e.g., Cardiology, Supplements" />
        </div>

        <div class="form-field">
          <label class="form-label">Color Tag</label>
          <div style="display:flex;gap:8px;align-items:center;height:38px;">
            ${COLORS.map(
              (c) => `
              <button type="button" class="color-swatch" data-color="${c}" aria-label="Select color ${c}"
                style="width:26px;height:26px;border-radius:50%;border:2px solid ${(medicine?.color_tag || '#10B981') === c ? 'var(--text-primary)' : 'transparent'};background:${c};cursor:pointer;"></button>
            `
            ).join('')}
            <input type="hidden" id="med-color" value="${escapeHtml(medicine?.color_tag || '#10B981')}" />
          </div>
        </div>

        <div class="form-field">
          <label class="form-label" for="med-stock-qty">Current Stock & Unit *</label>
          <div class="input-group">
            <input type="number" step="0.01" min="0" class="form-control" id="med-stock-qty" required value="${medicine?.stock_quantity ?? 30}" />
            <select class="form-control" id="med-stock-unit" style="max-width:125px;">
              ${STOCK_UNITS.map((u) => `<option value="${u}" ${(medicine?.stock_unit || 'tablets') === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
          <span class="form-hint">Stock deducts in this unit when doses are taken.</span>
        </div>

        <div class="form-field">
          <label class="form-label" for="med-threshold">Low Stock Alert Threshold</label>
          <input type="number" step="0.01" min="0" class="form-control" id="med-threshold" value="${medicine?.low_stock_threshold ?? 5}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="med-expiry">Expiry Date</label>
          <input type="date" class="form-control" id="med-expiry" value="${escapeHtml(medicine?.expiry_date || '')}" />
        </div>

        <div class="form-field">
          <label class="form-label" for="med-batch">Batch Number</label>
          <input class="form-control" id="med-batch" maxlength="60" value="${escapeHtml(medicine?.batch_number || '')}" placeholder="e.g., LOT-2026A" />
        </div>

        <div class="form-field full">
          <label class="form-label" for="med-instructions">Intake Instructions</label>
          <textarea class="form-control" id="med-instructions" maxlength="300" placeholder="e.g., Take after breakfast with a full glass of water">${escapeHtml(medicine?.instructions || '')}</textarea>
        </div>

        ${
          !isEdit
            ? `
          <div class="form-field full" style="margin-top:4px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <label class="form-label" style="margin:0;">Reminder Schedule Slots</label>
              <button type="button" class="btn btn-secondary btn-sm" id="add-slot-btn">+ Add Time Slot</button>
            </div>
            <div class="schedule-slot-list" id="modal-slots-container"></div>
            <span class="form-hint">Leave empty for PRN (as-needed) medicines, or add daily/specific-day/interval reminders.</span>
          </div>
        `
            : ''
        }

        <div class="form-field full" id="med-form-error" style="display:none;color:var(--danger);font-size:12.5px;"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="med-cancel-btn">Cancel</button>
      <button type="submit" form="med-modal-form" class="btn btn-primary" id="med-save-btn">${isEdit ? 'Save Changes' : 'Create Medicine'}</button>
    `,
    onMount: (el) => {
      const formSelect = el.querySelector('#med-form');
      const stockUnitSelect = el.querySelector('#med-stock-unit');
      const colorInput = el.querySelector('#med-color');
      const errorEl = el.querySelector('#med-form-error');
      const saveBtn = el.querySelector('#med-save-btn');

      el.querySelectorAll('.color-swatch').forEach((btn) => {
        btn.addEventListener('click', () => {
          colorInput.value = btn.dataset.color;
          el.querySelectorAll('.color-swatch').forEach((b) => {
            b.style.borderColor = b === btn ? 'var(--text-primary)' : 'transparent';
          });
        });
      });

      if (!isEdit) {
        formSelect.addEventListener('change', () => {
          const suggested = DEFAULT_STOCK_UNIT_BY_FORM[formSelect.value];
          if (suggested) {
            stockUnitSelect.value = suggested;
            renderSlots();
          }
        });
      }

      const slots = [...initialSlots];
      const slotsContainer = el.querySelector('#modal-slots-container');

      function renderSlots() {
        if (!slotsContainer) return;
        const unit = stockUnitSelect.value;
        if (slots.length === 0) {
          slotsContainer.innerHTML =
            '<div style="font-size:12.5px;color:var(--text-muted);padding:10px;border:1px dashed var(--border-subtle);border-radius:6px;text-align:center;">No scheduled slots (PRN / As-needed medicine).</div>';
          return;
        }
        slotsContainer.innerHTML = slots
          .map(
            (slot, idx) => `
          <div class="schedule-slot-item" data-slot-idx="${idx}">
            <div class="form-field">
              <label class="form-label">Time</label>
              <input type="time" class="form-control slot-time" value="${slot.scheduled_time}" required />
            </div>
            <div class="form-field">
              <label class="form-label">Qty (${escapeHtml(unit)})</label>
              <input type="number" step="0.01" min="0.01" class="form-control slot-qty" value="${slot.dose_per_intake}" required />
            </div>
            <div class="form-field">
              <label class="form-label">Frequency</label>
              <select class="form-control slot-freq">
                <option value="daily" ${slot.frequency_type === 'daily' ? 'selected' : ''}>Every day</option>
                <option value="specific_days" ${slot.frequency_type === 'specific_days' ? 'selected' : ''}>Specific days</option>
                <option value="interval_days" ${slot.frequency_type === 'interval_days' ? 'selected' : ''}>Every N days</option>
              </select>
            </div>
            <button type="button" class="btn btn-ghost btn-sm slot-remove" style="color:var(--danger);" title="Remove slot">Remove</button>

            ${
              slot.frequency_type === 'specific_days'
                ? `
              <div class="form-field full">
                <div class="days-picker">
                  ${DAY_LABELS.map(
                    (lbl, dIdx) => `
                    <button type="button" class="day-chip ${slot.days_of_week.includes(dIdx) ? 'selected' : ''}" data-day="${dIdx}">${lbl}</button>
                  `
                  ).join('')}
                </div>
              </div>
            `
                : ''
            }
            ${
              slot.frequency_type === 'interval_days'
                ? `
              <div class="form-field full">
                <label class="form-label">Repeat every N days</label>
                <input type="number" min="1" max="365" class="form-control slot-interval" value="${slot.interval_days || 2}" style="max-width:140px;" />
              </div>
            `
                : ''
            }
          </div>
        `
          )
          .join('');

        slotsContainer.querySelectorAll('.schedule-slot-item').forEach((row) => {
          const i = Number(row.dataset.slotIdx);
          row.querySelector('.slot-time').addEventListener('change', (e) => {
            slots[i].scheduled_time = e.target.value;
          });
          row.querySelector('.slot-qty').addEventListener('change', (e) => {
            slots[i].dose_per_intake = Number(e.target.value);
          });
          row.querySelector('.slot-freq').addEventListener('change', (e) => {
            slots[i].frequency_type = e.target.value;
            renderSlots();
          });
          row.querySelector('.slot-remove').addEventListener('click', () => {
            slots.splice(i, 1);
            renderSlots();
          });
          row.querySelectorAll('.day-chip').forEach((chip) => {
            chip.addEventListener('click', () => {
              const d = Number(chip.dataset.day);
              const pos = slots[i].days_of_week.indexOf(d);
              if (pos >= 0) slots[i].days_of_week.splice(pos, 1);
              else slots[i].days_of_week.push(d);
              renderSlots();
            });
          });
          const intervalInput = row.querySelector('.slot-interval');
          if (intervalInput) {
            intervalInput.addEventListener('change', (e) => {
              slots[i].interval_days = Number(e.target.value);
            });
          }
        });
      }

      if (!isEdit) {
        renderSlots();
        stockUnitSelect.addEventListener('change', renderSlots);
        el.querySelector('#add-slot-btn').addEventListener('click', () => {
          slots.push({
            scheduled_time: '20:00',
            dose_per_intake: 1,
            frequency_type: 'daily',
            days_of_week: [1, 3, 5],
            interval_days: 2,
            start_date: today
          });
          renderSlots();
        });
      }

      el.querySelector('#med-cancel-btn').addEventListener('click', closeModal);

      el.querySelector('#med-modal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errorEl.style.display = 'none';

        const payload = {
          name: el.querySelector('#med-name').value.trim(),
          generic_name: el.querySelector('#med-generic').value.trim() || null,
          dosage_amount: Number(el.querySelector('#med-dosage-amt').value),
          dosage_unit: el.querySelector('#med-dosage-unit').value,
          form: formSelect.value,
          category: el.querySelector('#med-category').value.trim() || null,
          color_tag: colorInput.value,
          stock_quantity: Number(el.querySelector('#med-stock-qty').value),
          stock_unit: stockUnitSelect.value,
          low_stock_threshold: Number(el.querySelector('#med-threshold').value),
          expiry_date: el.querySelector('#med-expiry').value || null,
          batch_number: el.querySelector('#med-batch').value.trim() || null,
          instructions: el.querySelector('#med-instructions').value.trim() || null
        };

        if (!isEdit) {
          payload.schedules = slots.map((s) => ({
            scheduled_time: s.scheduled_time,
            dose_per_intake: s.dose_per_intake,
            frequency_type: s.frequency_type,
            days_of_week: s.frequency_type === 'specific_days' ? s.days_of_week : undefined,
            interval_days: s.frequency_type === 'interval_days' ? s.interval_days : undefined,
            start_date: s.start_date || today,
            reminder_enabled: true
          }));
        }

        setButtonLoading(saveBtn, true, isEdit ? 'Saving...' : 'Creating...');
        try {
          if (isEdit) {
            await api.put(`/medicines/${medicine.id}`, payload);
            showToast({ title: 'Medicine updated', message: `${payload.name} has been saved.` });
          } else {
            await api.post('/medicines', payload);
            showToast({ title: 'Medicine added', message: `${payload.name} is now tracked.` });
          }
          closeModal();
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          if (onSaved) await onSaved();
        } catch (err) {
          errorEl.textContent = err.message;
          errorEl.style.display = 'block';
        } finally {
          setButtonLoading(saveBtn, false);
        }
      });
    }
  });
}
