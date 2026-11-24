'use strict';
// SM189.74: contratos do motor de conciliação. Puro, sem efeito colateral.
// Regras em docs/ai/SM189-74-RECONCILIATION-DESIGN.md.
const assert = require('node:assert/strict');
const test = require('node:test');
const { reconcileTicker, applyConfirmedBaseline } = require('../position-reconciliation.js');

const T = 'SUZB3';
const buy = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'compra', date, qty, price, ...extra });
const sell = (id, date, qty, price, extra = {}) => ({ id, ticker: T, operation: 'venda', date, qty, price, ...extra });
const B1 = buy('7000', '2026-08-05', 21, 42.85);     // 899,85
const B2 = buy('7001', '2026-08-14', 15, 634.95 / 15); // 634,95
const BASE_05 = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };

test('primeira compra de ativo novo com histórico comprovado vira posição completa', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: null, baseline: null, historyStart: '2026-08-05' });
  assert.equal(r.status, 'CONSISTENT');
  assert.equal(r.proposed.qty, 21);
  assert.equal(r.proposed.cost, 899.85);
  assert.equal(r.proposed.avg_price, 42.85);
});

test('ativo novo sem histórico comprovado não vira posição completa', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: null, baseline: null, historyStart: null });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.equal(r.proposed, null);
});

test('segunda compra sem base comprovada fica PENDING e não altera a posição existente', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1, B2], position: { qty: 21, avg_price: 42.85 }, baseline: null });
  assert.equal(r.status, 'PENDING_RECONCILIATION');
  assert.equal(r.reason, 'NO_BASELINE');
  assert.deepEqual(r.pendingIds.sort(), ['7000', '7001']);
  assert.equal(r.proposed, null);
  assert.equal(r.positionQty, 21, 'posição preservada');
});

test('compra já incorporada à base não é aplicada de novo', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: { qty: 21 }, baseline: BASE_05 });
  assert.deepEqual(r.incorporatedIds, ['7000']);
  assert.deepEqual(r.pendingIds, []);
  assert.equal(r.proposed.qty, 21, 'quantidade da base sem somar a compra de novo');
  assert.equal(r.status, 'CONSISTENT');
});

test('compra posterior à base e ainda não incorporada fica pendente e é calculada, não aplicada', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1, B2], position: { qty: 21 }, baseline: BASE_05 });
  assert.deepEqual(r.pendingIds, ['7001']);
  assert.equal(r.status, 'PENDING_RECONCILIATION');
  assert.equal(r.proposed.qty, 36);
  assert.equal(r.proposed.cost, 1534.80);
  assert.equal(r.proposed.avg_price, 42.63);
  assert.equal(r.positionQty, 21, 'a posição atual só muda com confirmação explícita');
});

test('posição manual sem base continua preservada e pendente', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: { qty: 21, source: 'manual', avg_price: 42.85 }, baseline: null });
  assert.equal(r.status, 'PENDING_RECONCILIATION');
  assert.equal(r.positionQty, 21);
});

test('posição importada sem base continua preservada e pendente', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: { qty: 21, source: 'import', avg_price: 42.85 }, baseline: null });
  assert.equal(r.status, 'PENDING_RECONCILIATION');
  assert.equal(r.positionQty, 21);
});

test('lançamento anterior à data-base que não está listado como incorporado torna o histórico INCOMPLETE', () => {
  const antigo = buy('6000', '2026-07-01', 10, 40);
  const r = reconcileTicker({ ticker: T, movements: [antigo, B1], position: { qty: 21 }, baseline: BASE_05 });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.deepEqual(r.unresolvedIds, ['6000'], 'não presume que a compra antiga está ausente nem presente');
  assert.equal(r.proposed, null);
});

