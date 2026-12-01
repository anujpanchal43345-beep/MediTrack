import { api } from '../api/client.js';
import { initShell } from '../components/shell.js';
import {
  renderSkeletonCards,
  renderSkeletonRows,
  renderEmptyState,
  renderErrorState,
  setButtonLoading
} from '../components/stateViews.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { escapeHtml, formatQty, formatDisplayDate, expiryBadge } from '../utils/formatters.js';

initShell({
  activePage: 'inventory',
  title: 'Stock & Expiry',
  subtitle: 'Monitor remaining units, restock supplies & prevent expired intake'
});

let activeFilter = 'all';
let allItems = [];

const kpiEl = document.getElementById('inventory-kpis');
const tableWrap = document.getElementById('inventory-table-wrap');

document.querySelectorAll('#inventory-filter-tabs .segmented-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#inventory-filter-tabs .segmented-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.filter;
    renderTable();
  });
});

function openRestockModal(med) {
  openModal({
    title: `Restock ${med.name}`,
    maxWidth: '460px',
    bodyHtml: `
      <form id="restock-form" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="restock-qty">Quantity Added (${escapeHtml(med.stock_unit)}) *</label>
          <input type="number" step="0.01" min="0.01" id="restock-qty" class="form-control" value="30" required />
        </div>
        <div class="form-field">
          <label class="form-label">Current Stock</label>
          <div class="form-control" style="display:flex;align-items:center;background:var(--bg-subtle);">
            ${formatQty(med.stock_quantity)} ${escapeHtml(med.stock_unit)}
          </div>
        </div>
        <div class="form-field">
          <label class="form-label" for="restock-expiry">Updated Expiry Date</label>
          <input type="date" id="restock-expiry" class="form-control" value="${escapeHtml(med.expiry_date || '')}" />
        </div>
        <div class="form-field">
          <label class="form-label" for="restock-batch">Batch Number</label>
          <input type="text" id="restock-batch" class="form-control" value="${escapeHtml(med.batch_number || '')}" />
        </div>
        <div class="form-field full">
          <label class="form-label" for="restock-note">Note</label>
          <input type="text" id="restock-note" class="form-control" placeholder="e.g., Pharmacy refill" />
        </div>
        <div class="form-field full" id="restock-error" style="display:none;color:var(--danger);font-size:12.5px;"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="restock-cancel">Cancel</button>
      <button type="submit" form="restock-form" class="btn btn-primary" id="restock-submit">Add Stock</button>
    `,
    onMount: (el) => {
      el.querySelector('#restock-cancel').addEventListener('click', closeModal);
      el.querySelector('#restock-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = el.querySelector('#restock-error');
        const btn = el.querySelector('#restock-submit');
        errEl.style.display = 'none';
        setButtonLoading(btn, true, 'Refilling...');
        try {
          await api.post(`/medicines/${med.id}/restock`, {
            quantity: Number(el.querySelector('#restock-qty').value),
            expiry_date: el.querySelector('#restock-expiry').value || null,
            batch_number: el.querySelector('#restock-batch').value.trim() || null,
            note: el.querySelector('#restock-note').value.trim() || null
          });
          closeModal();
          showToast({ title: 'Inventory refilled', message: `${med.name} stock updated.` });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          loadInventory();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = 'block';
        } finally {
          setButtonLoading(btn, false);
        }
      });
    }
  });
}

