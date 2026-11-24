'use strict';
// SM189.76: contratos do motor para resolução explícita de venda pendente e criação controlada de posição.
const assert = require('node:assert/strict');
const test = require('node:test');
const { resolvePendingSale, createPositionFromHistory } = require('../position-reconciliation.js');

const T = 'SUZB3';
const buy = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'compra', date, qty, price, ...extra });
const sale = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'venda', date, qty, price, reconciliationStatus: 'PENDING_RECONCILIATION', ...extra });
const B1 = buy('7000', '2026-08-05', 21, 42.85);
const B2 = buy('7001', '2026-08-14', 15, 634.95 / 15);
// Base confirmada: 36 ações, R$ 1.534,80, incluindo as duas compras.
const BASE_36 = { version: 1, walletId: null, ticker: T, origin: 'MANUAL', asOfDate: '2026-08-14', quantity: 36, totalCost: 1534.80, coverage: 'PARTIAL', incorporatedMovementIds: ['7000', '7001'] };

test('venda parcial: 36 → 26, custo baixado proporcional ao custo médio exato, sem baixa duplicada', () => {
  const v = sale('7002', '2026-08-20', 10, 45);
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7002' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.before.qty, 36);
  assert.equal(r.after.qty, 26);
  assert.equal(r.soldCost, 426.33, 'custo baixado das 10 unidades');
  assert.equal(r.after.cost, 1108.47, 'custo remanescente das 26 unidades');
  assert.equal(r.realized, 23.67, 'receita 450,00 − custo 426,33');
  assert.equal(r.feesKnown, false, 'taxas não informadas são declaradas, não inventadas');
  assert.deepEqual(r.baseline.incorporatedMovementIds, ['7000', '7001', '7002']);
  assert.equal(r.baseline.quantity, 26);
});

test('venda parcial com taxas informadas reduz o resultado realizado', () => {
  const v = sale('7002', '2026-08-20', 10, 45, { fees: 2.5 });
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7002' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.feesKnown, true);
  assert.equal(r.realized, 21.17, '450,00 − 2,50 − 426,33');
});

test('venda total: quantidade e custo zerados, histórico preservado, nenhuma posição negativa', () => {
  const v = sale('7003', '2026-08-25', 36, 44);
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7003' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.after.qty, 0);
  assert.equal(r.after.cost, 0);
  assert.equal(r.soldCost, 1534.80);
  assert.equal(r.realized, 49.20, '36 × 44,00 = 1.584,00 − 1.534,80');
  assert.equal(r.baseline.incorporatedMovementIds.length, 3, 'todas as operações continuam registradas');
});

test('venda acima do saldo conhecido é recusada sem alterar a base', () => {
  const v = sale('7004', '2026-08-20', 40, 45);
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7004' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'SALE_EXCEEDS_AVAILABLE');
});

test('venda com operação anterior pendente (fora da ordem cronológica) é recusada', () => {
  const base = { ...BASE_36, quantity: 21, totalCost: 899.85, asOfDate: '2026-08-05', incorporatedMovementIds: ['7000'] };
  const v = sale('7005', '2026-08-20', 5, 45);
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: base, saleId: '7005' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'EARLIER_OPERATION_PENDING', 'a compra de 14/08 ainda não foi aplicada');
});

test('histórico incompleto (base sem prova) impede a resolução', () => {
  const v = sale('7006', '2026-08-20', 5, 45);
  const r = resolvePendingSale({ ticker: T, movements: [B1, v], baseline: null, saleId: '7006' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_BASELINE');
});

test('venda já resolvida não gera nova baixa (idempotência)', () => {
  const v = sale('7002', '2026-08-20', 10, 45);
  const first = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7002' });
  const again = resolvePendingSale({ ticker: T, movements: [B1, B2, { ...v, reconciliationStatus: '' }], baseline: first.baseline, saleId: '7002' });
  assert.equal(again.ok, false);
  assert.equal(again.error, 'SALE_ALREADY_RESOLVED');
  assert.equal(again.baseline, first.baseline, 'base inalterada');
});

test('venda que não está pendente não é resolvida por este caminho', () => {
  const v = sale('7002', '2026-08-20', 10, 45, { reconciliationStatus: '' });
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7002' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'SALE_NOT_PENDING');
});

test('venda com data em dd/mm/aaaa é ordenada corretamente frente às compras', () => {
  const v = sale('7007', '20/08/2026', 10, 45);
  const r = resolvePendingSale({ ticker: T, movements: [B1, B2, v], baseline: BASE_36, saleId: '7007' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.after.qty, 26);
});

test('criação de posição: histórico só com compras comprovadas gera quantidade, custo e preço médio exatos', () => {
  const r = createPositionFromHistory({ ticker: T, movements: [B1, B2], existingAssets: [], confirmedComplete: true });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.asset.qty, 36);
  assert.equal(r.asset.avg_price, 42.63, 'valor de exibição');
  assert.equal(r.asset.avg_exact > 42.633 && r.asset.avg_exact < 42.634, true, 'preço médio exato preservado');
  assert.equal(r.asset.reconciliationBaseline.coverage, 'COMPLETE');
  assert.deepEqual(r.asset.reconciliationBaseline.incorporatedMovementIds, ['7000', '7001']);
});

test('criação de posição exige confirmação de histórico completo', () => {
  const r = createPositionFromHistory({ ticker: T, movements: [B1], existingAssets: [], confirmedComplete: false });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'HISTORY_NOT_CONFIRMED');
});

test('criação de posição é recusada se já existe posição para o ativo (sem duplicidade)', () => {
  const r = createPositionFromHistory({ ticker: T, movements: [B1], existingAssets: [{ ticker: T, qty: 21 }], confirmedComplete: true });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'ASSET_ALREADY_EXISTS');
});

test('criação de posição é recusada com venda no histórico (exige resolução própria)', () => {
  const r = createPositionFromHistory({ ticker: T, movements: [B1, sale('7002', '2026-08-20', 5, 45)], existingAssets: [], confirmedComplete: true });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'HISTORY_HAS_SALES');
});

test('criação de posição é recusada com quantidade ou preço desconhecidos (nunca zero)', () => {
  const r = createPositionFromHistory({ ticker: T, movements: [buy('7010', '2026-08-05', null, 42)], existingAssets: [], confirmedComplete: true });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'MOVEMENT_FIELDS_UNKNOWN');
});
