'use strict';

// SM189 fluxo I: consistencia de patrimonio entre telas. Permanente (promovido da sonda fluxo-I-patrimonio).
// Valor de mercado e custo esperados vem de S.assets (nao-RF) somados ao FinanceCore (RF), independente da tela.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');
const br = t => { const m = String(t || '').match(/-?[\d.]+,\d{2}/); return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null; };

test('I: patrimonio e custo consistentes entre Resumo, Ativos, Relatorios e o calculo independente', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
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
    const esperado = await page.evaluate(() => {
      const nonRf = S.assets.filter(x => x.type !== 'Renda Fixa');
      const rf = S.assets.find(x => x.type === 'Renda Fixa');
      const mercado = nonRf.reduce((s, x) => s + x.qty * x.current_price, 0) + FinanceCore.assetCurrentValue(rf);
      const custo = nonRf.reduce((s, x) => s + x.qty * x.avg_price, 0) + FinanceCore.assetAppliedValue(rf);
      return { mercado: Math.round(mercado * 100) / 100, custo: Math.round(custo * 100) / 100 };
    });
    const tela = {};
    await page.evaluate(() => go('dashboard')); await page.waitForTimeout(350);
    tela.resumoMercado = br((await page.evaluate(() => document.body.innerText)).match(/Valor das posições[\s\S]{0,40}?(R\$\s*[\d.,]+)/)?.[1]);
    tela.resumoCusto = br((await page.evaluate(() => document.body.innerText)).match(/Valor investido[\s\S]{0,40}?(R\$\s*[\d.,]+)/)?.[1]);
    await page.evaluate(() => go('ativos')); await page.waitForTimeout(350);
    const txtA = await page.evaluate(() => document.body.innerText);
    tela.ativosMercado = br(txtA.match(/Valor atual[\s\S]{0,60}?(R\$\s*[\d.,]+)/)?.[1]);
    tela.ativosCusto = br(txtA.match(/Total investido[\s\S]{0,60}?(R\$\s*[\d.,]+)/)?.[1]);
    await page.evaluate(() => go('relatorios')); await page.waitForTimeout(350);
    const txtR = await page.evaluate(() => document.body.innerText);
    tela.relMercado = br(txtR.match(/Valor das posições[\s\S]{0,40}?(R\$\s*[\d.,]+)/)?.[1]);
    tela.relCusto = br(txtR.match(/Total aplicado[\s\S]{0,40}?(R\$\s*[\d.,]+)/)?.[1]);
    assert.equal(tela.resumoMercado, esperado.mercado, 'Resumo: valor de mercado = calculo independente');
    assert.equal(tela.ativosMercado, esperado.mercado, 'Ativos: valor atual = calculo independente');
    assert.equal(tela.relMercado, esperado.mercado, 'Relatorios: valor das posicoes = calculo independente');
    assert.equal(tela.resumoCusto, esperado.custo, 'Resumo: valor investido = custo independente');
    assert.equal(tela.ativosCusto, esperado.custo, 'Ativos: total investido = custo independente');
    assert.equal(tela.relCusto, esperado.custo, 'Relatorios: total aplicado = custo independente');
    assert.notEqual(esperado.mercado, esperado.custo, 'custo e valor de mercado sao conceitos distintos neste estado');
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa');
    await context.close();
  } finally {
    await browser.close(); srv.server.closeAllConnections(); srv.server.close();
  }
});
