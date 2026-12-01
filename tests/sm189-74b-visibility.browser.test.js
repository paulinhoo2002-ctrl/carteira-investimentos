'use strict';
// SM189.74 (visibilidade): contador de pendências nos grupos recolhidos, resumo por carteira,
// falha de gravação, operações duplicadas e acessibilidade. Ambiente de teste local isolado.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

const SETUP = `(() => {
  const mk = (id, date, qty, price) => ({ id, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date, qty, price, totalValue: Math.round(qty * price * 100) / 100, operation: 'compra', source: 'manual' });
  S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
  S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
  S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0, source: 'manual' });
  S.aportes.unshift(mk('7001', '2026-08-14', 15, 634.95 / 15));
  S.aportes.unshift(mk('7000', '2026-08-05', 21, 899.85 / 21));
  render();
})()`;

test.describe('SM189.74 — visibilidade das pendências', () => {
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

  async function openAssets(width = 1366, height = 768) {
    const mobile = width <= 430;
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(`${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(SETUP);
    await page.evaluate(() => go('ativos'));
    return { ctx, page, errors };
  }

  const groupCount = (page, group) => page.evaluate(g => {
    const el = document.querySelector(`details[data-asset-group="${g}"] .recon-group-count`);
    return el ? el.textContent.trim() : null;
  }, group);

  for (const [w, h] of [[360, 780], [390, 844]]) {
    test(`contador de pendências visível com o grupo Ação recolhido em ${w}px`, async () => {
      const { ctx, page, errors } = await openAssets(w, h);
      try {
        const open = await page.evaluate(() => document.querySelector('details[data-asset-group="Ação"]').open);
        assert.equal(open, false, 'grupo começa recolhido');
        const text = await page.evaluate(() => {
          const el = document.querySelector('details[data-asset-group="Ação"] .recon-group-count');
          return el ? { text: el.textContent.trim(), visible: el.getBoundingClientRect().width > 0 } : null;
        });
        assert.ok(text && text.visible, 'contador visível no cabeçalho recolhido');
        assert.match(text.text, /pendente/, 'texto indica pendência');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }

  test('resumo por carteira: totais derivados do motor e sem confirmação em massa', async () => {
    const { ctx, page, errors } = await openAssets();
    try {
      const summary = await page.evaluate(() => {
        const s = document.querySelector('.recon-summary');
        return { totals: s ? s.querySelector('.recon-summary-totals').textContent.trim() : null, bulk: !!document.querySelector('.recon-summary button, #recon-bulk') };
      });
      assert.match(summary.totals, /9 pendentes · 0 confirmadas · 0 com histórico incompleto/);
      assert.equal(summary.bulk, false, 'sem botão de confirmação em massa');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('confirmar o SUZB3 atualiza o contador do grupo e o resumo, sem alterar outras posições', async () => {
    const { ctx, page, errors } = await openAssets();
    try {
      const before = await groupCount(page, 'Ação');
      const otherBefore = await page.evaluate(() => S.assets.filter(a => a.ticker !== 'SUZB3').map(a => [a.ticker, a.qty, a.avg_price]));
      await page.evaluate(() => { document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      const after = await page.evaluate(() => {
        const s = document.querySelector('.recon-summary-totals');
        return s ? s.textContent.trim() : null;
      });
      assert.match(after, /8 pendentes · 1 confirmada/, 'resumo atualizado');
      const afterGroup = await groupCount(page, 'Ação');
      assert.notEqual(afterGroup, before, 'contador do grupo mudou');
      const otherAfter = await page.evaluate(() => S.assets.filter(a => a.ticker !== 'SUZB3').map(a => [a.ticker, a.qty, a.avg_price]));
      assert.deepEqual(otherAfter, otherBefore, 'outras posições não mudaram');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('falha de gravação: a confirmação não aparece como gravada e a posição volta ao estado anterior', async () => {
    const { ctx, page, errors } = await openAssets();
    try {
      await page.evaluate(() => { document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-ack').check();
      // Injeção de falha no ponto de gravação: save() recusa a escrita.
      await page.evaluate(() => { window.save = () => false; });
      await page.locator('#recon-confirm').click();
      const state = await page.evaluate(() => {
        const a = S.assets.find(x => x.ticker === 'SUZB3');
        const toasts = [...document.querySelectorAll('body *')].filter(el => /não gravada|Nenhuma alteração/.test(el.textContent || '') && el.children.length === 0).map(el => el.textContent.trim());
        return { qty: a.qty, avg: a.avg_price, hasBaseline: !!a.reconciliationBaseline, toasts };
      });
      assert.equal(state.qty, 21, 'quantidade volta ao estado anterior');
      assert.equal(state.avg, 42.85, 'custo médio volta ao estado anterior');
      assert.equal(state.hasBaseline, false, 'nenhuma base foi mantida');
      assert.ok(state.toasts.some(t => /não gravada/.test(t)), 'usuário é informado da falha: ' + JSON.stringify(state.toasts));
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('operações duplicadas (mesmo id) não alteram a conciliação nem a quantidade', async () => {
    const { ctx, page, errors } = await openAssets();
    try {
      const before = await page.evaluate(() => { const s = reconAssetState(S.assets.find(a => a.ticker === 'SUZB3')); return { status: s.status, pending: s.pendingIds, dup: s.duplicateCount }; });
      await page.evaluate(() => {
        S.aportes.unshift({ ...S.aportes.find(a => String(a.id) === '7000') });
        render();
      });
      const after = await page.evaluate(() => { const s = reconAssetState(S.assets.find(a => a.ticker === 'SUZB3')); return { status: s.status, pending: s.pendingIds, dup: s.duplicateCount, qty: S.assets.find(a => a.ticker === 'SUZB3').qty }; });
      assert.equal(after.status, before.status);
      assert.deepEqual(after.pending, before.pending, 'pendências iguais');
      assert.equal(after.dup, 1, 'duplicata reconhecida e contada uma vez');
      assert.equal(after.qty, 21, 'quantidade não alterada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('múltiplas carteiras: o resumo mostra cada carteira e marca a ativa', async () => {
    const { ctx, page, errors } = await openAssets();
    try {
      await page.evaluate(() => {
        const active = S.wallets && S.wallets[0] ? S.wallets[0] : null;
        const other = { id: 'carteira-teste-2', name: 'Carteira sintética 2', assets: [{ id: 9200, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 10, avg_price: 40, current_price: 40, dy: 0, source: 'manual' }],
          aportes: [{ id: '8000', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-07-01', qty: 10, price: 40, totalValue: 400, operation: 'compra', source: 'manual' }] };
        S.wallets = [...(active ? [{ ...active, assets: S.assets, aportes: S.aportes }] : []), other];
        render();
      });
      const rows = await page.evaluate(() => [...document.querySelectorAll('.recon-wallet-row')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
      assert.equal(rows.length, 2, 'uma linha por carteira: ' + JSON.stringify(rows));
      assert.ok(rows.some(r => /Carteira sintética 2/.test(r) && /1 pendente/.test(r)), 'carteira 2 com a posição pendente');
      assert.ok(rows.some(r => /\(ativa\)/.test(r)), 'carteira ativa marcada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('acessibilidade: resumo com disclosure por teclado e Axe sem violações novas em claro e escuro, 390 px', async () => {
    const { ctx, page, errors } = await openAssets(390, 844);
    try {
      await page.locator('.recon-summary-head').focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.querySelector('.recon-summary').open), true, 'Enter abre o resumo');
      const h = await page.locator('.recon-summary-head').evaluate(el => el.getBoundingClientRect().height);
      assert.ok(h >= 44, `alvo de toque do resumo ${h}px`);
      await page.addScriptTag({ content: axeSource });
      for (const theme of ['light', 'dark']) {
        await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
        await page.waitForTimeout(150);
        const v = await page.evaluate(async () => {
          const r = await window.axe.run(document.querySelector('.recon-summary'), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map(x => x.id);
        });
        assert.deepEqual(v, [], `Axe no resumo (${theme}): ${JSON.stringify(v)}`);
      }
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
