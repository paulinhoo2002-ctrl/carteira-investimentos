'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.notEqual(from, -1, `missing section start: ${start}`);
  assert.notEqual(to, -1, `missing section end: ${end}`);
  return source.slice(from, to);
}

const eventFunctions = section('function rfEventTextCandidates(', 'function rfEventTypeLabel(')
  + section('function rfEventNumber(', 'function normalizeRfEvents(')
  + section('function normalizeRfEvents(', 'function getRfAssetByEventId(')
  + section('function rfEventTotals(', 'function rfIncomeByAsset(')
  + section('function rfIncomeNetEvidence(', 'function passiveIncomeLedgerClassification(')
  + section('function rfEventEvidenceStatus(', 'function rfPositionResultText(');
const eventHistoryUi = section('function rfEventHistoryCards(', 'function rfMaturityReviewGroups(');

function createEventContext(events = []) {
  const context = {
    S: { rfEvents: events },
    rfPosNorm(value) {
      return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    },
    cleanAssetCode(value) { return String(value ?? '').trim(); },
    inputDateValue(value) { return String(value ?? '').slice(0, 10); },
    parseAnyDate(value) { return value ? new Date(`${value}T12:00:00Z`) : null; },
    toISODate(value) { return value instanceof Date ? value.toISOString().slice(0, 10) : ''; },
    findRfAssetByEventLink() { return null; },
    assetRfName(asset) { return asset?.name || ''; },
  };
  vm.runInNewContext(`${eventFunctions};globalThis.api={normalizeRfEventType,normalizeRfEvents,rfEventTotals,rfPassiveIncomeRows,rfIncomeNetEvidence,rfIncomeEventEntry,rfEventEvidenceStatus};`, context);
  return context.api;
}

test('unknown positive movement is not inferred as interest income', () => {
  const api = createEventContext([{ id: 'unknown-positive', grossValue: 80, netValue: 80 }]);
  assert.equal(api.normalizeRfEventType({ grossValue: 80, netValue: 80 }), 'outro');
  assert.equal(api.rfPassiveIncomeRows().length, 0);
  const totals = api.rfEventTotals([{ grossValue: 80, netValue: 80 }]);
  assert.equal(totals.grossValue, 80, 'recorded amount stays visible');
  assert.equal(totals.incomeGrossValue, 0, 'unclassified amount is not certified as income');
});

test('IR description containing juros remains tax and is excluded from income', () => {
  const event = { id: 'ir-movi', description: 'IR - Pgto Juros MOVI18', grossValue: 100, netValue: 100 };
  const api = createEventContext([event]);
  assert.equal(api.normalizeRfEventType(event), 'ir');
  assert.equal(api.rfPassiveIncomeRows().length, 0);
  const totals = api.rfEventTotals([event]);
  assert.equal(totals.incomeGrossValue, 0);
  assert.equal(totals.eventEvidenceCounts.tax, 1);
  assert.equal(totals.eventEvidenceCounts.income, 0);
});

test('unrecognized explicit movement type is not inferred from an interest description', () => {
  const event = { type: 'movimentacao', description: 'Pagamento de juros', grossValue: 80, netValue: 80 };
  const api = createEventContext([event]);
  assert.equal(api.normalizeRfEventType(event), 'outro');
  assert.equal(api.rfPassiveIncomeRows().length, 0);
});

test('redemptions and amortizations are not income', () => {
  const api = createEventContext([
    { id: 'redeem', type: 'resgate_total', grossValue: 200, netValue: 200, principalDelta: 200 },
    { id: 'amort', type: 'amortizacao', grossValue: 50, netValue: 50, principalDelta: 50 },
  ]);
  assert.equal(api.rfPassiveIncomeRows().length, 0);
});

test('explicit coupon is classified as income', () => {
  const api = createEventContext([{ id: 'coupon', type: 'juros', grossValue: 100, ir: 10, netValue: 90 }]);
  assert.equal(api.rfPassiveIncomeRows().length, 1);
  assert.equal(api.rfPassiveIncomeRows()[0].value, 90);
  assert.equal(api.rfPassiveIncomeRows()[0].recurrence, 'nao_recorrente');
});

