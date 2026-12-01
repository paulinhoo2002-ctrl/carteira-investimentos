'use strict';
// SM189.77B: resultado realizado de vendas por reprodução do histórico completo (sem schema novo).
// Só é calculado com cobertura COMPLETE; sem ela o resultado realizado fica indisponível.
const assert = require('node:assert/strict');
const test = require('node:test');
const { realizedFromHistory } = require('../position-reconciliation.js');

const T = 'SUZB3';
const buy = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'compra', date, qty, price, ...extra });
const sale = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'venda', date, qty, price, reconciliationStatus: '', ...extra });
const B1 = buy('7000', '2026-08-05', 21, 42.85);
const B2 = buy('7001', '2026-08-14', 15, 634.95 / 15);

test('venda parcial resolvida: custo baixado R$ 426,33 e resultado realizado R$ 23,67 (antes de taxas)', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, sale('7002', '2026-08-20', 10, 45)], coverage: 'COMPLETE' });
  assert.equal(r.status, 'CONFIRMED');
  assert.equal(r.sales.length, 1);
  assert.equal(r.sales[0].soldCost, 426.33);
  assert.equal(r.sales[0].proceeds, 450);
  assert.equal(r.sales[0].realized, 23.67);
  assert.equal(r.sales[0].feesKnown, false, 'taxas desconhecidas: resultado antes de taxas');
  assert.equal(r.realizedTotal, 23.67);
});

test('venda total resolvida: custo baixado R$ 1.534,80 e resultado realizado R$ 49,20', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, sale('7003', '2026-08-25', 36, 44)], coverage: 'COMPLETE' });
  assert.equal(r.status, 'CONFIRMED');
  assert.equal(r.sales[0].soldCost, 1534.80);
  assert.equal(r.sales[0].realized, 49.20);
});

test('taxas conhecidas reduzem o resultado realizado', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, sale('7002', '2026-08-20', 10, 45, { fees: 2.5 })], coverage: 'COMPLETE' });
  assert.equal(r.sales[0].feesKnown, true);
  assert.equal(r.sales[0].realized, 21.17);
});

test('taxa de compra integra custo vendido e resultado permanece antes de taxas quando custo de aquisição incompleto', () => {
  const known = realizedFromHistory({
    ticker: T,
    movements: [buy('7100', '2026-08-05', 10, 10, { fees: 5 }), sale('7101', '2026-08-20', 4, 12, { fees: 2 })],
    coverage: 'COMPLETE',
  });
  assert.equal(known.sales[0].soldCost, 42);
  assert.equal(known.sales[0].realized, 4);
  assert.equal(known.sales[0].feesKnown, true);

  const unknown = realizedFromHistory({
    ticker: T,
    movements: [buy('7102', '2026-08-05', 10, 10), sale('7103', '2026-08-20', 4, 12, { fees: 0 })],
    coverage: 'COMPLETE',
  });
  assert.equal(unknown.sales[0].realized, 8);
  assert.equal(unknown.sales[0].feesKnown, false);
});

test('mesmo resultado não é contado duas vezes (venda repetida pelo mesmo id)', () => {
  const v = sale('7002', '2026-08-20', 10, 45);
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, v, { ...v }], coverage: 'COMPLETE' });
  assert.equal(r.sales.length, 1);
  assert.equal(r.realizedTotal, 23.67);
});

test('venda ainda pendente não entra no resultado realizado e torna o total incompleto', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, sale('7002', '2026-08-20', 10, 45, { reconciliationStatus: 'PENDING_RECONCILIATION' })], coverage: 'COMPLETE' });
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'SALE_PENDING_RECONCILIATION');
  assert.equal(r.sales.length, 0);
  assert.equal(r.realizedTotal, null, 'sem valor confirmado: nunca zero');
});

test('histórico sem cobertura completa: resultado realizado indisponível, nunca zero', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2, sale('7002', '2026-08-20', 10, 45)], coverage: 'PARTIAL' });
  assert.equal(r.status, 'UNKNOWN');
  assert.equal(r.reason, 'HISTORY_NOT_COMPLETE');
  assert.equal(r.realizedTotal, null);
});

test('campo desconhecido na venda: indisponível', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, sale('7002', '2026-08-20', null, 45)], coverage: 'COMPLETE' });
  assert.equal(r.status, 'UNKNOWN');
  assert.equal(r.realizedTotal, null);
});

test('venda acima do saldo reconstruído é INCOMPLETE, não posição negativa', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, sale('7002', '2026-08-20', 50, 45)], coverage: 'COMPLETE' });
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'SALE_EXCEEDS_HISTORY');
});

test('sem vendas: resultado realizado conhecido é zero de fato (não há venda), posição preservada', () => {
  const r = realizedFromHistory({ ticker: T, movements: [B1, B2], coverage: 'COMPLETE' });
  assert.equal(r.status, 'CONFIRMED');
  assert.equal(r.sales.length, 0);
  assert.equal(r.realizedTotal, 0);
});
