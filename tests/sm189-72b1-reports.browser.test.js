'use strict';
// SM189.72-B1: Relatórios. Contagens do painel de exportação são de REGISTROS, não de cobertura financeira.
// "0 proventos" não pode sugerir que todos os meses tiveram recebimento zero. Formatos e avisos preservados.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');
const { navigateToVisibleRoute } = require('./helpers/grouped-navigation');

test.describe('SM189.72-B1 — Relatórios', () => {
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

  async function openReports(width = 1366, height = 768) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await navigateToVisibleRoute(page, 'relatorios');
    await page.waitForSelector('#reports-export-details', { state: 'attached' });
    return page;
  }

  test('contagens do escopo são rotuladas como registros, não como período completo', async () => {
    const page = await openReports();
    try {
      const values = await page.evaluate(() => [...document.querySelectorAll('.reports-export-context-item')].map(item => ({
        label: item.querySelector('.reports-export-context-label')?.textContent.trim(),
        value: item.querySelector('.reports-export-context-value')?.textContent.trim(),
      })));
      const movement = values.find(v => v.label === 'Movimentações');
      const income = values.find(v => v.label === 'Proventos');
      assert.ok(movement && income, 'itens de movimentações e proventos existem');
      assert.match(movement.value, /registr/, `movimentações: ${movement.value}`);
      assert.match(income.value, /registr/, `proventos: ${income.value}`);
      assert.doesNotMatch(income.value, /no período$/, 'não pode sugerir cobertura do período');
    } finally {
      await page.close();
    }
  });

  test('avisos de que exportação não é backup são preservados', async () => {
    const page = await openReports();
    try {
      const note = await page.evaluate(() => document.querySelector('.reports-export-context-note')?.textContent || '');
      assert.match(note, /Não inclui:\s*backup de restauração/);
      assert.match(note, /CSV, JSON e PDF/);
      const footnote = await page.locator('.reports-footnote').filter({ hasText: /Exportações são somente para consulta/ }).innerText();
      assert.match(footnote, /não substituem o Backup/);
    } finally {
      await page.close();
    }
  });

  test('painel de exportação começa fechado e o botão Exportar o abre por teclado', async () => {
    const page = await openReports();
    try {
      assert.equal(await page.evaluate(() => document.getElementById('reports-export-details').open), false, 'fechado por padrão');
      await page.locator('#reports-export-details > summary').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.getElementById('reports-export-details').open), true, 'Enter abre o painel');
    } finally {
      await page.close();
    }
  });
});