test('RF interest without a verified net value is unavailable, not zero', () => {
  const api = createEventContext([{ id: 'unknown-net', type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', grossValue: 30 }]);
  const row = api.rfPassiveIncomeRows()[0];
  assert.equal(row.incomeValueKnown, false);
  assert.equal(row.value, null);
  assert.equal(row.ir, null);
  assert.equal(row.iof, null);
});

test('explicit zero net is known while distinct RF IDs with identical economics are preserved', () => {
  const api = createEventContext([
    { id: 'rf-1', type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', netValue: 30 },
    { id: 'rf-2', type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', netValue: 30 },
  ]);
  assert.equal(api.rfIncomeNetEvidence({ netValue: 0 }).known, true);
  assert.equal(api.rfPassiveIncomeRows().length, 2);
  assert.deepEqual(api.rfPassiveIncomeRows().map(row => row.value), [30, 30]);
});

test('missing RF IDs are not replaced with synthetic aggregation identities', () => {
  const api = createEventContext([
    { type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', netValue: 30 },
    { type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', netValue: 30 },
  ]);
  assert.equal(api.rfIncomeEventEntry({}).id, '');
  const rows = api.rfPassiveIncomeRows();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => row.id), ['', '']);
});

test('duplicate RF IDs are marked ambiguous instead of selecting one record', () => {
  const api = createEventContext([
    { id: 'same-id', type: 'juros', ticker: 'SYNTH-RF', date: '2026-06-15', netValue: 30 },
    { id: 'same-id', type: 'juros', ticker: 'SYNTH-RF', date: '2026-12-15', netValue: 30 },
  ]);
  assert.equal(api.rfPassiveIncomeRows().length, 2);
  assert.ok(api.rfPassiveIncomeRows().every(row => row.rfIdAmbiguous));
});

test('recurring coupon needs repeated periodic evidence on the same asset', () => {
  const api = createEventContext([
    { id: 'coupon-1', assetId: 'bond-1', ticker: 'SYNTH-RF', date: '2026-01-15', type: 'juros', note: 'Cupom semestral', netValue: 30 },
    { id: 'coupon-2', assetId: 'bond-1', ticker: 'SYNTH-RF', date: '2026-07-15', type: 'juros', note: 'Cupom semestral', netValue: 30 },
  ]);
  assert.deepEqual(api.rfPassiveIncomeRows().map(row => row.recurrence), ['recorrente', 'recorrente']);
});

test('event ledger labels cross-type amounts as recorded totals, not income', () => {
  assert.match(eventHistoryUi, /Líquido registrado/);
  assert.match(eventHistoryUi, /Soma dos eventos; pode incluir principal/);
  assert.match(eventHistoryUi, /Soma dos eventos registrados/);
  assert.doesNotMatch(eventHistoryUi, /Recebido no caixa/);
});

test('income, tax, and principal evidence use independent event scopes', () => {
  const api = createEventContext();
  const row = api.rfEventTotals([
    { type: 'juros', grossValue: 100, ir: 10, netValue: 90 },
    { type: 'amortizacao', principalDelta: 25, netValue: 25 },
  ]);
  assert.equal(api.rfEventEvidenceStatus(row, 'income'), 'Parcial');
  assert.equal(api.rfEventEvidenceStatus(row, 'tax'), 'Parcial');
  assert.equal(api.rfEventEvidenceStatus(row, 'principal'), 'Parcial');
  const couponOnly = api.rfEventTotals([{ type: 'juros', grossValue: 100, netValue: 100 }]);
  assert.equal(api.rfEventEvidenceStatus(couponOnly, 'tax'), 'Indisponível');
  assert.equal(api.rfEventEvidenceStatus(couponOnly, 'principal'), 'Indisponível');
});

test('missing fixed-income applied basis does not produce a position result', () => {
  const snapshotSource = section('function rfIntelligenceSnapshot(){', 'function rfEventStatusBadge(');
  const context = {
    S: { assets: [{ id: 'unknown-basis', type: 'Renda Fixa', current_price: 100 }], rfEvents: [] },
    isRendaFixaAsset(asset) { return asset?.type === 'Renda Fixa'; },
    rfEconomicEvidenceForAsset() { return null; },
    rfValues() { return { applied: 0, appliedState: { state: 'missing' }, current: 100, profit: null, hasExplicitCurrent: true }; },
    rfIncomeByAsset() { return { grossValue: 0, ir: 0, iof: 0, netValue: 0, principalDelta: 0, count: 0, eventEvidenceCounts: { income: 0, tax: 0, principal: 0 } }; },
    assetRfMaturityDate() { return ''; }, parseAnyDate() { return null; }, rfCategoryLabel() { return 'Debênture'; },
    assetRfContractRate() { return ''; }, assetRfCurrentValueMeta() { return { trustStatus: 'MANUAL_AUTHORITATIVE' }; },
    assetRfName(asset) { return asset.ticker || 'Título'; }, assetRfSubtype() { return ''; }, assetRfIndexerLabel() { return '—'; },
    rfBucketLabel() { return 'Sem vencimento'; },
  };
  vm.runInNewContext(`${snapshotSource};globalThis.api=rfIntelligenceSnapshot;`, context);
  const result = context.api();
  assert.equal(result.assets[0].appliedKnown, false);
  assert.equal(result.totalProfit, null);
});

test('position result does not become total return when principal was returned', () => {
  const snapshotSource = section('function rfIntelligenceSnapshot(){', 'function rfEventStatusBadge(');
  const context = {
    S: { assets: [{ id: 'principal-returned', type: 'Renda Fixa', ticker: 'MOVI18' }], rfEvents: [{ type: 'amortizacao', principalDelta: 25, netValue: 25 }] },
    isRendaFixaAsset() { return true; },
    rfEconomicEvidenceForAsset() { return null; },
    rfValues() { return { applied: 100, appliedState: { state: 'value' }, current: 110, profit: 10, hasExplicitCurrent: true }; },
    rfIncomeByAsset() { return { grossValue: 25, ir: 0, iof: 0, netValue: 25, principalDelta: 25, count: 1, eventEvidenceCounts: { income: 0, tax: 0, principal: 1 } }; },
    assetRfMaturityDate() { return ''; }, parseAnyDate() { return null; }, rfCategoryLabel() { return 'Debênture'; },
    assetRfContractRate() { return ''; }, assetRfCurrentValueMeta() { return { trustStatus: 'MANUAL_AUTHORITATIVE' }; },
    assetRfName(asset) { return asset.ticker || 'Título'; }, assetRfSubtype() { return ''; }, assetRfIndexerLabel() { return '—'; },
    rfBucketLabel() { return 'Sem vencimento'; },
  };
  vm.runInNewContext(`${snapshotSource};globalThis.api=rfIntelligenceSnapshot;`, context);
  const result = context.api();
  assert.equal(result.assets[0].profit, 10);
  assert.equal(result.assets[0].resultWithEvents, null);
  assert.equal(result.totalResultWithEvents, null);
});

test('MOVIDA and CRA stay partial instead of closing by arithmetic', () => {
  const snapshotSource = section('function rfIntelligenceSnapshot(){', 'function rfEventStatusBadge(');
  for (const ticker of ['MOVI18', 'CRA024004SB']) {
    const context = {
      S: { assets: [{ id: ticker, type: 'Renda Fixa', ticker }], rfEvents: [] },
      isRendaFixaAsset() { return true; },
    rfEconomicEvidenceForAsset() { return null; },
      rfValues() { return { applied: 100, appliedState: { state: 'value' }, current: 110, profit: 10, hasExplicitCurrent: true }; },
      rfIncomeByAsset() { return { grossValue: 100, ir: 10, iof: 0, netValue: 90, principalDelta: 0, count: 1, incomeGrossValue: 100, incomeIr: 10, incomeIof: 0, incomeNetValue: 90, eventEvidenceCounts: { income: 1, tax: 1, principal: 0 } }; },
      assetRfMaturityDate() { return ''; }, parseAnyDate() { return null; }, rfCategoryLabel() { return 'Debênture'; },
      assetRfContractRate() { return ''; }, assetRfCurrentValueMeta() { return { trustStatus: 'MANUAL_AUTHORITATIVE' }; },
      assetRfName(asset) { return asset.ticker; }, assetRfSubtype() { return ''; }, assetRfIndexerLabel() { return '—'; },
      rfBucketLabel() { return 'Sem vencimento'; },
    };
    vm.runInNewContext(`${snapshotSource};globalThis.api=rfIntelligenceSnapshot;`, context);
    const result = context.api();
    assert.equal(result.assets[0].resultWithEvents, null, `${ticker} must remain partial`);
    assert.equal(result.totalResultWithEvents, null, `${ticker} must not contribute to a global total return`);
  }
});

test('recorded tax does not change position result into an income-adjusted return', () => {
  const snapshotSource = section('function rfIntelligenceSnapshot(){', 'function rfEventStatusBadge(');
  const context = {
    S: { assets: [{ id: 'tax-only', type: 'Renda Fixa' }], rfEvents: [] },
    isRendaFixaAsset() { return true; },
    rfEconomicEvidenceForAsset() { return null; },
    rfValues() { return { applied: 100, appliedState: { state: 'value' }, current: 90, profit: -10, hasExplicitCurrent: true }; },
    rfIncomeByAsset() { return { grossValue: 0, ir: 5, iof: 0, netValue: -5, principalDelta: 0, count: 1, incomeGrossValue: 0, incomeIr: 0, incomeIof: 0, incomeNetValue: 0, eventEvidenceCounts: { income: 0, tax: 1, principal: 0 } }; },
    assetRfMaturityDate() { return ''; }, parseAnyDate() { return null; }, rfCategoryLabel() { return 'CDB'; },
    assetRfContractRate() { return ''; }, assetRfCurrentValueMeta() { return { trustStatus: 'MANUAL_AUTHORITATIVE' }; },
    assetRfName() { return 'CDB'; }, assetRfSubtype() { return ''; }, assetRfIndexerLabel() { return '—'; },
    rfBucketLabel() { return 'Sem vencimento'; },
  };
  vm.runInNewContext(`${snapshotSource};globalThis.api=rfIntelligenceSnapshot;`, context);
  const result = context.api();
  assert.equal(result.assets[0].profit, -10);
  assert.equal(result.assets[0].resultWithEvents, null);
});

test('Dashboard does not certify result when any applied basis is missing', () => {
  const dashboardSource = section('function cx(){', 'function proventoStats(){');
  const context = {
    S: { assets: [{ id: 'unknown-basis', type: 'Renda Fixa' }] },
    assetAppliedValue() { return 0; }, assetCurrentValue() { return 100; },
    assetMarketValueKnown(asset) { return asset?.type === 'Renda Fixa' ? Number.isFinite(100) : true; },
    isRendaFixaAsset(asset) { return asset?.type === 'Renda Fixa'; },
    rfEconomicEvidenceForAsset() { return null; },
    rfValues() { return { hasExplicitApplied: false, appliedState: { state: 'missing' } }; },
    hasOwnFiniteNumber(asset, keys) { return keys.some(key => Object.hasOwn(asset, key) && asset[key] !== '' && Number.isFinite(Number(asset[key]))); },
  };
  vm.runInNewContext(`${dashboardSource};globalThis.api=cx;`, context);
  const result = context.api();
  assert.equal(result.appliedComplete, false);
  assert.equal(result.tG, null, 'resultado geral depende de base completa, não do subtotal parcial');
  context.S.assets = [{ id: 'closed-position', type: 'Ação', qty: 0 }];
  assert.equal(context.api().appliedComplete, true, 'zero quantity needs no average cost');
  context.S.assets = [{ id: 'localized-average', type: 'Ação', qty: 1, avg_price: '10,50' }];
  assert.equal(context.api().appliedComplete, false, 'localized text is not parsed differently from FinanceCore');
});

test('Dashboard labels result unavailable when applied coverage is incomplete', () => {
  const dashboardSource = section('function package2FiniteNumber(value){', 'function dashboardEvolutionPanel(');
  const context = {
    S: { hideValues: false },
    cx: () => context.S,
    dashboardCurrentValueAvailability() { return { state: 'AVAILABLE', note: 'Valores atuais informados' }; },
    passiveIncomeMonthKey() { return '2026-10'; },
    passiveIncomeMonthSummary() { return { month: '2026-10', total: null, coverage: 'UNKNOWN' }; },
    passiveIncomeValue() { return '—'; },
    dashboardEconomicResultStatus() { return '<div>Resultado total: Em consolidação</div>'; },
    assetSignedMoneyText(value) { return `R$ ${value}`; },
    fmtP(value) { return `${value}%`; }, fmt(value) { return `R$ ${value}`; },
    dashboardMetricCard(_icon, label, value, note) { return `${label}|${value}|${note}`; },
    dashboardMetricIcon() { return ''; },
  };
  vm.runInNewContext(`${dashboardSource};globalThis.api=dashboardPerformancePanel;`, context);
  const html = context.api({ portfolio: { tI: 0, tC: 100, tG: 100, tGP: 100, appliedComplete: false } });
  assert.match(html, /Resultado da posição\|—/);
  assert.match(html, /Base aplicada parcial ou indisponível/);
  assert.doesNotMatch(html, /Resultado da posição\|R\$ 100/);
});

test('RF deletion replay recalculates remaining principal from explicit baseline and ordered events', () => {
  const replaySource=section('function replayRfPrincipalLedger(', 'function rfMoneyStrict(');
  const context={
    rfPrincipalBalance(asset){return {state:'value',value:asset.current};},
    inputDateValue(value){return String(value||'').slice(0,10);},
  };
  vm.runInNewContext(`${replaySource};globalThis.api=replayRfPrincipalLedger;`,context);
  const asset={current:130,rfPrincipalBaseline:{version:1,source:'OBSERVED_BEFORE_FIRST_EVENT',appliedValue:100}};
  const events=[
    {id:'deposit',date:'2026-01-01',type:'aporte',principalDelta:50,positionEffect:'APPLIED'},
    {id:'redeem',date:'2026-01-02',type:'resgate_parcial',principalDelta:-20,positionEffect:'APPLIED'},
  ];
  assert.equal(context.api(asset,events).value,130);
  assert.equal(context.api(asset,events.filter(event=>event.id!=='redeem'),{skipCurrentCheck:true}).value,150);
  assert.equal(context.api({...asset,current:129},events).reason,'PRINCIPAL_CURRENT_MISMATCH');
  assert.equal(context.api(asset,[{...events[1],positionEffect:'UNVERIFIED'}]).reason,'PRINCIPAL_EVENT_UNVERIFIED');
});

test('RF deletion preserves a principal event when its linked position is missing', () => {
  const deleteSource=section('function removeRfEvent(', 'function rfPrincipalBalance(');
  const event={id:'redeem-1',assetId:'missing-asset',ticker:'SYNTH-RF',date:'2026-01-02',netValue:5300,principalDelta:-5000,positionEffect:'APPLIED'};
  const notices=[];
  const context={
    S:{rfEvents:[event],proventos:[],assets:[],rfEventEditor:null},
    canEditFromThisTab(){return true;},
    normalizeRfEventEntry(value){return value;},
    confirm(){return true;},
    fmt(value){return String(value);},
    findRfAssetByEventLink(){return null;},
    toast(message){notices.push(message);},
  };
  vm.runInNewContext(`${deleteSource};globalThis.api=removeRfEvent;`,context);
  context.api('redeem-1');
  assert.equal(context.S.rfEvents.length,1);
  assert.equal(context.S.rfEvents[0].id,'redeem-1');
  assert.match(notices[0],/posição vinculada/);
});
