'use strict';
// SM189.77K (blocos 5 e 6): reload REAL do boot do app com adaptador isolado de teste.
// O flag __LOCAL_TEST_STORAGE_HARNESS__ é injetado por addInitScript (não por URL), só vale em isLocalTestMode(),
// e a persistência usa a chave civ5__localtest, nunca a chave de produção civ5.
// Cada reload executa o load() de boot do próprio aplicativo. Serialize/parse isolado não é usado como prova.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const eng = require('../position-reconciliation.js');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const repo = path.join(__dirname, '..');
const T = 'SUZB3';
const cents = x => Math.round(x * 100);
const B1 = { id: '7000', ticker: T, operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85 };
const B2 = { id: '7001', ticker: T, operation: 'compra', date: '2026-08-14', qty: 15, price: 634.95 / 15 };
const BASE = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };

async function openApp(browser, server, { harness }) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  if (harness) {
    await ctx.addInitScript(() => {
      Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false });
    });
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
  return { ctx, page, errors };
}

const seedWallets = page => page.evaluate(() => {
  const mk = (id, name) => ({ id, name, assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} });
  S.wallets = [mk('w1', 'Principal'), mk('w2', 'Teste B3')];
  S.activeWalletId = 'w2';
  syncStateFromWallet(activeWallet());
  S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = [];
});

const readSuzb = page => page.evaluate(() => {
  const a = S.assets.find(x => x.ticker === 'SUZB3');
  return a ? { qty: a.qty, cost: a.reconciliationBaseline ? a.reconciliationBaseline.totalCost : null, ids: a.reconciliationBaseline ? a.reconciliationBaseline.incorporatedMovementIds : null, count: S.assets.filter(x => x.ticker === 'SUZB3').length } : null;
});

test('SUZB3 reload real: 21 + 15 conciliadas, persistidas e recuperadas pelo boot, sem duplicidade', async () => {
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { ctx, page, errors } = await openApp(browser, server, { harness: true });
    await page.addScriptTag({ path: path.join(repo, 'position-reconciliation.js') });
    await seedWallets(page);
    const c = await page.evaluate(base => {
      const r = PositionReconciliation.applyConfirmedBaseline({ ticker: 'SUZB3', movements: base.movements, baseline: base.baseline, confirmedIds: ['7001'] });
      S.assets.push({ id: 9001, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: r.baseline.quantity, avg_price: r.baseline.totalCost / r.baseline.quantity, current_price: 42.85, quoteSource: 'manual', dy: 0, reconciliationBaseline: r.baseline });
      S.aportes = [
        { id: 7000, ticker: 'SUZB3', type: 'Ação', date: '2026-08-05', qty: 21, price: 42.85, operation: 'compra' },
        { id: 7001, ticker: 'SUZB3', type: 'Ação', date: '2026-08-14', qty: 15, price: 634.95 / 15, operation: 'compra' },
      ];
      return { qty: r.baseline.quantity, cost: r.baseline.totalCost, ids: r.baseline.incorporatedMovementIds };
    }, { baseline: BASE, movements: [B1, B2] });
    assert.ok(c, 'conciliação executada no navegador');
    assert.equal(c.qty, 36, 'após confirmação: 36 ações');
    assert.equal(cents(c.cost), 153480, 'custo R$ 1.534,80');
    await page.evaluate(() => save());
    const persisted = await page.evaluate(() => localStorage.getItem('civ5__localtest'));
    assert.ok(persisted && persisted.includes('SUZB3'), 'gravado na chave isolada');
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5')), null, 'chave de produção não é escrita');

    await page.reload({ waitUntil: 'networkidle' });
    const r1 = await readSuzb(page);
    assert.ok(r1, 'SUZB3 presente após reload real');
    assert.equal(r1.qty, 36, 'quantidade após reload');
    assert.equal(cents(r1.cost), 153480, 'custo após reload');
    assert.deepEqual(r1.ids, ['7000', '7001'], 'IDs incorporados após reload');
    assert.equal(r1.count, 1, 'sem duplicidade');
    const isolamento = await page.evaluate(() => ({
      w1: (S.wallets.find(w => w.id === 'w1') || { assets: [] }).assets.filter(a => a.ticker === 'SUZB3').length,
      w2: (S.wallets.find(w => w.id === 'w2') || { assets: [] }).assets.filter(a => a.ticker === 'SUZB3').length,
    }));
    assert.deepEqual(isolamento, { w1: 0, w2: 1 }, 'SUZB3 fica somente na carteira de teste, sem vazar para a principal');

    await page.reload({ waitUntil: 'networkidle' });
    const r2 = await readSuzb(page);
    assert.deepEqual(r2, r1, 'segundo reload idempotente');
    assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    server.server.close();
  }
});

