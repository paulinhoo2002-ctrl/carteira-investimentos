'use strict';
// SM189.77J (Fase 1): regressão real de posição SEM cotação, a partir da fixture rica.
// Remove a cotação de QAAA3 (custo R$ 3.408). Antes da correção, cx() dava resultado R$ 147 (perda fictícia).
// Agora: valor e resultado da posição UNKNOWN, carteira PARTIAL e resultado sobre base comparável.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const repo = path.join(__dirname, '..');
const cents = x => Math.round(x * 100);

async function withRich(fn) {
  const harness = await startLocalHttpServer(repo);
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await applyRichFixture(page);
    await fn(page);
  } finally {
    await browser.close();
    harness.server.close();
  }
}

test('QAAA3 sem cotação: posição UNKNOWN, carteira PARTIAL e nenhuma perda fictícia (R$ 147 rejeitado)', () => withRich(async page => {
  const r = await page.evaluate(() => {
    const full = cx();
    const a = S.assets.find(x => x.ticker === 'QAAA3');
    const price = a.current_price;
    a.current_price = null;
    const part = cx();
    const row = portfolioAllocationSnapshot().rows.find(x => x.ticker === 'QAAA3');
    const costQ = Number(a.qty) * Number(a.avg_price);
    a.current_price = price;
    return {
      qty: a.qty, avg: a.avg_price, costQ,
      fullStatus: full.valuationStatus, partStatus: part.valuationStatus,
      partTC: part.tC, partTIEval: part.tIEvaluated, partTG: part.tG, partTGP: part.tGP,
      unevaluatedCount: part.unevaluatedCount, unevaluatedCost: part.unevaluatedCost,
      rowValue: row ? row.value : 'missing', rowStatus: row ? row.valueStatus : 'missing',
    };
  });
  assert.equal(r.qty, 120, 'quantidade conhecida');
  assert.equal(cents(r.costQ), 340800, 'custo conhecido: R$ 3.408,00');
  assert.equal(r.fullStatus, 'COMPLETE');
  assert.equal(r.partStatus, 'PARTIAL', 'carteira parcial sem cotação de QAAA3');
  assert.equal(r.rowValue, null, 'valor de mercado de QAAA3 é desconhecido, não zero nem custo');
  assert.equal(r.rowStatus, 'UNKNOWN');
  assert.equal(r.unevaluatedCount, 1);
  assert.equal(cents(r.unevaluatedCost), 340800);
  assert.notEqual(Math.round(r.partTG), 147, 'resultado de R$ 147 (perda fictícia) não pode voltar');
  assert.equal(Math.round(r.partTG), 3555, 'resultado sobre base comparável das posições avaliadas');
  assert.equal(cents(r.partTIEval) + cents(r.unevaluatedCost), cents(77982), 'base comparável + não avaliado = custo total');
  assert.ok(Math.abs(r.partTGP - 4.77) < 0.01, 'rentabilidade parcial sobre base comparável');
}));

test('carteira com todas as cotações: resultado completo preservado (golden de completa)', () => withRich(async page => {
  const c = await page.evaluate(() => { const x = cx(); return { tC: x.tC, tG: x.tG, status: x.valuationStatus }; });
  assert.equal(c.tC, 82557);
  assert.equal(c.tG, 4575);
  assert.equal(c.status, 'COMPLETE');
}));
