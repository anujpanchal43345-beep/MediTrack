import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonRows,
  renderEmptyState,
  renderErrorState
} from '../components/stateViews.js';
import {
  getNotificationState,
  requestNotificationPermission,
  playChime
} from '../components/reminderEngine.js';
import { handleTakeDose, handleSkipDose, handleSnoozeDose } from '../components/doseActions.js';
import {
  escapeHtml,
  getTodayLocalStr,
  shiftDateStr,
  formatDisplayDate,
  formatTime12h,
  formatQty,
  formatQtyWithUnit,
  statusBadge
} from '../utils/formatters.js';

initShell({
  activePage: 'schedule',
  title: 'Daily Schedule',
  subtitle: 'Chronological doses & browser reminder controls'
});

const datePicker = document.getElementById('sched-date-picker');
const summaryPills = document.getElementById('sched-summary-pills');
const container = document.getElementById('schedule-container');
const notifyBanner = document.getElementById('schedule-notify-banner');

let selectedDate = getTodayLocalStr();
datePicker.value = selectedDate;

document.getElementById('sched-prev-day').addEventListener('click', () => {
  selectedDate = shiftDateStr(selectedDate, -1);
  datePicker.value = selectedDate;
  loadSchedule();
});

document.getElementById('sched-next-day').addEventListener('click', () => {
  selectedDate = shiftDateStr(selectedDate, 1);
  datePicker.value = selectedDate;
  loadSchedule();
});

document.getElementById('sched-today-btn').addEventListener('click', () => {
  selectedDate = getTodayLocalStr();
  datePicker.value = selectedDate;
  loadSchedule();
});

datePicker.addEventListener('change', () => {
  if (datePicker.value) {
    selectedDate = datePicker.value;
    loadSchedule();
  }
});

function renderNotificationDisclosure() {
  const state = getNotificationState();
  const statusText =
    state.permission === 'granted'
      ? 'Desktop notifications are enabled.'
      : state.permission === 'denied'
        ? 'Desktop notifications are blocked in browser site settings (in-app alerts still work).'
        : state.permission === 'unsupported'
          ? 'Desktop notifications are not supported by this browser.'
          : 'Enable browser notifications to receive desktop popups when a dose is due.';

  notifyBanner.innerHTML = `
    <div class="banner banner-info">
      <div class="banner-content">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        <div>
          <strong>Reminder Behavior:</strong> ${escapeHtml(statusText)}
          <span style="color:var(--text-secondary);"> Note: Browser reminders and audio chimes only fire while MediTrack is open in a browser tab. When closed, missed doses are reconciled automatically upon return.</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-shrink:0;flex-wrap:wrap;">
        ${state.permission === 'default' ? '<button type="button" class="btn btn-primary btn-sm" id="sched-enable-notify">Enable Alerts</button>' : ''}
        <button type="button" class="btn btn-secondary btn-sm" id="sched-test-chime">Test Chime</button>
      </div>
    </div>
  `;

  const enableBtn = notifyBanner.querySelector('#sched-enable-notify');
  if (enableBtn) {
    enableBtn.addEventListener('click', async () => {
      await requestNotificationPermission();
      renderNotificationDisclosure();
    });
  }
  notifyBanner.querySelector('#sched-test-chime').addEventListener('click', playChime);
}

const BUCKET_META = [
  { key: 'morning', label: 'Morning (5:00 AM – 11:59 AM)' },
  { key: 'afternoon', label: 'Afternoon (12:00 PM – 4:59 PM)' },
  { key: 'evening', label: 'Evening (5:00 PM – 8:59 PM)' },
  { key: 'night', label: 'Night (9:00 PM – 4:59 AM)' }
];

