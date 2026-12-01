import { api } from '../api/client.js';
import { escapeHtml } from '../utils/formatters.js';
import {
  getNotificationState,
  requestNotificationPermission,
  startReminderEngine
} from './reminderEngine.js';

const NAV_ITEMS = [
  {
    key: 'dashboard',
    href: '/index.html',
    label: 'Dashboard',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>'
  },
  {
    key: 'schedule',
    href: '/schedule.html',
    label: 'Daily Schedule',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
  },
  {
    key: 'medicines',
    href: '/medicines.html',
    label: 'Medicines',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>'
  },
  {
    key: 'inventory',
    href: '/inventory.html',
    label: 'Stock & Expiry',
    badgeId: 'nav-alert-badge',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/></svg>'
  },
  {
    key: 'history',
    href: '/history.html',
    label: 'History',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>'
  },
  {
    key: 'analytics',
    href: '/analytics.html',
    label: 'Analytics',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'
  },
  {
    key: 'settings',
    href: '/settings.html',
    label: 'Settings',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>'
  }
];

export function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  try {
    localStorage.setItem('meditrack_theme', resolved);
  } catch {
    // Ignore storage issues
  }
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) {
    btn.title = resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
    btn.innerHTML =
      resolved === 'dark'
        ? '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"/></svg>'
        : '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  }
  window.dispatchEvent(new CustomEvent('meditrack:theme-changed', { detail: { theme: resolved } }));
}

function updateNotifyStatusUi() {
  const pill = document.getElementById('sidebar-notify-pill');
  if (!pill) return;
  const state = getNotificationState();
  const dotCls =
    state.permission === 'granted' ? 'granted' : state.permission === 'denied' ? 'blocked' : '';
  pill.innerHTML = `
    <span style="display:flex;align-items:center;gap:7px;">
      <span class="notify-dot ${dotCls}"></span>
      <span>Alerts: ${escapeHtml(state.label)}</span>
    </span>
    ${state.permission === 'default' ? '<button type="button" class="btn btn-ghost btn-sm" id="enable-notify-quick" style="height:22px;padding:0 6px;font-size:11px;">Enable</button>' : ''}
  `;
  const quickBtn = pill.querySelector('#enable-notify-quick');
  if (quickBtn) {
    quickBtn.addEventListener('click', requestNotificationPermission);
  }
}

export async function refreshShellAlertsBadge() {
  try {
    const res = await api.get('/alerts');
    const count = res.data?.summary?.total_alerts || 0;
    const badge = document.getElementById('nav-alert-badge');
    if (badge) {
      badge.textContent = count > 0 ? String(count) : '';
      badge.style.display = count > 0 ? 'inline-flex' : 'none';
    }
  } catch {
    // Non-blocking badge refresh
  }
}

export function initShell({ activePage, title, subtitle = '', actionsHtml = '' }) {
  try {
    const savedTheme = localStorage.getItem('meditrack_theme');
    if (savedTheme) document.documentElement.setAttribute('data-theme', savedTheme);
  } catch {
    // Ignore
  }

  const pageBody = document.getElementById('page-body');
  const pageHtml = pageBody ? pageBody.innerHTML : '';

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const navLinksHtml = NAV_ITEMS.map(
    (item) => `
    <a href="${item.href}" class="nav-link ${item.key === activePage ? 'active' : ''}">
      <span class="nav-link-inner">${item.icon}<span>${item.label}</span></span>
      ${item.badgeId ? `<span class="nav-badge" id="${item.badgeId}" style="display:none;"></span>` : ''}
    </a>
  `
  ).join('');

  const mobileTabs = NAV_ITEMS.slice(0, 5)
    .map(
      (item) => `
      <a href="${item.href}" class="mobile-bottom-link ${item.key === activePage ? 'active' : ''}">
        ${item.icon}
        <span>${item.key === 'inventory' ? 'Stock' : item.key === 'schedule' ? 'Today' : item.label}</span>
      </a>
    `
    )
    .join('');

  shell.innerHTML = `
    <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
    <aside class="sidebar" id="app-sidebar" aria-label="Primary navigation">
      <div class="sidebar-brand">
        <a href="/index.html" class="brand-mark">
          <span class="brand-icon">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>
          </span>
          <span>MediTrack</span>
        </a>
        <span class="badge badge-success" style="font-size:10.5px;">Local</span>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section-label">Care & Tracking</div>
        ${navLinksHtml}
      </nav>
      <div class="sidebar-footer">
        <div class="notify-pill" id="sidebar-notify-pill" title="Browser notifications fire only while MediTrack is open in a tab"></div>
        <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4;">
          <strong id="sidebar-profile-name" style="color:var(--text-secondary);">My Health Profile</strong><br/>
          Single-user local SQLite
        </div>
      </div>
    </aside>

    <div class="main-wrapper">
      <header class="topbar">
        <div class="topbar-left">
          <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Open navigation">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>
          <div>
            <h1 class="page-heading">${escapeHtml(title)}</h1>
            ${subtitle ? `<div class="topbar-subtitle">${escapeHtml(subtitle)}</div>` : ''}
          </div>
        </div>
        <div class="topbar-actions">
          ${actionsHtml}
          <button type="button" class="btn btn-secondary btn-icon" id="theme-toggle-btn" aria-label="Toggle theme"></button>
        </div>
      </header>

      <main class="main-content" id="main-content">${pageHtml}</main>
    </div>

    <nav class="mobile-bottom-nav" aria-label="Mobile quick navigation">
      ${mobileTabs}
    </nav>
  `;

  document.body.innerHTML = '';
  document.body.appendChild(shell);

  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  const openDrawer = () => {
    sidebar.classList.add('open');
    backdrop.classList.add('open');
  };
  const closeDrawer = () => {
    sidebar.classList.remove('open');
    backdrop.classList.remove('open');
  };
  document.getElementById('mobile-menu-btn').addEventListener('click', openDrawer);
  backdrop.addEventListener('click', closeDrawer);

  const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(currentTheme);

  document.getElementById('theme-toggle-btn').addEventListener('click', async () => {
    const nextTheme =
      document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    try {
      await api.put('/settings', { theme: nextTheme });
    } catch {
      // Theme still persisted in localStorage
    }
  });

  updateNotifyStatusUi();
  window.addEventListener('meditrack:notify-status-changed', updateNotifyStatusUi);
  window.addEventListener('meditrack:data-changed', refreshShellAlertsBadge);

  refreshShellAlertsBadge();

  api
    .get('/settings')
    .then((res) => {
      const settings = res.data || {};
      if (settings.theme) applyTheme(settings.theme);
      const profileEl = document.getElementById('sidebar-profile-name');
      if (profileEl && settings.user_name) profileEl.textContent = settings.user_name;
      startReminderEngine(settings);
    })
    .catch(() => {
      startReminderEngine();
    });
}
