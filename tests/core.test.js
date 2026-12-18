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

test('stockStatus', () => {
  assert.equal(Core.stockStatus({ stock: 0, minStock: 3 }), 'agotado');
  assert.equal(Core.stockStatus({ stock: -1, minStock: 3 }), 'agotado');
  assert.equal(Core.stockStatus({ stock: 3, minStock: 3 }), 'bajo');
  assert.equal(Core.stockStatus({ stock: 4, minStock: 3 }), 'ok');
  assert.equal(Core.stockStatus({ stock: 1, minStock: 0 }), 'ok');
});

test('saleTotal y productLabel', () => {
  assert.equal(Core.saleTotal([{ qty: 2, price: 55000 }, { qty: 1, price: 25000 }]), 135000);
  assert.equal(Core.saleTotal([]), 0);
  assert.equal(Core.productLabel({ name: 'Camiseta Tigre', variant: 'Talla M' }), 'Camiseta Tigre · Talla M');
  assert.equal(Core.productLabel({ name: 'Gorra', variant: '' }), 'Gorra');
});

test('validateSale: stock, cantidades y líneas repetidas', () => {
  const products = [{ id: 'a', name: 'Whey', stock: 3 }, { id: 'b', name: 'Camiseta', variant: 'M', stock: 1 }];
  assert.equal(Core.validateSale([{ productId: 'a', qty: 3, price: 1000 }], products), '');
  assert.match(Core.validateSale([{ productId: 'a', qty: 4, price: 1000 }], products), /No hay suficiente stock de Whey \(disponible: 3\)/);
  // dos líneas del mismo producto se suman
  assert.match(Core.validateSale([{ productId: 'a', qty: 2, price: 1 }, { productId: 'a', qty: 2, price: 1 }], products), /suficiente stock/);
  assert.match(Core.validateSale([{ productId: 'b', qty: 2, price: 1 }], products), /Camiseta · M/);
  assert.match(Core.validateSale([{ productId: 'a', qty: 0, price: 1 }], products), /mayor a 0/);
  assert.match(Core.validateSale([{ productId: 'a', qty: 1.5, price: 1 }], products), /entero/);
  assert.match(Core.validateSale([{ productId: 'zzz', qty: 1, price: 1 }], products), /ya no existe/);
  assert.match(Core.validateSale([{ productId: 'a', qty: 1, price: -5 }], products), /precio/);
});
