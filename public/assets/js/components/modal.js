import { escapeHtml } from '../utils/formatters.js';

let modalBackdrop = null;

function ensureModalDom() {
  if (modalBackdrop) return modalBackdrop;
  modalBackdrop = document.createElement('div');
  modalBackdrop.className = 'modal-backdrop';
  modalBackdrop.id = 'app-modal-backdrop';
  modalBackdrop.innerHTML = `
    <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="app-modal-title">
      <div class="modal-header">
        <h2 class="modal-title" id="app-modal-title"></h2>
        <button type="button" class="btn btn-ghost btn-icon" id="app-modal-close" aria-label="Close modal">✕</button>
      </div>
      <div class="modal-body" id="app-modal-body"></div>
      <div class="modal-footer" id="app-modal-footer"></div>
    </div>
  `;
  document.body.appendChild(modalBackdrop);

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  modalBackdrop.querySelector('#app-modal-close').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modalBackdrop.classList.contains('open')) {
      closeModal();
    }
  });
  return modalBackdrop;
}

export function openModal({ title, bodyHtml, footerHtml = '', maxWidth = '620px', onMount = null }) {
  const backdrop = ensureModalDom();
  const dialog = backdrop.querySelector('.modal-dialog');
  dialog.style.maxWidth = maxWidth;
  backdrop.querySelector('#app-modal-title').textContent = title;
  backdrop.querySelector('#app-modal-body').innerHTML = bodyHtml;
  const footer = backdrop.querySelector('#app-modal-footer');
  footer.innerHTML = footerHtml;
  footer.style.display = footerHtml ? 'flex' : 'none';

  backdrop.classList.add('open');
  document.body.style.overflow = 'hidden';

  if (typeof onMount === 'function') {
    onMount(backdrop);
  }
  return backdrop;
}

export function closeModal() {
  if (!modalBackdrop) return;
  modalBackdrop.classList.remove('open');
  document.body.style.overflow = '';
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    const backdrop = openModal({
      title,
      maxWidth: '440px',
      bodyHtml: `<p style="color:var(--text-secondary);line-height:1.6;">${escapeHtml(message)}</p>`,
      footerHtml: `
        <button type="button" class="btn btn-secondary" id="confirm-cancel-btn">Cancel</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
      `,
      onMount: (el) => {
        el.querySelector('#confirm-cancel-btn').addEventListener('click', () => {
          closeModal();
          resolve(false);
        });
        el.querySelector('#confirm-ok-btn').addEventListener('click', () => {
          closeModal();
          resolve(true);
        });
      }
    });
    backdrop.querySelector('#app-modal-close').onclick = () => resolve(false);
  });
}
