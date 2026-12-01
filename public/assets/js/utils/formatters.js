export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getTodayLocalStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatTime12h(hhmm) {
  if (!hhmm || !hhmm.includes(':')) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function formatQty(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

const SINGULAR_UNITS = {
  tablets: 'tablet',
  capsules: 'capsule',
  drops: 'drop',
  puffs: 'puff',
  vials: 'vial',
  sachets: 'sachet',
  units: 'unit'
};

export function formatQtyWithUnit(val, unit) {
  const numStr = formatQty(val);
  const n = Number(numStr);
  if (!unit) return numStr;
  const displayUnit = n === 1 && SINGULAR_UNITS[unit] ? SINGULAR_UNITS[unit] : unit;
  return `${numStr} ${escapeHtml(displayUnit)}`;
}

export function statusBadge(status) {
  const map = {
    taken: { cls: 'badge-success', label: 'Taken' },
    due_now: { cls: 'badge-warning', label: 'Due Now' },
    upcoming: { cls: 'badge-info', label: 'Upcoming' },
    pending: { cls: 'badge-info', label: 'Pending' },
    snoozed: { cls: 'badge-warning', label: 'Snoozed' },
    skipped: { cls: 'badge-neutral', label: 'Skipped' },
    missed: { cls: 'badge-danger', label: 'Missed' },
    active: { cls: 'badge-success', label: 'Active' },
    paused: { cls: 'badge-warning', label: 'Paused' },
    archived: { cls: 'badge-neutral', label: 'Archived' }
  };
  const cfg = map[status] || { cls: 'badge-neutral', label: escapeHtml(status) };
  return `<span class="badge ${cfg.cls}">${cfg.label}</span>`;
}

export function expiryBadge(med) {
  if (!med.expiry_date) return '<span class="badge badge-neutral">No Expiry</span>';
  if (med.expiry_status === 'expired') {
    return `<span class="badge badge-danger">Expired (${Math.abs(med.days_until_expiry)}d ago)</span>`;
  }
  if (med.expiry_status === 'expiring_soon') {
    return `<span class="badge badge-warning">Expiring in ${med.days_until_expiry}d</span>`;
  }
  return `<span class="badge badge-success">Valid · ${formatDisplayDate(med.expiry_date)}</span>`;
}
