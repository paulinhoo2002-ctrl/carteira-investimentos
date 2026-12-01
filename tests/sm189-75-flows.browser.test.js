'use strict';
// SM189.75: compra, venda, conciliação, falha de gravação e múltiplas carteiras pela INTERFACE do app,
// em ambiente de teste local com dados sintéticos. Cenários de venda que o produto ainda não resolve
// registram o comportamento ATUAL e são reportados como FAIL frente ao critério do owner (ver relatório).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

// Posição manual de 21 ações, sem lançamentos. A partir daqui tudo acontece pela interface.
const SEED_POSITION = `(() => {
  S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
  S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
  S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0, source: 'manual' });
  render();
})()`;

test.describe('SM189.75 — compra, venda e conciliação pela interface', () => {
  let server;
  let browser;
  test.before(async () => {
    const { chromium } = await import('playwright-core');
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge não encontrado (defina CHROME_PATH)');
    server = await startLocalHttpServer(path.join(__dirname, '..'));
    browser = await chromium.launch({ executablePath, headless: true });
  });
  test.after(async () => {
    if (browser) await browser.close();
    if (server) server.server.close();
  });

  async function openApp() {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(SEED_POSITION);
    return { ctx, page, errors };
  }

  // Abre o diálogo "Nova movimentação" pela aba Lançamentos e escolhe o tipo pelo chip do próprio diálogo.
  async function openMovement(page, kindLabel) {
    await page.evaluate(() => go('aportes'));
    await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
    const dialog = page.locator('[aria-label="Nova movimentação"]');
    await dialog.locator('button.dash-chip').filter({ hasText: kindLabel }).first().click();
    return dialog;
  }

  async function submitBuy(page, { ticker, date, qty, price }) {
    const dialog = await openMovement(page, 'Compra');
    await dialog.locator('#qm-ti').fill(ticker);
    await dialog.locator('#qm-dt').fill(date);
    await dialog.locator('#qm-qty').fill(String(qty));
    await dialog.locator('#qm-price').fill(String(price).replace('.', ','));
    await dialog.locator('button.bsv').click();
    await page.waitForTimeout(250);
  }

  async function submitSale(page, { assetValue, parcial = true, qty, price, date }) {
    const dialog = await openMovement(page, 'Venda');
    await dialog.locator('#qm-sale-asset').selectOption(assetValue);
    await dialog.locator('button.dash-chip').filter({ hasText: parcial ? 'Venda parcial' : 'Vender tudo' }).first().click();
    if (parcial) await dialog.locator('#qm-qty').fill(String(qty));
    await dialog.locator('#qm-price').fill(String(price).replace('.', ','));
    await dialog.locator('#qm-dt').fill(date);
    await dialog.locator('button.bsv').click();
    await page.waitForTimeout(250);
  }

  async function openGroupsAndChip(page, ticker) {
    await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
    await page.locator(`.recon-chip[data-ticker="${ticker}"]:visible`).click();
  }

  async function confirmDialog(page, { incorporated = [], applied = [] }) {
    for (const id of incorporated) await page.locator(`[data-recon-inc="${id}"]`).check();
    for (const id of applied) await page.locator(`[data-recon-app="${id}"]`).check();
    await page.locator('#recon-ack').check();
    await page.locator('#recon-confirm').click();
    await page.waitForTimeout(200);
  }

  const snap = page => page.evaluate(() => {
    const a = S.assets.find(x => x.ticker === 'SUZB3');
    return {
      qty: a ? a.qty : null,
      avg: a ? a.avg_price : null,
      invested: a ? Math.round(a.qty * a.avg_price * 100) / 100 : null,
      movements: S.aportes.filter(x => x.ticker === 'SUZB3').map(x => [String(x.id), x.operation || 'compra', x.date, x.qty, x.reconciliationStatus || '']),
      status: a ? reconAssetState(a).status : null,
      pending: a ? reconAssetState(a).pendingIds : null,
    };
  });

  // ---------- FASE 1: COMPRA ----------

  test('compra: registrada pela interface fica pendente e não altera a posição antes da confirmação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const s = await snap(page);
      assert.equal(s.movements.length, 1, 'compra gravada como lançamento');
      assert.equal(s.qty, 21, 'posição preservada sem confirmação');
      assert.equal(s.status, 'PENDING_RECONCILIATION');
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      assert.equal(await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').count(), 1, 'pendência visível');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('compra: duas compras confirmadas dão 36 ações, R$ 1.534,80 e preço médio 42,63', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-14', qty: 15, price: 42.33 });
      const before = await snap(page);
      const idByDate = Object.fromEntries(before.movements.map(m => [m[2], m[0]]));
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { incorporated: [idByDate['2026-08-05']], applied: [idByDate['2026-08-14']] });
      const s = await snap(page);
      assert.equal(s.qty, 36);
      assert.equal(s.invested, 1534.80, 'capital investido igual aos lançamentos');
      assert.equal(Math.round(s.avg * 100) / 100, 42.63, 'preço médio 42,63');
      assert.equal(s.status, 'CONSISTENT');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('compra: nova compra posterior à confirmação entra somente após nova confirmação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-14', qty: 15, price: 42.33 });
      const idByDate = Object.fromEntries((await snap(page)).movements.map(m => [m[2], m[0]]));
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { incorporated: [idByDate['2026-08-05']], applied: [idByDate['2026-08-14']] });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-25', qty: 5, price: 40 });
      const mid = await snap(page);
      assert.equal(mid.qty, 36, 'nova compra ainda não entrou na posição');
      assert.equal(mid.status, 'PENDING_RECONCILIATION');
      assert.equal(mid.pending.length, 1, 'somente a nova compra está pendente');
      const newId = mid.movements.find(m => m[2] === '2026-08-25')[0];
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { applied: [newId] });
      const s = await snap(page);
      assert.equal(s.qty, 41);
      assert.equal(s.invested, 1734.80, 'custo acumulado com a nova compra');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('compra: após confirmar, o chip de pendência some e não há como reconfirmar a mesma operação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const id = (await snap(page)).movements[0][0];
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { incorporated: [id] });
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      assert.equal(await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').count(), 0, 'sem pendência após confirmação');
      const s = await snap(page);
      assert.equal(s.qty, 21);
      assert.equal(s.status, 'CONSISTENT');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('compra com histórico incompleto: lançamento anterior à base não marcado vira INCOMPLETE e não altera a posição', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const id = (await snap(page)).movements[0][0];
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { incorporated: [id] });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-07-01', qty: 10, price: 40 });
      const s = await snap(page);
      assert.equal(s.qty, 21, 'posição não alterada');
      assert.equal(s.status, 'INCOMPLETE_HISTORY');
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      const chipText = await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').innerText();
      assert.match(chipText, /Histórico incompleto/, 'chip de histórico incompleto');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('compra duplicada por identificador é contada uma vez e não altera quantidade nem custo', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const before = await snap(page);
      // Duplicata por identificador: a interface não gera o mesmo id, então o caso é injetado no estado
      // e medido pelo mesmo motor usado pela tela. Marcado como PARCIAL no relatório.
      await page.evaluate(() => { S.aportes.unshift({ ...S.aportes.find(a => a.ticker === 'SUZB3') }); render(); });
      const after = await snap(page);
      assert.equal(after.qty, 21);
      assert.equal(after.invested, before.invested);
      assert.equal(after.status, before.status);
      assert.deepEqual(after.pending, before.pending, 'pendências iguais');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('criação de ativo novo com histórico comprovado: estado ATUAL — a compra não cria posição na tela (FAIL frente ao critério)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'NOVA3', date: '2026-08-05', qty: 10, price: 20 });
      const exists = await page.evaluate(() => S.assets.some(a => a.ticker === 'NOVA3'));
      const movements = await page.evaluate(() => S.aportes.filter(a => a.ticker === 'NOVA3').length);
      assert.equal(movements, 1, 'lançamento gravado');
      assert.equal(exists, false, 'ESTADO ATUAL: nenhuma posição criada (não implementado)');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  // ---------- FASE 2: VENDA ----------

  test('venda parcial pela interface: gravada como PENDENTE, quantidade inalterada (ESTADO ATUAL, FAIL frente ao critério)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const id = (await snap(page)).movements[0][0];
      await openGroupsAndChip(page, 'SUZB3');
      await confirmDialog(page, { incorporated: [id] });
      await submitSale(page, { assetValue: '9100', parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      const s = await snap(page);
      const sale = s.movements.find(m => m[1] === 'venda');
      assert.ok(sale, 'venda gravada');
      assert.equal(sale[4], 'PENDING_RECONCILIATION', 'venda gravada como pendente pelo fluxo existente');
      assert.equal(s.qty, 21 + 0, 'ESTADO ATUAL: a venda pendente não reduz a quantidade');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda total pela interface: mesmo comportamento pendente (ESTADO ATUAL, FAIL frente ao critério)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitSale(page, { assetValue: '9100', parcial: false, price: 45, date: '2026-08-20' });
      const s = await snap(page);
      const sale = s.movements.find(m => m[1] === 'venda');
      assert.ok(sale && sale[4] === 'PENDING_RECONCILIATION', 'venda total gravada como pendente');
      assert.equal(s.qty, 21, 'ESTADO ATUAL: posição de 21 preservada após venda total pendente');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda com quantidade superior à disponível é recusada pela interface, sem gravação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitSale(page, { assetValue: '9100', parcial: true, qty: 30, price: 45, date: '2026-08-20' });
      const count = (await snap(page)).movements.filter(m => m[1] === 'venda').length;
      assert.equal(count, 0, 'nenhuma venda gravada');
      const dialogOpen = await page.locator('[aria-label="Nova movimentação"]').count();
      assert.equal(dialogOpen, 1, 'diálogo continua aberto com erro');
      assert.match(await page.locator('[aria-label="Nova movimentação"]').innerText(), /insuficiente|disponível|maior|quantidade/i);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('repetição da mesma venda é bloqueada enquanto a primeira estiver pendente', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitSale(page, { assetValue: '9100', parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      await submitSale(page, { assetValue: '9100', parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      const count = (await snap(page)).movements.filter(m => m[1] === 'venda').length;
      assert.equal(count, 1, 'segunda venda não é gravada');
      assert.match(await page.locator('[aria-label="Nova movimentação"]').innerText(), /bloqueada|PENDENTE/i);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cancelar o diálogo de conciliação antes de confirmar não altera nada', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const before = await snap(page);
      await openGroupsAndChip(page, 'SUZB3');
      await page.locator('[data-recon-inc="' + before.movements[0][0] + '"]').check();
      await page.locator('#recon-ack').check();
      await page.locator('.recon-form .btn.bgh', { hasText: 'Cancelar' }).click();
      const after = await snap(page);
      assert.deepEqual(after, before, 'nada mudou após cancelar');
      assert.equal(await page.evaluate(() => document.getElementById('recon-dialog')?.open === true), false, 'diálogo fechado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cancelar o diálogo de nova movimentação não grava lançamento', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      const dialog = await openMovement(page, 'Compra');
      await dialog.locator('#qm-ti').fill('SUZB3');
      await dialog.locator('#qm-qty').fill('3');
      await dialog.locator('button', { hasText: 'Cancelar' }).first().click();
      assert.equal((await snap(page)).movements.length, 0, 'nenhum lançamento gravado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  // ---------- FASE 3: PERSISTÊNCIA ----------

  test('falha de gravação na compra pela interface: o lançamento é desfeito e o usuário é avisado', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(() => { window.save = () => false; });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const s = await snap(page);
      assert.equal(s.movements.length, 0, 'lançamento não permanece após falha de gravação');
      assert.equal(s.qty, 21, 'posição inalterada');
      const toasts = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && /Gravação|gravad|Falha|Não foi possível|Ação bloqueada/i.test(el.textContent || '')).map(el => el.textContent.trim()));
      assert.ok(toasts.length > 0, 'usuário informado da falha de gravação: ' + JSON.stringify(toasts));
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('persistência real entre recarregamentos: BLOCKED — o modo de teste local não grava no armazenamento do navegador', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const stored = await page.evaluate(() => Object.keys(localStorage).filter(k => k === 'civ5').length);
      assert.equal(stored, 0, 'BLOCKED: gravação real indisponível em modo de teste local (save() retorna antes de localStorage)');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  // ---------- FASE 4: MÚLTIPLAS CARTEIRAS ----------

  test('múltiplas carteiras pela interface: troca de carteira isola quantidades, custos e pendências', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const walletA = (await snap(page)).movements.length;
      await page.evaluate(() => {
        const activeId = S.activeWalletId;
        const bId = 'carteira-b-sintetica';
        const a = { id: 9200, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 10, avg_price: 40, current_price: 40, dy: 0, source: 'manual',
          reconciliationBaseline: { version: 1, walletId: bId, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-07-01', quantity: 10, totalCost: 400, coverage: 'PARTIAL', incorporatedMovementIds: ['8000'] } };
        const movB = { id: '8000', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-07-01', qty: 10, price: 40, totalValue: 400, operation: 'compra', source: 'manual' };
        const current = S.wallets.find(w => String(w.id) === String(activeId));
        if (current) { current.assets = S.assets; current.aportes = S.aportes; }
        S.wallets = [...S.wallets.filter(w => String(w.id) !== bId), { ...(current || {}), id: bId, name: 'Carteira sintética B', assets: [a], aportes: [movB] }];
        save();
      });
      // Troca pela interface: o seletor de carteira da própria tela.
      await page.evaluate(() => go('settings'));
      await page.waitForTimeout(200);
      const select = page.locator('select[onchange="switchWallet(this.value)"]:visible').first();
      await select.selectOption('carteira-b-sintetica');
      await page.waitForTimeout(250);
      const inB = await snap(page);
      assert.equal(inB.qty, 10, 'carteira B mostra apenas a própria posição');
      assert.equal(inB.status, 'CONSISTENT', 'carteira B com base confirmada');
      assert.equal(inB.movements.length, 1, 'carteira B mostra apenas os próprios lançamentos');
      await select.selectOption(String((await page.evaluate(() => S.wallets[0].id))));
      await page.waitForTimeout(250);
      const backA = await snap(page);
      assert.equal(backA.qty, 21, 'carteira A preservada');
      assert.equal(backA.movements.length, walletA, 'lançamentos da carteira A preservados');
      assert.equal(backA.status, 'PENDING_RECONCILIATION', 'pendência da carteira A permanece');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
