import { api } from '../api/client.js';
import { showToast } from './toast.js';
import { formatQtyWithUnit, formatTime12h } from '../utils/formatters.js';

let pollTimer = null;
let cachedSettings = {
  browser_notifications_enabled: true,
  sound_enabled: true
};

export function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 gentle clinical chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.38);
    });
  } catch {
    // Browser autoplay policy may block audio before user gesture
  }
}

export function getNotificationState() {
  if (!('Notification' in window)) {
    return { supported: false, permission: 'unsupported', label: 'Unsupported' };
  }
  const p = Notification.permission;
  const label =
    p === 'granted' ? 'Active (Open Tab)' : p === 'denied' ? 'Blocked in Browser' : 'Permission Needed';
  return { supported: true, permission: p, label };
}

export async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    showToast({
      title: 'Notifications unsupported',
      message: 'This browser does not support desktop notifications. In-app reminders still work.',
      type: 'warning'
    });
    return 'unsupported';
  }
  const result = await Notification.requestPermission();
  window.dispatchEvent(new CustomEvent('meditrack:notify-status-changed'));
  if (result === 'granted') {
    showToast({
      title: 'Browser reminders enabled',
      message: 'Alerts will appear while MediTrack is open in a browser tab.'
    });
  } else if (result === 'denied') {
    showToast({
      title: 'Browser notifications blocked',
      message: 'Allow notifications in browser site settings to receive desktop popups.',
      type: 'warning'
    });
  }
  return result;
}

function getNotifiedSet() {
  try {
    const raw = sessionStorage.getItem('meditrack_notified_slots');
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function markNotified(key) {
  try {
    const set = getNotifiedSet();
    set.add(key);
    sessionStorage.setItem('meditrack_notified_slots', JSON.stringify([...set].slice(-100)));
  } catch {
    // Ignore storage issues
  }
}

async function checkDueReminders() {
  try {
    const res = await api.get('/schedules/due-reminders');
    const due = res.data?.due || [];
    if (due.length === 0) return;

    const notified = getNotifiedSet();
    const freshDue = [];

    for (const slot of due) {
      const slotKey = `${slot.schedule_id}:${slot.scheduled_date}:${slot.snoozed_until || 'initial'}`;
      if (!notified.has(slotKey)) {
        markNotified(slotKey);
        freshDue.push(slot);
      }
    }

    if (freshDue.length === 0) return;

    if (cachedSettings.sound_enabled) {
      playChime();
    }

    for (const slot of freshDue.slice(0, 3)) {
      const doseText = formatQtyWithUnit(slot.dose_per_intake, slot.stock_unit);
      const bodyText = `Due at ${formatTime12h(slot.scheduled_time)} · Take ${doseText} (${slot.dosage_amount} ${slot.dosage_unit})`;

      if (
        cachedSettings.browser_notifications_enabled &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          const notif = new Notification(`MediTrack Reminder: ${slot.medicine_name}`, {
            body: bodyText,
            tag: `meditrack-${slot.schedule_id}-${slot.scheduled_date}`
          });
          notif.onclick = () => {
            window.focus();
            window.location.href = '/schedule.html';
          };
        } catch {
          // Ignore Notification constructor failures in restricted contexts
        }
      }

      showToast({
        title: `Dose Due: ${slot.medicine_name}`,
        message: bodyText,
        type: 'warning',
        duration: 9000,
        action: {
          label: 'Mark Taken',
          onClick: async () => {
            try {
              await api.post('/logs/take', {
                schedule_id: slot.schedule_id,
                scheduled_date: slot.scheduled_date
              });
              showToast({
                title: 'Dose logged',
                message: `${slot.medicine_name} marked taken and stock updated.`
              });
              window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
            } catch (err) {
              showToast({ title: 'Could not log dose', message: err.message, type: 'error' });
            }
          }
        }
      });
    }
  } catch {
    // Silent background poll failure to avoid noisy alerts when offline temporarily
  }
}

export function startReminderEngine(settings = {}) {
  cachedSettings = { ...cachedSettings, ...settings };
  if (pollTimer) clearInterval(pollTimer);
  setTimeout(checkDueReminders, 1500);
  pollTimer = setInterval(checkDueReminders, 45000);
}

export function updateReminderSettings(settings = {}) {
  cachedSettings = { ...cachedSettings, ...settings };
}
