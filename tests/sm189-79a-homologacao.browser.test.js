// SM189.79A (Fase 8): homologação funcional inicial com fixture sintética.
// Navegação pelas 18 rotas sem erros, ocultação de valores, tema, pesquisa, ordenação e diálogo com cancelamento.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');
const ROUTES = ['dashboard', 'ativos', 'aportes', 'dividendos', 'relatorios', 'patrimonio', 'rentabilidade', 'ajudar', 'renda-fixa', 'metas', 'analise', 'ia', 'irpf', 'settings', 'confiabilidade', 'corporate-eventos', 'auditoria', 'importacao'];

async function withHomolog(width, fn) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width <= 430, hasTouch: width <= 430 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await fn(page, errors);
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.close();
  }
}

const ROW_SELECTOR = '.ag-table tbody tr, .asset-mobile-cards details';

test('SM189.79A homologação - 18 rotas renderizam sem erro de página e com um único h1 (1366px)', async () => {
  await withHomolog(1366, async (page, errors) => {
    const problems = [];
    for (const route of ROUTES) {
      const before = errors.length;
      await page.evaluate(r => goInternal(r, false), route);
      await page.waitForTimeout(200);
      const h1 = await page.evaluate(() => document.querySelectorAll('h1').length);
      if (h1 !== 1) problems.push(`${route}: h1=${h1}`);
      if (errors.length > before) problems.push(`${route}: ${errors.slice(before).join(' | ')}`);
    }
    assert.deepEqual(problems, [], 'rotas sem erro e com um único h1');
  });
});

test('SM189.79A homologação - ocultar valores mascara os totais e restaura ao desligar', async () => {
  await withHomolog(1366, async page => {
    await page.evaluate(() => goInternal('dashboard', false));
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => document.querySelector('.premium-metric-value')?.textContent.trim() || '');
    await page.evaluate(() => { S.hideValues = true; render(); });
    await page.waitForTimeout(200);
    const masked = await page.evaluate(() => (document.body.textContent.match(/••••/g) || []).length);
    assert.ok(masked > 0, 'valores mascarados com ocultação ativa');
    await page.evaluate(() => { S.hideValues = false; render(); });
    await page.waitForTimeout(200);
    const restored = await page.evaluate(() => document.querySelector('.premium-metric-value')?.textContent.trim() || '');
    assert.equal(restored, before, 'valores voltam ao conteúdo original');
  });
});

test('SM189.79A homologação - alternar tema altera o atributo e preserva a rota', async () => {
  await withHomolog(1366, async page => {
    await page.evaluate(() => goInternal('ativos', false));
    await page.waitForTimeout(200);
    const t1 = await page.evaluate(() => { toggleTheme(); return document.documentElement.dataset.theme; });
    await page.waitForTimeout(150);
    const t2 = await page.evaluate(() => { toggleTheme(); return document.documentElement.dataset.theme; });
    assert.notEqual(t1, t2, 'tema alterna');
    assert.equal(await page.evaluate(() => S.tab), 'ativos', 'rota preservada');
  });
});

test('SM189.79A homologação - pesquisa em Ativos filtra a lista e limpar restaura', async () => {
  await withHomolog(1366, async page => {
    await page.evaluate(() => goInternal('ativos', false));
    await page.waitForTimeout(200);
    const all = await page.evaluate(sel => document.querySelectorAll(sel).length, ROW_SELECTOR);
    const search = page.getByRole('searchbox', { name: 'Buscar ativo por ticker ou nome' });
    await search.fill('QAAA3');
    await page.waitForTimeout(250);
    const filtered = await page.evaluate(sel => document.querySelectorAll(sel).length, ROW_SELECTOR);
    assert.ok(filtered > 0 && filtered < all, `pesquisa reduz a lista (${all} → ${filtered})`);
    await search.fill('');
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(sel => document.querySelectorAll(sel).length, ROW_SELECTOR), all, 'limpar restaura');
  });
});

test('SM189.79A homologação - diálogo de movimentação: Escape fecha sem criar movimentação', async () => {
  await withHomolog(1366, async page => {
    await page.evaluate(() => goInternal('aportes', false));
    await page.waitForTimeout(200);
    const before = await page.evaluate(() => (S.aportes || []).length);
    await page.evaluate(() => openQuickMovement('compra'));
    await page.waitForTimeout(250);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => !!document.querySelector('.quick-movement-modal')), false, 'diálogo fechado');
    assert.equal(await page.evaluate(() => (S.aportes || []).length), before, 'nenhuma movimentação criada');
  });
});

test('SM189.79A homologação - Ativos: ordenação por cabeçalho altera aria-sort', async () => {
  await withHomolog(1366, async page => {
    await page.evaluate(() => goInternal('ativos', false));
    await page.waitForTimeout(200);
    const group = page.locator('#ativosAccordion details.ag').first();
    if (!(await group.evaluate(e => e.open))) await group.locator(':scope > summary').click();
    await page.waitForTimeout(150);
    const readSort = () => page.evaluate(() => [...document.querySelectorAll('#ativosAccordion thead th')].map(th => th.getAttribute('aria-sort') || ''));
    const before = await readSort();
    const sortButton = page.locator('#ativosAccordion thead .asset-sort-btn').first();
    assert.ok(await sortButton.count(), 'cabeçalho ordenável presente na categoria aberta');
    await sortButton.click();
    await page.waitForTimeout(150);
    assert.notDeepEqual(await readSort(), before, 'aria-sort muda ao ordenar');
  });
});
