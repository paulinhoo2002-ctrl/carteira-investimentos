'use strict';
// SM189.74: contratos do motor de conciliação. Puro, sem efeito colateral.
// Regras em docs/ai/SM189-74-RECONCILIATION-DESIGN.md.
const assert = require('node:assert/strict');
const test = require('node:test');
const { reconcileTicker, applyConfirmedBaseline, createPositionFromHistory, recalculateCompleteHistory, resolvePendingSale } = require('../position-reconciliation.js');
const { parseBaseline } = require('../position-baseline.js');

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

test('histórico completo confirmado com venda parcial reconstitui somente a posição remanescente', () => {
  const sale = sell('7002', '2026-08-20', 10, 45);
  const created = createPositionFromHistory({ ticker: T, movements: [B1, B2, sale], confirmedComplete: true });
  assert.equal(created.ok, true, created.error);
  assert.equal(created.asset.qty, 26);
  assert.equal(created.asset.reconciliationBaseline.totalCost, 1108.47);
  assert.equal(created.asset.reconciliationBaseline.historyProof.events.length, 3);
  const reconciled = reconcileTicker({ ticker: T, movements: [B1, B2, sale], position: created.asset, baseline: created.asset.reconciliationBaseline });
  assert.equal(reconciled.status, 'CONSISTENT');
  assert.equal(reconciled.proposed.qty, 26);
});

test('histórico completo confirmado com venda acima do saldo continua bloqueado', () => {
  const sale = sell('7002', '2026-08-20', 50, 45);
  const created = createPositionFromHistory({ ticker: T, movements: [B1, sale], confirmedComplete: true });
  assert.equal(created.ok, false);
  assert.equal(created.error, 'SALE_EXCEEDS_HISTORY');
});

test('segunda compra sem base comprovada fica PENDING e não altera a posição existente', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1, B2], position: { qty: 21, avg_price: 42.85 }, baseline: null });
  assert.equal(r.status, 'PENDING_RECONCILIATION');
  assert.equal(r.reason, 'NO_BASELINE');
  assert.deepEqual(r.pendingIds.sort(), ['7000', '7001']);
  assert.equal(r.proposed, null);
  assert.equal(r.positionQty, 21, 'posição preservada');
});

test('ids incorporados sem prova do conteúdo não declaram a posição CONSISTENT', () => {
  const r = reconcileTicker({ ticker: T, movements: [B1], position: { qty: 21 }, baseline: BASE_05 });
  assert.deepEqual(r.incorporatedIds, ['7000']);
  assert.deepEqual(r.pendingIds, []);
  assert.equal(r.proposed.qty, 21, 'quantidade da base sem somar a compra de novo');
  assert.equal(r.status, 'INCOMPLETE_HISTORY');
  assert.equal(r.reason, 'BASELINE_CONTENT_UNVERIFIED');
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
  const movs = [B1, B2];
  const first = applyConfirmedBaseline({ ticker: T, movements: movs, baseline: BASE_05, confirmedIds: ['7001'] });
  const second = applyConfirmedBaseline({ ticker: T, movements: movs, baseline: first.baseline, confirmedIds: ['7001'] });
  assert.deepEqual(second.baseline, first.baseline, 'segunda aplicação não muda a base');
  assert.equal(first.baseline.quantity, 36);
  assert.equal(first.baseline.totalCost, 1534.80);
  const check = reconcileTicker({ ticker: T, movements: movs, position: { qty: 36 }, baseline: second.baseline });
  assert.equal(check.status, 'INCOMPLETE_HISTORY');
  assert.equal(check.reason, 'BASELINE_CONTENT_UNVERIFIED');
  assert.equal(check.proposed.qty, 36);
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
  assert.equal(Math.round(r.proposed.cost * 100), 153480);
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
  const r = reconcileTicker({ ticker: T, movements: [venda, compra, B1], position: { qty: 21 }, baseline: base });
  assert.deepEqual(r.pendingIds, ['7002', '7009'], 'compra de 14/08 vem antes da venda de 20/08');
});

function completePosition(movements = [B1, B2]) {
  return createPositionFromHistory({ ticker: T, movements, confirmedComplete: true }).asset;
}

