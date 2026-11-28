'use strict';

// SM189 F-RF-03: resgate total de renda fixa pela interface. Regressao permanente.
// Reproduz a falha reportada (revisao com principal R$ 0,00, confirmacao sem retorno) e exige:
//  - o confirm nativo e tratado explicitamente (aceito grava; recusado mostra aviso e nao grava);
//  - a revisao mostra o principal que sera resgatado;
//  - o editor nao fica duplicado no DOM (IDs unicos);
// Fixture sintetica, isolamento (chave civ5__localtest), rede externa bloqueada.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

async function openTotalRedemption(page) {
  await page.evaluate(() => go('renda-fixa'));
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => /^\+ Nova aplicação$/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0);
    if (!b) throw new Error('botao Nova aplicacao ausente');
    b.click();
  });
  await page.waitForSelector('#qm-rf-existing-asset', { state: 'attached' });
  await page.evaluate(() => {
    const sel = document.getElementById('qm-rf-existing-asset');
    const opt = [...sel.options].find(o => /QARF01/.test(o.label));
    sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => /^Continuar aplicação$/.test(x.textContent.trim()));
    b.click();
  });
  await page.waitForTimeout(400);
  const id = await page.evaluate(() => document.querySelector('select[id^="rfmv-"][id$="-mode"]').id.replace(/^rfmv-/, '').replace(/-mode$/, ''));
  const dlg = `[role="dialog"] #rfmv-${id}`;
  await page.selectOption(`${dlg}-mode`, 'resgate_total');
  await page.locator(`${dlg}-gross`).click();
  await page.keyboard.type('19620,00');
  await page.keyboard.press('Tab');
  await page.locator(`${dlg}-net`).click();
  await page.keyboard.type('19620,00');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(200);
  return { id, dlg };
}

async function estado(page) {
  return page.evaluate(() => {
    const t = S.assets.find(x => x.ticker === 'QARF01');
    return {
      applied: Math.round(FinanceCore.assetAppliedValue(t) * 100) / 100,
      registros: S.aportes.length + (S.rfEvents || []).length,
      ultimo: (S.rfEvents || []).slice(-1)[0] || null,
    };
  });
}

async function setup(browser, srv) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => {
    Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false });
  });
  const page = await context.newPage();
  const dialogs = [];
  const outbound = [];
  page.on('dialog', d => { dialogs.push({ type: d.type(), message: d.message() }); if (page.__decide === 'accept') d.accept(); else d.dismiss(); });
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname)) return route.continue();
    outbound.push(u.hostname);
    return route.abort();
  });
  await page.goto(`${srv.url}${srv.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof go === 'function' && typeof S !== 'undefined');
  await applyRichFixture(page, NOW);
  return { context, page, dialogs, outbound };
}

test('F-RF-03: resgate total aceito grava 1 movimentacao, zera o aplicado e nao duplica', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page, dialogs, outbound } = await setup(browser, srv);
    page.__decide = 'accept';
    try {
      const antes = await estado(page);
      assert.equal(antes.applied, 18000, 'base: aplicado sintetico de QARF01');
      const { dlg, id } = await openTotalRedemption(page);
      // Revisao deve mostrar o principal que sera resgatado (nao R$ 0,00).
      const revisao = await page.evaluate(() => (document.querySelector('.note-overlay') || document.body).innerText.match(/VALOR PRINCIPAL\s*\n?\s*(R\$\s*[\d.,]+)/i)?.[1] || null);
      assert.equal(revisao && revisao.replace(/\s+/g, ' '), 'R$ 18.000,00', 'revisao exibe principal do resgate total');
      // Editor sem duplicidade de IDs no DOM.
      assert.equal(await page.locator(`#rfmv-${id}-gross`).count(), 1, 'campo bruto do editor aparece uma unica vez');
      await page.locator(`${dlg}-mode`).evaluate(() => {});
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].filter(x => /^Confirmar resgate$/.test(x.textContent.trim())).pop();
        b.click();
      });
      await page.waitForTimeout(700);
      const depois = await estado(page);
      assert.equal(dialogs.length, 1, 'um confirm nativo para o resgate total');
      assert.equal(dialogs[0].type, 'confirm');
      assert.equal(depois.applied, 0, 'resgate total zera o aplicado');
      assert.equal(depois.registros, antes.registros + 1, 'exatamente um lancamento gravado');
      assert.equal(depois.ultimo.type, 'resgate_total');
      assert.equal(depois.ultimo.principalDelta, -18000);
      // Unica externa aceita: fonte carregada pelo proprio index.html (bloqueada pelo teste). Qualquer outro host falha.
      assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa fora da fonte bloqueada');
      assert.equal(outbound.filter(h => /firebase|firestore|identitytoolkit/i.test(h)).length, 0, 'sem Firebase');
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
    srv.server.closeAllConnections();
    srv.server.close();
  }
});

test('F-RF-03: resgate total recusado nao grava e mostra aviso (nada silencioso)', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page, dialogs } = await setup(browser, srv);
    page.__decide = 'dismiss';
    try {
      const antes = await estado(page);
      await openTotalRedemption(page);
      await page.evaluate(() => {
        const b = [...document.querySelectorAll('button')].filter(x => /^Confirmar resgate$/.test(x.textContent.trim())).pop();
        b.click();
      });
      await page.waitForTimeout(700);
      const depois = await estado(page);
      assert.equal(dialogs.length, 1, 'confirm nativo apresentado');
      assert.equal(depois.applied, antes.applied, 'aplicado inalterado apos recusar');
      assert.equal(depois.registros, antes.registros, 'nenhum lancamento gravado apos recusar');
      const aviso = await page.evaluate(() => [...document.querySelectorAll('.toast,[role=alert],[role=status]')].map(e => (e.innerText || '').trim()).join(' | '));
      assert.match(aviso, /Resgate total cancelado\. Nenhum registro foi gravado\./, 'aviso explicito apos recusar');
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
    srv.server.closeAllConnections();
    srv.server.close();
  }
});
