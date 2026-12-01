'use strict';
// SM189.77B: resultado realizado, não realizado e total na Rentabilidade; rótulos de caixa não controlado;
// posição zerada e ativo sem cotação. Fixture única: SUZB3 criada pelo histórico completo (21 + 15 ações),
// cotação de teste congelada em R$ 45,00. Sem regra tributária. Ambiente local.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { navigateToVisibleRoute, openDisclosureByUser } = require('./helpers/grouped-navigation');
const { startLocalHttpServer } = require('./local-http-server');

// Carteira sintética apenas com SUZB3 (sem outros ativos), para que os totais sejam completos.
const CLEAN = `(() => {
  S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = [];
  S.wallets = S.wallets ? S.wallets.map(w => ({ ...w, assets: [], aportes: [], proventos: [], rfEvents: [] })) : S.wallets;
  render();
})()`;

test.describe('SM189.77B — fechamento financeiro', () => {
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

  async function openApp(width = 1366, height = 768) {
    const mobile = width <= 430;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await page.evaluate(() => { window.__LOCAL_TEST_MODE__ === true; });
    await page.evaluate(CLEAN);
    return { ctx, page, errors };
  }
  async function openMovement(page, kindLabel) {
    await navigateToVisibleRoute(page, 'aportes');
    await page.getByRole('button', { name: '+ Nova movimentação' }).first().click();
    const d = page.locator('[aria-label="Nova movimentação"]');
    await d.locator('button.dash-chip').filter({ hasText: kindLabel }).first().click();
    return d;
  }
  async function submitBuy(page, { ticker = 'SUZB3', date, qty, price, fees }) {
    const d = await openMovement(page, 'Compra');
    await d.locator('#qm-ti').fill(ticker); await d.locator('#qm-dt').fill(date);
    await d.locator('#qm-qty').fill(String(qty)); await d.locator('#qm-price').fill(String(price).replace('.', ','));
    if (fees !== undefined) await d.locator('#qm-buy-fees').fill(String(fees).replace('.', ','));
    await d.locator('button.bsv').click(); await page.waitForTimeout(250);
    if (await d.count()) await d.locator('button', { hasText: 'Cancelar' }).first().click();
  }
  async function submitSale(page, { parcial = true, qty, price, date, fees }) {
    const d = await openMovement(page, 'Venda');
    await d.locator('#qm-sale-asset').selectOption('9100');
    await d.locator('button.dash-chip').filter({ hasText: parcial ? 'Venda parcial' : 'Vender tudo' }).first().click();
    if (parcial) await d.locator('#qm-qty').fill(String(qty));
    await d.locator('#qm-price').fill(String(price).replace('.', ','));
    if (fees !== undefined) await d.locator('#qm-sell-fees').fill(String(fees).replace('.', ','));
    await d.locator('#qm-dt').fill(date);
    await d.locator('button.bsv').click(); await page.waitForTimeout(250);
    if (await d.count()) await d.locator('button', { hasText: 'Cancelar' }).first().click();
  }
  // Cria a posição a partir do histórico completo (21 + 15), pelo fluxo "Criar posição" da interface.
  async function createFromHistory(page) {
    await submitBuy(page, { date: '2026-08-05', qty: 21, price: 42.85 });
    await submitBuy(page, { date: '2026-08-14', qty: 15, price: 42.33 });
    await navigateToVisibleRoute(page, 'aportes');
    await page.locator('button.recon-create-btn:visible').first().click();
    await page.locator('#recon-create-ack').check();
    await page.locator('#recon-create-confirm').click();
    await page.waitForTimeout(200);
    await page.evaluate(() => { const a = S.assets.find(x => x.ticker === 'SUZB3'); a.id = 9100; a.current_price = 45; S.quotes = S.quotes || {}; S.quotes['SUZB3'] = { price: 45, source: 'QA_SYNTHETIC', updatedAt: new Date().toISOString() }; render(); }); // cotação de teste congelada com procedência válida
  }
  async function resolveSale(page) {
    await navigateToVisibleRoute(page, 'ativos');
    await openDisclosureByUser(page.locator('details[data-asset-group="Ação"]'));
    const chip = page.locator('.recon-chip[data-ticker="SUZB3"]:visible');
    if (await chip.count()) await chip.first().click();
    else { await page.locator('details.asset-premium-card[data-id="9100"] > summary').first().click(); await page.locator('.recon-review-btn:visible').first().click(); }
    await page.locator('button.recon-sale-review').first().click();
    await page.locator('#recon-sale-ack').check();
    await page.locator('#recon-sale-confirm').click();
    await page.waitForTimeout(200);
  }
  const text = async (page, route) => { await navigateToVisibleRoute(page, route); return page.evaluate(() => document.body.innerText); };
  const rentSection = t => t.slice(t.indexOf('Resultado por venda'), t.indexOf('Resultado por venda') + 700);

  test('venda parcial: realizado R$ 23,67 antes de taxas, não realizado R$ 61,53 e total R$ 85,20 (sem dupla contagem)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await resolveSale(page);
      const r = rentSection(await text(page, 'rentabilidade'));
      assert.match(r, /Resultado realizado\s*R\$\s*23,67\s*·\s*antes de taxas/, r);
      assert.match(r, /Resultado não realizado\s*R\$\s*61,53/, r);
      assert.match(r, /Resultado total\s*R\$\s*85,20/, r);
      assert.match(r, /2026-08-20 · SUZB3 · 10 un\.\s*R\$\s*23,67/, 'venda listada uma vez');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('primeira compra confirmada habilita realizado e apropria taxas de compra e venda', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      page.once('dialog', dialog => dialog.accept());
      await submitBuy(page, { ticker: 'NOVA3', date: '2026-08-05', qty: 10, price: 10, fees: 5 });
      await page.evaluate(() => {
        const asset = S.assets.find(item => item.ticker === 'NOVA3');
        asset.id = 9100; asset.current_price = 12;
        S.quotes = S.quotes || {}; S.quotes.NOVA3 = { price: 12, source: 'QA_SYNTHETIC', updatedAt: new Date().toISOString() };
        render();
      });
      await submitSale(page, { parcial: true, qty: 4, price: 12, fees: 2, date: '2026-08-20' });
      await resolveSale(page);
      const r = rentSection(await text(page, 'rentabilidade'));
      assert.match(r, /Resultado realizado\s*R\$\s*4,00/, r);
      assert.doesNotMatch(r, /antes de taxas/);
      const position = await page.evaluate(() => S.assets.find(item => item.ticker === 'NOVA3'));
      assert.equal(position.qty, 6);
      assert.equal(position.avg_price, 10.5);
      assert.equal(position.current_price, 12, 'custo atualizado não substitui cotação de mercado');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('venda total: realizado R$ 49,20, não realizado zero conhecido, total R$ 49,20', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: false, price: 44, date: '2026-08-25' });
      await resolveSale(page);
      const r = rentSection(await text(page, 'rentabilidade'));
      assert.match(r, /Resultado realizado\s*R\$\s*49,20/, r);
      assert.match(r, /Resultado não realizado\s*R\$\s*0,00/, 'posição zerada e reconciliada: zero conhecido');
      assert.match(r, /Resultado total\s*R\$\s*49,20/, r);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('venda pendente: realizado e total indisponíveis, nunca zero', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      const r = rentSection(await text(page, 'rentabilidade'));
      assert.match(r, /Resultado realizado\s*Indisponível/, r);
      assert.match(r, /venda pendente de conciliação/, r);
      assert.match(r, /Resultado total\s*Indisponível/, r);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('edição pelo formulário comum preserva taxa de aquisição informada', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'NOVA3', date: '2026-08-05', qty: 10, price: 10 });
      await navigateToVisibleRoute(page, 'aportes');
      await page.getByRole('button', { name: 'Editar movimentação' }).first().click();
      await page.locator('#p-fees').fill('5,00');
      await page.getByRole('button', { name: 'Salvar operação' }).click();
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => S.aportes.find(item => item.ticker === 'NOVA3')?.fees), 5);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('ativo sem cotação válida: não realizado e total indisponíveis; custo de aquisição não vira cotação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await submitBuy(page, { ticker: 'NOVA3', date: '2026-08-05', qty: 10, price: 20 });
      await navigateToVisibleRoute(page, 'aportes');
      await page.locator('button.recon-create-btn:visible').first().click();
      await page.locator('#recon-create-ack').check();
      await page.locator('#recon-create-confirm').click();
      await page.waitForTimeout(200);
      const r = rentSection(await text(page, 'rentabilidade'));
      assert.match(r, /Resultado não realizado\s*Indisponível/, r);
      assert.match(r, /Resultado total\s*Indisponível/, r);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('posição zerada conhecida difere de posição com valor desconhecido: Patrimônio mostra zero sem "Parcial"', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: false, price: 44, date: '2026-08-25' });
      await resolveSale(page);
      const pat = await text(page, 'patrimonio');
      assert.doesNotMatch(pat, /Parcial: /, 'zero conhecido não é tratado como valor indisponível');
      assert.match(pat, /Valor das posições\s*R\$\s*0,00/, pat.slice(0, 400));
      assert.match(pat, /Caixa não controlado pelo app/, 'aviso de caixa não controlado');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('Relatórios: rótulos de posição, exportações CSV, JSON e PDF presentes após a venda', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await resolveSale(page);
      const rel = await text(page, 'relatorios');
      assert.match(rel, /Valor das posições/);
      assert.match(rel, /Caixa não controlado pelo app/);
      await navigateToVisibleRoute(page, 'relatorios');
      await openDisclosureByUser(page.locator('#reports-export-details'));
      const exp = await page.evaluate(() => document.getElementById('reports-export-details').innerText);
      for (const f of ['CSV', 'JSON', 'PDF']) assert.match(exp, new RegExp(f), `exportação ${f}`);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  test('IRPF: histórico da venda acessível e nenhum imposto calculado', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await createFromHistory(page);
      await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
      await resolveSale(page);
      const irpf = await text(page, 'irpf');
      assert.match(irpf, /Imposto devido\s*Não calculado/);
      assert.match(irpf, /BLOQUEADA/);
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  });

  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [1366, 768]]) {
    test(`Rentabilidade e Patrimônio em ${w}px: sem overflow e Axe sem violações em claro e escuro`, async () => {
      const { ctx, page, errors } = await openApp(w, h);
      try {
        await createFromHistory(page);
        await submitSale(page, { parcial: true, qty: 10, price: 45, date: '2026-08-20' });
        await resolveSale(page);
        for (const route of ['rentabilidade', 'patrimonio']) {
          await navigateToVisibleRoute(page, route);
          const ov = await page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, (document.querySelector('.shell') ? document.querySelector('.shell').scrollWidth - document.querySelector('.shell').clientWidth : 0)));
          assert.equal(ov, 0, `overflow em ${route} ${w}px`);
        }
        await navigateToVisibleRoute(page, 'rentabilidade');
        await page.addScriptTag({ content: axeSource });
        for (const theme of ['light', 'dark']) {
          await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
          await page.waitForTimeout(150);
          const v = await page.evaluate(async () => {
            const r = await window.axe.run(document.querySelector('.rent-realized'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
            return r.violations.map(x => x.id);
          });
          assert.deepEqual(v, [], `Axe Rentabilidade (${theme}): ${JSON.stringify(v)}`);
        }
        assert.deepEqual(errors, []);
      } finally { await ctx.close(); }
    });
  }
});
