'use strict';
// SM189.74B Fase 1: schema opcional de base de conciliação, compatibilidade e validação.
const assert = require('node:assert/strict');
const test = require('node:test');
const { VERSION, positionIdentity, parseBaseline, baselinesEqual } = require('../position-baseline.js');

const VALID = {
  version: 1, walletId: 'principal', ticker: 'suzb3', origin: 'MANUAL', asOfDate: '2026-08-05',
  quantity: 21, totalCost: 899.85, coverage: 'PARTIAL', incorporatedMovementIds: ['7000'],
  confirmedAt: '2026-08-06T10:00:00.000Z', futureField: 'ignorado',
};

test('ausência de base é proveniência não comprovada, não saldo zero', () => {
  const r = parseBaseline(undefined);
  assert.equal(r.ok, true);
  assert.equal(r.baseline, null);
  assert.equal(r.reason, 'NO_BASELINE');
});

test('base válida é normalizada: ticker em maiúscula, identidade por carteira e campos desconhecidos descartados', () => {
  const r = parseBaseline(VALID);
  assert.equal(r.ok, true);
  assert.equal(r.baseline.ticker, 'SUZB3');
  assert.equal(r.baseline.positionId, 'principal::SUZB3');
  assert.equal(r.baseline.futureField, undefined);
  assert.equal(r.baseline.version, VERSION);
});

test('ticker sozinho não identifica posição: mesma ação em carteiras diferentes tem identidades diferentes', () => {
  assert.notEqual(positionIdentity('a', 'SUZB3'), positionIdentity('b', 'SUZB3'));
  assert.equal(positionIdentity(null, 'suzb3'), 'default::SUZB3');
});

test('versão futura é recusada com motivo explícito, sem interpretar campos desconhecidos', () => {
  const r = parseBaseline({ ...VALID, version: 2 });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'UNSUPPORTED_FUTURE_VERSION');
  assert.equal(r.baseline, null);
});

test('versão ausente ou inválida é recusada', () => {
  assert.equal(parseBaseline({ ...VALID, version: undefined }).reason, 'BASELINE_VERSION_INVALID');
  assert.equal(parseBaseline({ ...VALID, version: 'x' }).reason, 'BASELINE_VERSION_INVALID');
});

test('dados incompletos são recusados: data, quantidade, custo, origem, cobertura e ids', () => {
  const cases = [
    [{ ...VALID, asOfDate: '05/08/2026' }, 'BASELINE_DATE_INVALID'],
    [{ ...VALID, quantity: -1 }, 'BASELINE_QUANTITY_INVALID'],
    [{ ...VALID, quantity: undefined }, 'BASELINE_QUANTITY_INVALID'],
    [{ ...VALID, totalCost: 10.005 }, 'BASELINE_COST_INVALID'],
    [{ ...VALID, totalCost: null }, 'BASELINE_COST_INVALID'],
    [{ ...VALID, origin: 'CHUTE' }, 'BASELINE_ORIGIN_INVALID'],
    [{ ...VALID, coverage: 'MAYBE' }, 'BASELINE_COVERAGE_INVALID'],
    [{ ...VALID, incorporatedMovementIds: '7000' }, 'BASELINE_MOVEMENTS_INVALID'],
    [{ ...VALID, incorporatedMovementIds: ['7000', '7000'] }, 'BASELINE_MOVEMENT_DUPLICATED'],
    [{ ...VALID, incorporatedMovementIds: [''] }, 'BASELINE_MOVEMENT_ID_INVALID'],
    [{ ...VALID, ticker: '' }, 'BASELINE_TICKER_MISSING'],
    [[], 'BASELINE_NOT_OBJECT'],
  ];
  for (const [raw, reason] of cases) {
    const r = parseBaseline(raw);
    assert.equal(r.ok, false, `deveria recusar ${reason}`);
    assert.equal(r.reason, reason);
    assert.equal(r.baseline, null, 'nunca devolve base parcial');
  }
});

test('ids de movimentação são ordenados, para que a mesma base sempre tenha a mesma forma', () => {
  const r = parseBaseline({ ...VALID, incorporatedMovementIds: ['7001', '7000'] });
  assert.deepEqual(r.baseline.incorporatedMovementIds, ['7000', '7001']);
});

test('taxa ausente ou vazia continua desconhecida na prova histórica', () => {
  const proof = fees => ({
    version: 1, complete: true,
    events: [{ id: '7000', ticker: 'SUZB3', walletId: 'principal', operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85, fees, type: 'Ação', kind: 'compra', isRf: false }],
  });
  for (const fees of [null, '', '   ']) {
    const r = parseBaseline({ ...VALID, coverage: 'COMPLETE', historyProof: proof(fees) });
    assert.equal(r.ok, true);
    assert.equal(r.baseline.historyProof.events[0].fees, null);
  }
  const zero = parseBaseline({ ...VALID, coverage: 'COMPLETE', historyProof: proof(0) });
  assert.equal(zero.ok, true);
  assert.equal(zero.baseline.historyProof.events[0].fees, 0);
});

test('baselinesEqual detecta mudança de conteúdo essencial (alteração concorrente)', () => {
  const a = parseBaseline(VALID).baseline;
  const b = parseBaseline({ ...VALID, quantity: 36, totalCost: 1534.8 }).baseline;
  assert.equal(baselinesEqual(a, parseBaseline(VALID).baseline), true);
  assert.equal(baselinesEqual(a, b), false);
  assert.equal(baselinesEqual(null, null), true);
  assert.equal(baselinesEqual(a, null), false);
});
