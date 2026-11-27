'use strict';
// SM189.74B: fluxo real de conciliação com SUZB3 como aceitação. Ambiente de teste local isolado.
// Cenário A sem prova; B confirmação explícita; C reexecução; D recarregamento; E nova operação posterior.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.74B — conciliação SUZB3 (aceitação local)', () => {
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

  async function openApp(fixture = true) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const url = `${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`;
    await page.goto(url, { waitUntil: 'networkidle' });
    if (fixture) await applyRichFixture(page, new Date(FROZEN_NOW));
    return { ctx, page, errors, url };
  }

  // Posição de 21 ações e duas compras, como na captura do owner. Persistido no armazenamento de teste.
  const SETUP = `(() => {
    const mk = (id, date, qty, price) => ({ id, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date, qty, price, totalValue: Math.round(qty * price * 100) / 100, operation: 'compra', source: 'manual' });
    S.assets = (S.assets || []).filter(a => a.ticker !== 'SUZB3');
    S.aportes = (S.aportes || []).filter(a => a.ticker !== 'SUZB3');
    S.assets.push({ id: 9100, ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 42.85, dy: 0, source: 'manual' });
    S.aportes.unshift(mk('7001', '2026-08-14', 15, 634.95 / 15));
    S.aportes.unshift(mk('7000', '2026-08-05', 21, 899.85 / 21));
    save();
    render();
  })()`;

  const snapshot = page => page.evaluate(() => {
    const a = S.assets.find(x => x.ticker === 'SUZB3');
    const eng = PositionReconciliation.evaluatePortfolio({ aportes: S.aportes, assets: S.assets, coverageByTicker: {} }).find(x => x.ticker === 'SUZB3');
    const st = reconAssetState(a);
    return {
      qty: a ? a.qty : null,
      avg: a ? a.avg_price : null,
      invested: a ? Math.round(a.qty * a.avg_price * 100) / 100 : null,
      derived: S.aportes.filter(x => x.ticker === 'SUZB3').reduce((s, x) => s + Number(x.qty), 0),
      status: st.status,
      reason: st.reason,
      pending: st.pendingIds,
      baseline: a && a.reconciliationBaseline ? a.reconciliationBaseline : null,
      evalStatus: eng.status,
    };
  });

  test('cenário A: sem prova, posição preservada, nenhuma compra aplicada e pendência visível no Ativos', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      const s = await snapshot(page);
      assert.equal(s.derived, 36, 'Lançamentos somam 36');
      assert.equal(s.qty, 21, 'posição preservada');
      assert.equal(s.status, 'PENDING_RECONCILIATION');
      assert.equal(s.reason, 'NO_BASELINE');
      assert.equal(s.baseline, null);
      const chip = page.locator('.recon-chip[data-ticker="SUZB3"]:visible');
      assert.equal(await chip.isVisible(), true, 'pendência visível na lista de ativos');
      assert.match(await chip.innerText(), /Pendente de conciliação/);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cenário B: confirmação explícita aplica a compra de 14/08, grava a base e mostra 36 ações, R$ 1.534,80 e preço médio 42,63', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      const dialog = page.locator('#recon-dialog');
      assert.equal(await dialog.evaluate(d => d.open), true, 'diálogo abre');
      const confirm = page.locator('#recon-confirm');
      assert.equal(await confirm.isDisabled(), true, 'confirmação começa desabilitada');
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      assert.equal(await confirm.isDisabled(), true, 'sem o reconhecimento explícito continua desabilitada');
      await page.locator('#recon-ack').check();
      assert.equal(await confirm.isDisabled(), false, 'habilita após seleção válida e reconhecimento');
      await confirm.click();
      const s = await snapshot(page);
      assert.equal(s.qty, 36);
      assert.equal(s.derived, 36);
      assert.equal(Math.round(s.invested * 100) / 100, 1534.80, 'investido bate com os lançamentos');
      assert.equal(Math.round(s.avg * 100) / 100, 42.63, 'preço médio 42,63');
      assert.equal(s.status, 'CONSISTENT');
      assert.deepEqual(s.baseline.incorporatedMovementIds, ['7000', '7001']);
      assert.equal(await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').count(), 0, 'pendência some após conciliar');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cenário C: reexecutar a sincronização não duplica; quantidade e custo continuam 36 e 1.534,80', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      await page.evaluate(() => { syncAssetsFromAportes(false, true); syncAssetsFromAportes(false, true); render(); });
      const s = await snapshot(page);
      assert.equal(s.qty, 36, 'sem duplicar');
      assert.equal(Math.round(s.invested * 100) / 100, 1534.80);
      assert.equal(s.status, 'CONSISTENT');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cenário D: após recarregar, base e identificadores incorporados continuam consistentes', async () => {
    const { ctx, page, errors, url } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      // O modo de teste local não grava em armazenamento do navegador (save retorna antes do localStorage).
      // Recarregamento é simulado pelo serializador do próprio app: grava, sobe uma página nova e restaura o estado.
      const stored = await page.evaluate(() => PersistenceCore.serializeStoredState(S, normalizeGoals));
      const reloaded = await ctx.newPage();
      await reloaded.goto(url, { waitUntil: 'networkidle' });
      await applyRichFixture(reloaded, new Date(FROZEN_NOW));
      await reloaded.evaluate(raw => {
        const d = PersistenceCore.parseStoredState(raw);
        S.assets = d.assets; S.aportes = d.aportes;
        if (Array.isArray(d.wallets) && d.wallets.length) S.wallets = d.wallets;
        render();
      }, stored);
      await reloaded.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      const s = await snapshot(reloaded);
      assert.equal(s.qty, 36, 'quantidade persistida');
      assert.equal(s.status, 'CONSISTENT');
      assert.deepEqual(s.baseline.incorporatedMovementIds, ['7000', '7001']);
      assert.equal(s.derived, 36);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('cenário E: nova compra posterior a uma base completa atualiza Ativos no mesmo salvamento, sem duplicar', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      await page.evaluate(() => {
        const movement={ id: '7002', ticker: 'SUZB3', type: 'Ação', sector: 'Papel e celulose', date: '2026-08-25', qty: 5, price: 40, totalValue: 200, operation: 'compra', source: 'manual' };
        S.aportes.unshift(movement);
        syncAssetsFromAportes(false,true,{}, {type:'ADD',id:'7002',previous:null,next:movement});
      });
      await page.evaluate(() => document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }));
      const after = await snapshot(page);
      assert.equal(after.qty, 41);
      assert.equal(Math.round(after.invested * 100) / 100, 1734.80, 'custo acumulado com a nova compra');
      assert.equal(after.status, 'CONSISTENT');
      assert.deepEqual(after.pending, []);
      assert.deepEqual(after.baseline.incorporatedMovementIds, ['7000','7001','7002']);
      await page.evaluate(() => { syncAssetsFromAportes(false,true); syncAssetsFromAportes(false,true); });
      const repeated = await snapshot(page);
      assert.equal(repeated.qty, 41, 'repetir sincronização não duplica');
      assert.equal(repeated.baseline.totalCost, 1734.80);
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('confirmação não é aceita quando a seleção "já na posição" não bate com a quantidade e o custo atuais', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7001"]').check();
      await page.locator('#recon-ack').check();
      assert.equal(await page.locator('#recon-confirm').isDisabled(), true, 'seleção incompatível não confirma');
      const preview = await page.locator('#recon-preview').innerText();
      assert.match(preview, /Seleção inválida/);
      assert.equal((await snapshot(page)).qty, 21, 'nada foi gravado');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('Ativos e Dashboard usam a mesma base depois da conciliação (investido igual nas duas telas)', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      const cross = await page.evaluate(() => {
        const a = S.assets.find(x => x.ticker === 'SUZB3');
        const total = cx().tI;
        return { perAsset: Math.round(a.qty * a.avg_price * 100) / 100, portfolio: Math.round(total * 100) / 100 };
      });
      const rest = await page.evaluate(() => S.assets.filter(x => x.ticker !== 'SUZB3').reduce((s, a) => s + a.qty * a.avg_price, 0));
      assert.equal(cross.perAsset, 1534.80);
      assert.equal(Math.round(cross.portfolio * 100) / 100, Math.round((rest + 1534.80) * 100) / 100, 'total da carteira usa a mesma base de custo');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
  test('Lançamentos indica por operação se está incorporada, pendente ou não verificável, e acompanha a confirmação', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('aportes'); }); await page.locator('button', { hasText: 'Extrato' }).first().click(); await page.evaluate(() => document.querySelectorAll('details.ag').forEach(d => { d.open = true; }));
      const rowOf = id => page.locator('tr', { has: page.locator('td', { hasText: /.+/ }) }).filter({ hasText: 'SUZB3' });
      const badges = () => page.evaluate(() => [...document.querySelectorAll('.aporte-history-card')].filter(c => c.textContent.includes('SUZB3')).map(c => (c.querySelector('.recon-mov') || { textContent: '' }).textContent.trim()));
      const before = await badges();
      assert.ok(before.filter(t => t === 'Pendente de conciliação').length >= 2, 'duas compras pendentes antes da confirmação: ' + JSON.stringify(before));
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-complete-history').check();
      await page.locator('#recon-ack').check();
      await page.locator('#recon-confirm').click();
      await page.evaluate(() => { go('aportes'); }); await page.locator('button', { hasText: 'Extrato' }).first().click(); await page.evaluate(() => document.querySelectorAll('details.ag').forEach(d => { d.open = true; }));
      const after = await badges();
      assert.ok(after.includes('Incorporada à posição'), 'operação incorporada aparece como tal: ' + JSON.stringify(after));
      assert.equal(after.filter(t => t === 'Pendente de conciliação').length, 0, 'nenhuma pendência após conciliar: ' + JSON.stringify(after));
      void rowOf;
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
test('alteração concorrente: se a posição muda depois da revisão, a confirmação é recusada e nada é gravado', async () => {
    const { ctx, page, errors } = await openApp();
    try {
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.locator('.recon-chip[data-ticker="SUZB3"]:visible').click();
      await page.locator('[data-recon-inc="7000"]').check();
      await page.locator('[data-recon-app="7001"]').check();
      await page.locator('#recon-ack').check();
      await page.evaluate(() => { const a = S.assets.find(x => x.ticker === 'SUZB3'); a.qty = 20; render(); });
      await page.locator('#recon-confirm').click({ force: true }).catch(() => {});
      const s = await snapshot(page);
      assert.equal(s.qty, 20, 'a alteração concorrente permanece, sem gravação da conciliação');
      assert.equal(s.baseline, null, 'nenhuma base foi gravada');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  test('390 px: diálogo de conciliação cabe na tela, sem rolagem horizontal da página', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    try {
      await page.goto(server.url.includes("?") ? server.url + "&testMode=1" : server.url + "/index.html?testMode=1", { waitUntil: "networkidle" });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await page.evaluate(SETUP);
      await page.evaluate(() => { go('ativos'); document.querySelectorAll('details[data-asset-group]').forEach(d => { d.open = true; }); });
      await page.evaluate(() => openReconciliationDialog('SUZB3'));
      const r = await page.evaluate(() => {
        const d = document.getElementById('recon-dialog');
        const rect = d.getBoundingClientRect();
        return { left: rect.left, right: rect.right, vw: window.innerWidth, dialogOverflow: d.scrollWidth - d.clientWidth, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      assert.ok(r.left >= 0 && r.right <= r.vw + 0.5, 'diálogo dentro da viewport: ' + JSON.stringify(r));
      assert.equal(r.dialogOverflow, 0, 'sem rolagem horizontal dentro do diálogo');
      assert.equal(r.pageOverflow, 0, 'sem rolagem horizontal da página');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
