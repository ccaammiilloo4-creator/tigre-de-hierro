const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/js/core.js');

test('addDays cruza meses, años y bisiestos', () => {
  assert.equal(Core.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(Core.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(Core.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(Core.addDays('2026-12-17', 30), '2027-01-16');
});

test('diffDays', () => {
  assert.equal(Core.diffDays('2026-12-17', '2026-12-20'), 3);
  assert.equal(Core.diffDays('2026-12-17', '2026-12-17'), 0);
  assert.equal(Core.diffDays('2026-12-17', '2026-12-10'), -7);
});

test('memberStatus: activo, por vencer, vencido, sin plan', () => {
  const ref = '2026-12-17';
  assert.equal(Core.memberStatus({ expires: '2027-01-30' }, ref, 5), 'activo');
  assert.equal(Core.memberStatus({ expires: '2026-12-22' }, ref, 5), 'por-vencer'); // 5 días
  assert.equal(Core.memberStatus({ expires: '2026-12-23' }, ref, 5), 'activo');     // 6 días
  assert.equal(Core.memberStatus({ expires: '2026-12-17' }, ref, 5), 'por-vencer'); // vence hoy: aún puede entrar
  assert.equal(Core.memberStatus({ expires: '2026-12-16' }, ref, 5), 'vencido');
  assert.equal(Core.memberStatus({ expires: '' }, ref, 5), 'sin-plan');
  assert.equal(Core.memberStatus({}, ref, 5), 'sin-plan');
});

test('paymentPeriod: socio nuevo o vencido empieza el día del pago', () => {
  assert.deepEqual(Core.paymentPeriod('', '2026-12-17', 30), { from: '2026-12-17', to: '2027-01-15' });
  assert.deepEqual(Core.paymentPeriod('2026-12-16', '2026-12-17', 30), { from: '2026-12-17', to: '2027-01-15' });
  assert.deepEqual(Core.paymentPeriod('2026-11-01', '2026-12-17', 7), { from: '2026-12-17', to: '2026-12-23' });
});

test('paymentPeriod: plan de un día vence el mismo día', () => {
  assert.deepEqual(Core.paymentPeriod('', '2026-12-17', 1), { from: '2026-12-17', to: '2026-12-17' });
});

test('paymentPeriod: renovar con días vigentes suma al final del vencimiento actual', () => {
  assert.deepEqual(Core.paymentPeriod('2026-12-20', '2026-12-17', 30), { from: '2026-12-21', to: '2027-01-19' });
  // vence hoy → la renovación continúa mañana
  assert.deepEqual(Core.paymentPeriod('2026-12-17', '2026-12-17', 30), { from: '2026-12-18', to: '2027-01-16' });
});

test('lastMonths / lastDays', () => {
  assert.deepEqual(Core.lastMonths(3, '2026-01-15'), ['2025-11', '2025-12', '2026-01']);
  assert.deepEqual(Core.lastDays(3, '2026-03-01'), ['2026-02-27', '2026-02-28', '2026-03-01']);
});

test('normalizePhone y whatsappLink', () => {
  assert.equal(Core.normalizePhone('300 555 0101', '57'), '573005550101');
  assert.equal(Core.normalizePhone('+57 300 555 0101', '57'), '573005550101');
  assert.equal(Core.normalizePhone('', '57'), '');
  assert.equal(Core.whatsappLink('3005550101', '57', 'Hola 🐯'), 'https://wa.me/573005550101?text=' + encodeURIComponent('Hola 🐯'));
  assert.equal(Core.whatsappLink('', '57', 'x'), '');
});

test('isBirthday y normalizeText', () => {
  assert.equal(Core.isBirthday('1995-12-17', '2026-12-17'), true);
  assert.equal(Core.isBirthday('1995-12-18', '2026-12-17'), false);
  assert.equal(Core.isBirthday('', '2026-12-17'), false);
  assert.equal(Core.normalizeText('José Ñandú'), 'jose nandu');
});
