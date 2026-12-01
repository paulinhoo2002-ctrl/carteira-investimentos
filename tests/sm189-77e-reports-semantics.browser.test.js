'use strict';
// SM189.77E: contrato semântico dos KPIs e da contagem de movimentações em Relatórios.
// Substitui asserções de quantidade por asserções de identidade, unidade, fonte, cobertura,
// UNKNOWN x ZERO e ausência de duplicidade. Contagem de registros NÃO prova cobertura histórica,
// e ausência de registro NÃO prova valor zero.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const repo = path.join(__dirname, '..');
const EXPECTED_LABELS = ['Valor das posições', 'Total aplicado', 'Resultado', 'Proventos no período'];

async function open(page, apply) {
  await page.goto(page.__url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await apply(page);
  await page.evaluate(() => go('relatorios'));
  await page.waitForSelector('.reports-premium-kpis .reports-kpi');
}
const readKpis = async page => (await page.evaluate(() => [...document.querySelectorAll('.reports-premium-kpis .reports-kpi')].map(k => ({
  label: k.querySelector('.label')?.textContent || '',
  value: k.querySelector('.value')?.textContent || '',
  sub: k.querySelector('.sub')?.textContent || '',
})))).map(k => ({ label: normalizeText(k.label), value: normalizeText(k.value), sub: normalizeText(k.sub) }));
// Espaços não separáveis (U+00A0) do formato pt-BR não podem quebrar a comparação textual.
const normalizeText = text => text.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();

async function withPage(fn) {
  const harness = await startLocalHttpServer(repo);
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.__url = harness.url;
    await fn(page);
  } finally {
    await browser.close();
    harness.server.close();
  }
}

test('KPI: identidade, ordem e unidade dos indicadores executivos (rich)', () => withPage(async page => {
  await open(page, applyRichFixture);
  const kpis = await readKpis(page);
  assert.deepEqual(kpis.map(k => k.label), EXPECTED_LABELS, 'identidade e ordem dos 4 indicadores');
  for (const kpi of kpis.slice(0, 3)) assert.match(kpi.value, /^R\$ -?[\d.]+,\d{2}$/, `${kpi.label}: unidade monetária`);
  assert.match(kpis[3].value, /^R\$ [\d.]+,\d{2}$/, 'Proventos: unidade monetária');
  assert.notEqual(kpis[0].value, kpis[1].value, 'Valor das posições e Total aplicado são grandezas distintas');
}));

test('KPI: fonte/base explícita e cobertura visível (rich)', () => withPage(async page => {
  await open(page, applyRichFixture);
  const kpis = await readKpis(page);
  assert.match(kpis[0].sub, /Caixa não controlado pelo app/, 'Valor das posições declara que caixa não entra');
  assert.match(kpis[1].sub, /Base consolidada/, 'Total aplicado declara a base');
  assert.match(kpis[3].sub, /cobertura \d+\/12/, 'Proventos expõe a cobertura em vez de ocultá-la');
}));

test('KPI: rentabilidade aparece uma única vez (sem KPI duplicado)', () => withPage(async page => {
  await open(page, applyRichFixture);
  const kpis = await readKpis(page);
  const pctTokens = kpis.flatMap(k => `${k.value} ${k.sub}`.match(/[+-]?\d+[.,]\d+%/g) || []);
  assert.equal(pctTokens.length, 1, `percentual deve aparecer uma vez, encontrado: ${pctTokens.join(', ')}`);
  assert.ok(!kpis.some(k => /^Rentabilidade$/i.test(k.label)), 'não há KPI separado de Rentabilidade');
}));

test('UNKNOWN x ZERO: carteira vazia mostra rentabilidade desconhecida ("—"), nunca +0,00%', () => withPage(async page => {
  await page.goto(page.__url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await applyRichFixture(page);
  await page.evaluate(() => {
    S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = []; S.quotes = {};
    const w = S.wallets && S.wallets[0];
    if (w) { w.assets = []; w.aportes = []; w.proventos = []; w.rfEvents = []; }
    render();
  });
  await page.evaluate(() => go('relatorios'));
  await page.waitForSelector('.reports-premium-kpis .reports-kpi');
  const kpis = await readKpis(page);
  assert.match(kpis[2].sub, /Rentabilidade — sobre o aplicado/, 'sem capital aplicado a rentabilidade é "—"');
  assert.ok(!kpis.some(k => /\+0,00%/.test(`${k.value} ${k.sub}`)), 'nenhum +0,00% fabricado');
  // Sem nenhum ativo, R$ 0,00 em Valor das posições é zero conhecido (não há posição). A cobertura de proventos continua visível.
  assert.equal(kpis[0].value, 'R$ 0,00');
  assert.match(kpis[3].sub, /cobertura 0\/12/, 'ausência de proventos registrados permanece visível como cobertura 0/12');
}));

test('Movimentações: categorias contam apenas registros confirmados; pendentes não entram em Vendas', () => withPage(async page => {
  await open(page, applyRichFixture);
  const expected = await page.evaluate(() => {
    const confirmed = S.aportes.filter(a => reportsDateAllowed(a.date) && !isReconciliationPendingMovement(a));
    return {
      compras: confirmed.filter(a => String(a.operation).toLowerCase() === 'compra').length,
      vendas: confirmed.filter(a => String(a.operation).toLowerCase() === 'venda').length,
    };
  });
  const shown = async () => page.evaluate(() => {
    const panel = [...document.querySelectorAll('.reports-panel')].find(p => p.querySelector('h2')?.textContent === 'Movimentações do período');
    const read = label => Number(panel.querySelector(`.reports-stat-list span`) && [...panel.querySelectorAll('.reports-stat-list > div')].find(d => d.querySelector('span')?.textContent === label)?.querySelector('strong')?.textContent);
    return { compras: read('Compras'), vendas: read('Vendas'), badge: panel.querySelector('.reports-badge')?.textContent.trim() };
  });
  const before = await shown();
  assert.equal(before.compras, expected.compras, 'Compras = compras confirmadas no período');
  assert.equal(before.vendas, expected.vendas, 'Vendas = vendas confirmadas no período');

  // Venda pendente de conciliação: não pode contar como venda confirmada.
  await page.evaluate(() => {
    const base = S.aportes.find(a => String(a.operation).toLowerCase() === 'venda') || S.aportes[0];
    S.aportes.unshift({ ...base, id: 'SM77E_PENDING_SALE', date: base.date, operation: 'venda', movementKind: 'venda', reconciliationStatus: 'PENDING_RECONCILIATION' });
    go('relatorios');
  });
  await page.waitForSelector('.reports-premium-kpis .reports-kpi');
  const after = await shown();
  assert.equal(after.vendas, before.vendas, 'venda pendente não entra em Vendas');
  // Achado em aberto (decisão do owner): o badge "registros" inclui pendentes, mas as categorias não.
  // O teste registra o comportamento atual para que mudança seja intencional.
  assert.match(after.badge, /registros/);
}));