async function loadSchedule() {
  container.innerHTML = '<div class="card" id="sched-skel"></div>';
  renderSkeletonRows(document.getElementById('sched-skel'), 5);

  try {
    const res = await api.get(`/schedules/daily?date=${encodeURIComponent(selectedDate)}`);
    const data = res.data;
    const c = data.counts;

    summaryPills.innerHTML = `
      <span class="badge badge-neutral">${formatDisplayDate(data.date)}${data.is_today ? ' (Today)' : ''}</span>
      <span class="badge badge-success">${c.taken} Taken</span>
      <span class="badge badge-info">${c.pending} Pending</span>
      ${c.missed > 0 ? `<span class="badge badge-danger">${c.missed} Missed</span>` : ''}
      ${c.skipped > 0 ? `<span class="badge badge-neutral">${c.skipped} Skipped</span>` : ''}
    `;

    if (data.slots.length === 0) {
      container.innerHTML = '<div class="card" id="sched-empty"></div>';
      renderEmptyState(document.getElementById('sched-empty'), {
        icon: 'calendar',
        title: `No doses scheduled for ${formatDisplayDate(selectedDate)}`,
        description: 'Select another date or configure reminder slots on the Medicines page.',
        actionLabel: 'Go to Medicines',
        onAction: () => {
          window.location.href = '/medicines.html';
        }
      });
      return;
    }

    container.innerHTML = BUCKET_META.map((bucket) => {
      const groupSlots = data.slots.filter((s) => s.time_bucket === bucket.key);
      if (groupSlots.length === 0) return '';

      return `
        <section class="bucket-section">
          <div class="bucket-header">
            <h2 class="bucket-title">${bucket.label}</h2>
            <span class="badge badge-neutral">${groupSlots.length} dose(s)</span>
          </div>
          <div class="card">
            <div class="dose-list">
              ${groupSlots
                .map((slot) => {
                  const canAct =
                    !slot.is_adhoc &&
                    selectedDate <= getTodayLocalStr() &&
                    (slot.status === 'pending' || slot.status === 'snoozed');
                  const strength = slot.dosage_amount
                    ? `${formatQty(slot.dosage_amount)} ${escapeHtml(slot.dosage_unit)}`
                    : escapeHtml(slot.dosage_snapshot || '');

                  return `
                    <div class="dose-row">
                      <div class="dose-main">
                        <span class="dose-time-pill tabular-nums">${formatTime12h(slot.scheduled_time)}</span>
                        <div class="dose-info">
                          <div class="dose-title">
                            <span class="med-dot" style="background:${escapeHtml(slot.color_tag)};"></span>
                            <span>${escapeHtml(slot.medicine_name)}</span>
                            ${statusBadge(slot.display_status)}
                            ${slot.is_archived_medicine ? '<span class="badge badge-neutral">Archived</span>' : ''}
                          </div>
                          <div class="dose-sub">
                            ${formatQtyWithUnit(slot.dose_per_intake, slot.stock_unit)} · ${strength}
                            ${slot.instructions ? ` · ${escapeHtml(slot.instructions)}` : ''}
                            ${slot.notes ? ` · Note: ${escapeHtml(slot.notes)}` : ''}
                          </div>
                        </div>
                      </div>
                      <div class="dose-actions">
                        ${
                          canAct
                            ? `
                          <button type="button" class="btn btn-primary btn-sm sched-take" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}">Take</button>
                          <button type="button" class="btn btn-secondary btn-sm sched-snooze" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}" data-snooze="${slot.snooze_minutes || 10}">Snooze</button>
                          <button type="button" class="btn btn-ghost btn-sm sched-skip" data-sched="${slot.schedule_id}" data-name="${escapeHtml(slot.medicine_name)}">Skip</button>
                        `
                            : selectedDate > getTodayLocalStr()
                              ? '<span style="font-size:12px;color:var(--text-muted);">Future slot</span>'
                              : ''
                        }
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </section>
      `;
    }).join('');

    container.querySelectorAll('.sched-take').forEach((btn) => {
      btn.addEventListener('click', () =>
        handleTakeDose({
          scheduleId: Number(btn.dataset.sched),
          scheduledDate: selectedDate,
          medicineName: btn.dataset.name,
          btn,
          onDone: loadSchedule
        })
      );
    });
    container.querySelectorAll('.sched-snooze').forEach((btn) => {
      btn.addEventListener('click', () =>
        handleSnoozeDose({
          scheduleId: Number(btn.dataset.sched),
          scheduledDate: selectedDate,
          medicineName: btn.dataset.name,
          snoozeMinutes: Number(btn.dataset.snooze),
          btn,
          onDone: loadSchedule
        })
      );
    });
    container.querySelectorAll('.sched-skip').forEach((btn) => {
      btn.addEventListener('click', () =>
        handleSkipDose({
          scheduleId: Number(btn.dataset.sched),
          scheduledDate: selectedDate,
          medicineName: btn.dataset.name,
          btn,
          onDone: loadSchedule
        })
      );
    });
  } catch (err) {
    container.innerHTML = '<div class="card" id="sched-error"></div>';
    renderErrorState(document.getElementById('sched-error'), {
      title: 'Failed to load daily schedule',
      message: err.message,
      onRetry: loadSchedule
    });
  }
}

renderNotificationDisclosure();
window.addEventListener('meditrack:notify-status-changed', renderNotificationDisclosure);
window.addEventListener('meditrack:data-changed', loadSchedule);
loadSchedule();
