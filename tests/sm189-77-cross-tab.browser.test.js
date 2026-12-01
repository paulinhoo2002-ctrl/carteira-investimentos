'use strict';
// SM189.77: consistência entre abas após compra e venda, pela interface, com fixture determinística
// e cotação congelada (SUZB3 = R$ 45,00). Cada tela é lida no texto renderizado pelo próprio app.
// Não há regra tributária: IRPF só tem o histórico verificado; caixa não é modelado pelo app.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { navigateToVisibleRoute, openDisclosureByUser } = require('./helpers/grouped-navigation');
const { startLocalHttpServer } = require('./local-http-server');

const FROZEN_PRICE = 45;
// Posição manual de 21 ações; a compra de 15 ações entra por confirmação, como nas missões anteriores.
const SEED = `(() => {
  S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
  S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
  S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: ${FROZEN_PRICE}, dy: 0, source: 'manual' });
  render();
})()`;

function parseMoney(text) {
  const sign = /-|−/.test(text) ? -1 : 1;
  const digits = text.replace(/[^\d,]/g, '').replace(',', '.');
  return Math.round(sign * Number.parseFloat(digits) * 100) / 100;
}
// Valor monetário que aparece logo depois do rótulo informado.
function moneyAfter(text, label, occurrence = 0) {
  let idx = -1;
  for (let i = 0; i <= occurrence; i++) idx = text.indexOf(label, idx + 1);
  if (idx < 0) return null;
  const m = /[+−-]?\s?R\$\s?-?[\d.]+,\d{2}/.exec(text.slice(idx + label.length));
  return m ? parseMoney(m[0]) : null;
}
// Percentual logo depois do rótulo informado.
function percentAfter(text, label) {
  const idx = text.indexOf(label);
  if (idx < 0) return null;
  const m = /-?\d+,\d+%/.exec(text.slice(idx + label.length));
  return m ? Number.parseFloat(m[0].replace('%', '').replace(',', '.')) : null;
}
// Primeiro trecho divergente entre dois textos (vazio quando são iguais).
function firstDiff(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a === b) return '';
  return JSON.stringify({ at: i, after: a.slice(Math.max(0, i - 60), i + 80), before: b.slice(Math.max(0, i - 60), i + 80) });
}
// Remove marcas de horário e data que mudam entre execuções, para comparar telas estáveis.
// A contagem de lançamentos no menu muda com a nova venda; ela é conferida à parte.
const stable = text => text.replace(/atualizado às \d{2}:\d{2}/g, '').replace(/\d{2}:\d{2}/g, '').replace(/Lançamentos\n\d+/g, 'Lançamentos');

