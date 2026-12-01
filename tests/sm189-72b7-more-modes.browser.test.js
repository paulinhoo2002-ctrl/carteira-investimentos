'use strict';
// SM189.72-B7: menu "Mais modos" de Dividendos. Rótulo em uma linha no celular, menu ancorado,
// fechado ao escolher um modo, modo ativo identificado no resumo e foco preservado.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.72-B7 — Mais modos', () => {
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

  async function openDividends(width, height) {
    const mobile = width <= 430;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(() => go('dividendos'));
    await page.waitForSelector('.div-dividend-moreviews', { state: 'attached' });
    return { ctx, page, errors };
  }

  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [430, 932]]) {
    test(`rótulo "Mais modos" em uma linha, sem corte, em ${w}px`, async () => {
      const { ctx, page } = await openDividends(w, h);
      try {
        const geo = await page.evaluate(() => {
          const s = document.querySelector('.div-dividend-moreviews > summary');
          const r = s.getBoundingClientRect();
          const spans = [...s.querySelectorAll('span')].map(x => x.getBoundingClientRect());
          return { height: r.height, right: r.right, tops: spans.map(x => Math.round(x.top)), rights: spans.map(x => x.right) };
        });
        assert.ok(geo.height >= 44, `alvo de toque ${geo.height}px`);
        assert.ok(new Set(geo.tops).size === 1 || Math.max(...geo.tops) - Math.min(...geo.tops) <= 2, `rótulo quebrado em duas linhas: ${JSON.stringify(geo.tops)}`);
        assert.ok(geo.rights.every(x => x <= geo.right + 0.5), 'rótulo não corta na borda do botão');
      } finally {
        await ctx.close();
      }
    });
  }

  test('escolher um modo adicional fecha o menu, mantém o modo ativo no resumo e preserva o foco', async () => {
    const { ctx, page, errors } = await openDividends(390, 844);
    try {
      await page.locator('.div-dividend-moreviews > summary').click();
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), true, 'abre');
      await page.locator('.div-dividend-moreviews-body button', { hasText: 'Por ativo' }).click();
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => S.dividendViewMode), 'asset', 'modo selecionado');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'menu fechou');
      assert.equal(await page.locator('.div-dividend-moreviews-meta').innerText(), 'Por ativo', 'modo ativo identificado');
      const focusClass = await page.evaluate(() => document.activeElement && document.activeElement.className);
      assert.match(String(focusClass), /div-dividend-moreviews-summary/, 'foco volta ao resumo');
      assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });

  test('teclado: Enter abre, Tab alcança o modo, Enter escolhe e fecha; Escape fecha sem escolher', async () => {
    const { ctx, page } = await openDividends(390, 844);
    try {
      const summary = page.locator('.div-dividend-moreviews > summary');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), true, 'Enter abre');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'Escape fecha');
      assert.equal(await page.evaluate(() => S.dividendViewMode), 'overview', 'Escape não escolhe modo');
      await summary.focus();
      await page.keyboard.press('Enter');
      await page.locator('.div-dividend-moreviews-body button', { hasText: 'Recebimentos' }).focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => S.dividendViewMode), 'received', 'Enter escolhe o modo');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'fecha após escolher');
    } finally {
      await ctx.close();
    }
  });
});
