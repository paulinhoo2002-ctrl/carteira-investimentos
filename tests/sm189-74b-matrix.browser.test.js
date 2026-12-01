'use strict';
// SM189.74 (matriz): mesma carteira e mesmo instante. Ativos, cálculo de carteira (cx) e Relatórios
// precisam concordar no valor investido antes e depois da conciliação. Telas não exercitadas ficam fora do PASS.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

const SETUP = `(() => {
  const mk = (id, date, qty, price) => ({ id, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date, qty, price, totalValue: Math.round(qty * price * 100) / 100, operation: 'compra', source: 'manual' });
  S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
  S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
  S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0, source: 'manual' });
  S.aportes.unshift(mk('7001', '2026-08-14', 15, 634.95 / 15));
  S.aportes.unshift(mk('7000', '2026-08-05', 21, 899.85 / 21));
  render();
})()`;

test.describe('SM189.74 — matriz de consistência entre telas', () => {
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

  test('Ativos, cálculo de carteira e Relatórios concordam no investido antes e depois da confirmação', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
      await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await page.evaluate(SETUP);
      const read = () => page.evaluate(() => ({
        assetsInvested: Math.round(S.assets.reduce((s, a) => s + a.qty * a.avg_price, 0) * 100) / 100,
        cxInvested: Math.round(cx().tI * 100) / 100,
        reportsInvested: Math.round(reportsSnapshot().portfolio.tI * 100) / 100,
      }));
      const before = await read();
      assert.equal(before.assetsInvested, before.cxInvested, 'antes: Ativos = cálculo de carteira');
      assert.equal(before.cxInvested, before.reportsInvested, 'antes: cálculo = Relatórios');
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      const after = await read();
      assert.equal(after.assetsInvested, after.cxInvested, 'depois: Ativos = cálculo de carteira');
      assert.equal(after.cxInvested, after.reportsInvested, 'depois: cálculo = Relatórios');
      assert.equal(Math.round((after.cxInvested - before.cxInvested) * 100) / 100, 634.95, 'variação igual à compra pendente aplicada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
