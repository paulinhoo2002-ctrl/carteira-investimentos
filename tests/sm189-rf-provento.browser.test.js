'use strict';

// SM189 fluxo E: cadastro de provento pela interface. Permanente (promovido da sonda fluxo-E-provento).
// Valores esperados sao os digitados; reflexo em Dividendos medido antes e depois; persistencia na chave isolada.
// Fixture sintetica, rede externa bloqueada (unica externa aceita: fonte carregada pelo proprio index.html).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');
const br = s => Number(String(s).replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.'));

test('E: provento cadastrado pela interface aparece nos registros, em Dividendos e persiste', async () => {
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
    await page.evaluate(() => go('dividendos')); await page.waitForTimeout(400);
    const before = await page.evaluate(() => ({ n: S.proventos.length, q: S.proventos.filter(p => p.ticker === 'QAFI11').length, rec: (document.body.innerText.match(/Recebido este mês\s*(R\$\s*[\d.,]+)/) || [])[1] || null }));
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Registrar provento/.test(x.textContent) && x.getBoundingClientRect().height > 0); b.click(); });
    await page.locator('#qm-dt').waitFor({ state: 'visible' });
    await page.fill('#qm-dt', '2026-11-20');
    await page.fill('#qm-ti', 'QAFI11');
    await page.fill('#qm-value', '123,45');
    await page.fill('#qm-note', 'Provento sintetico SM36 E');
    await page.evaluate(() => { const b = [...document.querySelectorAll('.modal-open button, button')].find(x => /^Registrar provento$/.test(x.textContent.trim()) && !x.disabled); b.click(); });
    await page.waitForTimeout(700);
    const after = await page.evaluate(() => {
      const last = S.proventos.find(p => p.note === 'Provento sintetico SM36 E') || null;
      return { n: S.proventos.length, q: S.proventos.filter(p => p.ticker === 'QAFI11').length, last: last && { date: last.date, ticker: last.ticker, value: last.value }, rec: (document.body.innerText.match(/Recebido este mês\s*(R\$\s*[\d.,]+)/) || [])[1] || null };
    });
    assert.equal(after.n, before.n + 1, 'um provento incluido');
    assert.equal(after.q, before.q + 1, 'provento do ativo QAFI11');
    assert.deepEqual(after.last, { date: '2026-11-20', ticker: 'QAFI11', value: 123.45 }, 'data, ativo e valor conferem com o digitado');
    assert.equal(Math.round((br(after.rec) - br(before.rec)) * 100) / 100, 123.45, `Recebido este mes em Dividendos sobe exatamente o valor digitado (antes=${JSON.stringify(before.rec)} depois=${JSON.stringify(after.rec)})`);
    const isolada = await page.evaluate(() => (localStorage.getItem('civ5__localtest') || '').includes('Provento sintetico SM36 E'));
    assert.equal(isolada, true, 'gravado na chave isolada civ5__localtest');
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5')), null, 'chave de producao civ5 intocada');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined'); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => S.proventos.filter(p => p.note === 'Provento sintetico SM36 E').length), 1, 'persiste apos reload sem duplicar');
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa');
    await context.close();
  } finally {
    await browser.close(); srv.server.closeAllConnections(); srv.server.close();
  }
});