test('venda parcial reduz quantidade e custo pelo custo médio e informa resultado realizado', () => {
  const v = sell('7002', '2026-08-20', 10, 45);
  const base = { asOfDate: '2026-08-14', quantity: 36, totalCost: 1534.80, incorporatedMovementIds: ['7000', '7001'], provenance: 'USER_CONFIRMED' };
  const r = reconcileTicker({ ticker: T, movements: [B1, B2, v], position: { qty: 36 }, baseline: base });
  assert.equal(r.proposed.qty, 26);
  assert.equal(r.proposed.cost, 1108.47);
  assert.equal(r.realized, 23.67);
  assert.equal(r.status, 'PENDING_RECONCILIATION');
});

test('venda total encerra a posição e preserva o histórico de operações', () => {
  const base = { asOfDate: '2026-08-14', quantity: 36, totalCost: 1534.80, incorporatedMovementIds: ['7000', '7001'], provenance: 'USER_CONFIRMED' };
  const v = sell('7003', '2026-08-25', 36, 44);
  const r = reconcileTicker({ ticker: T, movements: [B1, B2, v], position: { qty: 36 }, baseline: base });
  assert.equal(r.proposed.qty, 0);
  assert.equal(r.proposed.cost, 0);
  assert.equal(r.movementCount, 3, 'operações passadas não são apagadas');
});

test('venda acima do saldo conhecido é INCOMPLETE_HISTORY, nunca posição negativa', () => {
  const v = sell('7004', '2026-08-20', 50, 45);
  const r = reconcileTicker({ ticker: T, movements: [B1, v], position: null, baseline: null, historyStart: '2026-08-05' });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.equal(r.proposed, null);
});

test('venda sem nenhuma posição nem base comprovada é INCOMPLETE_HISTORY', () => {
  const v = sell('7005', '2026-08-20', 5, 45);
  const r = reconcileTicker({ ticker: T, movements: [v], position: null, baseline: null, historyStart: null });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
});

test('importação duplicada (mesmo id) é contada uma vez', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1, B1, buy('7001', '2026-08-14', 15, 634.95 / 15)], position: null, baseline: null, historyStart: '2026-08-05' });
  assert.equal(r.proposed.qty, 36);
  assert.equal(r.duplicateCount, 1);
});

test('sincronização repetida não duplica: aplicar a confirmação duas vezes produz o mesmo estado', () => {
  const confirmed = { asOfDate: '2026-08-14', quantity: 36, totalCost: 1534.80, incorporatedMovementIds: ['7000', '7001'], provenance: 'USER_CONFIRMED' };
  const movs = [B1, B2];
  const first = applyConfirmedBaseline({ ticker: T, movements: movs, baseline: BASE_05, confirmedIds: ['7001'] });
  const second = applyConfirmedBaseline({ ticker: T, movements: movs, baseline: first.baseline, confirmedIds: ['7001'] });
  assert.deepEqual(second.baseline, first.baseline, 'segunda aplicação não muda a base');
  assert.equal(first.baseline.quantity, 36);
  assert.equal(first.baseline.totalCost, 1534.80);
  const check = reconcileTicker({ ticker: T, movements: movs, position: { qty: 36 }, baseline: second.baseline });
  assert.equal(check.status, 'CONSISTENT');
  assert.equal(check.proposed.qty, 36);
  void confirmed;
});

test('recarregamento: estado serializado e recarregado produz a mesma avaliação', () => {
  const movs = [B1, B2];
  const once = reconcileTicker({ ticker: T, movements: movs, position: { qty: 21 }, baseline: BASE_05 });
  const reloaded = JSON.parse(JSON.stringify({ movs, baseline: BASE_05, position: { qty: 21 } }));
  const again = reconcileTicker({ ticker: T, movements: reloaded.movs, position: reloaded.position, baseline: reloaded.baseline });
  assert.deepEqual(again, once);
});

