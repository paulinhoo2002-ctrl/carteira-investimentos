'use strict';
// SM189.77G: SUZB3 com fixture sintética. Motor puro (sem navegador) e contrato de persistência.
// LIMITAÇÃO DOCUMENTADA: load() retorna cedo quando isLocalTestMode() é verdadeiro, então o boot NÃO
// reidrata o armazenamento em modo de teste. O reload real de boot fica NOT_PROVEN até existir
// adaptador isolado aprovado. Aqui provamos o contrato serialize/parse do próprio app.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const eng = require('../position-reconciliation.js');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const T = 'SUZB3';
const buy = (id, date, qty, price) => ({ id, ticker: T, operation: 'compra', date, qty, price });
const sell = (id, date, qty, price) => ({ id, ticker: T, operation: 'venda', date, qty, price, reconciliationStatus: 'PENDING_RECONCILIATION' });
const B1 = buy('7000', '2026-08-05', 21, 42.85);
const B2 = buy('7001', '2026-08-14', 15, 634.95 / 15);
const BASE = { asOfDate: '2026-08-05', quantity: 21, totalCost: 899.85, incorporatedMovementIds: ['7000'], provenance: 'USER_CONFIRMED' };
const cents = x => Math.round(x * 100);

test('SUZB3 1-3: estado anterior, compra pendente identificada e confirmação explícita chegam a 36 ações e R$ 1.534,80', () => {
  const pre = eng.reconcileTicker({ ticker: T, movements: [B1, B2], position: { qty: 21 }, baseline: BASE });
  assert.equal(pre.pendingIds.includes('7001'), true, 'compra 7001 identificada como pendente');
  const c = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
  assert.equal(c.error, null);
  assert.equal(c.baseline.quantity, 36);
  assert.equal(cents(c.baseline.totalCost), 153480);
  assert.deepEqual(c.baseline.incorporatedMovementIds, ['7000', '7001']);
  assert.ok(Math.abs(c.baseline.totalCost / c.baseline.quantity - 42.6333) < 0.0001, 'preço médio aproximado 42,6333');
});

test('SUZB3 9: nova execução com a mesma confirmação não duplica quantidade nem custo', () => {
  const c1 = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
  const c2 = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: c1.baseline, confirmedIds: ['7001'] });
  assert.equal(c2.baseline.quantity, 36, 'quantidade estável');
  assert.equal(cents(c2.baseline.totalCost), 153480, 'custo estável');
  assert.deepEqual(c2.baseline.incorporatedMovementIds, ['7000', '7001']);
});

test('SUZB3 venda parcial: 10 por R$ 45,00 deixa 26 e custo R$ 1.108,47; resultado antes de taxas R$ 23,67', () => {
  const c = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
  const r = eng.resolvePendingSale({ ticker: T, movements: [B1, B2, sell('7010', '2026-08-20', 10, 45)], baseline: c.baseline, saleId: '7010' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.baseline.quantity, 26);
  assert.equal(cents(r.baseline.totalCost), 110847);
  const avg = c.baseline.totalCost / c.baseline.quantity;
  assert.equal(Math.round((10 * (45 - avg)) * 100) / 100, 23.67);
});

test('SUZB3 venda total: 36 por R$ 44,00 zera quantidade e custo; resultado antes de taxas R$ 49,20', () => {
  const c = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
  const r = eng.resolvePendingSale({ ticker: T, movements: [B1, B2, sell('7011', '2026-08-21', 36, 44)], baseline: c.baseline, saleId: '7011' });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.baseline.quantity, 0);
  assert.equal(r.baseline.totalCost, 0);
  const avg = c.baseline.totalCost / c.baseline.quantity;
  assert.equal(Math.round((36 * (44 - avg)) * 100) / 100, 49.20);
});

test('SUZB3 isolamento: venda sem base confirmada não altera posição; venda acima do histórico é recusada', () => {
  const semBase = eng.resolvePendingSale({ ticker: T, movements: [B1, sell('7012', '2026-08-22', 5, 44)], baseline: null, saleId: '7012' });
  assert.equal(semBase.ok, false);
  const c = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
  const excesso = eng.resolvePendingSale({ ticker: T, movements: [B1, B2, sell('7013', '2026-08-22', 40, 44)], baseline: c.baseline, saleId: '7013' });
  assert.equal(excesso.ok, false, 'venda de 40 com 36 em custódia deve ser recusada');
  assert.equal(c.baseline.quantity, 36, 'base inalterada após recusa');
});

test('SUZB3 persistência (contrato): serialize/parse do app preservam 36 ações, custo e identificadores; sem duplicidade', async () => {
  const executablePath = resolveChromePath();
  if (!executablePath) assert.fail('Chrome/Edge não encontrado (defina CHROME_PATH)');
  const { chromium } = require('playwright-core');
  const server = await startLocalHttpServer(path.join(__dirname, '..'));
  const browser = await chromium.launch({ executablePath, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  try {
    const c = eng.applyConfirmedBaseline({ ticker: T, movements: [B1, B2], baseline: BASE, confirmedIds: ['7001'] });
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await page.evaluate(baseline => {
      S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
      S.assets.push({ id: 9001, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 36, avg_price: 42.6333, current_price: 42.85, dy: 0, reconciliationBaseline: baseline });
    }, c.baseline);
    const read = () => page.evaluate(() => {
      const raw = PersistenceCore.serializeStoredState(S, normalizeGoals);
      const d = PersistenceCore.parseStoredState(raw);
      const pools = [...(d.wallets || []).flatMap(w => w.assets || []), ...(d.assets || [])];
      const hits = pools.filter(x => x.ticker === 'SUZB3');
      const a = hits[0];
      return { count: hits.length, qty: a && a.qty, ids: a && a.reconciliationBaseline && a.reconciliationBaseline.incorporatedMovementIds, cost: a && a.reconciliationBaseline && a.reconciliationBaseline.totalCost };
    });
    const first = await read();
    assert.equal(first.count, 1, 'SUZB3 aparece uma única vez após parse');
    assert.equal(first.qty, 36, 'quantidade preservada');
    assert.deepEqual(first.ids, ['7000', '7001'], 'identificadores incorporados preservados');
    assert.equal(cents(first.cost), 153480, 'custo preservado');
    const second = await read();
    assert.deepEqual(second, first, 'segunda serialização/parse idêntica (sem duplicidade)');
    for (const route of ['ativos', 'aportes']) {
      await page.evaluate(r => go(r), route);
      const qty = await page.evaluate(() => S.assets.find(x => x.ticker === 'SUZB3')?.qty);
      assert.equal(qty, 36, `${route}: SUZB3 com 36 ações (memória, entre abas)`);
    }
    assert.deepEqual(errors, [], `erros de página: ${errors.join(' | ')}`);
  } finally {
    await ctx.close();
    await browser.close();
    server.server.close();
  }
});
