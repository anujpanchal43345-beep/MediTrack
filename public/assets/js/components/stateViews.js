import { escapeHtml } from '../utils/formatters.js';

export function renderSkeletonCards(container, count = 3) {
  if (!container) return;
  const items = Array.from({ length: count }, () => `
    <div class="card" style="padding:18px;display:flex;flex-direction:column;gap:12px;">
      <div class="skeleton" style="height:16px;width:45%;"></div>
      <div class="skeleton" style="height:26px;width:70%;"></div>
      <div class="skeleton" style="height:12px;width:90%;"></div>
    </div>
  `).join('');
  container.innerHTML = items;
}

export function renderSkeletonRows(container, rows = 4) {
  if (!container) return;
  const items = Array.from({ length: rows }, () => `
    <div style="padding:14px 20px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;gap:16px;">
      <div style="display:flex;align-items:center;gap:12px;flex:1;">
        <div class="skeleton" style="width:54px;height:30px;"></div>
        <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
          <div class="skeleton" style="height:14px;width:36%;"></div>
          <div class="skeleton" style="height:12px;width:54%;"></div>
        </div>
      </div>
      <div class="skeleton" style="width:90px;height:30px;"></div>
    </div>
  `).join('');
  container.innerHTML = items;
}

export function renderEmptyState(container, { title, description, actionLabel = '', onAction = null, icon = 'pill' } = {}) {
  if (!container) return;
  const icons = {
    pill: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20 6 9 17l-5-5"/></svg>',
    chart: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'
  };
  container.innerHTML = `
    <div class="state-panel">
      <div class="state-icon">${icons[icon] || icons.pill}</div>
      <div class="state-title">${escapeHtml(title)}</div>
      <div class="state-desc">${escapeHtml(description)}</div>
      ${actionLabel ? `<button type="button" class="btn btn-primary btn-sm" id="empty-state-action" style="margin-top:6px;">${escapeHtml(actionLabel)}</button>` : ''}
    </div>
  `;
  if (actionLabel && typeof onAction === 'function') {
    container.querySelector('#empty-state-action').addEventListener('click', onAction);
  }
}

export function renderErrorState(container, { title = 'Failed to load data', message, onRetry = null } = {}) {
  if (!container) return;
  container.innerHTML = `
    <div class="state-panel">
      <div class="state-icon" style="background:var(--danger-soft);color:var(--danger);">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="10"/><path d="M12 8v4m0 4h.01"/></svg>
      </div>
      <div class="state-title">${escapeHtml(title)}</div>
      <div class="state-desc">${escapeHtml(message || 'An unexpected error occurred.')}</div>
      ${onRetry ? `<button type="button" class="btn btn-secondary btn-sm" id="error-retry-btn" style="margin-top:6px;">Try Again</button>` : ''}
    </div>
  `;
  if (onRetry) {
    container.querySelector('#error-retry-btn').addEventListener('click', onRetry);
  }
}

export function setButtonLoading(btn, isLoading, loadingText = 'Saving...') {
  if (!btn) return;
  if (isLoading) {
    btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    btn.disabled = false;
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}
