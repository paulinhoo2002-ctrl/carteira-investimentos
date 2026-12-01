'use strict';
// SM189.77J (Fase 3): importação B3 com itens sintéticos. Preço de aquisição NÃO é cotação atual;
// custo NÃO vira valor de mercado; cotação válida existente NÃO é sobrescrita pelo preço de compra.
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
    // Gate de importação B3: só aplica fora da carteira principal. Usa carteira de teste ativa (sem persistir: testMode).
    await page.evaluate(() => {
      const mk = (id, name) => ({ id, name, assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} });
      S.wallets = [mk('w1', 'Principal'), mk('w2', 'Teste B3')];
      S.activeWalletId = 'w2';
      S.quotes = {};
      syncStateFromWallet(activeWallet());
      S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = [];
    });
    await fn(page);
  } finally {
    await browser.close();
    harness.server.close();
  }
}

// Item sintético no formato do candidato de parseB3PositionWorkbook.
const item = (over) => ({
  ticker: 'XXXX3', qty: 10, price: 20, value: 200, currentValue: 200, marketValue: null,
  unitPrice: 20, type: 'Ação', sector: 'Teste', product: 'XXXX3 ON', sheet: 'Posição', kind: 'posicao', date: '2026-11-08',
  ...over,
});

test('ativo novo sem valor de mercado: custo preservado, cotação e valor de mercado DESCONHECIDOS', () => withPage(async page => {
  const r = await page.evaluate(it => {
    applyB3ImportedPositions([it], '2026-11-08');
    const a = S.assets.find(x => x.ticker === 'XXXX3');
    return { qty: a.qty, avg: a.avg_price, current_price: a.current_price ?? null, current_value: a.current_value ?? null, known: assetMarketValueKnown(a), status: cx().valuationStatus };
  }, item({}));
  assert.equal(r.qty, 10, 'quantidade preservada');
  assert.equal(r.avg, 20, 'preço médio/aquisição preservado');
  assert.equal(r.current_price, null, 'preço de compra NÃO vira cotação atual');
  assert.equal(r.current_value, null, 'custo NÃO vira valor de mercado');
  assert.equal(r.known, false, 'valor de mercado desconhecido');
  assert.equal(r.status, 'UNAVAILABLE', 'carteira sem avaliação conhecida');
}));

test('ativo novo com valor de mercado válido no arquivo: cotação e valor vêm da avaliação informada', () => withPage(async page => {
  const r = await page.evaluate(it => {
    applyB3ImportedPositions([it], '2026-11-08');
    const a = S.assets.find(x => x.ticker === 'XXXX3');
    return { current_price: a.current_price, current_value: a.current_value, known: assetMarketValueKnown(a) };
  }, item({ marketValue: 250 }));
  assert.equal(r.current_price, 25, 'cotação = valor de mercado / quantidade');
  assert.equal(r.current_value, 250);
  assert.equal(r.known, true);
}));

test('atualização sem valor de mercado NÃO sobrescreve cotação válida existente com o preço de compra', () => withPage(async page => {
  const r = await page.evaluate(it => {
    S.assets = [{ id: 9100, ticker: 'XXXX3', type: 'Ação', sector: 'Teste', qty: 10, avg_price: 18, current_price: 30, current_value: 300, dy: 0 }];
    applyB3ImportedPositions([it], '2026-11-08');
    const a = S.assets.find(x => x.ticker === 'XXXX3');
    return { current_price: a.current_price, known: assetMarketValueKnown(a) };
  }, item({}));
  assert.equal(r.current_price, 30, 'cotação válida anterior preservada');
  assert.equal(r.known, true);
}));
