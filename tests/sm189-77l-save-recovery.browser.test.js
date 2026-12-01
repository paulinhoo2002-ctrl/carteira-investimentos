'use strict';
// SM189.77L: falha recuperável de gravação no app real (harness isolado civ5__localtest).
// Prova: falha de setItem não regrava estado no beforeunload, nova gravação validada recupera, e o beforeunload volta ao normal.
// Nenhuma chave de produção (civ5), Firebase ou dado real é usada.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const repo = path.join(__dirname, '..');
const KEY = 'civ5__localtest';

async function openHarnessApp(browser, server) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await ctx.addInitScript(() => {
    Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
  return { ctx, page, errors };
}

test('beforeunload não regrava após falha recuperável e a nova gravação validada restabelece a proteção', async () => {
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { ctx, page, errors } = await openHarnessApp(browser, server);

    // 1. Estado inicial válido gravado pelo próprio save() do app.
    assert.equal(await page.evaluate(() => save()), true);
    const persistedBefore = await page.evaluate(k => localStorage.getItem(k), KEY);
    assert.ok(persistedBefore && persistedBefore.length > 10, 'estado inicial persistido no harness');

    // 2. Mutação em memória + falha de armazenamento na gravação.
    await page.evaluate(() => {
      window.__origSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (k === 'civ5__localtest') throw new Error('QUOTA_TEST_77L');
        return window.__origSetItem.call(this, k, v);
      };
      S.assets.push({ id: 77001, ticker: 'SM77L', type: 'Ação', qty: 1, avg_price: 10, current_price: 10, quoteSource: 'manual', dy: 0 });
    });
    assert.equal(await page.evaluate(() => save()), false, 'falha de gravação retorna false');
    assert.equal(await page.evaluate(() => persistenceFailure && persistenceFailure.kind), 'STORAGE_WRITE');
    assert.notEqual(await page.evaluate(() => S._financialWriteQuarantined), true, 'falha recuperável não bloqueia a sessão');
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), persistedBefore, 'último estado válido preservado');

    // 3. beforeunload com a falha ainda ativa: não grava e pede confirmação ao usuário, mesmo com armazenamento de volta.
    await page.evaluate(() => { Storage.prototype.setItem = window.__origSetItem; });
    const unloadAfterFailure = await page.evaluate(() => {
      const ev = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(ev);
      return { prevented: ev.defaultPrevented };
    });
    assert.equal(unloadAfterFailure.prevented, true, 'beforeunload solicita confirmação após falha');
    assert.equal(await page.evaluate(k => localStorage.getItem(k), KEY), persistedBefore, 'beforeunload não regrava estado não validado');

    // 4. Nova gravação validada (armazenamento restabelecido) regrava o estado atual, relido, e limpa a falha.
    assert.equal(await page.evaluate(() => save()), true);
    assert.equal(await page.evaluate(() => persistenceFailure), null);
    const persistedAfterRecovery = await page.evaluate(k => localStorage.getItem(k), KEY);
    assert.ok(persistedAfterRecovery.includes('SM77L'), 'estado atual gravado após recuperação');

    // 5. beforeunload volta ao comportamento normal; a chave de produção nunca é escrita.
    const unloadAfterRecovery = await page.evaluate(() => {
      const ev = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(ev);
      return { prevented: ev.defaultPrevented };
    });
    assert.equal(unloadAfterRecovery.prevented, false);
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5')), null, 'chave de produção civ5 não escrita');
    assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    server.server.close();
  }
});
