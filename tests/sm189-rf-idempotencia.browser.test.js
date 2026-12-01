'use strict';

// SM189 fluxo L: idempotencia. Permanente (promovido da sonda fluxo-L-idempotencia).
// Repete navegacao entre telas e recarregamentos. Confirmacao de conciliacao repetida e coberta pelo teste SUZB3 (fora deste arquivo).
// Esperado: quantidade, custo, patrimonio e numero de registros identicos em todas as repeticoes.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

test('L: repeticoes de navegacao e recarregamento nao alteram quantidade, custo, patrimonio nem registros', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await context.addInitScript(() => { Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false }); });
    const page = await context.newPage();
    const outbound = [];
    await page.route('**/*', route => {
      const u = new URL(route.request().url());
      if (['127.0.0.1', 'localhost'].includes(u.hostname)) return route.continue();
      outbound.push(u.hostname); return route.abort();
    });
    await page.goto(`${srv.url}${srv.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof go === 'function' && typeof S !== 'undefined');
    await applyRichFixture(page, NOW);
    const snap = () => page.evaluate(() => ({
      quantidades: S.assets.map(x => [x.ticker, x.qty]),
      custoTotal: Math.round(S.assets.reduce((s, x) => s + (x.type === 'Renda Fixa' ? FinanceCore.assetAppliedValue(x) : x.qty * x.avg_price), 0) * 100) / 100,
      patrimonio: Math.round(S.assets.reduce((s, x) => s + (x.type === 'Renda Fixa' ? FinanceCore.assetCurrentValue(x) : x.qty * x.current_price), 0) * 100) / 100,
      registros: S.aportes.length + (S.rfEvents || []).length,
      proventos: S.proventos.length,
    }));
    const base = await snap();
    const rotas = ['dashboard', 'ativos', 'aportes', 'dividendos', 'rentabilidade', 'patrimonio', 'relatorios', 'renda-fixa', 'metas'];
    for (let ciclo = 1; ciclo <= 3; ciclo++) {
      for (const r of rotas) { await page.evaluate(x => go(x), r); await page.waitForTimeout(120); }
      assert.deepEqual(await snap(), base, `ciclo ${ciclo}: navegacao repetida mantem o estado`);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof S !== 'undefined'); await page.waitForTimeout(400);
      assert.deepEqual(await snap(), base, `ciclo ${ciclo}: recarregamento mantem o estado`);
    }
    const isol = await page.evaluate(() => ({ isolada: (localStorage.getItem('civ5__localtest') || '').length > 0, producao: localStorage.getItem('civ5') }));
    assert.equal(isol.isolada, true, 'persistencia na chave isolada');
    assert.equal(isol.producao, null, 'chave de producao civ5 intocada');
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});
