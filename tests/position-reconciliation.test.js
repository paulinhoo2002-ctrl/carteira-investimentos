'use strict';
// SM189.73: contratos do diagnóstico de conciliação Lançamentos x Posição (somente leitura).
const assert = require('node:assert/strict');
const test = require('node:test');
const PositionReconciliation = require('../position-reconciliation.js');
const { evaluateTicker, evaluatePortfolio, replayManualCostBasis } = PositionReconciliation;
const ManualCostBasis = require('../manual-cost-basis.js');
const PersistenceCore = require('../persistence-core.js');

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

test('posição existente com quantidade ausente ou inválida é INCOMPLETE, nunca posição zero', () => {
  for (const qty of [null, undefined, '', '   ', NaN, Infinity]) {
    const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty }, coverage: COMPLETE });
    assert.equal(r.status, 'INCOMPLETE', `qty=${String(qty)}`);
    assert.equal(r.reason, 'POSITION_QUANTITY_UNVERIFIED', `qty=${String(qty)}`);
    assert.equal(r.positionQty, null, `qty=${String(qty)}`);
    assert.equal(r.difference, null, `qty=${String(qty)}`);
  }
});

test('posição com quantidade numérica em string permanece compatível com dados legados', () => {
  const r = evaluateTicker({ ticker: 'SUZB3', movements: SUZB3_BUYS, position: { qty: '36' }, coverage: COMPLETE });
  assert.equal(r.status, 'CONSISTENT');
  assert.equal(r.positionQty, 36);
});

