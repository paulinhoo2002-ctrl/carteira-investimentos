'use strict';
// SM189.79A.3: cenários sintéticos de cobertura da matriz de Dividendos.
// Função real do app (dividendAnnualMatrixData) avaliada na página; expectativas calculadas à mão na fixture.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server.js');
const { resolveChromePath } = require('./helpers/chrome-path.js');
const F = require('./helpers/dividendos-cobertura-fixture.js');

const cents = v => (v === null ? null : Math.round(v * 100) / 100);
const sumRows = rows => cents(rows.reduce((s, r) => s + r.value, 0));

let harness;
let browser;
let page;

test.before(async () => {
  harness = await startLocalHttpServer(path.join(__dirname, '..'));
  browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  page = await (await browser.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await page.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction(() => typeof dividendAnnualMatrixData === 'function' && typeof go === 'function', null, { timeout: 30000 });
});
test.after(async () => {
  if (browser) await browser.close();
  if (harness) harness.server.close();
});

async function matrixFor(sc) {
  return page.evaluate(({ rows, coverage }) => dividendAnnualMatrixData(rows, coverage).map(y => ({
    year: y.year,
    completeCount: y.completeCount,
    annualTotal: y.annualTotal,
    annualMean: y.annualMean,
    projection: y.annualProjection,
    months: y.months.map(m => ({ state: m.coverage, total: m.total })),
  })), sc);
}

test('A: 12 meses confirmados — total 1.401,00, média 116,75, projeção 1.401,00', async () => {
  const sc = F.scenarioA();
  const [y] = await matrixFor(sc);
  assert.equal(y.completeCount, 12);
  assert.equal(cents(y.annualTotal), sumRows(sc.rows)); // independente: soma das linhas
  assert.equal(cents(y.annualTotal), 1401);
  assert.equal(cents(y.annualMean), 116.75);
  assert.equal(cents(y.projection), 1401);
  assert.ok(y.months.every(m => m.state === 'COMPLETE'));
});

test('B: cobertura parcial — 3 meses COMPLETE, 3 PARTIAL, 6 UNKNOWN; média só dos completos; sem projeção', async () => {
  const sc = F.scenarioB();
  const [y] = await matrixFor(sc);
  assert.equal(y.completeCount, 3);
  assert.equal(cents(y.annualTotal), 540); // valores conhecidos preservados
  assert.equal(cents(y.annualMean), 100); // média apenas dos meses confirmados
  assert.equal(y.projection, null);
  assert.deepEqual(y.months.slice(0, 6).map(m => m.state), ['COMPLETE', 'COMPLETE', 'COMPLETE', 'PARTIAL', 'PARTIAL', 'PARTIAL']);
  assert.ok(y.months.slice(6).every(m => m.state === 'UNKNOWN' && m.total === null), 'mês desconhecido não vira zero');
});

test('C: 0/12 confirmados — média indisponível (null), total recebido conhecido 960,00', async () => {
  const sc = F.scenarioC();
  const [y] = await matrixFor(sc);
  assert.equal(y.completeCount, 0);
  assert.equal(y.annualMean, null); // UI exibe '—'; nunca zero
  assert.equal(cents(y.annualTotal), 960);
  assert.ok(y.months.every(m => m.state === 'PARTIAL'));
});

test('D: zero confirmado — fevereiro é zero conhecido (COMPLETE, total 0), distinto de desconhecido', async () => {
  const sc = F.scenarioD();
  const [y] = await matrixFor(sc);
  assert.equal(y.completeCount, 12);
  assert.equal(y.months[1].state, 'COMPLETE');
  assert.equal(y.months[1].total, 0);
  assert.equal(cents(y.annualTotal), 550);
  assert.equal(cents(y.annualMean), 45.83);
  assert.equal(cents(y.projection), 550);
});

test('E: valores extensos e centavos — total e média com precisão de centavos', async () => {
  const sc = F.scenarioE();
  const [y] = await matrixFor(sc);
  assert.equal(cents(y.annualTotal), 9876543.32);
  assert.equal(cents(y.annualMean), 823045.28);
  assert.equal(y.months[0].total, 9876543.21);
});

test('F: múltiplos ativos — soma por ativo, total anual e soma dos totais mensais coincidem', async () => {
  const sc = F.scenarioF();
  const [y] = await matrixFor(sc);
  const byTicker = sc.rows.reduce((acc, r) => { acc[r.ticker] = (acc[r.ticker] || 0) + r.value; return acc; }, {});
  assert.equal(cents(byTicker.QAAA3), sc.byTicker.QAAA3);
  assert.equal(cents(byTicker.QBBB4), sc.byTicker.QBBB4);
  const monthSum = cents(y.months.reduce((s, m) => s + (m.total ?? 0), 0));
  assert.equal(cents(y.annualTotal), monthSum);
  assert.equal(monthSum, cents(sumRows(sc.rows)));
});

test('UI: matriz de Dividendos com cenário C (0/12) mostra média "—" e valores como parciais', async () => {
  await page.evaluate(rows => { S.proventos = rows; render(); }, F.scenarioC().rows);
  await page.evaluate(() => go('dividendos'));
  await page.waitForFunction(() => document.querySelector('.div-premium') !== null, null, { timeout: 15000 });
  await page.evaluate(() => { const b = [...document.querySelectorAll('.div-monthly-toggle-btn')].find(x => x.textContent.trim() === 'Matriz'); if (b && !b.classList.contains('on')) b.click(); });
  await page.waitForSelector('.div-mat-table', { state: 'attached', timeout: 15000 });
  const cells = await page.evaluate(() => ({
    // Escopo ao ano do cenário: a página pode exibir anos de outras fontes de dados.
    mean: [...document.querySelectorAll('.div-mat-table tbody tr')].filter(tr => (tr.querySelector('.mat-year')?.textContent || '').startsWith('2023')).map(tr => tr.querySelector('.mat-mean')?.textContent.trim()),
    absent: document.querySelectorAll('.div-mat-table .mat-absent').length,
    zero: document.querySelectorAll('.div-mat-table .mat-zero').length,
  }));
  assert.deepEqual(cells.mean, ['—']);
  assert.ok(cells.absent >= 12, 'meses sem cobertura confirmada são exibidos como parciais');
  assert.equal(cells.zero, 0, 'parcial não pode virar zero');
});

test('UI: valores extensos (cenário E) formatados em pt-BR, sem overflow horizontal em 390px', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  try {
    await p.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await p.waitForFunction(() => typeof go === 'function', null, { timeout: 30000 });
    await p.evaluate(rows => { S.proventos = rows; render(); }, F.scenarioE().rows);
    await p.evaluate(() => go('dividendos'));
    await p.waitForFunction(() => document.querySelector('.div-premium') !== null, null, { timeout: 15000 });
    await p.evaluate(() => { const b = [...document.querySelectorAll('.div-monthly-toggle-btn')].find(x => x.textContent.trim() === 'Matriz'); if (b && !b.classList.contains('on')) b.click(); });
    await p.waitForSelector('.div-mat-table', { state: 'attached', timeout: 15000 });
    const out = await p.evaluate(() => ({
      text: document.querySelector('.div-mat-table')?.textContent || '',
      overflow: document.documentElement.scrollWidth > innerWidth,
    }));
    // Célula mensal sem prefixo R$ (formato compacto); total anual com prefixo.
    assert.ok(out.text.includes('9.876.543,21'), 'valor extenso mensal formatado em pt-BR');
    assert.match(out.text, /R\$\s9\.876\.543,32/,'total anual extenso formatado em pt-BR (espaço pode ser não quebrável)');
    assert.equal(out.overflow, false, 'overflow horizontal da página');
  } finally {
    await ctx.close();
  }
});