test('posição criada com confirmação completa guarda prova de conteúdo e arredondamento financeiro', () => {
  const asset = completePosition();
  assert.equal(asset.qty, 36);
  assert.equal(asset.reconciliationBaseline.totalCost, 1534.80);
  assert.equal(asset.avg_exact, 42.63333333333333);
  assert.equal(asset.reconciliationBaseline.historyProof.complete, true);
  assert.equal(parseBaseline(asset.reconciliationBaseline).ok, true);
  const check = reconcileTicker({ ticker: T, movements: [B1, B2], position: asset, baseline: asset.reconciliationBaseline });
  assert.equal(check.status, 'CONSISTENT');
  const marketValue = asset.qty * 53.44;
  assert.equal(marketValue, 1923.84);
  assert.equal(Math.round((marketValue - asset.reconciliationBaseline.totalCost) * 100) / 100, 389.04);
  assert.equal(Math.round((marketValue / asset.reconciliationBaseline.totalCost - 1) * 10000) / 100, 25.35);
});

test('histórico completo rejeita quantidade ausente ou inválida sem tratá-la como zero', () => {
  const asset = completePosition();
  for (const qty of [null, undefined, '', '   ', NaN, Infinity]) {
    const position = { ...asset, qty };
    const result = reconcileTicker({ ticker: T, movements: [B1, B2], position, baseline: asset.reconciliationBaseline });
    assert.equal(result.status, 'INCOMPLETE_HISTORY', `qty=${String(qty)}`);
    assert.equal(result.reason, 'POSITION_QUANTITY_UNVERIFIED', `qty=${String(qty)}`);
  }
});

test('histórico completo rejeita preço médio ausente ou inválido e mantém zero explícito distinto', () => {
  const asset = completePosition();
  for (const avg_price of [null, undefined, NaN, Infinity, '', '   ', -1]) {
    const result = reconcileTicker({
      ticker: T, movements: [B1, B2],
      position: { ...asset, avg_price, avg_exact: undefined }, baseline: asset.reconciliationBaseline,
    });
    assert.equal(result.status, 'INCOMPLETE_HISTORY', `avg_price=${String(avg_price)}`);
    assert.equal(result.reason, 'POSITION_COST_UNVERIFIED', `avg_price=${String(avg_price)}`);
  }
  const explicitZero = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: 0, avg_exact: undefined }, baseline: asset.reconciliationBaseline,
  });
  assert.equal(explicitZero.status, 'DIVERGENT');
  assert.equal(explicitZero.reason, 'POSITION_COST_MISMATCH');
});

test('custo médio explicitamente zero diverge mesmo se o histórico arredondar custo proposto a zero', () => {
  const tinyBuy = buy('7003', '2026-08-21', 1, 0.001);
  const created = createPositionFromHistory({ ticker: T, movements: [tinyBuy], confirmedComplete: true });
  assert.equal(created.ok, true, created.error);
  assert.equal(created.asset.qty, 1);
  assert.equal(created.asset.avg_exact, 0);
  const result = reconcileTicker({
    ticker: T,
    movements: [tinyBuy],
    position: { ...created.asset, avg_price: 0, avg_exact: 0 },
    baseline: created.asset.reconciliationBaseline,
  });
  assert.equal(result.proposed.avg_exact, 0);
  assert.equal(result.status, 'DIVERGENT');
  assert.equal(result.reason, 'POSITION_COST_MISMATCH');
});

test('histórico completo aceita strings numéricas e valida quantidade e preço médio', () => {
  const asset = completePosition();
  const numericStrings = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, qty: '36', avg_price: '42.63', avg_exact: undefined },
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(numericStrings.status, 'CONSISTENT');

  const missingAverage = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: null, avg_exact: undefined },
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(missingAverage.status, 'INCOMPLETE_HISTORY');
  assert.equal(missingAverage.reason, 'POSITION_COST_UNVERIFIED');

  const invalidAverageWithFallback = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: '42.63', avg_exact: NaN },
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(invalidAverageWithFallback.status, 'CONSISTENT');

  const zeroExactWithDisplayFallback = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: 42.63, avg_exact: 0 },
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(zeroExactWithDisplayFallback.status, 'CONSISTENT');

  const explicitZero = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: 0, avg_exact: undefined },
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(explicitZero.status, 'DIVERGENT');
  assert.equal(explicitZero.reason, 'POSITION_COST_MISMATCH');

  const divergentAverage = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, avg_price: 99, avg_exact: undefined }, baseline: asset.reconciliationBaseline,
  });
  assert.equal(divergentAverage.status, 'DIVERGENT');
  assert.equal(divergentAverage.reason, 'POSITION_COST_MISMATCH');

  const divergentQuantity = reconcileTicker({
    ticker: T, movements: [B1, B2],
    position: { ...asset, qty: 37, avg_price: null, avg_exact: undefined }, baseline: asset.reconciliationBaseline,
  });
  assert.equal(divergentQuantity.status, 'DIVERGENT');
  assert.equal(divergentQuantity.reason, 'POSITION_QUANTITY_MISMATCH');
});

