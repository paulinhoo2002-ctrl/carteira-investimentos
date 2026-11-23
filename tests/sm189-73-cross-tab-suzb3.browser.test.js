'use strict';
// SM189.73 (P0, somente diagnóstico): caso SUZB3 entre Lançamentos, Ativos e totais de carteira.
// Caracteriza o comportamento ATUAL. Não corrige dados nem altera regra financeira: o owner decide a fonte canônica.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.73 — SUZB3 entre abas (estado atual, P0 em aberto)', () => {
  let server;
  let browser;
  test.before(async () => {
    const { chromium } = await import('playwright-core');
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge não encontrado (defina CHROME_PATH)');
    server = await startLocalHttpServer(path.join(__dirname, '..'));
    browser = await chromium.launch({ executablePath, headless: true });
  });
  test.after(async () => {
    if (browser) await browser.close();
    if (server) server.server.close();
  });

  test('duas compras de SUZB3 em Lançamentos não alteram a posição de Ativos, e o diagnóstico marca INCOMPLETE', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
      await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await page.addScriptTag({ path: path.join(__dirname, '..', 'position-reconciliation.js') });
      const r = await page.evaluate(() => {
        const mk = (id, date, qty, price) => ({ id, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date, qty, price, totalValue: Math.round(qty * price * 100) / 100, operation: 'compra', source: 'manual' });
        S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
        S.assets.push({ id: 9001, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0 });
        S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
        S.aportes.unshift(mk(7001, '2026-08-14', 15, 634.95 / 15));
        S.aportes.unshift(mk(7000, '2026-08-05', 21, 899.85 / 21));
        const before = JSON.stringify(S.assets.map(a => [a.ticker, a.qty, a.avg_price]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
        syncAssetsFromAportes(false, false);
        const pos = S.assets.find(a => a.ticker === 'SUZB3');
        const derived = S.aportes.filter(a => a.ticker === 'SUZB3').reduce((s, a) => s + Number(a.qty), 0);
        const diag = PositionReconciliation.evaluatePortfolio({ aportes: S.aportes, assets: S.assets, coverageByTicker: {} }).find(x => x.ticker === 'SUZB3');
        const after = JSON.stringify(S.assets.map(a => [a.ticker, a.qty, a.avg_price]).sort((x, y) => (x[0] < y[0] ? -1 : 1)));
        return { positionQty: pos ? pos.qty : null, positionAvg: pos ? pos.avg_price : null, derived, unchangedAfterSync: before === after, diag };
      });
      assert.equal(r.derived, 36, 'Lançamentos registram 36 unidades');
      assert.equal(r.positionQty, 21, 'ESTADO ATUAL: Ativos continua com 21 (P0 em aberto)');
      assert.equal(r.positionAvg, 42.85, 'custo médio preservado sem cobertura comprovada');
      assert.equal(r.unchangedAfterSync, true, 'sincronização não altera quantidade nem custo médio de nenhuma posição sem cobertura comprovada');
      assert.equal(r.diag.status, 'INCOMPLETE');
      assert.equal(r.diag.reason, 'HISTORY_COVERAGE_UNPROVEN');
      assert.equal(r.diag.difference, 15);
      assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });
});