test('UI: seleção de visão — automática (desktop matriz, compacto lista) e escolha explícita de Matriz no celular', async () => {
  const desk = await page.evaluate(() => { S.dividendMonthlyHistoryView = 'auto'; return dividendMonthlyHistoryViewMode(); });
  assert.equal(desk, 'matrix');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  try {
    await p.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await p.waitForFunction(() => typeof go === 'function', null, { timeout: 30000 });
    await p.evaluate(rows => { S.proventos = rows; render(); }, F.scenarioA().rows);
    await p.evaluate(() => { S.dividendMonthlyHistoryView = 'auto'; go('dividendos'); });
    await p.waitForFunction(() => document.querySelector('.div-premium') !== null, null, { timeout: 15000 });
    const compact = await p.evaluate(() => dividendMonthlyHistoryViewMode());
    assert.equal(compact, 'list', 'compacto mantém lista por padrão');
    assert.equal(await p.locator('.div-mat-table').count(), 0);
    await p.evaluate(() => { const b = [...document.querySelectorAll('.div-monthly-toggle-btn')].find(x => x.textContent.trim() === 'Matriz'); b.click(); });
    await p.waitForSelector('.div-mat-table', { state: 'attached', timeout: 15000 });
    assert.equal(await p.evaluate(() => dividendMonthlyHistoryViewMode()), 'matrix');
  } finally {
    await ctx.close();
  }
});