test('venda parcial e venda total persistem e recarregam; falha de gravação não altera o estado salvo (rollback)', async () => {
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { ctx, page, errors } = await openApp(browser, server, { harness: true });
    await page.addScriptTag({ path: path.join(repo, 'position-reconciliation.js') });
    await seedWallets(page);
    await page.evaluate(base => {
      const conf = PositionReconciliation.applyConfirmedBaseline({ ticker: 'SUZB3', movements: base.movements, baseline: base.baseline, confirmedIds: ['7001'] });
      S.assets.push({ id: 9001, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 36, avg_price: 42.6333, current_price: 42.85, quoteSource: 'manual', dy: 0, reconciliationBaseline: conf.baseline });
    }, { baseline: BASE, movements: [B1, B2] });
    await page.evaluate(() => save());

    // Venda parcial: 10 por R$ 45,00 → 26 ações e custo R$ 1.108,47.
    await page.evaluate(() => {
      const base = PositionReconciliation.applyConfirmedBaseline({ ticker: 'SUZB3', movements: [{ id: '7000', ticker: 'SUZB3', operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85 }, { id: '7001', ticker: 'SUZB3', operation: 'compra', date: '2026-08-14', qty: 15, price: 634.95 / 15 }], baseline: S.assets.find(a => a.ticker === 'SUZB3').reconciliationBaseline, confirmedIds: [] }).baseline;
      const sale = { id: '7010', ticker: 'SUZB3', operation: 'venda', date: '2026-08-20', qty: 10, price: 45, reconciliationStatus: 'PENDING_RECONCILIATION' };
      const r = PositionReconciliation.resolvePendingSale({ ticker: 'SUZB3', movements: [{ id: '7000', ticker: 'SUZB3', operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85 }, { id: '7001', ticker: 'SUZB3', operation: 'compra', date: '2026-08-14', qty: 15, price: 634.95 / 15 }, sale], baseline: base, saleId: '7010' });
      const a = S.assets.find(x => x.ticker === 'SUZB3');
      a.qty = r.baseline.quantity; a.reconciliationBaseline = r.baseline; a.avg_price = r.baseline.totalCost / r.baseline.quantity;
    });
    await page.evaluate(() => save());
    await page.reload({ waitUntil: 'networkidle' });
    const parcial = await page.evaluate(() => { const a = S.assets.find(x => x.ticker === 'SUZB3'); return { qty: a.qty, cost: Math.round(a.reconciliationBaseline.totalCost * 100), ids: a.reconciliationBaseline.incorporatedMovementIds }; });
    assert.equal(parcial.qty, 26, 'venda parcial: 26 ações após reload');
    assert.equal(parcial.cost, 110847, 'venda parcial: custo R$ 1.108,47 após reload');
    assert.ok(parcial.ids.includes('7010'), 'venda parcial identificada nos IDs');

    // Falha de gravação: a próxima escrita lança erro. O estado salvo anterior deve permanecer intacto após reload.
    const antes = await page.evaluate(() => localStorage.getItem('civ5__localtest'));
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      window.__origSetItem = original;
      Storage.prototype.setItem = function (k, v) { if (k === 'civ5__localtest') throw new Error('QUOTA_TEST'); return original.call(this, k, v); };
      const a = S.assets.find(x => x.ticker === 'SUZB3');
      a.qty = 0; a.reconciliationBaseline = { ...a.reconciliationBaseline, quantity: 0, totalCost: 0 };
    });
    const ok = await page.evaluate(() => save());
    await page.evaluate(() => { Storage.prototype.setItem = window.__origSetItem; });
    assert.equal(ok, false, 'falha de gravação retorna false');
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5__localtest')), antes, 'estado salvo intacto após falha');
    await page.reload({ waitUntil: 'networkidle' });
    const rollback = await readSuzb(page);
    assert.equal(rollback.qty, 26, 'rollback: volta às 26 ações salvas');

    // Venda total: 36 por R$ 44,00 numa fixture independente → zero.
    await seedWallets(page);
    await page.evaluate(base => {
      const conf = PositionReconciliation.applyConfirmedBaseline({ ticker: 'SUZB3', movements: base.movements, baseline: base.baseline, confirmedIds: ['7001'] });
      S.assets.push({ id: 9002, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 36, avg_price: 42.6333, current_price: 44, quoteSource: 'manual', dy: 0, reconciliationBaseline: conf.baseline });
    }, { baseline: BASE, movements: [B1, B2] });
    await page.evaluate(() => save());
    await page.evaluate(() => {
      const sale = { id: '7011', ticker: 'SUZB3', operation: 'venda', date: '2026-08-21', qty: 36, price: 44, reconciliationStatus: 'PENDING_RECONCILIATION' };
      const b = S.assets.find(x => x.ticker === 'SUZB3').reconciliationBaseline;
      const r = PositionReconciliation.resolvePendingSale({ ticker: 'SUZB3', movements: [{ id: '7000', ticker: 'SUZB3', operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85 }, { id: '7001', ticker: 'SUZB3', operation: 'compra', date: '2026-08-14', qty: 15, price: 634.95 / 15 }, sale], baseline: b, saleId: '7011' });
      const a = S.assets.find(x => x.ticker === 'SUZB3');
      a.qty = r.baseline.quantity; a.reconciliationBaseline = r.baseline;
    });
    await page.evaluate(() => save());
    await page.reload({ waitUntil: 'networkidle' });
    const total = await readSuzb(page);
    assert.equal(total.qty, 0, 'venda total: zero ações após reload');
    assert.equal(total.cost, 0, 'venda total: custo zero após reload');
    assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
    server.server.close();
  }
});

test('controle negativo: sem o flag do harness o boot não lê nem grava a chave isolada (gate fechado)', async () => {
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { ctx, page } = await openApp(browser, server, { harness: false });
    await seedWallets(page);
    await page.evaluate(() => save());
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5__localtest')), null, 'sem harness: nada gravado na chave isolada');
    assert.equal(await page.evaluate(() => localStorage.getItem('civ5')), null, 'sem harness: chave de produção intacta');
    await ctx.close();
  } finally {
    await browser.close();
    server.server.close();
  }
});
