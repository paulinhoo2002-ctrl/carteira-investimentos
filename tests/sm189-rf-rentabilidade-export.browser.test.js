'use strict';

// SM189 fluxos H (rentabilidade) e J (relatorios e exportacao CSV). Permanente.
// H: resultado nao realizado = soma independente de S.assets (nao-RF) + RF (FinanceCore); realizado sem venda valida = Indisponivel (nunca R$ 0,00).
// J: CSV de Ativos baixado; cada linha confere quantidade, valor aplicado e valor atual com o estado sintetico.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');
const br = t => { const m = String(t || '').match(/-?[\d.]+,\d{2}/); return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : null; };

async function abrir(browser, srv, viewport, extra = {}) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, ...extra });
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
  return { context, page, outbound };
}

test('H: rentabilidade mostra resultado nao realizado independente e realizado Indisponivel (nunca zero)', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page, outbound } = await abrir(browser, srv, { width: 1366, height: 768 });
    const esperado = await page.evaluate(() => {
      const nonRf = S.assets.filter(x => x.type !== 'Renda Fixa');
      const rf = S.assets.find(x => x.type === 'Renda Fixa');
      const nr = nonRf.reduce((s, x) => s + Math.round(x.qty * (x.current_price - x.avg_price) * 100) / 100, 0);
      return Math.round((nr + FinanceCore.assetJurosValue(rf)) * 100) / 100;
    });
    await page.evaluate(() => go('rentabilidade')); await page.waitForTimeout(400);
    const txt = await page.evaluate(() => document.body.innerText);
    assert.equal(br(txt.match(/Resultado não realizado\s*\n?\s*(R\$\s*[-+]?[\d.]+,\d{2})/)?.[1]), esperado, 'nao realizado = soma independente');
    assert.match(txt, /Resultado realizado\s*\n?\s*Indispon/, 'realizado sem venda valida = Indisponivel');
    assert.doesNotMatch(txt, /Resultado realizado\s*\n?\s*R\$\s*0,00/, 'realizado nunca exibido como R$ 0,00');
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});

test('J: CSV de Ativos confere quantidade, valor aplicado e valor atual de cada ativo do estado sintetico', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page, outbound } = await abrir(browser, srv, { width: 1366, height: 768 });
    await page.evaluate(() => go('relatorios')); await page.waitForTimeout(400);
    await page.locator('details.reports-export-details').first().locator(':scope > summary').click();
    const card = page.locator('details.reports-export-details details').filter({ has: page.locator("button[onclick*=\"exportReportCSV('assets')\"]") }).first();
    if (!(await card.evaluate(e => e.open))) await card.locator(':scope > summary').click();
    const esperado = await page.evaluate(() => S.assets.map(x => x.type === 'Renda Fixa'
      ? { ticker: x.ticker, qty: 1, aplicado: FinanceCore.assetAppliedValue(x), atual: FinanceCore.assetCurrentValue(x) }
      : { ticker: x.ticker, qty: x.qty, aplicado: Math.round(x.qty * x.avg_price * 100) / 100, atual: Math.round(x.qty * x.current_price * 100) / 100 }));
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.locator("button[onclick*=\"exportReportCSV('assets')\"]").first().click()]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm36-csv-'));
    const file = path.join(dir, 'assets.csv');
    await dl.saveAs(file);
    const linhas = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
    const celulas = l => l.split(';').map(c => c.replace(/^"|"$/g, '').trim());
    const dados = linhas.map(celulas).filter(c => /^Q[A-Z]{3}\d+$/.test(c[0]));
    assert.deepEqual(dados.map(c => c[0]).sort(), esperado.map(e => e.ticker).sort(), 'todas as linhas de ativos presentes');
    for (const e of esperado) {
      const row = dados.find(c => c[0] === e.ticker);
      assert.equal(Number(row[4].replace(',', '.')), e.qty, `${e.ticker}: quantidade`);
      assert.equal(br(row[7]), e.aplicado, `${e.ticker}: valor aplicado`);
      assert.equal(br(row[8]), e.atual, `${e.ticker}: valor atual`);
    }
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), [], 'sem requisicao externa');
    await context.close();
    fs.rmSync(dir, { recursive: true, force: true });
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});