function openAdjustModal(med) {
  openModal({
    title: `Adjust / Discard — ${med.name}`,
    maxWidth: '440px',
    bodyHtml: `
      <form id="adjust-form" class="form-grid">
        <div class="form-field">
          <label class="form-label" for="adj-type">Action Type</label>
          <select id="adj-type" class="form-control">
            <option value="adjustment">Manual Stock Count Adjustment</option>
            <option value="expired_discard">Discard Expired Batch</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label" for="adj-qty">New Total (${escapeHtml(med.stock_unit)}) *</label>
          <input type="number" step="0.01" min="0" id="adj-qty" class="form-control" value="${med.stock_quantity}" required />
        </div>
        <div class="form-field full">
          <label class="form-label" for="adj-note">Reason / Note</label>
          <input type="text" id="adj-note" class="form-control" placeholder="e.g., Physical recount or discarded expired tablets" />
        </div>
        <div class="form-field full" id="adj-error" style="display:none;color:var(--danger);font-size:12.5px;"></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="adj-cancel">Cancel</button>
      <button type="submit" form="adjust-form" class="btn btn-primary" id="adj-submit">Save Adjustment</button>
    `,
    onMount: (el) => {
      const typeSel = el.querySelector('#adj-type');
      const qtyInput = el.querySelector('#adj-qty');
      typeSel.addEventListener('change', () => {
        if (typeSel.value === 'expired_discard') qtyInput.value = '0';
      });
      el.querySelector('#adj-cancel').addEventListener('click', closeModal);
      el.querySelector('#adjust-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const errEl = el.querySelector('#adj-error');
        const btn = el.querySelector('#adj-submit');
        errEl.style.display = 'none';
        setButtonLoading(btn, true, 'Saving...');
        try {
          await api.post(`/medicines/${med.id}/adjust-stock`, {
            new_quantity: Number(qtyInput.value),
            transaction_type: typeSel.value,
            note: el.querySelector('#adj-note').value.trim() || null
          });
          closeModal();
          showToast({ title: 'Stock adjusted' });
          window.dispatchEvent(new CustomEvent('meditrack:data-changed'));
          loadInventory();
        } catch (err) {
          errEl.textContent = err.message;
          errEl.style.display = 'block';
        } finally {
          setButtonLoading(btn, false);
        }
      });
    }
  });
}

