'use strict';
// SM189.76: resolução explícita de venda pendente e criação controlada de posição, pela INTERFACE,
// em ambiente de teste local com dados sintéticos. Persistência real permanece BLOCKED (ver relatório).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

const SEED = `(() => {
  S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
  S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
  S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0, source: 'manual' });
  render();
})()`;

test.describe('SM189.76 — venda pendente e criação de posição pela interface', () => {
  let server;
  let browser;
  let axeSource;
  test.before(async () => {
    const { chromium } = await import('playwright-core');
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge não encontrado (defina CHROME_PATH)');
    server = await startLocalHttpServer(path.join(__dirname, '..'));
    browser = await chromium.launch({ executablePath, headless: true });
    axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  });
  test.after(async () => {
    if (browser) await browser.close();
    if (server) server.server.close();
  });

  async function openApp(width = 1366, height = 768) {
    const mobile = width <= 430;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(SEED);
    return { ctx, page, errors };
  }

  async function openMovement(page, kindLabel) {
    await page.evaluate(() => go('aportes'));
    await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
    const dialog = page.locator('[aria-label="Nova movimentação"]');
    await dialog.locator('button.dash-chip').filter({ hasText: kindLabel }).first().click();
    return dialog;
  }
  async function submitBuy(page, { ticker, date, qty, price }) {
    const d = await openMovement(page, 'Compra');
    await d.locator('#qm-ti').fill(ticker);
    await d.locator('#qm-dt').fill(date);
    await d.locator('#qm-qty').fill(String(qty));
    await d.locator('#qm-price').fill(String(price).replace('.', ','));
    await d.locator('button.bsv').click();
    await page.waitForTimeout(250);
  }
  async function submitSale(page, { parcial = true, qty, price, date }) {
    const d = await openMovement(page, 'Venda');
    await d.locator('#qm-sale-asset').selectOption('9100');
    await d.locator('button.dash-chip').filter({ hasText: parcial ? 'Venda parcial' : 'Vender tudo' }).first().click();
    if (parcial) await d.locator('#qm-qty').fill(String(qty));
    await d.locator('#qm-price').fill(String(price).replace('.', ','));
    await d.locator('#qm-dt').fill(date);
    await d.locator('button.bsv').click();
    await page.waitForTimeout(250);
  }
  async function openGroups(page) {
    await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
  }
  async function confirmBase(page, { incorporated = [], applied = [] }) {
    await openAssetDialog(page);
    for (const id of incorporated) await page.locator(`[data-recon-inc="${id}"]`).check();
    for (const id of applied) await page.locator(`[data-recon-app="${id}"]`).check();
    await page.locator('#recon-ack').check();
    await page.locator('#recon-confirm').click();
    await page.waitForTimeout(200);
  }
  // Base de 36 ações confirmada (21 em 05/08 + 15 em 14/08), tudo pela interface.
  async function baseOf36(page) {
    await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
    await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-14', qty: 15, price: 42.33 });
    const ids = await page.evaluate(() => Object.fromEntries(S.aportes.filter(a => a.ticker === 'SUZB3').map(a => [a.date, String(a.id)])));
    await confirmBase(page, { incorporated: [ids['2026-08-05']], applied: [ids['2026-08-14']] });
  }
  const snap = page => page.evaluate(() => {
    const a = S.assets.find(x => x.ticker === 'SUZB3');
    return {
      qty: a ? a.qty : null,
      avg: a ? a.avg_price : null,
      invested: a ? Math.round(a.qty * a.avg_price * 100) / 100 : null,
      sales: S.aportes.filter(x => x.ticker === 'SUZB3' && x.operation === 'venda').map(x => ({ id: String(x.id), status: x.reconciliationStatus || '', qty: x.qty, price: x.price, date: x.date })),
      movementCount: S.aportes.filter(x => x.ticker === 'SUZB3').length,
    };
  });
  // Vendas pendentes do ativo (independe da paginação do Extrato).
  const reviewButtons = page => page.evaluate(() => S.aportes.filter(a => a.ticker === 'SUZB3' && String(a.operation || '').toLowerCase() === 'venda' && a.reconciliationStatus === 'PENDING_RECONCILIATION').length);
  // Abre a revisão pelo caminho do usuário: grupo de Ativos → chip de conciliação → "Revisar venda".
  async function openSaleReview(page) {
    await openAssetDialog(page);
    await page.locator('button.recon-sale-review').first().click();
    return page.locator('#recon-dialog');
  }
  // Abre o diálogo de conciliação do ativo: chip (desktop) ou cartão expandido + "Revisar conciliação" (celular).
  async function openAssetDialog(page) {
    await openGroups(page);
    const chip = page.locator('.recon-chip[data-ticker="SUZB3"]:visible');
    if (await chip.count()) { await chip.first().click(); return; }
    await page.locator('details.asset-premium-card[data-id="9100"] > summary').first().click();
    await page.locator('.recon-review-btn:visible').first().click();
  }
  const dialogText = page => page.locator('#recon-dialog').innerText();

  // ---------- VENDA PARCIAL / TOTAL ----------

  test('venda parcial: revisão mostra o impacto, confirmação explícita reduz 36 → 26 e baixa R$ 426,33 sem duplicar', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const before = await snap(page);
      assert.equal(before.qty, 36, 'venda pendente não altera a posição');
      assert.equal(before.sales[0].status, 'PENDING_RECONCILIATION');
      const dlg = await openSaleReview(page);
      const text = await dialogText(page);
      assert.match(text, /Quantidade anterior\s*36/);
      assert.match(text, /Quantidade projetada\s*26/);
      assert.match(text, /Custo baixado\s*R\$\s*426,33/);
      assert.match(text, /Resultado realizado\s*R\$\s*23,67/);
      assert.match(text, /sem taxas/, 'taxas ausentes são declaradas');
      assert.equal(await page.locator('#recon-sale-confirm').isDisabled(), true, 'sem confirmação silenciosa');
      await page.locator('#recon-sale-ack').check();
      await page.locator('#recon-sale-confirm').click();
      await page.waitForTimeout(200);
      const after = await snap(page);
      assert.equal(after.qty, 26);
      assert.equal(Math.round(after.invested * 100) / 100, 1108.47, 'custo remanescente de 26 unidades');
      assert.equal(after.sales[0].status, '', 'venda marcada como confirmada');
      assert.equal(await reviewButtons(page), 0, 'sem nova revisão para a mesma venda');
      assert.equal(await dlg.evaluate(d => d.open), false, 'diálogo fechado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda total: quantidade e custo zerados, operações preservadas, resultado realizado R$ 49,20', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: false, price: 44, date: '2026-08-25' });
      await openSaleReview(page);
      const text = await dialogText(page);
      assert.match(text, /Quantidade projetada\s*0/);
      assert.match(text, /Resultado realizado\s*R\$\s*49,20/);
      await page.locator('#recon-sale-ack').check();
      await page.locator('#recon-sale-confirm').click();
      await page.waitForTimeout(200);
      const s = await snap(page);
      assert.equal(s.qty, 0);
      assert.equal(s.invested, 0, 'custo remanescente zero');
      assert.equal(s.movementCount, 3, 'histórico preservado (2 compras + 1 venda)');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda acima do saldo é recusada pela interface, sem gravação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 40, price: 45, date: '2026-08-20' });
      const s = await snap(page);
      assert.equal(s.sales.length, 0, 'nenhuma venda gravada');
      assert.equal(s.qty, 36);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda com histórico incompleto: revisão recusa e não permite confirmar', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-14', qty: 15, price: 42.33 });
      const first = await page.evaluate(() => String(S.aportes.find(a => a.date === '2026-08-05').id));
      await confirmBase(page, { incorporated: [first] });
      await submitSale(page, { parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      await openSaleReview(page);
      const text = await dialogText(page);
      assert.match(text, /anterior à venda ainda não conciliada/, 'motivo exibido');
      assert.equal(await page.locator('#recon-sale-confirm').isDisabled(), true);
      assert.equal((await snap(page)).qty, 21, 'posição inalterada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda fora da ordem: operação anterior pendente impede a resolução até que seja conciliada', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-05', qty: 21, price: 42.85 });
      const first = await page.evaluate(() => String(S.aportes.find(a => a.date === '2026-08-05').id));
      await confirmBase(page, { incorporated: [first] });
      await submitBuy(page, { ticker: 'SUZB3', date: '2026-08-14', qty: 15, price: 42.33 });
      await submitSale(page, { parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      await openSaleReview(page);
      assert.match(await dialogText(page), /anterior à venda ainda não conciliada/);
      assert.equal(await page.locator('#recon-sale-confirm').isDisabled(), true);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda duplicada: segunda venda do mesmo ativo é bloqueada enquanto a primeira estiver pendente', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      await submitSale(page, { parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      assert.equal((await snap(page)).sales.length, 1, 'segunda venda não gravada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cancelar a revisão da venda não altera venda nem posição', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const before = await snap(page);
      await openSaleReview(page);
      await page.locator('#recon-sale-ack').check();
      await page.locator('#recon-dialog .recon-actions .btn.bgh').click();
      assert.deepEqual(await snap(page), before, 'nada mudou');
      assert.equal(await reviewButtons(page), 1, 'venda continua pendente');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('falha de gravação na confirmação da venda: desfaz tudo e informa o usuário', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const before = await snap(page);
      await openSaleReview(page);
      await page.locator('#recon-sale-ack').check();
      await page.evaluate(() => { window.save = () => false; });
      await page.locator('#recon-sale-confirm').click();
      await page.waitForTimeout(200);
      const after = await snap(page);
      assert.equal(after.qty, before.qty, 'quantidade restaurada');
      assert.equal(after.sales[0].status, 'PENDING_RECONCILIATION', 'venda continua pendente');
      const toasts = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.children.length === 0 && /não gravada/.test(el.textContent || '')).map(el => el.textContent.trim()));
      assert.ok(toasts.length > 0, 'mensagem de falha: ' + JSON.stringify(toasts));
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('persistência real entre recarregamentos: BLOCKED — o modo de teste local não grava no armazenamento do navegador', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await baseOf36(page);
      const stored = await page.evaluate(() => Object.keys(localStorage).filter(k => k === 'civ5').length);
      assert.equal(stored, 0, 'BLOCKED: gravação real indisponível em modo de teste local');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  // ---------- ATIVO NOVO ----------

  test('ativo novo: compra sem posição não cria posição sozinha; criação controlada exige confirmação do histórico', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'NOVA3', date: '2026-08-05', qty: 10, price: 20 });
      const exists = await page.evaluate(() => S.assets.some(a => a.ticker === 'NOVA3'));
      assert.equal(exists, false, 'compra não cria posição automaticamente');
      await page.evaluate(() => go('aportes'));
      const btn = page.locator('button.recon-create-btn:visible');
      assert.equal(await btn.count(), 1, 'ação de criação disponível');
      await btn.click();
      const dlg = page.locator('#recon-dialog');
      assert.equal(await page.locator('#recon-create-confirm').isDisabled(), true, 'sem confirmação silenciosa');
      await page.locator('#recon-create-ack').check();
      await page.locator('#recon-create-confirm').click();
      await page.waitForTimeout(200);
      const created = await page.evaluate(() => { const a = S.assets.find(x => x.ticker === 'NOVA3'); return a ? { qty: a.qty, avg: a.avg_price, origin: a.reconciliationBaseline && a.reconciliationBaseline.coverage } : null; });
      assert.ok(created, 'posição criada');
      assert.equal(created.qty, 10);
      assert.equal(created.avg, 20);
      assert.equal(created.origin, 'COMPLETE');
      assert.equal(await dlg.evaluate(d => d.open), false);
      await page.evaluate(() => go('aportes'));
      assert.equal(await page.locator('button.recon-create-btn:visible').count(), 0, 'sem criação duplicada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  // ---------- VISUAL E ACESSIBILIDADE ----------

  for (const [w, h] of [[360, 780], [390, 844], [1366, 768]]) {
    test(`revisão de venda sem rolagem horizontal e dentro da viewport em ${w}px`, async () => {
      const { ctx, page, errors } = await openApp(w, h);
      try {
        await baseOf36(page);
        await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
        await openSaleReview(page);
        const r = await page.evaluate(() => {
          const d = document.getElementById('recon-dialog');
          const rect = d.getBoundingClientRect();
          return { inside: rect.left >= -1 && rect.right <= window.innerWidth + 1, dialogOverflow: d.scrollWidth - d.clientWidth, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
        });
        assert.equal(r.inside, true, 'diálogo dentro da viewport');
        assert.equal(r.dialogOverflow, 0, 'sem rolagem horizontal no diálogo');
        assert.equal(r.pageOverflow, 0, 'sem rolagem horizontal na página');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }

  test('acessibilidade: Axe sem violações no diálogo de venda, claro e escuro, em 390 px', async () => {
    const { ctx, page, errors } = await openApp(390, 844);
    try {
      await baseOf36(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await openSaleReview(page);
      await page.addScriptTag({ content: axeSource });
      for (const theme of ['light', 'dark']) {
        await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(150);
        const v = await page.evaluate(async () => {
          const r = await window.axe.run(document.getElementById('recon-dialog'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map(x => x.id);
        });
        assert.deepEqual(v, [], `Axe no diálogo de venda (${theme}): ${JSON.stringify(v)}`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});

test.describe('SM189.76 — isolamento entre carteiras após resolver venda', () => {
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

  test('venda resolvida na carteira A não altera a carteira B; troca preserva os dois estados', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
      await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await page.evaluate(SEED);
      // Carteira B sintética: 10 ações, base confirmada, sem vendas.
      await page.evaluate(() => {
        const bId = 'carteira-b-sintetica';
        const a = { id: 9200, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 10, avg_price: 40, current_price: 40, dy: 0, source: 'manual',
          reconciliationBaseline: { version: 1, walletId: bId, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-07-01', quantity: 10, totalCost: 400, coverage: 'PARTIAL', incorporatedMovementIds: ['8000'] } };
        const movB = { id: '8000', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-07-01', qty: 10, price: 40, totalValue: 400, operation: 'compra', source: 'manual' };
        const current = S.wallets.find(w => String(w.id) === String(S.activeWalletId));
        if (current) { current.assets = S.assets; current.aportes = S.aportes; }
        S.wallets = [...S.wallets.filter(w => String(w.id) !== bId), { ...(current || {}), id: bId, name: 'Carteira sintética B', assets: [a], aportes: [movB] }];
        save();
      });
      const walletA = await page.evaluate(() => S.wallets[0].id);
      // Carteira A: base de 36 + venda parcial pendente, pela interface.
      await page.evaluate(() => go('aportes'));
      await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
      let d = page.locator('[aria-label="Nova movimentação"]');
      await d.locator('button.dash-chip').filter({ hasText: 'Compra' }).first().click();
      await d.locator('#qm-ti').fill('SUZB3'); await d.locator('#qm-dt').fill('2026-08-05'); await d.locator('#qm-qty').fill('21'); await d.locator('#qm-price').fill('42,85');
      await d.locator('button.bsv').click(); await page.waitForTimeout(250);
      const id1 = await page.evaluate(() => String(S.aportes.find(a => a.ticker === 'SUZB3' && a.date === '2026-08-05').id));
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(x => { x.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator(`[data-recon-inc="${id1}"]`).check(); await page.locator('#recon-ack').check(); await page.locator('#recon-confirm').click();
      await page.waitForTimeout(200);
      await page.evaluate(() => go('aportes'));
      await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
      d = page.locator('[aria-label="Nova movimentação"]');
      await d.locator('button.dash-chip').filter({ hasText: 'Venda' }).first().click();
      await d.locator('#qm-sale-asset').selectOption('9100');
      await d.locator('button.dash-chip').filter({ hasText: 'Venda parcial' }).first().click();
      await d.locator('#qm-qty').fill('5'); await d.locator('#qm-price').fill('45'); await d.locator('#qm-dt').fill('2026-08-20');
      await d.locator('button.bsv').click(); await page.waitForTimeout(250);
      const aBefore = await page.evaluate(() => ({ qty: S.assets.find(a => a.ticker === 'SUZB3').qty, sales: S.aportes.filter(a => a.operation === 'venda').length }));
      // Troca para B pela tela de configurações.
      await page.evaluate(() => go('settings'));
      await page.waitForTimeout(200);
      const select = page.locator('select[onchange="switchWallet(this.value)"]:visible').first();
      await select.selectOption('carteira-b-sintetica'); await page.waitForTimeout(250);
      const b = await page.evaluate(() => ({ qty: S.assets.find(a => a.ticker === 'SUZB3').qty, sales: S.aportes.filter(a => a.operation === 'venda').length, status: reconAssetState(S.assets.find(a => a.ticker === 'SUZB3')).status }));
      assert.equal(b.qty, 10, 'B mostra a própria posição');
      assert.equal(b.sales, 0, 'B não herda a venda de A');
      assert.equal(b.status, 'CONSISTENT');
      await select.selectOption(walletA); await page.waitForTimeout(250);
      const aAfter = await page.evaluate(() => ({ qty: S.assets.find(a => a.ticker === 'SUZB3').qty, sales: S.aportes.filter(a => a.operation === 'venda').length }));
      assert.deepEqual(aAfter, aBefore, 'A preservada após voltar');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