test('histórico completo detecta mudança de conteúdo e exclusão de lançamento já incorporado', () => {
  const asset = completePosition();
  const edited = reconcileTicker({ ticker: T, movements: [B1, buy('7001', '2026-08-14', 10, 42.33)], position: asset, baseline: asset.reconciliationBaseline });
  assert.equal(edited.status, 'INCOMPLETE_HISTORY');
  assert.equal(edited.reason, 'INCORPORATED_MOVEMENT_CHANGED');
  const deleted = reconcileTicker({ ticker: T, movements: [B1], position: asset, baseline: asset.reconciliationBaseline });
  assert.equal(deleted.status, 'INCOMPLETE_HISTORY');
  assert.equal(deleted.reason, 'INCORPORATED_MOVEMENT_MISSING');
});

test('histórico completo recusa ID repetido, mesmo com payload idêntico, e status conflitante', () => {
  const asset = completePosition();
  const repeated = reconcileTicker({ ticker: T, movements: [B1, B2, { ...B2 }], position: asset, baseline: asset.reconciliationBaseline });
  assert.equal(repeated.status, 'INCOMPLETE_HISTORY');
  assert.equal(repeated.reason, 'DUPLICATE_MOVEMENT_ID');
  const statusConflict = reconcileTicker({
    ticker: T,
    movements: [B1, B2, { ...B2, reconciliationStatus: 'PENDING_RECONCILIATION' }],
    position: asset,
    baseline: asset.reconciliationBaseline,
  });
  assert.equal(statusConflict.status, 'INCOMPLETE_HISTORY');
  assert.equal(statusConflict.reason, 'DUPLICATE_MOVEMENT_CONFLICT');
  const creation = createPositionFromHistory({ ticker: T, movements: [B1, { ...B1 }], confirmedComplete: true });
  assert.equal(creation.ok, false);
  assert.equal(creation.error, 'DUPLICATE_MOVEMENT_ID');
});

test('prova detecta mudanças financeiras, data, ticker, operação, taxas e tipo', () => {
  const asset = completePosition();
  const variants = [
    buy('7001', '2026-08-14', 15, 42.34),
    buy('7001', '2026-08-15', 15, 42.33),
    { ...B2, operation: 'venda' },
    { ...B2, fees: 1 },
    { ...B2, type: 'FII' },
    { ...B2, ticker: 'ABEV3' },
  ];
  for (const changed of variants) {
    const movements = [B1, changed];
    const result = reconcileTicker({ ticker: T, movements, position: asset, baseline: asset.reconciliationBaseline });
    assert.equal(result.status, 'INCOMPLETE_HISTORY');
    assert.equal(result.reason, changed.ticker === 'ABEV3' ? 'INCORPORATED_MOVEMENT_MISSING' : 'INCORPORATED_MOVEMENT_CHANGED');
  }
});

test('compra nova com histórico completo é reaplicada uma vez, inclusive quando retroativa', () => {
  const asset = completePosition([B1]);
  const retroactive = buy('7001', '2026-08-01', 15, 42.33);
  const first = recalculateCompleteHistory({ ticker: T, movements: [B1, retroactive], baseline: asset.reconciliationBaseline, change: { type: 'ADD', id: '7001' } });
  assert.equal(first.ok, true, first.reason);
  assert.equal(first.proposed.qty, 36);
  assert.equal(first.proposed.cost, 1534.80);
  const second = recalculateCompleteHistory({ ticker: T, movements: [B1, retroactive], baseline: first.baseline });
  assert.equal(second.ok, true, second.reason);
  assert.equal(second.changed, false);
  assert.equal(second.proposed.qty, 36);
});

