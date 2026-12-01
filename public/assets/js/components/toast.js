import { escapeHtml } from '../utils/formatters.js';

function getStack() {
  let stack = document.getElementById('toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'toast-stack';
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  return stack;
}

export function showToast({ title, message = '', type = 'success', duration = 4200, action = null } = {}) {
  const stack = getStack();
  const el = document.createElement('div');
  el.className = `toast ${type}`;

  el.innerHTML = `
    <div style="min-width:0;flex:1;">
      <div class="toast-title">${escapeHtml(title)}</div>
      ${message ? `<div class="toast-msg">${escapeHtml(message)}</div>` : ''}
      ${action ? `<div style="margin-top:8px;"><button type="button" class="btn btn-primary btn-sm toast-action-btn">${escapeHtml(action.label)}</button></div>` : ''}
    </div>
    <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" style="padding:0 6px;height:26px;">✕</button>
  `;

  const closeBtn = el.querySelector('button[aria-label="Close"]');
  const remove = () => {
    if (el.parentNode) el.parentNode.removeChild(el);
  };
  closeBtn.addEventListener('click', remove);

  if (action && typeof action.onClick === 'function') {
    el.querySelector('.toast-action-btn').addEventListener('click', () => {
      action.onClick();
      remove();
    });
  }

  stack.appendChild(el);
  if (duration > 0) {
    setTimeout(remove, duration);
  }
  return remove;
}
