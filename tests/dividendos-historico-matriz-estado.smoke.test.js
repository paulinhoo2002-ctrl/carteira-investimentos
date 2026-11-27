'use strict';
// SM189.79A.3 (Supermissão 23): regressão do Histórico mensal de Dividendos.
// Abrir o bloco, escolher Matriz e alternar modos não pode fechar o bloco nem esconder a tabela.
// Estado de abertura é só de UI da sessão: não grava em S, localStorage ou Firebase, e recarregar volta ao padrão fechado.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

function browserPath() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean).find(file => { try { fs.accessSync(file); return true; } catch { return false; } });
}

test('Histórico mensal de Dividendos: Matriz permanece visível e o bloco mantém o estado da sessão', async () => {
  const executablePath = browserPath();
  assert.ok(executablePath, 'Chrome/Edge nao encontrado');
  const { startLocalHttpServer } = require('./local-http-server');
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors = [];
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  const state = () => page.evaluate(() => ({
    open: document.querySelectorAll('.div-monthly-table-block[open]').length,
    table: document.querySelectorAll('.div-monthly-table-block .div-mat-table').length,
    tableVisible: (() => { const t = document.querySelector('.div-monthly-table-block .div-mat-table'); return !!t && t.offsetParent !== null && t.getBoundingClientRect().height > 0; })(),
    matrizOn: [...document.querySelectorAll('.div-monthly-toggle-btn')].some(x => x.textContent.trim() === 'Matriz' && x.getAttribute('aria-pressed') === 'true'),
    listOn: [...document.querySelectorAll('.div-monthly-toggle-btn')].some(x => x.textContent.trim() === 'Lista' && x.getAttribute('aria-pressed') === 'true'),
  }));
  const storage = () => page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  try {
    await page.goto(harness.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof go === 'function' && window.__LOCAL_TEST_MODE__ === true);
    await page.evaluate(() => go('dividendos'));
    await page.waitForSelector('.div-monthly-table-block > summary');
    const storageBefore = await storage();
    const stateBefore = await page.evaluate(() => JSON.stringify({ view: S.dividendMonthlyHistoryView, proventos: S.proventos.length }));

    // 1. Fechado por padrão.
    assert.equal((await state()).open, 0, 'histórico começa fechado');

    // 2. Usuário abre o histórico pelo próprio resumo.
    await page.locator('.div-monthly-table-block > summary').first().click();
    assert.equal((await state()).open, 1, 'abre pelo resumo');

    // 3. Usuário escolhe Matriz: bloco continua aberto e tabela fica visível.
    await page.locator('.div-monthly-toggle-btn', { hasText: 'Matriz' }).first().click();
    await page.waitForSelector('.div-monthly-table-block .div-mat-table', { state: 'attached' });
    let s = await state();
    assert.equal(s.open, 1, 'bloco permanece aberto após render da Matriz');
    assert.equal(s.matrizOn, true, 'Matriz selecionada');
    assert.equal(s.tableVisible, true, 'tabela da matriz efetivamente visível');

    // 4. Alternância Matriz -> Lista -> Matriz sem fechar o bloco.
    await page.locator('.div-monthly-toggle-btn', { hasText: 'Lista' }).first().click();
    s = await state();
    assert.equal(s.open, 1, 'bloco aberto na Lista');
    assert.equal(s.listOn, true, 'Lista selecionada');
    assert.equal(s.table, 0, 'matriz não aparece na Lista');
    await page.locator('.div-monthly-toggle-btn', { hasText: 'Matriz' }).first().click();
    s = await state();
    assert.equal(s.open, 1);
    assert.equal(s.tableVisible, true);

    // 5. Fechamento voluntário é respeitado no render seguinte.
    await page.locator('.div-monthly-table-block > summary').first().click();
    assert.equal((await state()).open, 0, 'usuário fecha o bloco');
    await page.waitForTimeout(100); // evento toggle do <details> é assíncrono
    await page.evaluate(() => render());
    assert.equal((await state()).open, 0, 'fechamento voluntário persiste após render');

    // 6. Estado de UI não entra em S nem em localStorage.
    assert.equal(await storage(), storageBefore, 'localStorage inalterado');
    const proventosBefore = JSON.parse(stateBefore).proventos;
    const proventosAfter = await page.evaluate(() => S.proventos.length);
    assert.equal(proventosAfter, proventosBefore, 'registros de proventos inalterados');
    assert.equal(await page.evaluate(() => Object.prototype.hasOwnProperty.call(S, 'divMonthlyHistoryBlockUiOpen')), false, 'estado de abertura fora de S');

    // 7. Recarregar volta ao padrão fechado (estado não persistido).
    await page.locator('.div-monthly-table-block > summary').first().click();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof go === 'function' && window.__LOCAL_TEST_MODE__ === true);
    await page.evaluate(() => go('dividendos'));
    await page.waitForSelector('.div-monthly-table-block > summary');
    assert.equal((await state()).open, 0, 'após recarregar o bloco volta fechado');

    // 8. Sem erros de página.
    assert.deepEqual(errors.filter(e => !/favicon|Failed to load resource/i.test(e)), [], 'sem erros de página');
  } finally {
    await browser.close();
    harness.server.closeAllConnections();
    harness.server.close();
  }
});