test('base manual reaplica compra e venda posteriores sem criar lançamento de origem', () => {
  const baseline = { version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-02', quantity: 10, totalCost: 100, incorporatedMovementIds: ['1'] };
  const movements = [buy(1, '2026-01-02', 10, 10), buy(2, '2026-01-03', 5, 20), sell(3, '2026-01-04', 2, 15)];
  const result = replayManualCostBasis({ ticker: 'SUZB3', movements, baseline, allowedMovementIds: ['2', '3'] });
  assert.equal(result.ok, true);
  assert.equal(result.proposed.qty, 13);
  assert.equal(result.proposed.cost, 173.33);
  assert.ok(Math.abs(result.proposed.avg_exact - 13.333076923076923) < 1e-9);
  assert.equal(result.realized, 3.33);
  assert.deepEqual(result.movementIds, ['2', '3']);
  assert.equal(movements.length, 3, 'replay nunca adiciona compra fictícia');
});

test('base manual respeita carteira ativa legada para movimentos sem walletId', () => {
  const baseline = { version: 1, walletId: 'wallet-a', ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-02', quantity: 10, totalCost: 100, incorporatedMovementIds: ['1'] };
  const movements = [buy(1, '2026-01-02', 10, 10, { walletId: null }), buy(2, '2026-01-03', 2, 15, { walletId: null })];
  const result = replayManualCostBasis({ ticker: 'SUZB3', walletId: 'wallet-a', movements, baseline, allowedMovementIds: ['2'] });
  assert.equal(result.ok, true);
  assert.equal(result.proposed.qty, 12);
  assert.equal(result.proposed.cost, 130);
});

test('base manual bloqueia movimentação posterior não revisada e alterações na base incorporada', () => {
  const baseline = { version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-02', quantity: 10, totalCost: 100, incorporatedMovementIds: ['1'] };
  const movements = [buy(1, '2026-01-02', 10, 10), buy(2, '2026-01-03', 5, 20)];
  assert.equal(replayManualCostBasis({ ticker: 'SUZB3', movements, baseline, allowedMovementIds: [] }).reason, 'POST_REFERENCE_MOVEMENT_NOT_REVIEWED');
  assert.equal(replayManualCostBasis({ ticker: 'SUZB3', movements, baseline }).reason, 'POST_REFERENCE_REVIEW_SET_REQUIRED');
  assert.equal(replayManualCostBasis({ ticker: 'SUZB3', movements, baseline, allowedMovementIds: ['2'], movementChange: { type: 'EDIT', id: '1' } }).reason, 'MANUAL_BASELINE_INCORPORATED_MOVEMENT_CHANGED');
});

test('base manual não ignora movimentação anterior ou do mesmo dia sem incorporação comprovada', () => {
  const baseline = { version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-02', quantity: 10, totalCost: 100, incorporatedMovementIds: ['1'] };
  const movements = [buy(1, '2026-01-02', 10, 10), buy(9, '2026-01-01', 1, 10)];
  assert.equal(replayManualCostBasis({ ticker: 'SUZB3', movements, baseline, allowedMovementIds: [] }).reason, 'MANUAL_BASELINE_PRE_REFERENCE_MOVEMENT_UNINCORPORATED');
});

test('preço médio manual mantém referência e trilha ao retornar ao automático', () => {
  const manual = ManualCostBasis.createManualCostBasis({
    ticker: 'SUZB3', asOfDate: '2026-01-02', quantity: 10, totalCostCents: 10000,
    source: 'Informado pelo proprietário', incorporatedMovementIds: ['1'], changedAt: '2026-01-03T10:00:00.000Z', operationId: 'manual-1',
  });
  assert.equal(manual.reference.totalCost, 100);
  assert.equal(manual.reference.quantity, 10);
  const noWalletId = ManualCostBasis.createManualCostBasis({
    ticker: 'SUZB3', walletId: ' ', asOfDate: '2026-01-02', quantity: 10, totalCostCents: 10000,
    source: 'Informado pelo proprietário', changedAt: '2026-01-03T10:00:00.000Z', operationId: 'manual-default-wallet',
  });
  assert.equal(noWalletId.reference.walletId, null);
  const imported = ManualCostBasis.createManualCostBasis({
    ticker: 'SUZB3', asOfDate: '2026-01-02', quantity: 10, totalCostCents: 10000,
    source: 'Nota de corretagem validada', origin: 'IMPORTED', changedAt: '2026-01-03T10:00:00.000Z', operationId: 'manual-import-1',
  });
  assert.equal(imported.reference.origin, 'IMPORTED');
  const returned = ManualCostBasis.returnedToAutomatic(manual, '2026-01-04T10:00:00.000Z');
  assert.equal(returned.mode, 'AUTOMATIC');
  assert.equal(returned.current, null);
  assert.equal(returned.history.length, 2);
  assert.equal(returned.history[1].action, 'RETURN_TO_AUTOMATIC');
});

test('persistência e envelope de backup preservam base manual, preço alvo, preço teto e metas', () => {
  const manual = ManualCostBasis.createManualCostBasis({
    ticker: 'SUZB3', asOfDate: '2026-01-02', quantity: 10, totalCostCents: 10000,
    source: 'Informado pelo proprietário', changedAt: '2026-01-03T10:00:00.000Z', operationId: 'manual-persist-1',
  });
  const state = {
    assets: [{ id: 'asset-1', ticker: 'SUZB3', qty: 10, avg_price: 10, avg_manual: true, manualCostBasis: manual, price_target: 14, target_price: 15, priceCeiling: 12 }],
    goals: { patrimonio: { target: 50000 } },
  };
  const reloaded = PersistenceCore.parseStoredState(PersistenceCore.serializeStoredState(state));
  assert.deepEqual(reloaded.assets[0].manualCostBasis, manual);
  assert.equal(reloaded.assets[0].price_target, 14);
  assert.equal(reloaded.assets[0].target_price, 15);
  assert.equal(reloaded.assets[0].priceCeiling, 12);
  const backup = PersistenceCore.parseBackupRaw({ meta: { app: 'Carteira de Investimentos', backupVersion: 1 }, data: PersistenceCore.buildBackupState(state) });
  assert.deepEqual(backup.data.assets[0].manualCostBasis, manual);
  assert.equal(backup.data.goals.patrimonio.target, 50000);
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

test('venda coberta pode avançar histórico completo; parcial, total e recompra atualizam a posição', () => {
  const opening = PositionReconciliation.createPositionFromHistory({
    ticker: 'SUZB3', movements: [buy(1, '2026-01-01', 10, 10)], confirmedComplete: true,
  });
  assert.equal(opening.ok, true);
  const initial = [buy(1, '2026-01-01', 10, 10), sell(2, '2026-01-02', 4, 15)];
  const partialSale = PositionReconciliation.recalculateCompleteHistory({
    ticker: 'SUZB3', movements: initial, baseline: opening.asset.reconciliationBaseline,
    change: { type: 'RESOLVE_SALE', id: '2' },
  });
  assert.equal(partialSale.ok, true);
  assert.equal(partialSale.proposed.qty, 6);
  assert.equal(partialSale.proposed.cost, 60);
  assert.equal(partialSale.realized, 20);

  const fullSaleMovements=[...initial,sell(3, '2026-01-03', 6, 15)];
  const fullSale=PositionReconciliation.recalculateCompleteHistory({
    ticker:'SUZB3',movements:fullSaleMovements,baseline:partialSale.baseline,change:{type:'RESOLVE_SALE',id:'3'},
  });
  assert.equal(fullSale.ok,true);
  assert.equal(fullSale.proposed.qty,0);
  assert.equal(fullSale.proposed.cost,0);
  assert.equal(fullSale.realized,110);

  const rebuy=PositionReconciliation.recalculateCompleteHistory({
    ticker:'SUZB3',movements:[...fullSaleMovements,buy(4,'2026-01-04',4,9)],baseline:fullSale.baseline,change:{type:'ADD',id:'4'},
  });
  assert.equal(rebuy.ok,true);
  assert.equal(rebuy.proposed.qty,4);
  assert.equal(rebuy.proposed.cost,36);
  assert.equal(rebuy.realized,110);
});

test('venda coberta por base parcial atualiza quantidade e custo sem declarar histórico completo', () => {
  const baseline = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'IMPORTED', asOfDate: '2026-01-01',
    quantity: 10, totalCost: 100, coverage: 'PARTIAL', incorporatedMovementIds: [],
  };
  const movement = sell(2, '2026-01-02', 4, 15);
  const result = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [movement], baseline, confirmedIds: ['2'],
  });
  assert.equal(result.error, null);
  assert.equal(result.changed, true);
  assert.equal(result.proposed.qty, 6);
  assert.equal(result.proposed.cost, 60);
  assert.equal(result.baseline.coverage, 'PARTIAL');
  assert.equal(result.baseline.historyProof, undefined);
});

test('base parcial conserva a referência e permite replay de compra e venda no mesmo dia', () => {
  const baseline = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'DERIVED', asOfDate: '2026-01-01',
    quantity: 0, totalCost: 0, coverage: 'PARTIAL', incorporatedMovementIds: [],
  };
  const opening = buy(20, '2026-01-02', 10, 10);
  const opened = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [opening], baseline, confirmedIds: ['20'],
  });
  assert.equal(opened.error, null);
  assert.equal(opened.proposed.qty, 10);
  assert.equal(opened.proposed.cost, 100);
  assert.equal(opened.baseline.asOfDate, '2026-01-01');

  const partialSale = sell(21, '2026-01-02', 4, 12);
  const sold = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [opening, partialSale], baseline: opened.baseline, confirmedIds: ['21'],
  });
  assert.equal(sold.error, null);
  assert.equal(sold.proposed.qty, 6);
  assert.equal(sold.proposed.cost, 60);
  assert.equal(sold.baseline.coverage, 'PARTIAL');
  assert.equal(sold.baseline.asOfDate, '2026-01-01');

  const fullSale = sell(22, '2026-01-02', 6, 12);
  const closed = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [opening, partialSale, fullSale], baseline: sold.baseline, confirmedIds: ['22'],
  });
  assert.equal(closed.error, null);
  assert.equal(closed.proposed.qty, 0);
  assert.equal(closed.proposed.cost, 0);

  const rebuy = buy(23, '2026-01-02', 2, 11);
  const reopened = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [opening, partialSale, fullSale, rebuy], baseline: closed.baseline, confirmedIds: ['23'],
  });
  assert.equal(reopened.error, null);
  assert.equal(reopened.proposed.qty, 2);
  assert.equal(reopened.proposed.cost, 22);
});

