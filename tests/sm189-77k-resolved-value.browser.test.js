'use strict';
// SM189.77K (F1): resolvedValue. Igualdade com o custo NÃO prova origem; valor explícito só vale como mercado
// com origem comprovada (quoteSource). Asserts de números e estados da alocação, não de presença.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const repo = path.join(__dirname, '..');

async function withPage(fn) {
  const harness = await startLocalHttpServer(repo);
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await fn(page);
  } finally {
    await browser.close();
    harness.server.close();
  }
}

const rowOf = (page, asset) => page.evaluate(a => {
  S.assets = [{ id: 7700, type: 'Ação', sector: 'Teste', dy: 0, ...a }];
  const row = portfolioAllocationSnapshot().rows.find(r => r.ticker === a.ticker);
  return { value: row.value, status: row.valueStatus };
}, asset);

test('origem comprovada de mercado (B3_MARKET): valor explícito é aceito', () => withPage(async page => {
  const r = await rowOf(page, { ticker: 'AAAA3', qty: 10, avg_price: 20, current_price: 25, current_value: 250, quoteSource: 'B3_MARKET' });
  assert.equal(r.value, 250);
  assert.equal(r.status, 'AVAILABLE');
}));

test('coincidência legítima: preço de mercado igual ao preço médio continua sendo avaliação (não é "custo")', () => withPage(async page => {
  const r = await rowOf(page, { ticker: 'BBBB3', qty: 10, avg_price: 20, current_price: 20, current_value: 200, quoteSource: 'yahoo' });
  assert.equal(r.value, 200, 'valor de mercado legítimo igual ao custo é aceito pela origem');
  assert.equal(r.status, 'AVAILABLE');
}));

test('valor explícito SEM origem comprovada e sem preço: desconhecido, não promovido a avaliação', () => withPage(async page => {
  const r = await rowOf(page, { ticker: 'CCCC3', qty: 10, avg_price: 20, current_value: 200 });
  assert.equal(r.value, null);
  assert.equal(r.status, 'UNKNOWN');
}));

test('valor explícito SEM origem divergente do preço: não é usado; vale somente qty × preço existente', () => withPage(async page => {
  const r = await rowOf(page, { ticker: 'DDDD3', qty: 10, avg_price: 20, current_price: 26, current_value: 300 });
  assert.equal(r.value, 260, 'o valor explícito de R$ 300 sem origem não pode ser usado');
  assert.equal(r.status, 'AVAILABLE');
}));

test('posição zerada reconciliada: zero conhecido', () => withPage(async page => {
  const r = await rowOf(page, { ticker: 'EEEE3', qty: 0, avg_price: 0 });
  assert.equal(r.value, 0);
  assert.equal(r.status, 'LEGITIMATE_ZERO');
}));
