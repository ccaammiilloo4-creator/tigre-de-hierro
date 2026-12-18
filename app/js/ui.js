/* Tigre de Hierro — utilidades de interfaz */
const UI = (function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const moneyFmt = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  const compactFmt = new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 });
  const money = (n) => moneyFmt.format(Number(n) || 0);
  const compact = (n) => compactFmt.format(Number(n) || 0);

  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const date = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return +d + ' ' + MONTHS[+m - 1] + ' ' + y; };
  const longDate = (iso) => Core.parse(iso).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  const STATUS = {
    'activo': { label: 'Activo', cls: 'ok' },
    'por-vencer': { label: 'Por vencer', cls: 'warn' },
    'vencido': { label: 'Vencido', cls: 'bad' },
    'sin-plan': { label: 'Sin plan', cls: 'mute' },
  };
  const badge = (status) => `<span class="badge ${STATUS[status].cls}">${STATUS[status].label}</span>`;

  function toast(msg, type) {
    let box = document.getElementById('toasts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite');
      box.setAttribute('popover', 'manual'); // capa superior: se ve incluso sobre los modales
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || 'ok');
    t.textContent = msg;
    box.appendChild(t);
    try { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } catch (e) { /* navegador sin popover */ }
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3200);
  }

  function modal(title, body, opts) {
    opts = opts || {};
    const dlg = document.createElement('dialog');
    dlg.className = 'modal' + (opts.wide ? ' wide' : '');
    dlg.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn no-print" data-action="close" aria-label="Cerrar">✕</button></div><div class="modal-body">${body}</div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('mousedown', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.showModal();
    return dlg;
  }

  /** Modal con formulario. onSubmit(data, dlg, formData) → devolver false para dejarlo abierto. */
  function form(title, fields, onSubmit, opts) {
    opts = opts || {};
    const dlg = modal(title, `<form class="form" autocomplete="off">${fields}<div class="form-actions"><button type="button" class="btn" data-action="close">Cancelar</button><button class="btn primary" type="submit">${esc(opts.submit || 'Guardar')}</button></div></form>`, opts);
    const f = dlg.querySelector('form');
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(f);
      const data = Object.fromEntries(fd.entries());
      Object.keys(data).forEach((k) => { if (typeof data[k] === 'string') data[k] = data[k].trim(); });
      if (onSubmit(data, dlg, fd) !== false) dlg.close();
    });
    const first = f.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');
    if (first) first.focus();
    return dlg;
  }

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function csv(rows) {
    const cell = (v) => { v = String(v == null ? '' : v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return '\ufeff' + rows.map((r) => r.map(cell).join(';')).join('\r\n');
  }

  return { esc, money, compact, date, longDate, plural, badge, toast, modal, form, download, csv };
})();
