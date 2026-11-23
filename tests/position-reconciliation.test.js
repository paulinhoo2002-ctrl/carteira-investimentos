'use strict';
// SM189.73: contratos do diagnóstico de conciliação Lançamentos x Posição (somente leitura).
const assert = require('node:assert/strict');
const test = require('node:test');
const { evaluateTicker, evaluatePortfolio } = require('../position-reconciliation.js');

const buy = (id, date, qty, price, extra = {}) => ({ id, ticker: 'SUZB3', operation: 'compra', date, qty, price, ...extra });
const sell = (id, date, qty, price, extra = {}) => ({ id, ticker: 'SUZB3', operation: 'venda', date, qty, price, ...extra });
const COMPLETE = { costBasis: 'COMPLETE', history: { status: 'COMPLETE' } };
const SUZB3_BUYS = [buy(1, '2026-08-05', 21, 42.85), buy(2, '2026-08-14', 15, 42.33)];

test('caso SUZB3: duas compras somam 36 e a posição tem 21; sem cobertura comprovada o estado é INCOMPLETE, não DIVERGENT', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty: 21 }, coverage: null });
  assert.equal(r.derivedQty, 36);
  assert.equal(r.positionQty, 21);
  assert.equal(r.difference, 15);
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'HISTORY_COVERAGE_UNPROVEN');
});

test('caso SUZB3 com cobertura completa comprovada: DIVERGENT com diferença de 15 unidades', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty: 21 }, coverage: COMPLETE });
  assert.equal(r.status, 'DIVERGENT');
  assert.equal(r.difference, 15);
  assert.equal(r.reason, 'QUANTITY_MISMATCH');
});

test('quantidades iguais com cobertura completa: CONSISTENT', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty: 36 }, coverage: COMPLETE });
  assert.equal(r.status, 'CONSISTENT');
  assert.equal(r.difference, 0);
});

test('quantidades iguais sem cobertura comprovada não viram CONSISTENT', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty: 36 }, coverage: null });
  assert.notEqual(r.status, 'CONSISTENT');
  assert.equal(r.status, 'INCOMPLETE');
});

test('venda parcial reduz a quantidade derivada; posição coerente fica CONSISTENT', () => {
  const movs = [...SUZB3_BUYS, sell(3, '2026-09-01', 10, 45)];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: { qty: 26 }, coverage: COMPLETE });
  assert.equal(r.derivedQty, 26);
  assert.equal(r.status, 'CONSISTENT');
});

test('venda total sem posição: encerrada e CONSISTENT, histórico preservado (movementCount)', () => {
  const movs = [buy(1, '2026-08-05', 10, 40), sell(2, '2026-09-01', 10, 45)];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: null, coverage: COMPLETE });
  assert.equal(r.derivedQty, 0);
  assert.equal(r.status, 'CONSISTENT');
  assert.equal(r.reason, 'POSITION_CLOSED_HISTORY_PRESERVED');
  assert.equal(r.movementCount, 2, 'operações passadas não são apagadas da avaliação');
});

test('posição ausente com quantidade derivada positiva: DIVERGENT com posição null, não zero', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: null, coverage: COMPLETE });
  assert.equal(r.status, 'DIVERGENT');
  assert.equal(r.positionQty, null);
  assert.equal(r.difference, null);
});

test('lançamento pendente de reconciliação fica fora da quantidade e torna o estado INCOMPLETE', () => {
  const movs = [...SUZB3_BUYS, buy(3, '2026-08-20', 5, 41, { reconciliationStatus: 'PENDING_RECONCILIATION' })];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: { qty: 36 }, coverage: COMPLETE });
  assert.equal(r.derivedQty, 36);
  assert.equal(r.pendingCount, 1);
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'PENDING_RECONCILIATION');
});

test('lançamento duplicado pelo mesmo id é contado uma vez (importação repetida não duplica)', () => {
  const movs = [...SUZB3_BUYS, buy(2, '2026-08-14', 15, 42.33)];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: { qty: 36 }, coverage: COMPLETE });
  assert.equal(r.derivedQty, 36);
  assert.equal(r.duplicateCount, 1);
  assert.equal(r.status, 'CONSISTENT');
});

test('campo desconhecido (quantidade ausente) vira INCOMPLETE e nunca zero', () => {
  const movs = [buy(1, '2026-08-05', 21, 42.85), buy(2, '2026-08-14', null, 42.33)];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: { qty: 21 }, coverage: COMPLETE });
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'MOVEMENT_FIELDS_UNKNOWN');
  assert.equal(r.derivedQty, 21);
});

test('venda acima do histórico é INCOMPLETE (histórico incompleto), não divergência', () => {
  const movs = [buy(1, '2026-08-05', 5, 40), sell(2, '2026-09-01', 10, 45)];
  const r = evaluateTicker({ ticker: 'SUZB3', movements: movs, position: { qty: 0 }, coverage: COMPLETE });
  assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.reason, 'SALE_EXCEEDS_HISTORY');
});

test('sem lançamentos e sem posição: UNKNOWN, não CONSISTENT', () => {
  const r = evaluateTicker({ ticker: 'XXXX3', movements: [], position: null, coverage: COMPLETE });
  assert.equal(r.status, 'UNKNOWN');
  assert.equal(r.reason, 'NO_MOVEMENTS');
});

test('avaliação da carteira inteira reporta cada ação sem alterar as entradas', () => {
  const aportes = JSON.parse(JSON.stringify(SUZB3_BUYS));
  const assets = [{ ticker: 'SUZB3', qty: 21, avg_price: 42.85 }];
  const before = JSON.stringify({ aportes, assets });
  const rows = evaluatePortfolio({ aportes, assets, coverageByTicker: {} });
  assert.equal(JSON.stringify({ aportes, assets }), before, 'entradas não foram alteradas');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].ticker, 'SUZB3');
  assert.equal(rows[0].status, 'INCOMPLETE');
});