test('múltiplas carteiras: só lançamentos da carteira informada entram na avaliação', () => {
  const outra = buy('8000', '2026-08-10', 100, 40, { walletId: 'outra' });
  const r = reconcileTicker({ ticker: T, walletId: 'principal', movements: [B1, outra], position: null, baseline: null, historyStart: '2026-08-05' });
  assert.equal(r.proposed.qty, 21);
  assert.equal(r.movementCount, 1);
});

test('dado desconhecido (quantidade ausente) vira INCOMPLETE_HISTORY e nunca zero', () => {
  const sem = buy('7010', '2026-08-14', null, 42.33);
  const r = reconcileTicker({ ticker: T, movements: [B1, sem], position: { qty: 21 }, baseline: BASE_05 });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.deepEqual(r.unresolvedIds, ['7010']);
  assert.equal(r.proposed, null);
});

test('arredondamento monetário em centavos: 634,95 / 15 não gera erro de ponto flutuante no custo', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1, B2], position: { qty: 21 }, baseline: BASE_05 });
  assert.equal(r.proposed.cost, 1534.80);
  assert.equal(Number.isInteger(Math.round(r.proposed.cost * 100)), true);
});

test('avaliação não altera as entradas', () => {
  const movs = JSON.parse(JSON.stringify([B1, B2]));
  const base = JSON.parse(JSON.stringify(BASE_05));
  const pos = { qty: 21 };
  const snap = JSON.stringify({ movs, base, pos });
  reconcileTicker({ ticker: T, movements: movs, position: pos, baseline: base });
  assert.equal(JSON.stringify({ movs, base, pos }), snap);
});

test('confirmação parcial: aplica apenas o prefixo confirmado em ordem de data e mantém as demais pendentes', () => {
  const b3 = buy('7002', '2026-08-20', 4, 40);
  const base = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };
  const r = applyConfirmedBaseline({ ticker: T, movements: [B1, B2, b3], baseline: base, confirmedIds: ['7001'] });
  assert.equal(r.error, null);
  assert.equal(r.baseline.quantity, 36);
  assert.deepEqual(r.baseline.incorporatedMovementIds, ['7000', '7001']);
  const after = reconcileTicker({ ticker: T, movements: [B1, B2, b3], position: { qty: 36 }, baseline: r.baseline });
  assert.deepEqual(after.pendingIds, ['7002'], 'a compra de 20/08 continua pendente');
});

test('confirmação parcial fora de ordem é recusada: não pula uma pendência anterior', () => {
  const b3 = buy('7002', '2026-08-20', 4, 40);
  const base = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };
  const r = applyConfirmedBaseline({ ticker: T, movements: [B1, B2, b3], baseline: base, confirmedIds: ['7002'] });
  assert.equal(r.error, 'CONFIRMATION_NOT_IN_DATE_ORDER');
  assert.equal(r.baseline, base, 'base inalterada');
});

test('lançamento marcado como pendente de reconciliação do app não entra no cálculo da proposta', () => {
  const base = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };
  const pend = buy('7003', '2026-08-14', 15, 42.33, { reconciliationStatus: 'PENDING_RECONCILIATION' });
  const r = reconcileTicker({ ticker: T, movements: [B1, pend], position: { qty: 21 }, baseline: base });
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.equal(r.reason, 'SOURCE_PENDING_RECONCILIATION');
  assert.deepEqual(r.unresolvedIds, ['7003']);
  assert.equal(r.proposed, null);
});

test('datas de venda em dd/mm/aaaa são ordenadas como aaaa-mm-dd (confirmação parcial respeita a ordem)', () => {
  const base = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };
  const venda = { id: '7009', ticker: T, operation: 'venda', date: '20/08/2026', qty: 5, price: 45 };
  const compra = buy('7002', '2026-08-14', 15, 42.33);
  const r = reconcileTicker({ ticker: T, movements: [venda, compra], position: { qty: 21 }, baseline: base });
  assert.deepEqual(r.pendingIds, ['7002', '7009'], 'compra de 14/08 vem antes da venda de 20/08');
});