test.describe('SM189.77 — consistência entre abas após compra e venda', () => {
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
    await page.evaluate(SEED);
    return { ctx, page, errors };
  }
  async function openMovement(page, kindLabel) {
    await navigateToVisibleRoute(page, 'aportes');
    await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
    const d = page.locator('[aria-label="Nova movimentação"]');
    await d.locator('button.dash-chip').filter({ hasText: kindLabel }).first().click();
    return d;
  }
  async function submitBuy(page, { date, qty, price }) {
    const d = await openMovement(page, 'Compra');
    await d.locator('#qm-ti').fill('SUZB3');
    await d.locator('#qm-dt').fill(date);
    await d.locator('#qm-qty').fill(String(qty));
    await d.locator('#qm-price').fill(String(price).replace('.', ','));
    await d.locator('button.bsv').click();
    await page.waitForTimeout(250);
    if (await d.count()) await d.locator('button', { hasText: 'Cancelar' }).first().click();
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
    if (await d.count()) await d.locator('button', { hasText: 'Cancelar' }).first().click();
  }
  async function openAssetDialog(page) {
    await navigateToVisibleRoute(page, 'ativos');
    await openDisclosureByUser(page.locator('details[data-asset-group="Ação"]'));
    const chip = page.locator('.recon-chip[data-ticker="SUZB3"]:visible');
    if (await chip.count()) { await chip.first().click(); return; }
    await page.locator('details.asset-premium-card[data-id="9100"] > summary').first().click();
    await page.locator('.recon-review-btn:visible').first().click();
  }
  async function confirmBase36(page) {
    await submitBuy(page, { date: '2026-08-05', qty: 21, price: 42.85 });
    await submitBuy(page, { date: '2026-08-14', qty: 15, price: 42.33 });
    const ids = await page.evaluate(() => Object.fromEntries(S.aportes.filter(a => a.ticker === 'SUZB3').map(a => [a.date, String(a.id)])));
    await openAssetDialog(page);
    await page.locator(`[data-recon-inc="${ids['2026-08-05']}"]`).check();
    await page.locator(`[data-recon-app="${ids['2026-08-14']}"]`).check();
    await page.locator('#recon-ack').check();
    await page.locator('#recon-confirm').click();
    await page.waitForTimeout(200);
  }
  async function resolveSale(page, { confirm = true } = {}) {
    await openAssetDialog(page);
    await page.locator('button.recon-sale-review').first().click();
    if (!confirm) { await page.locator('#recon-dialog .recon-actions .btn.bgh').click(); return; }
    await page.locator('#recon-sale-ack').check();
    await page.locator('#recon-sale-confirm').click();
    await page.waitForTimeout(200);
  }
  // Lê as telas dependentes no texto renderizado.
  async function readTabs(page) {
    const text = async route => {
      await navigateToVisibleRoute(page, route);
      await page.waitForTimeout(350);
      return page.evaluate(() => document.body.innerText);
    };
    const ativos = await text('ativos');
    const lanc = await text('aportes');
    const dash = await text('dashboard');
    const dashHighlights = await page.locator('.dashboard-home-highlights').innerText();
    const pat = await text('patrimonio');
    const rel = await text('relatorios');
    const rent = await text('rentabilidade');
    const reb = await text('ajudar');
    const irpf = await text('irpf');
    const rf = await text('renda-fixa');
    const div = await text('dividendos');
    const state = await page.evaluate(() => {
      const a = S.assets.find(x => x.ticker === 'SUZB3');
      return {
        qty: a ? a.qty : null, avg: a ? a.avg_price : null,
        cost: a ? Math.round(a.qty * a.avg_price * 100) / 100 : null,
        movements: S.aportes.filter(x => x.ticker === 'SUZB3').map(x => ({ id: String(x.id), op: x.operation || 'compra', date: x.date, status: x.reconciliationStatus || '' })),
      };
    });
    return { ativos, lanc, dash, dashHighlights, pat, rel, rent, reb, irpf, rf, div, state };
  }

  test('venda parcial 36 → 26 propaga às telas dependentes sem duplicidade nem números contraditórios', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await confirmBase36(page);
      const before = await readTabs(page);
      assert.equal(before.state.qty, 36);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const pending = await readTabs(page);
      assert.equal(pending.state.qty, 36, 'venda pendente não altera a posição em nenhuma tela');
      await resolveSale(page);
      const after = await readTabs(page);

      // Estado financeiro (fonte única: posição).
      assert.equal(after.state.qty, 26, 'quantidade remanescente');
      assert.equal(after.state.cost, 1108.47, 'custo remanescente');
      assert.equal(after.state.movements.length, 3, 'compra, compra e venda preservadas, sem duplicidade');
      assert.equal(after.state.movements.filter(m => m.op === 'venda').length, 1, 'uma única venda');
      assert.equal(after.state.movements.find(m => m.op === 'venda').status, '', 'venda confirmada');

      // Ativos: investido, valor atual (36→26 ao preço congelado) e lucro não realizado.
      assert.equal(moneyAfter(after.ativos, 'Total investido'), 79090.47, 'Ativos: investido');
      assert.equal(moneyAfter(after.ativos, 'Valor atual'), 83727.00, 'Ativos: valor atual com SUZB3 a R$ 45,00 × 26');
      assert.equal(moneyAfter(after.ativos, 'Lucro/prejuízo'), 4636.53, 'Ativos: resultado não realizado');

      // Dashboard: patrimônio, investido e linha da SUZB3 (preço médio e atual).
      assert.equal(moneyAfter(after.dash, 'Valor das posições'), 83727.00, 'Dashboard: patrimônio');
      assert.equal(moneyAfter(after.dash, 'Valor investido'), 79090.47, 'Dashboard: investido');
      const suz = after.dashHighlights.slice(after.dashHighlights.indexOf('SUZB3'));
      assert.match(suz.slice(0, 80), /PM\s*R\$\s*42,63/, 'Dashboard: preço médio da SUZB3');
      assert.match(suz.slice(0, 120), /Atual\s*R\$\s*45,00/, 'Dashboard: preço atual congelado');

      // Patrimônio: total e resultado; sem caixa modelado, a venda não cria saldo.
      assert.equal(moneyAfter(after.pat, 'Valor das posições'), 83727.00, 'Patrimônio: total de posições');
      assert.equal(moneyAfter(after.pat, 'Resultado atual'), 4636.53, 'Patrimônio: resultado atual');

      // Relatórios: patrimônio, total aplicado e resultado idênticos aos de Ativos.
      assert.equal(moneyAfter(after.rel, 'Valor das posições'), 83727.00, 'Relatórios: patrimônio');
      assert.equal(moneyAfter(after.rel, 'Total aplicado'), 79090.47, 'Relatórios: total aplicado');
      assert.equal(moneyAfter(after.rel, 'Resultado'), 4636.53, 'Relatórios: resultado');

      // Rentabilidade: sem série certificada. Não deve mostrar o resultado realizado como se fosse histórico.
      assert.match(after.rent, /Indisponível/, 'Rentabilidade: sem série histórica certificada');
      assert.doesNotMatch(after.rent, /23,67/, 'Rentabilidade: resultado realizado não aparece como série');

      // Rebalanceamento: peso da classe Ação recalculado sobre o patrimônio atual.
      // Classe Ação: 18.900 − 1.620 + 1.170 = 18.450 sobre 83.727 = 22,0%.
      assert.equal(percentAfter(after.reb, 'Ação'), 22.0, 'Rebalanceamento: peso de Ação com a SUZB3 a R$ 1.170,00');

      // IRPF: somente disponibilidade do histórico; nenhum imposto é calculado.
      assert.match(after.irpf, /Imposto devido\s*Não calculado/, 'IRPF: imposto não calculado');

      // Renda Fixa e Dividendos: sem efeito colateral da venda.
      assert.equal(firstDiff(stable(after.rf), stable(before.rf)), '', 'Renda Fixa inalterada');
      assert.match(after.rf, /Lançamentos\n33/, 'contagem de lançamentos aumentou em 1');
      assert.equal(firstDiff(stable(after.div), stable(before.div)), '', 'Dividendos inalterados');

      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda total 36 → 0 zera quantidade e custo, preserva histórico e tira a posição do peso atual', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await confirmBase36(page);
      await submitSale(page, { parcial: false, price: 44, date: '2026-08-25' });
      await resolveSale(page);
      const after = await readTabs(page);
      assert.equal(after.state.qty, 0);
      assert.equal(after.state.cost, 0, 'custo remanescente zero');
      assert.equal(after.state.movements.length, 3, 'histórico preservado');
      assert.equal(moneyAfter(after.ativos, 'Total investido'), 77982.00, 'Ativos: investido sem a SUZB3');
      assert.equal(moneyAfter(after.ativos, 'Valor atual'), 82557.00, 'Ativos: valor atual sem a SUZB3');
      // Classe Ação sem a SUZB3 zerada: 18.900 − 1.620 = 17.280 sobre 82.557 = 20,9%. Posição zerada não pesa.
      assert.equal(percentAfter(after.reb, 'Ação'), 20.9, 'Rebalanceamento: posição zerada não contribui para o peso');
      assert.equal(moneyAfter(after.dash, 'Valor das posições'), 82557.00, 'Dashboard: patrimônio sem a SUZB3');
      assert.equal(moneyAfter(after.pat, 'Valor das posições'), 82557.00, 'Patrimônio: total');
      assert.equal(moneyAfter(after.rel, 'Total aplicado'), 77982.00, 'Relatórios: total aplicado');
      // Maiores altas e baixas: a posição zerada não aparece. A lista de operações recentes pode mostrá-la.
      const highlights = after.dash.slice(after.dash.indexOf('Maiores altas'), after.dash.indexOf('Resultado da posição'));
      assert.doesNotMatch(highlights, /SUZB3/, 'Dashboard: posição zerada fora das maiores altas e baixas');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cenários bloqueados não alteram posição nem telas: venda acima do saldo, duplicada, cancelada e sem base', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await confirmBase36(page);
      const base = await readTabs(page);
      await submitSale(page, { parcial: true, qty: 40, price: 45, date: '2026-08-20' });
      assert.equal((await readTabs(page)).state.movements.filter(m => m.op === 'venda').length, 0, 'acima do saldo: nada gravado');
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const dup = await readTabs(page);
      assert.equal(dup.state.movements.filter(m => m.op === 'venda').length, 1, 'duplicada bloqueada');
      await resolveSale(page, { confirm: false });
      const cancelled = await readTabs(page);
      assert.equal(cancelled.state.qty, 36, 'cancelamento não altera posição');
      assert.equal(moneyAfter(cancelled.ativos, 'Total investido'), moneyAfter(base.ativos, 'Total investido'), 'investido inalterado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('venda sem base comprovada: revisão recusa e a posição não muda', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { date: '2026-08-05', qty: 21, price: 42.85 });
      await submitSale(page, { parcial: true, qty: 5, price: 45, date: '2026-08-20' });
      await openAssetDialog(page);
      await page.locator('button.recon-sale-review').first().click();
      assert.match(await page.locator('#recon-dialog').innerText(), /Confirme primeiro a base/);
      assert.equal(await page.locator('#recon-sale-confirm').isDisabled(), true);
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await page.locator('#recon-dialog').waitFor({ state: 'hidden' });
      const s = await readTabs(page);
      assert.equal(s.state.qty, 21, 'posição sem base preservada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('persistência: navegação entre abas e re-renderização mantêm o mesmo estado; reload BLOCKED', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await confirmBase36(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await resolveSale(page);
      const first = await readTabs(page);
      await page.evaluate(() => render());
      const again = await readTabs(page);
      assert.deepEqual(again.state, first.state, 're-renderização mantém o estado');
      assert.equal(moneyAfter(again.ativos, 'Valor atual'), moneyAfter(first.ativos, 'Valor atual'));
      const stored = await page.evaluate(() => Object.keys(localStorage).filter(k => k === 'civ5').length);
      assert.equal(stored, 0, 'BLOCKED: reload real não verificável em modo de teste local');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});

test.describe('SM189.77 — ativo novo: custo de aquisição não é apresentado como cotação', () => {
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

  test('posição criada a partir do histórico mostra cotação indisponível, sem valor de mercado igual ao custo', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
      await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await navigateToVisibleRoute(page, 'aportes');
      await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
      const d = page.locator('[aria-label="Nova movimentação"]');
      await d.locator('button.dash-chip').filter({ hasText: 'Compra' }).first().click();
      await d.locator('#qm-ti').fill('NOVA3'); await d.locator('#qm-dt').fill('2026-08-05');
      await d.locator('#qm-qty').fill('10'); await d.locator('#qm-price').fill('20');
      await d.locator('button.bsv').click(); await page.waitForTimeout(250);
      await navigateToVisibleRoute(page, 'aportes');
      await page.locator('button.recon-create-btn:visible').first().click();
      await page.locator('#recon-create-ack').check();
      await page.locator('#recon-create-confirm').click();
      await page.waitForTimeout(200);
      const asset = await page.evaluate(() => { const a = S.assets.find(x => x.ticker === 'NOVA3'); return { cp: a.current_price, q: a.quoteSource }; });
      assert.equal(asset.cp, null, 'sem cotação registrada');
      assert.equal(asset.q, 'indisponivel');
      await navigateToVisibleRoute(page, 'dashboard');
      const dash = await page.evaluate(() => document.body.innerText);
      assert.match(dash, /indisponível/, 'Dashboard informa valor atual indisponível');
      await navigateToVisibleRoute(page, 'patrimonio');
      const patrimonio = await page.evaluate(() => document.body.innerText);
      assert.match(patrimonio, /indisponível/, 'Patrimônio não trata o custo como valor de mercado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});

test.describe('SM189.77 — auditoria visual do diálogo de venda', () => {
  let server;
  let browser;
  let axeSource;
  test.before(async () => {
    const { chromium } = await import('playwright-core');
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge não encontrado (defina CHROME_PATH)');
    server = await startLocalHttpServer(path.join(__dirname, '..'));
    browser = await chromium.launch({ executablePath, headless: true });
    axeSource = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  });
  test.after(async () => {
    if (browser) await browser.close();
    if (server) server.server.close();
  });

  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [1366, 768]]) {
    test(`diálogo de venda em ${w}px: sem overflow, dentro da viewport, Axe sem violações em claro e escuro`, async () => {
      const mobile = w <= 430;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      try {
        await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
        await applyRichFixture(page, new Date(FROZEN_NOW));
        await page.evaluate(() => {
          S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
          S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
          S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 36, avg_price: 1534.80 / 36, current_price: 45, dy: 0, source: 'manual', reconciliationBaseline: { version: 1, walletId: null, ticker: 'SUZB3', origin: 'MANUAL', asOfDate: '2026-08-14', quantity: 36, totalCost: 1534.80, coverage: 'COMPLETE', incorporatedMovementIds: ['7000', '7001'] } });
          S.aportes.unshift({ id: '7001', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-08-14', qty: 15, price: 634.95 / 15, totalValue: 634.95, operation: 'compra', source: 'manual' });
          S.aportes.unshift({ id: '7000', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-08-05', qty: 21, price: 899.85 / 21, totalValue: 899.85, operation: 'compra', source: 'manual' });
          S.aportes.unshift({ id: '7500', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-08-20', qty: 10, price: 45, totalValue: 450, operation: 'venda', source: 'manual', reconciliationStatus: 'PENDING_RECONCILIATION' });
          render();
        });
        await navigateToVisibleRoute(page, 'ativos');
        await openDisclosureByUser(page.locator('details[data-asset-group="Ação"]'));
        if (await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').count()) await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').first().click();
        else { await page.locator('details.asset-premium-card[data-id="9100"] > summary').first().click(); await page.locator('.recon-review-btn:visible').first().click(); }
        await page.locator('button.recon-sale-review').first().click();
        const geo = await page.evaluate(() => {
          const d = document.getElementById('recon-dialog');
          const r = d.getBoundingClientRect();
          const small = [...d.querySelectorAll('button, input[type=checkbox], label')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.height < 44; }).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 20));
          return { inside: r.left >= -1 && r.right <= window.innerWidth + 1, dialogOverflow: d.scrollWidth - d.clientWidth, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, small };
        });
        assert.equal(geo.inside, true, 'diálogo dentro da viewport');
        assert.equal(geo.dialogOverflow, 0, 'sem rolagem horizontal no diálogo');
        assert.equal(geo.pageOverflow, 0, 'sem rolagem horizontal na página');
        assert.deepEqual(geo.small, [], 'controles de toque com pelo menos 44 px');
        await page.addScriptTag({ content: axeSource });
        for (const theme of ['light', 'dark']) {
          await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
          await page.waitForTimeout(150);
          const v = await page.evaluate(async () => {
            const r = await window.axe.run(document.getElementById('recon-dialog'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
            return r.violations.map(x => x.id);
          });
          assert.deepEqual(v, [], `Axe (${theme}): ${JSON.stringify(v)}`);
        }
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }
});
