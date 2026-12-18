/* Tigre de Hierro — lógica pura (fechas, vencimientos, WhatsApp).
   Funciona en el navegador (window.Core) y en Node (para los tests). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const DAY = 86400000;
  const pad = (n) => String(n).padStart(2, '0');

  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(iso) { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); }
  function today() { return toISO(new Date()); }
  function nowTime() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function addDays(iso, n) { const d = parse(iso); d.setDate(d.getDate() + n); return toISO(d); }
  /** Días entre a y b (b - a). Positivo si b es posterior. */
  function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / DAY); }

  /** Estado de la membresía. `expires` es el ÚLTIMO día válido (inclusive). */
  function memberStatus(member, ref, warnDays) {
    if (!member.expires) return 'sin-plan';
    const left = diffDays(ref, member.expires);
    if (left < 0) return 'vencido';
    if (left <= warnDays) return 'por-vencer';
    return 'activo';
  }

  /** Nuevo vencimiento al pagar un plan de `days` días.
      - Si aún tiene días vigentes, se suman al final de su vencimiento actual.
      - Si ya venció (o no tiene), cuenta desde la fecha del pago (el día del pago es el día 1). */
  function paymentPeriod(currentExpires, payDate, days) {
    if (currentExpires && currentExpires >= payDate) {
      return { from: addDays(currentExpires, 1), to: addDays(currentExpires, days) };
    }
    return { from: payDate, to: addDays(payDate, days - 1) };
  }

  /** Últimos n meses (YYYY-MM) terminando en el mes de `refISO`. */
  function lastMonths(n, refISO) {
    const [y, m] = refISO.split('-').map(Number);
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(y, m - 1 - i, 1);
      out.push(d.getFullYear() + '-' + pad(d.getMonth() + 1));
    }
    return out;
  }
  function lastDays(n, refISO) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(addDays(refISO, -i));
    return out;
  }

  function isBirthday(birth, ref) { return !!birth && birth.slice(5) === ref.slice(5); }

  /** Deja solo dígitos y antepone el indicativo si el número es local (≤10 dígitos). */
  function normalizePhone(phone, countryCode) {
    let d = String(phone || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length <= 10) d = String(countryCode || '57') + d;
    return d;
  }
  function whatsappLink(phone, countryCode, text) {
    const p = normalizePhone(phone, countryCode);
    return p ? 'https://wa.me/' + p + '?text=' + encodeURIComponent(text || '') : '';
  }

  function normalizeText(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  /* ── Inventario ── */
  const productLabel = (p) => p.name + (p.variant ? ' · ' + p.variant : '');

  /** 'agotado' (0 o menos), 'bajo' (en o por debajo del mínimo) u 'ok'. */
  function stockStatus(p) {
    const stock = Number(p.stock) || 0;
    if (stock <= 0) return 'agotado';
    if (stock <= (Number(p.minStock) || 0)) return 'bajo';
    return 'ok';
  }

  /** Total de una venta: suma de cantidad × precio de cada línea. */
  function saleTotal(items) {
    return items.reduce((a, it) => a + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  }

  /** Devuelve '' si la venta es válida o un mensaje de error. Suma las líneas repetidas del mismo producto. */
  function validateSale(items, products) {
    const need = {};
    for (const it of items) {
      if (!Number.isInteger(it.qty) || it.qty < 1) return 'La cantidad debe ser un número entero mayor a 0.';
      if (!(Number(it.price) >= 0)) return 'El precio no es válido.';
      need[it.productId] = (need[it.productId] || 0) + it.qty;
    }
    for (const id of Object.keys(need)) {
      const p = products.find((x) => x.id === id);
      if (!p) return 'Un producto de la venta ya no existe.';
      const stock = Number(p.stock) || 0;
      if (need[id] > stock) return 'No hay suficiente stock de ' + productLabel(p) + ' (disponible: ' + stock + ').';
    }
    return '';
  }

  return {
    productLabel, stockStatus, saleTotal, validateSale,
    toISO, parse, today, nowTime, addDays, diffDays,
    memberStatus, paymentPeriod, lastMonths, lastDays,
    isBirthday, normalizePhone, whatsappLink, normalizeText,
  };
});