test('metadado de preço-teto não altera prova nem posição financeira', () => {
  const asset = completePosition();
  const metadataOnly = { ...B2, price_target: 55 };
  const result = recalculateCompleteHistory({ ticker: T, movements: [B1, metadataOnly], baseline: asset.reconciliationBaseline, change: { type: 'EDIT', id: '7001' } });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.changed, false);
  assert.equal(result.proposed.qty, 36);
  assert.equal(result.proposed.cost, 1534.80);
});

test('prova e recálculo permanecem limitados à carteira identificada', () => {
  const scopedB1 = { ...B1, walletId: 'principal' };
  const scopedB2 = { ...B2, walletId: 'principal' };
  const asset = createPositionFromHistory({ ticker: T, movements: [scopedB1], confirmedComplete: true }).asset;
  assert.equal(asset.reconciliationBaseline.walletId, 'principal');
  const added = { ...B2, id: '7001' };
  const otherWallet = { ...B2, id: '8999', walletId: 'outra' };
  const result = recalculateCompleteHistory({ ticker: T, movements: [scopedB1, added, otherWallet], baseline: asset.reconciliationBaseline, change: { type: 'ADD', id: '7001' } });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.proposed.qty, 36);
  assert.deepEqual(result.baseline.historyProof.events.map(event => event.walletId), ['principal', 'principal']);
  const invalid = parseBaseline({ ...result.baseline, historyProof: { ...result.baseline.historyProof, events: result.baseline.historyProof.events.map((event, index) => index ? { ...event, walletId: 'outra' } : event) } });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, 'BASELINE_HISTORY_EVENT_INVALID');
});

test('edição explícita e exclusão explícita reconstroem a posição completa', () => {
  const asset = completePosition();
  const edited = buy('7001', '2026-08-14', 10, 42.33);
  const editResult = recalculateCompleteHistory({ ticker: T, movements: [B1, edited], baseline: asset.reconciliationBaseline, change: { type: 'EDIT', id: '7001' } });
  assert.equal(editResult.ok, true, editResult.reason);
  assert.equal(editResult.proposed.qty, 31);
  assert.equal(editResult.proposed.cost, 1323.15);
  const deleteResult = recalculateCompleteHistory({ ticker: T, movements: [B1], baseline: asset.reconciliationBaseline, change: { type: 'DELETE', id: '7001' } });
  assert.equal(deleteResult.ok, true, deleteResult.reason);
  assert.equal(deleteResult.proposed.qty, 21);
  assert.equal(deleteResult.proposed.cost, 899.85);
});

test('rebase recusa corrupção não autorizada, tipo incompatível e duplicata conflitante', () => {
  const asset = completePosition();
  const changed = buy('7001', '2026-08-14', 10, 42.33);
  const noAuthorization = recalculateCompleteHistory({ ticker: T, movements: [B1, changed], baseline: asset.reconciliationBaseline });
  assert.equal(noAuthorization.ok, false);
  assert.equal(noAuthorization.reason, 'UNAUTHORIZED_MOVEMENT_CHANGE');
  const rf = buy('7001', '2026-08-14', 15, 42.33, { type: 'Renda Fixa' });
  const wrongType = recalculateCompleteHistory({ ticker: T, movements: [B1, rf], baseline: asset.reconciliationBaseline, change: { type: 'EDIT', id: '7001' } });
  assert.equal(wrongType.ok, false);
  assert.equal(wrongType.reason, 'UNSUPPORTED_ASSET_TYPE');
  const conflictingDuplicate = reconcileTicker({ ticker: T, movements: [B1, B2, buy('7001', '2026-08-14', 14, 42.33)], position: asset, baseline: asset.reconciliationBaseline });
  assert.equal(conflictingDuplicate.status, 'INCOMPLETE_HISTORY');
  assert.equal(conflictingDuplicate.reason, 'DUPLICATE_MOVEMENT_CONFLICT');
});

