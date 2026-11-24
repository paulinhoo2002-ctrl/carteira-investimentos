'use strict';
// SM189.77I: contrato de avaliação. Posição positiva sem cotação válida é DESCONHECIDA (nunca zero nem custo).
// Fixtures sintéticas determinísticas; asserts de números e estados de cx(), não de presença de elementos.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const repo = path.join(__dirname, '..');

async function withPage(fn) {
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

// Monta uma carteira determinística de ações (sem renda fixa), independente da fixture rica.
const setAssets = (page, assets) => page.evaluate(list => {
  S.assets = list.map((a, i) => ({ id: 8000 + i, type: 'Ação', sector: 'Teste', dy: 0, ...a }));
  render();
}, assets);
const cxOf = page => page.evaluate(() => { const c = cx(); return { tI: c.tI, tC: c.tC, tG: c.tG, tGP: c.tGP, status: c.valuationStatus, complete: c.valuationComplete, unevaluatedCount: c.unevaluatedCount, unevaluatedCost: c.unevaluatedCost, tIEvaluated: c.tIEvaluated }; });

const A = { ticker: 'AAAA3', qty: 100, avg_price: 10, current_price: 12 };
const B_NO_QUOTE = { ticker: 'BBBB3', qty: 50, avg_price: 20 };
const ZERO = { ticker: 'ZZZZ3', qty: 0, avg_price: 0 };

test('1. posição com cotação válida: valor = qty × cotação, status COMPLETE', () => withPage(async page => {
  await setAssets(page, [A]);
  const c = await cxOf(page);
  assert.equal(c.tC, 1200);
  assert.equal(c.tI, 1000);
  assert.equal(c.tG, 200);
  assert.equal(c.status, 'COMPLETE');
  assert.equal(c.complete, true);
}));

test('2. posição positiva sem cotação: NÃO vira zero nem custo; avaliação PARCIAL/UNAVAILABLE', () => withPage(async page => {
  await setAssets(page, [B_NO_QUOTE]);
  const c = await cxOf(page);
  assert.equal(c.status, 'UNAVAILABLE', 'única posição sem cotação = avaliação indisponível');
  assert.equal(c.unevaluatedCount, 1);
  assert.equal(c.unevaluatedCost, 1000);
  assert.equal(c.tG, 0, 'sem base comparável o resultado não é calculado');
  assert.equal(c.tC, 0);
  assert.notEqual(c.tC, c.tI, 'custo não pode substituir valor de mercado');
}));

test('3. posição zerada reconciliada: zero conhecido, não prejudica a cobertura das posições abertas', () => withPage(async page => {
  await setAssets(page, [A, ZERO]);
  const c = await cxOf(page);
  assert.equal(c.status, 'COMPLETE');
  assert.equal(c.unevaluatedCount, 0);
  assert.equal(c.tC, 1200);
}));

test('4. carteira com avaliação completa: todos os totais iguais ao cálculo com cotação', () => withPage(async page => {
  await setAssets(page, [A, { ticker: 'CCCC3', qty: 10, avg_price: 5, current_price: 6 }]);
  const c = await cxOf(page);
  assert.equal(c.tC, 1260);
  assert.equal(c.tI, 1050);
  assert.equal(c.tG, 210);
  assert.equal(c.complete, true);
}));

test('5. carteira com avaliação parcial: resultado sobre base comparável; universo sem avaliação identificado', () => withPage(async page => {
  await setAssets(page, [A, B_NO_QUOTE]);
  const c = await cxOf(page);
  assert.equal(c.status, 'PARTIAL');
  assert.equal(c.tC, 1200, 'valor apenas das posições avaliadas');
  assert.equal(c.tIEvaluated, 1000, 'base comparável = custo só das avaliadas');
  assert.equal(c.tG, 200, 'resultado comparável, não R$ 200 - R$ 1.000 fabricados');
  assert.equal(Math.round(c.tGP * 100) / 100, 20);
  assert.equal(c.unevaluatedCount, 1);
  assert.equal(c.unevaluatedCost, 1000);
  assert.equal(c.complete, false);
}));

test('6. carteira sem avaliação conhecida: valor indisponível, nunca R$ 0,00 como patrimônio', () => withPage(async page => {
  await setAssets(page, [B_NO_QUOTE, { ticker: 'DDDD3', qty: 5, avg_price: 4, current_price: 0 }]);
  const c = await cxOf(page);
  assert.equal(c.status, 'UNAVAILABLE');
  assert.equal(c.unevaluatedCount, 2);
}));

test('7. carteira comprovadamente sem posições abertas: zero conhecido permitido', () => withPage(async page => {
  await setAssets(page, []);
  const c = await cxOf(page);
  assert.equal(c.status, 'NO_POSITIONS');
  assert.equal(c.tC, 0);
  assert.equal(c.tG, 0);
  assert.equal(c.complete, true);
}));

test('Relatórios: avaliação parcial aparece no KPI "Valor das posições" sem esconder o número', () => withPage(async page => {
  await setAssets(page, [A, B_NO_QUOTE]);
  await page.evaluate(() => go('relatorios'));
  await page.waitForSelector('.reports-premium-kpis .reports-kpi');
  const kpi = await page.evaluate(() => {
    const k = [...document.querySelectorAll('.reports-premium-kpis .reports-kpi')].find(n => /Valor das posições/.test(n.querySelector('.label')?.textContent || ''));
    return { value: (k?.querySelector('.value')?.textContent || '').replace(/ /g, ' '), sub: k?.querySelector('.sub')?.textContent || '' };
  });
  assert.match(kpi.value, /^R\$ 1\.200,00$/, 'valor apenas das avaliadas');
  assert.match(kpi.sub, /Avaliação parcial: 1 sem cotação/);
}));

test('Relatórios: sem avaliação conhecida o KPI mostra "—" e cotação indisponível', () => withPage(async page => {
  await setAssets(page, [B_NO_QUOTE]);
  await page.evaluate(() => go('relatorios'));
  await page.waitForSelector('.reports-premium-kpis .reports-kpi');
  const kpi = await page.evaluate(() => {
    const k = [...document.querySelectorAll('.reports-premium-kpis .reports-kpi')].find(n => /Valor das posições/.test(n.querySelector('.label')?.textContent || ''));
    return { value: (k?.querySelector('.value')?.textContent || '').trim(), sub: k?.querySelector('.sub')?.textContent || '' };
  });
  assert.equal(kpi.value, '—');
  assert.equal(kpi.sub, 'Cotação indisponível');
}));