test('compra posterior a base parcial aumenta posição sem exigir cobertura histórica total', () => {
  const baseline = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'IMPORTED', asOfDate: '2026-01-01',
    quantity: 10, totalCost: 100, coverage: 'PARTIAL', incorporatedMovementIds: [],
  };
  const result = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [buy(3, '2026-01-02', 2, 15)], baseline, confirmedIds: ['3'],
  });
  assert.equal(result.error, null);
  assert.equal(result.changed, true);
  assert.equal(result.proposed.qty, 12);
  assert.equal(result.proposed.cost, 130);
  assert.equal(result.baseline.coverage, 'PARTIAL');
});

test('primeira compra explícita cria base atual parcial sem alegar histórico completo', () => {
  const result=PositionReconciliation.createPositionFromOpeningMovement({
    ticker:'SUZB3',walletId:'wallet-a',movement:buy(7,'2026-01-02',10,10),
  });
  assert.equal(result.ok,true);
  assert.equal(result.asset.qty,10);
  assert.equal(result.asset.avg_price,10);
  assert.equal(result.asset.reconciliationBaseline.coverage,'PARTIAL');
  assert.equal(result.asset.reconciliationBaseline.historyProof,undefined);
  assert.deepEqual(result.asset.reconciliationBaseline.incorporatedMovementIds,['7']);
});