test('venda confirmada entra na prova e remoção explícita restaura quantidade e custo anteriores', () => {
  const asset = completePosition();
  const sale = sell('7010', '2026-08-20', 10, 45, { reconciliationStatus: 'PENDING_RECONCILIATION', fees: 0.25 });
  const resolved = resolvePendingSale({ ticker: T, movements: [B1, B2, sale], baseline: asset.reconciliationBaseline, saleId: '7010' });
  assert.equal(resolved.ok, true, resolved.error);
  assert.equal(resolved.baseline.quantity, 26);
  assert.equal(resolved.baseline.totalCost, 1108.47);
  assert.equal(resolved.realized, 23.42, 'resultado líquido das taxas conhecidas; R$ 23,67 antes de R$ 0,25 em taxas');
  const withoutSale = recalculateCompleteHistory({ ticker: T, movements: [B1, B2], baseline: resolved.baseline, change: { type: 'DELETE', id: '7010' } });
  assert.equal(withoutSale.ok, true, withoutSale.reason);
  assert.equal(withoutSale.proposed.qty, 36);
  assert.equal(withoutSale.proposed.cost, 1534.80);
});

test('venda total confirmada encerra posição e preserva resultado antes das taxas', () => {
  const asset = completePosition();
  const sale = sell('7011', '2026-08-21', 36, 44, { reconciliationStatus: 'PENDING_RECONCILIATION' });
  const resolved = resolvePendingSale({ ticker: T, movements: [B1, B2, sale], baseline: asset.reconciliationBaseline, saleId: '7011' });
  assert.equal(resolved.ok, true, resolved.error);
  assert.equal(resolved.baseline.quantity, 0);
  assert.equal(resolved.baseline.totalCost, 0);
  assert.equal(resolved.realized, 49.20);
  const closed = reconcileTicker({ ticker: T, movements: [B1, B2, { ...sale, reconciliationStatus: undefined }], position: { qty: 0 }, baseline: resolved.baseline });
  assert.equal(closed.status, 'CONSISTENT');
});

test('venda com ID fora da ordem cronológica continua sendo reproduzida pela data', () => {
  const asset = completePosition();
  const sale = sell('1000', '2026-08-20', 10, 45, { reconciliationStatus: 'PENDING_RECONCILIATION' });
  const resolved = resolvePendingSale({ ticker: T, movements: [B1, B2, sale], baseline: asset.reconciliationBaseline, saleId: '1000' });
  assert.equal(resolved.ok, true, resolved.error);
  assert.equal(resolved.baseline.quantity, 26);
  assert.equal(reconcileTicker({ ticker: T, movements: [B1, B2, { ...sale, reconciliationStatus: undefined }], position: resolved.after, baseline: resolved.baseline }).status, 'CONSISTENT');
});

test('edição de venda já incorporada exige nova confirmação e recalcula histórico completo', () => {
  const asset = completePosition();
  const originalSale = sell('7012', '2026-08-20', 10, 45, { reconciliationStatus: 'PENDING_RECONCILIATION', fees: 0.25 });
  const firstResolution = resolvePendingSale({ ticker: T, movements: [B1, B2, originalSale], baseline: asset.reconciliationBaseline, saleId: '7012' });
  assert.equal(firstResolution.ok, true, firstResolution.error);

  const editedSale = { ...originalSale, qty: 5, price: 46, fees: 0.10 };
  const editPending = { ...editedSale, reconciliationStatus: 'PENDING_RECONCILIATION' };
  const edited = resolvePendingSale({ ticker: T, movements: [B1, B2, editPending], baseline: firstResolution.baseline, saleId: '7012' });
  assert.equal(edited.ok, true, edited.error);
  assert.equal(edited.before.qty, 36);
  assert.equal(edited.after.qty, 31);
  assert.equal(edited.after.cost, 1321.63);
  assert.equal(edited.realized, 16.73);
  const confirmed = { ...editedSale, reconciliationStatus: undefined };
  assert.equal(reconcileTicker({ ticker: T, movements: [B1, B2, confirmed], position: edited.after, baseline: edited.baseline }).status, 'CONSISTENT');

  const overSale = { ...editPending, qty: 40 };
  const rejected = resolvePendingSale({ ticker: T, movements: [B1, B2, overSale], baseline: firstResolution.baseline, saleId: '7012' });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error, 'SALE_EXCEEDS_AVAILABLE');
});
