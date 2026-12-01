import { api } from '../api/client.js';
import { initShell, applyTheme } from '../components/shell.js';
import { setButtonLoading, renderErrorState } from '../components/stateViews.js';
import {
  getNotificationState,
  requestNotificationPermission,
  playChime,
  updateReminderSettings
} from '../components/reminderEngine.js';
import { confirmDialog } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { escapeHtml } from '../utils/formatters.js';

initShell({
  activePage: 'settings',
  title: 'Settings',
  subtitle: 'Preferences, alert thresholds, notifications & local backups'
});

const form = document.getElementById('settings-form');
const errorArea = document.getElementById('settings-error-area');
const notifyStatusEl = document.getElementById('settings-notify-status');

function renderNotifyStatus() {
  const st = getNotificationState();
  const badgeCls =
    st.permission === 'granted' ? 'badge-success' : st.permission === 'denied' ? 'badge-danger' : 'badge-warning';
  notifyStatusEl.innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <span style="font-size:13px;color:var(--text-secondary);">Current Browser Status:</span>
      <span class="badge ${badgeCls}">${escapeHtml(st.label)}</span>
    </div>
  `;
}

document.getElementById('settings-req-notify').addEventListener('click', async () => {
  await requestNotificationPermission();
  renderNotifyStatus();
});

document.getElementById('settings-test-sound').addEventListener('click', () => {
  playChime();
  showToast({ title: 'Audio chime played', message: 'If muted, check browser tab or system volume.' });
});

document.getElementById('settings-reset-demo').addEventListener('click', async () => {
  const ok = await confirmDialog({
    title: 'Reset Demo Data?',
    message:
      'This will replace your current medicines, schedules, and logs with the 6 sample demo medicines and 14-day history.',
    confirmLabel: 'Reset Demo Data',
    danger: true
  });
  if (!ok) return;

  const btn = document.getElementById('settings-reset-demo');
  setButtonLoading(btn, true, 'Resetting...');
  try {
    await api.post('/settings/reset-demo', {});
    showToast({ title: 'Demo data restored', message: '6 sample medicines and 14 days of history loaded.' });
    window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
  } catch (err) {
    showToast({ title: 'Reset failed', message: err.message, type: 'error' });
  } finally {
    setButtonLoading(btn, false);
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorArea.innerHTML = '';
  const btn = document.getElementById('settings-save-btn');
  setButtonLoading(btn, true, 'Saving...');

  const payload = {
    user_name: document.getElementById('set-user-name').value.trim(),
    expiry_warning_days: Number(document.getElementById('set-expiry-days').value),
    missed_grace_minutes: Number(document.getElementById('set-grace-mins').value),
    default_snooze_minutes: Number(document.getElementById('set-snooze-mins').value),
    theme: document.getElementById('set-theme').value,
    browser_notifications_enabled: document.getElementById('set-notify').checked,
    sound_enabled: document.getElementById('set-sound').checked
  };

  try {
    const res = await api.put('/settings', payload);
    const saved = res.data;
    applyTheme(saved.theme);
    updateReminderSettings({
      browser_notifications_enabled: saved.browser_notifications_enabled,
      sound_enabled: saved.sound_enabled
    });
    const profileEl = document.getElementById('sidebar-profile-name');
    if (profileEl) profileEl.textContent = saved.user_name;
    showToast({ title: 'Preferences saved' });
  } catch (err) {
    showToast({ title: 'Validation error', message: err.message, type: 'error' });
  } finally {
    setButtonLoading(btn, false);
  }
});

async function loadSettings() {
  renderNotifyStatus();
  try {
    const res = await api.get('/settings');
    const s = res.data;
    document.getElementById('set-user-name').value = s.user_name;
    document.getElementById('set-expiry-days').value = s.expiry_warning_days;
    document.getElementById('set-grace-mins').value = s.missed_grace_minutes;
    document.getElementById('set-snooze-mins').value = s.default_snooze_minutes;
    document.getElementById('set-theme').value = s.theme;
    document.getElementById('set-notify').checked = Boolean(s.browser_notifications_enabled);
    document.getElementById('set-sound').checked = Boolean(s.sound_enabled);
  } catch (err) {
    renderErrorState(errorArea, {
      title: 'Could not load settings',
      message: err.message,
      onRetry: loadSettings
    });
  }
}

window.addEventListener('meditrack:notify-status-changed', renderNotifyStatus);
loadSettings();
