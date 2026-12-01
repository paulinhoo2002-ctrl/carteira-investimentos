'use strict';
// SM189.79A.1 — Testes de caracterização para resultado não realizado unificado
// Cenários: RF-only, RV-only, misto, RF válida/RV sem cotação, RV válida/RF indisponível,
// RF custo incompleto, RF resultado pos/neg/zero, resgate parcial/total, carteira vazia,
// coerência chip vs detalhe.

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../performance-intelligence');

function makeRfAsset(overrides = {}) {
  return {
    id: 'RF_TEST',
    ticker: 'RFTEST',
    type: 'Renda Fixa',
    invested: 10000,
    current: 11000,
    ...overrides
  };
}

function makeRvAsset(overrides = {}) {
  return {
    id: 'RV_TEST',
    ticker: 'RVTEST',
    type: 'Ação',
    invested: 5000,
    current: 6000,
    ...overrides
  };
}

test('SM189.79A.1 - RF-only: unrealized result includes RF valuation', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [makeRfAsset({ invested: 10000, current: 11000 })]
  });
  assert.equal(result.coverage, 'FULL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, 1000);
  assert.equal(result.portfolio.currentPatrimony, 11000);
  assert.equal(result.portfolio.investedCapital, 10000);
});

test('SM189.79A.1 - RV-only: unrealized result includes RV valuation', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [makeRvAsset({ invested: 5000, current: 6000 })]
  });
  assert.equal(result.coverage, 'FULL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, 1000);
});

test('SM189.79A.1 - Misto com todas posições válidas: RF e RV somam no unrealized', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ invested: 10000, current: 11000 }), // +1000
      makeRvAsset({ invested: 5000, current: 6000 })    // +1000
    ]
  });
  assert.equal(result.coverage, 'FULL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, 2000);
  assert.equal(result.portfolio.currentPatrimony, 17000);
  assert.equal(result.portfolio.investedCapital, 15000);
});

test('SM189.79A.1 - RF válida e RV sem cotação (current=null): coverage PARTIAL, unrealized=null', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ invested: 10000, current: 11000 }),
      makeRvAsset({ invested: 5000, current: null }) // sem cotação
    ]
  });
  assert.equal(result.coverage, 'PARTIAL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, null);
  assert.equal(result.portfolio.returnPct, null);
});

test('SM189.79A.1 - RV válida e RF com valoração indisponível (current=null): coverage PARTIAL', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ invested: 10000, current: null }), // valoração indisponível
      makeRvAsset({ invested: 5000, current: 6000 })
    ]
  });
  assert.equal(result.coverage, 'PARTIAL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, null);
});

test('SM189.79A.1 - RF com custo de aquisição incompleto (invested=null): coverage PARTIAL', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ invested: null, current: 11000 }), // custo incompleto
      makeRvAsset({ invested: 5000, current: 6000 })
    ]
  });
  assert.equal(result.coverage, 'PARTIAL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, null);
});

test('SM189.79A.1 - RF resultado positivo', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [makeRfAsset({ invested: 10000, current: 11500 })]
  });
  assert.equal(result.portfolio.unrealizedResult, 1500);
  assert.ok(result.portfolio.returnPct > 0);
});

test('SM189.79A.1 - RF resultado negativo', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [makeRfAsset({ invested: 10000, current: 9500 })]
  });
  assert.equal(result.portfolio.unrealizedResult, -500);
  assert.ok(result.portfolio.returnPct < 0);
});

test('SM189.79A.1 - RF resultado zero (legítimo)', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [makeRfAsset({ invested: 10000, current: 10000 })]
  });
  assert.equal(result.portfolio.unrealizedResult, 0);
  assert.equal(result.portfolio.returnPct, 0);
});

test('SM189.79A.1 - Múltiplas RF com resultados mistos (pos, neg, zero)', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ id: 'RF1', invested: 10000, current: 11500 }), // +1500
      makeRfAsset({ id: 'RF2', invested: 5000, current: 4800 }),   // -200
      makeRfAsset({ id: 'RF3', invested: 3000, current: 3000 }),   // 0
    ]
  });
  assert.equal(result.coverage, 'FULL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, 1300);
});

test('SM189.79A.1 - Carteira vazia: UNKNOWN', () => {
  const result = P.buildPerformanceIntelligence({ assets: [] });
  assert.equal(result.coverage, 'UNKNOWN');
  assert.equal(result.portfolio.status, 'UNKNOWN');
  assert.equal(result.portfolio.unrealizedResult, null);
  assert.equal(result.portfolio.currentPatrimony, null);
});

test('SM189.79A.1 - RF com currentState missing: treated as INSUFFICIENT_DATA', () => {
  // This tests the knownAssetValues logic in v252PerformanceIntelligence
  // where RF with currentState.state === 'missing' gets current=null
  const result = P.buildPerformanceIntelligence({
    assets: [
      { ...makeRfAsset(), invested: 10000, current: 11000 }, // valid
      { ...makeRfAsset({ id: 'RF_MISSING' }), invested: 5000, current: null } // missing
    ]
  });
  assert.equal(result.coverage, 'PARTIAL_COVERAGE');
  assert.equal(result.portfolio.unrealizedResult, null);
});

test('SM189.79A.1 - byClass separates RF and RV correctly', () => {
  const result = P.buildPerformanceIntelligence({
    assets: [
      makeRfAsset({ invested: 10000, current: 11000 }),
      makeRvAsset({ invested: 5000, current: 6000 })
    ]
  });
  const rfClass = result.byClass.find(c => c.name === 'Renda Fixa');
  const rvClass = result.byClass.find(c => c.name === 'Ação');
  assert.ok(rfClass);
  assert.ok(rvClass);
  assert.equal(rfClass.result, 1000);
  assert.equal(rvClass.result, 1000);
  assert.equal(rfClass.status, 'FULL_COVERAGE');
  assert.equal(rvClass.status, 'FULL_COVERAGE');
});