test('realizado de base automática inclui operações confirmadas posteriores e mantém histórico como parcial', () => {
  const opening=buy(70,'2026-01-01',10,10,{fees:5});
  const baseline=PositionReconciliation.createPositionFromOpeningMovement({ticker:'SUZB3',movement:opening}).asset.reconciliationBaseline;
  const sale=sell(71,'2026-01-02',4,12,{fees:null});
  const result=PositionReconciliation.realizedFromHistory({ticker:'SUZB3',movements:[opening,sale],baseline});
  assert.equal(result.status,'PARTIAL');
  assert.equal(result.historyComplete,false);
  assert.equal(result.realizedTotal,6);
  assert.equal(result.sales.length,1);
  assert.equal(result.sales[0].soldCost,42);
  assert.equal(result.sales[0].feesKnown,false);
  assert.equal(result.sales[0].saleFeesKnown,false);
  assert.equal(result.sales[0].acquisitionFeesKnown,true);
  assert.deepEqual(result.position,{qty:6,cost:63});
});

test('base automática aceita a compra incorporada na data de referência e mantém venda total e recompra', () => {
  const opening=buy(76,'2026-01-01',10,10);
  const baseline=PositionReconciliation.createPositionFromOpeningMovement({ticker:'SUZB3',movement:opening}).asset.reconciliationBaseline;
  const sale=sell(77,'2026-01-02',10,12);
  const repurchase=buy(78,'2026-01-03',5,8);
  const result=PositionReconciliation.realizedFromHistory({ticker:'SUZB3',movements:[opening,sale,repurchase],baseline});
  assert.equal(result.status,'PARTIAL');
  assert.equal(result.realizedTotal,20);
  assert.equal(result.sales.length,1);
  assert.deepEqual(result.position,{qty:5,cost:40});
  assert.equal(result.historyComplete,false);
});

test('base automática valida por identidade e replay a compra incorporada posterior à referência', () => {
  const opening=buy(79,'2026-01-02',10,10);
  const created=PositionReconciliation.createPositionFromOpeningMovement({ticker:'SUZB3',movement:opening});
  const baseline={...created.asset.reconciliationBaseline,asOfDate:'2026-01-01'};
  const sale=sell(80,'2026-01-03',4,12);
  const result=PositionReconciliation.realizedFromHistory({ticker:'SUZB3',movements:[opening,sale],baseline});
  assert.equal(result.status,'PARTIAL');
  assert.equal(result.historyComplete,false);
  assert.equal(result.reason,'POST_BASELINE_REPLAY');
  assert.deepEqual(result.position,{qty:6,cost:60});
  assert.equal(result.sales.length,1);
  assert.equal(result.realizedTotal,8);
});

