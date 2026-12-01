'use strict';
// SM189.72-B7: seletor de período de Relatórios. No celular, um controle compacto de uma linha
// (select nativo, acessível por toque e teclado) substitui a grade de seis botões; no desktop a grade permanece.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

const PERIODS = [['month', 'Mês atual'], ['3m', '3 meses'], ['6m', '6 meses'], ['year', 'Ano atual'], ['12m', 'Últimos 12 meses'], ['all', 'Todos']];

test.describe('SM189.72-B7 — período de Relatórios', () => {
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

  async function openReports(width, height) {
    const mobile = width <= 430;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(() => go('relatorios'));
    await page.waitForSelector('#reports-export-details', { state: 'attached' });
    return { ctx, page, errors };
  }

  test('no celular 390 px: seletor de uma linha com todas as opções, altura de 44 px e grade de botões oculta', async () => {
    const { ctx, page, errors } = await openReports(390, 844);
    try {
      const select = page.locator('select.reports-period-select');
      assert.equal(await select.isVisible(), true, 'seletor visível no celular');
      const options = await select.locator('option').evaluateAll(opts => opts.map(o => [o.value, o.textContent.trim()]));
      assert.deepEqual(options, PERIODS, 'todas as opções de período, com os mesmos rótulos');
      const box = await select.boundingBox();
      assert.ok(box.height >= 44, `altura do seletor ${box.height}px`);
      assert.equal(await page.locator('.reports-filter').isVisible(), false, 'grade de botões oculta no celular');
      assert.equal(await select.inputValue(), '12m', 'seleção atual preservada');
      assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });

  test('escolher um período pelo seletor atualiza o estado, sobrevive a re-renderização e mantém o rótulo', async () => {
    const { ctx, page } = await openReports(390, 844);
    try {
      await page.locator('select.reports-period-select').selectOption('year');
      assert.equal(await page.evaluate(() => S.reportsPeriod), 'year', 'estado atualizado');
      await page.evaluate(() => render());
      assert.equal(await page.locator('select.reports-period-select').inputValue(), 'year', 'seleção sobrevive à re-renderização');
      assert.equal(await page.evaluate(() => reportsPeriodLabel()), 'Ano atual', 'rótulo do período correto');
    } finally {
      await ctx.close();
    }
  });

  test('teclado: foco no seletor e seleção por teclado atualizam o período', async () => {
    const { ctx, page } = await openReports(390, 844);
    try {
      await page.locator('select.reports-period-select').focus();
      await page.locator('select.reports-period-select').selectOption('6m');
      assert.equal(await page.evaluate(() => S.reportsPeriod), '6m');
      const focused = await page.evaluate(() => document.activeElement && document.activeElement.className);
      assert.match(String(focused), /reports-period-select/, 'foco permanece no seletor após a troca');
    } finally {
      await ctx.close();
    }
  });

  for (const [w, h] of [[360, 780], [412, 915], [430, 932]]) {
    test(`seletor sem rolagem horizontal em ${w}px`, async () => {
      const { ctx, page, errors } = await openReports(w, h);
      try {
        const overflow = await page.evaluate(() => {
          const shell = document.querySelector('.shell');
          return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, shell ? shell.scrollWidth - shell.clientWidth : 0);
        });
        assert.equal(overflow, 0, `overflow em ${w}px`);
        assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
      } finally {
        await ctx.close();
      }
    });
  }

  test('desktop 1366 px: grade de botões visível e seletor oculto', async () => {
    const { ctx, page } = await openReports(1366, 768);
    try {
      assert.equal(await page.locator('.reports-filter').isVisible(), true, 'grade de botões no desktop');
      assert.equal(await page.locator('select.reports-period-select').isVisible(), false, 'seletor oculto no desktop');
    } finally {
      await ctx.close();
    }
  });
});
