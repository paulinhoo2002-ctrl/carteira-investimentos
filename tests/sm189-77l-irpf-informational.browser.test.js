'use strict';
// SM189.77L: IRPF informativo. Custo fiscal é preservado; valor de mercado sem cotação válida fica indisponível.
// Execução no app real (testMode) com dados sintéticos. Nenhuma regra tributária é alterada.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const repo = path.join(__dirname, '..');

async function openApp(browser, server) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
  return { ctx, page, errors };
}

const seed = (page, { withQuote }) => page.evaluate(withQuote => {
  const asset = { id: 'syn-77l', ticker: 'SYN77L', type: 'Ação', qty: 4, avg_price: 10 };
  if (withQuote) { asset.current_price = 12; asset.quoteSource = 'manual'; }
  S.assets = [asset];
  S.aportes = [
    { id: 'syn-77l-buy', ticker: 'SYN77L', type: 'Ação', operation: 'compra', qty: 4, price: 10, date: '2026-02-01' },
    { id: 'syn-77l-sell', ticker: 'SYN77L', type: 'Ação', operation: 'venda', qty: 1, price: 12, date: '2026-03-01' },
  ];
  return true;
}, withQuote);

const snapshot = page => page.evaluate(() => {
  const report = irpfBuildYearReport(2026);
  const pos = report.positions.find(p => p.ticker === 'SYN77L') || null;
  const csv = irpfCsvBuild(report, 2026);
  return {
    totals: report.totals,
    position: pos ? { qty: pos.qty, cost: pos.cost, avg: pos.avg, current: pos.current, marketValue: pos.marketValue, marketValueKnown: pos.marketValueKnown } : null,
    csvHasUnavailable: csv.includes('Indisponível'),
    csvSample: csv.split('\n').find(l => l.startsWith('SYN77L')) || ''
  };
});

test('IRPF informativo: custo fiscal preservado e valor de mercado indisponível sem cotação; regras tributárias iguais', async () => {
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { ctx, page, errors } = await openApp(browser, server);

    await seed(page, { withQuote: false });
    const noQuote = await snapshot(page);
    assert.equal(noQuote.position.marketValueKnown, false, 'sem cotação válida: mercado desconhecido');
    assert.equal(noQuote.position.marketValue, null, 'sem cotação: marketValue indisponível, nunca igual ao custo');
    assert.notEqual(noQuote.position.marketValue, noQuote.position.cost, 'custo não é usado como valor de mercado');
    assert.equal(noQuote.position.cost, 30, 'custo fiscal preservado: 3 ações remanescentes ao PM 10');
    assert.equal(noQuote.csvHasUnavailable, true, 'exportação informa indisponibilidade');

    await seed(page, { withQuote: true });
    const withQuote = await snapshot(page);
    assert.equal(withQuote.position.marketValueKnown, true);
    assert.equal(withQuote.position.marketValue, 36, 'com cotação válida: 3 ações × 12');

    // CUSTO_FISCAL_PRESERVADO e TAX_RULES_UNCHANGED: a mudança de cotação não altera custo, realizado, imposto ou DARF.
    assert.equal(withQuote.position.cost, noQuote.position.cost, 'custo fiscal idêntico com e sem cotação');
    assert.deepEqual(withQuote.totals, noQuote.totals, 'totais tributários idênticos com e sem cotação');
    assert.equal(withQuote.position.qty, noQuote.position.qty);

    assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    server.server.close();
  }
});