async function openLedgerModal(med) {
  try {
    const res = await api.get(`/medicines/${med.id}/stock-transactions`);
    const txs = res.data || [];
    const body =
      txs.length === 0
        ? '<p style="color:var(--text-muted);text-align:center;padding:20px;">No stock movements recorded yet.</p>'
        : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Date</th><th>Type</th><th>Change</th><th>After</th><th>Note</th></tr>
              </thead>
              <tbody>
                ${txs
                  .map(
                    (tx) => `
                    <tr>
                      <td class="tabular-nums">${escapeHtml(tx.created_at.slice(0, 10))}</td>
                      <td><span class="badge badge-neutral">${escapeHtml(tx.transaction_type.replace('_', ' '))}</span></td>
                      <td class="tabular-nums" style="font-weight:600;color:${tx.quantity_change >= 0 ? 'var(--success)' : 'var(--danger)'};">
                        ${tx.quantity_change >= 0 ? '+' : ''}${formatQty(tx.quantity_change)} ${escapeHtml(med.stock_unit)}
                      </td>
                      <td class="tabular-nums">${formatQty(tx.quantity_after)} ${escapeHtml(med.stock_unit)}</td>
                      <td style="color:var(--text-muted);">${escapeHtml(tx.note || '—')}</td>
                    </tr>
                  `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        `;
    openModal({
      title: `Stock Ledger — ${med.name}`,
      maxWidth: '680px',
      bodyHtml: body,
      footerHtml: '<button type="button" class="btn btn-secondary" id="ledger-close">Close</button>',
      onMount: (el) => el.querySelector('#ledger-close').addEventListener('click', closeModal)
    });
  } catch (err) {
    showToast({ title: 'Failed to load ledger', message: err.message, type: 'error' });
  }
}

function renderKpis() {
  const lowCount = allItems.filter((m) => m.is_low_stock).length;
  const expiredCount = allItems.filter((m) => m.expiry_status === 'expired').length;
  const expiringCount = allItems.filter((m) => m.expiry_status === 'expiring_soon').length;

  kpiEl.innerHTML = `
    <div class="card kpi-card">
      <div class="kpi-top"><span>Tracked Supplies</span></div>
      <div class="kpi-value tabular-nums">${allItems.length}</div>
      <div class="kpi-meta">Active & paused medicines</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Low / Out of Stock</span></div>
      <div class="kpi-value tabular-nums" style="color:${lowCount > 0 ? 'var(--warning)' : 'inherit'};">${lowCount}</div>
      <div class="kpi-meta">At or below alert threshold</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Expiring Soon</span></div>
      <div class="kpi-value tabular-nums" style="color:${expiringCount > 0 ? 'var(--warning)' : 'inherit'};">${expiringCount}</div>
      <div class="kpi-meta">Within configured warning window</div>
    </div>
    <div class="card kpi-card">
      <div class="kpi-top"><span>Expired Batches</span></div>
      <div class="kpi-value tabular-nums" style="color:${expiredCount > 0 ? 'var(--danger)' : 'inherit'};">${expiredCount}</div>
      <div class="kpi-meta">Replace or discard immediately</div>
    </div>
  `;
}

function renderTable() {
  let rows = allItems;
  if (activeFilter === 'low_stock') {
    rows = allItems.filter((m) => m.is_low_stock);
  } else if (activeFilter === 'expiring') {
    rows = allItems.filter((m) => m.expiry_status === 'expired' || m.expiry_status === 'expiring_soon');
  }

  if (rows.length === 0) {
    renderEmptyState(tableWrap, {
      icon: 'check',
      title: 'No matching inventory items',
      description:
        activeFilter === 'all'
          ? 'Add medicines to begin tracking stock levels and expiry dates.'
          : 'Great news — no items currently trigger this alert filter.'
    });
    return;
  }

  tableWrap.innerHTML = `
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Medicine</th>
            <th>Stock Level</th>
            <th>Threshold</th>
            <th>Expiry Status</th>
            <th>Batch</th>
            <th style="text-align:right;">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((med) => {
              const scaleMax = Math.max(med.low_stock_threshold * 2, med.stock_quantity, 1);
              const pct = Math.min(100, Math.round((med.stock_quantity / scaleMax) * 100));
              const fillCls = med.is_out_of_stock ? 'danger' : med.is_low_stock ? 'warning' : '';
              return `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:8px;font-weight:600;">
                      <span class="med-dot" style="background:${escapeHtml(med.color_tag)};"></span>
                      <span>${escapeHtml(med.name)}</span>
                    </div>
                    <div style="font-size:12px;color:var(--text-muted);">${formatQty(med.dosage_amount)} ${escapeHtml(med.dosage_unit)} · ${escapeHtml(med.form)}</div>
                  </td>
                  <td style="min-width:170px;">
                    <div class="tabular-nums" style="font-weight:600;margin-bottom:5px;">
                      ${formatQty(med.stock_quantity)} ${escapeHtml(med.stock_unit)}
                      ${med.is_out_of_stock ? '<span class="badge badge-danger" style="margin-left:6px;">Out</span>' : med.is_low_stock ? '<span class="badge badge-warning" style="margin-left:6px;">Low</span>' : ''}
                    </div>
                    <div class="progress-track"><div class="progress-fill ${fillCls}" style="width:${pct}%;"></div></div>
                  </td>
                  <td class="tabular-nums">${formatQty(med.low_stock_threshold)} ${escapeHtml(med.stock_unit)}</td>
                  <td>${expiryBadge(med)}</td>
                  <td style="color:var(--text-muted);">${escapeHtml(med.batch_number || '—')}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <button type="button" class="btn btn-primary btn-sm inv-restock" data-id="${med.id}">Restock</button>
                    <button type="button" class="btn btn-secondary btn-sm inv-adjust" data-id="${med.id}">Adjust</button>
                    <button type="button" class="btn btn-ghost btn-sm inv-ledger" data-id="${med.id}">Ledger</button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  const byId = new Map(rows.map((m) => [m.id, m]));
  tableWrap.querySelectorAll('.inv-restock').forEach((b) =>
    b.addEventListener('click', () => openRestockModal(byId.get(Number(b.dataset.id))))
  );
  tableWrap.querySelectorAll('.inv-adjust').forEach((b) =>
    b.addEventListener('click', () => openAdjustModal(byId.get(Number(b.dataset.id))))
  );
  tableWrap.querySelectorAll('.inv-ledger').forEach((b) =>
    b.addEventListener('click', () => openLedgerModal(byId.get(Number(b.dataset.id))))
  );
}

async function loadInventory() {
  renderSkeletonCards(kpiEl, 4);
  renderSkeletonRows(tableWrap, 5);
  try {
    const res = await api.get('/medicines?status=all');
    allItems = (res.data?.items || []).filter((m) => m.status !== 'archived');
    renderKpis();
    renderTable();
  } catch (err) {
    renderErrorState(tableWrap, {
      title: 'Failed to load inventory',
      message: err.message,
      onRetry: loadInventory
    });
  }
}

window.addEventListener('meditrack:data-changed', loadInventory);
loadInventory();
