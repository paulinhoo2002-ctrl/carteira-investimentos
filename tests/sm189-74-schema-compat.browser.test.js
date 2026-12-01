'use strict';
// SM189.74B Fase 1: compatibilidade do campo opcional de base de conciliação no app real.
// Posições antigas sem base seguem iguais; posição com base válida não é recalculada pela sincronização antiga.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.74B — schema opcional e compatibilidade', () => {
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

  async function openApp() {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    return { ctx, page, errors };
  }

  const SETUP = `(() => {
    const mk = (id, date, qty, price) => ({ id, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date, qty, price, totalValue: Math.round(qty * price * 100) / 100, operation: 'compra', source: 'manual' });
    S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
    S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
    S.aportes.unshift(mk('7001', '2026-08-14', 15, 634.95 / 15));
    S.aportes.unshift(mk('7000', '2026-08-05', 21, 899.85 / 21));
  })()`;

  test('posição antiga sem base não muda na sincronização (comportamento preservado)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      const r = await page.evaluate(`(() => {
        ${SETUP};
        S.assets.push({ id: 9001, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0 });
        const before = JSON.stringify(S.assets.find(a => a.ticker === 'SUZB3'));
        syncAssetsFromAportes(false, false);
        const after = JSON.stringify(S.assets.find(a => a.ticker === 'SUZB3'));
        return { unchanged: before === after, qty: S.assets.find(a => a.ticker === 'SUZB3').qty };
      })()`);
      assert.equal(r.unchanged, true);
      assert.equal(r.qty, 21);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('posição com base de conciliação válida é protegida: quantidade, custo e base permanecem idênticos', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      const r = await page.evaluate(`(() => {
        ${SETUP};
        S.assets.push({ id: 9002, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0,
          reconciliationBaseline: { version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, coverage: 'PARTIAL', incorporatedMovementIds: ['7000'] } });
        const before = JSON.stringify(S.assets.find(a => a.ticker === 'SUZB3'));
        syncAssetsFromAportes(false, false);
        const after = JSON.stringify(S.assets.find(a => a.ticker === 'SUZB3'));
        return { unchanged: before === after, qty: S.assets.find(a => a.ticker === 'SUZB3').qty, hasBase: !!S.assets.find(a => a.ticker === 'SUZB3').reconciliationBaseline };
      })()`);
      assert.equal(r.unchanged, true, 'sincronização antiga não altera posição com base');
      assert.equal(r.qty, 21, 'compra de 14/08 não é aplicada sem confirmação');
      assert.equal(r.hasBase, true, 'base preservada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('base em versão futura é ignorada sem erro e a posição segue o comportamento antigo', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      const r = await page.evaluate(`(() => {
        ${SETUP};
        S.assets.push({ id: 9003, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0,
          reconciliationBaseline: { version: 9, ticker: 'SUZB3' } });
        syncAssetsFromAportes(false, false);
        return { qty: S.assets.find(a => a.ticker === 'SUZB3').qty };
      })()`);
      assert.equal(r.qty, 21);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