test('replay automático para em venda não coberta e não inclui movimentos seguintes no subtotal', () => {
  const opening=buy(72,'2026-01-01',10,10);
  const baseline=PositionReconciliation.createPositionFromOpeningMovement({ticker:'SUZB3',movement:opening}).asset.reconciliationBaseline;
  const covered=sell(73,'2026-01-02',4,12);
  const pending=sell(74,'2026-01-03',7,12,{reconciliationStatus:'PENDING_RECONCILIATION'});
  const later=buy(75,'2026-01-04',5,9);
  const result=PositionReconciliation.realizedFromHistory({ticker:'SUZB3',movements:[opening,covered,pending,later],baseline});
  assert.equal(result.status,'PARTIAL');
  assert.equal(result.realizedTotal,8);
  assert.deepEqual(result.unresolvedIds,['74','75']);
  assert.deepEqual(result.position,{qty:6,cost:60});
});

test('primeira compra só declara cobertura completa após confirmação explícita de posição inicial vazia', () => {
  const movement=buy(8,'2026-01-02',10,10,{fees:5});
  const unconfirmed=PositionReconciliation.createPositionFromOpeningMovement({ticker:'SUZB3',movement});
  assert.equal(unconfirmed.asset.reconciliationBaseline.coverage,'PARTIAL');

  const confirmed=PositionReconciliation.createPositionFromOpeningMovement({
    ticker:'SUZB3',movement,confirmedNoPriorPosition:true,
  });
  assert.equal(confirmed.ok,true);
  assert.equal(confirmed.asset.qty,10);
  assert.equal(confirmed.asset.avg_price,10.5);
  assert.equal(confirmed.asset.reconciliationBaseline.coverage,'COMPLETE');
  assert.equal(confirmed.asset.reconciliationBaseline.origin,'DERIVED');
  assert.equal(confirmed.asset.reconciliationBaseline.historyProof.complete,true);
});

test('taxa de compra integra custo médio e taxas desconhecidas mantêm resultado marcado antes de taxas', () => {
  const known=PositionReconciliation.realizedFromHistory({
    ticker:'SUZB3',coverage:'COMPLETE',movements:[
      buy(1,'2026-01-01',10,10,{fees:5}),
      sell(2,'2026-01-02',4,12,{fees:2}),
    ],
  });
  assert.equal(known.status,'CONFIRMED');
  assert.equal(known.sales[0].soldCost,42);
  assert.equal(known.sales[0].realized,4);
  assert.equal(known.sales[0].feesKnown,true);

  const unknown=PositionReconciliation.realizedFromHistory({
    ticker:'SUZB3',coverage:'COMPLETE',movements:[
      buy(3,'2026-01-01',10,10,{fees:null}),
      sell(4,'2026-01-02',4,12,{fees:0}),
    ],
  });
  assert.equal(unknown.sales[0].realized,8);
  assert.equal(unknown.sales[0].feesKnown,false);
  assert.equal(unknown.sales[0].saleFeesKnown,true);
  assert.equal(unknown.sales[0].acquisitionFeesKnown,false);
});

test('base manual calcula resultado pós-referência sem certificar histórico anterior', () => {
  const movements = [
    buy(30, '2026-01-01', 10, 20),
    buy(31, '2026-01-02', 5, 30),
    sell(32, '2026-01-03', 3, 30),
  ];
  const manualReference = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-01',
    quantity: 10, totalCost: 200, coverage: 'PARTIAL', incorporatedMovementIds: ['30'],
  };
  const allowedMovementIds = ['31', '32'];
  const replay = PositionReconciliation.replayManualCostBasis({
    ticker: 'SUZB3', movements, baseline: manualReference, allowedMovementIds,
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.proposed.qty, 12);
  assert.equal(replay.proposed.cost, 280);
  assert.ok(Math.abs(replay.proposed.avg_exact - 23.333333333333332) < 1e-9);
  assert.equal(replay.realized, 20);

  const result = PositionReconciliation.realizedFromHistory({
    ticker: 'SUZB3',
    movements, manualReference, allowedMovementIds,
  });
  assert.equal(result.status, 'PARTIAL');
  assert.equal(result.scope, 'POST_REFERENCE');
  assert.equal(result.historyComplete, false);
  assert.equal(result.reason, 'PRE_REFERENCE_HISTORY_UNKNOWN');
  assert.equal(result.realizedTotal, 20);
  assert.equal(result.sales[0].soldCost, 70);
  assert.equal(result.sales[0].realized, 20);
  assert.equal(result.sales[0].feesKnown, false);
});

test('taxa de compra integra venda parcial: custo vendido 42, resultado 6 antes de taxas e custo remanescente 63', () => {
  const opening = PositionReconciliation.createPositionFromHistory({
    ticker: 'SUZB3', movements: [buy(50, '2026-01-01', 10, 10, { fees: 5 })], confirmedComplete: true,
  });
  const movements = [buy(50, '2026-01-01', 10, 10, { fees: 5 }), sell(51, '2026-01-02', 4, 12, { fees: null })];
  const result = PositionReconciliation.recalculateCompleteHistory({
    ticker: 'SUZB3', movements, baseline: opening.asset.reconciliationBaseline,
    change: { type: 'RESOLVE_SALE', id: '51' },
  });
  assert.equal(result.ok, true);
  assert.equal(result.proposed.qty, 6);
  assert.equal(result.proposed.cost, 63);
  assert.equal(result.realized, 6);
  assert.equal(result.baseline.coverage, 'COMPLETE');
});

test('recompra após zerar base manual inicia custo novo sem carregar preço médio da posição encerrada', () => {
  const replay = PositionReconciliation.replayManualCostBasis({
    ticker: 'SUZB3',
    movements: [
      buy(40, '2026-01-01', 10, 20),
      sell(41, '2026-01-02', 10, 30),
      buy(42, '2026-01-03', 10, 12),
    ],
    baseline: {
      version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-01',
      quantity: 10, totalCost: 200, coverage: 'PARTIAL', incorporatedMovementIds: ['40'],
    },
    allowedMovementIds: ['41', '42'],
  });
  assert.equal(replay.ok, true);
  assert.equal(replay.proposed.qty, 10);
  assert.equal(replay.proposed.cost, 120);
  assert.equal(replay.proposed.avg_exact, 12);
  assert.equal(replay.realized, 100);
  assert.equal(replay.reopenedAfterClose, true);
});

test('base manual preserva resultado comprovado após venda total e recompra sem reutilizar custo encerrado', () => {
  const movements = [
    buy(60, '2026-01-01', 10, 20, { fees: 0 }),
    sell(61, '2026-01-02', 10, 20, { fees: 0 }),
    buy(62, '2026-01-03', 10, 11, { fees: 0 }),
    sell(63, '2026-01-04', 2, 25, { fees: 0 }),
  ];
  const manualReference = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-01-01',
    quantity: 10, totalCost: 200, coverage: 'PARTIAL', incorporatedMovementIds: ['60'],
  };
  const allowedMovementIds = ['61', '62', '63'];
  const replay = replayManualCostBasis({ ticker: 'SUZB3', movements, baseline: manualReference, allowedMovementIds });
  assert.equal(replay.ok, true);
  assert.equal(replay.proposed.qty, 8);
  assert.equal(replay.proposed.cost, 88);
  assert.equal(replay.proposed.avg_exact, 11);
  assert.equal(replay.reopenedAfterClose, true);

  const realized = PositionReconciliation.realizedFromHistory({ ticker: 'SUZB3', movements, manualReference, allowedMovementIds });
  assert.equal(realized.status, 'PARTIAL');
  assert.equal(realized.scope, 'POST_REFERENCE');
  assert.equal(realized.historyComplete, false);
  assert.equal(realized.realizedTotal, 28);
});

test('venda que excede uma base parcial não atualiza a posição nem inventa saldo', () => {
  const baseline = {
    version: 1, walletId: null, ticker: 'SUZB3', origin: 'IMPORTED', asOfDate: '2026-01-01',
    quantity: 10, totalCost: 100, coverage: 'PARTIAL', incorporatedMovementIds: [],
  };
  const result = PositionReconciliation.applyConfirmedBaseline({
    ticker: 'SUZB3', movements: [sell(2, '2026-01-02', 11, 15)], baseline, confirmedIds: ['2'],
  });
  assert.equal(result.changed, false);
  assert.equal(result.proposed, undefined);
  assert.equal(result.baseline, baseline);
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
