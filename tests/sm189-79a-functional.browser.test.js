// SM189.79A: contratos funcionais recuperados — Detalhes de ativo, Movimentar em Renda Fixa e acordeão de Ativos.
// Dados 100% sintéticos (applyRichFixture). Cada teste falha se a ação estiver ausente ou não funcionar.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

async function withApp(width, fn) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width <= 430, hasTouch: width <= 430 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await page.evaluate(() => goInternal('ativos', false));
    await page.waitForTimeout(250);
    await fn(page);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.close();
  }
}

// Abre a categoria pelo cabeçalho (acordeão: uma aberta por vez).
async function openCategory(page, name) {
  const group = page.locator(`.ag[data-asset-group="${name}"]`);
  if (!(await group.evaluate(e => e.open))) await group.locator(':scope > summary').click();
  await page.waitForTimeout(120);
}

for (const width of [1366, 390]) {
  test(`SM189.79A - Detalhes do ativo comum abre a página de detalhes e volta (${width}px)`, async () => {
    await withApp(width, async page => {
      await openCategory(page, 'Ação');
      if (width <= 430) await page.locator('.ag[open] .asset-mobile-cards details.asset-premium-card').first().locator(':scope > summary').click();
      await page.locator('.ag[open] .asset-action-trigger:visible').first().click();
      const item = page.getByRole('menuitem', { name: 'Detalhes', exact: true }).filter({ visible: true }).first();
      await item.click();
      await page.locator('#asset-detail-title').waitFor({ timeout: 5000 });
      assert.equal(await page.locator('#asset-detail-title').isVisible(), true, 'página de detalhes aberta');
      await page.getByRole('button', { name: 'Voltar para a tela anterior' }).click();
      await page.waitForTimeout(150);
      assert.equal(await page.locator('#asset-detail-title').count(), 0, 'volta à lista de Ativos');
    });
  });
}

for (const width of [1366, 390]) {
  test(`SM189.79A - Renda Fixa: Movimentar no grupo abre o fluxo do título escolhido e cancelar não altera dados (${width}px)`, async () => {
    await withApp(width, async page => {
      await openCategory(page, 'Renda Fixa');
      const before = await page.evaluate(() => (S.aportes || []).length);
      await page.locator('.ag[data-asset-group="Renda Fixa"] .rf-category-row .asset-action-trigger:visible').first().click();
      const move = page.getByRole('menuitem', { name: 'Movimentar', exact: true }).filter({ visible: true }).first();
      await move.click();
      const dialog = page.getByText('Movimentar título', { exact: false }).first();
      await dialog.waitFor({ timeout: 5000 });
      assert.equal(await dialog.isVisible(), true, 'diálogo de movimentação de Renda Fixa aberto');
      // Cancelar sem gravar.
      await page.getByRole('button', { name: 'Fechar', exact: true }).filter({ visible: true }).first().click();
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => (S.aportes || []).length);
      assert.equal(after, before, 'cancelar não cria movimentação');
    });
  });
}

test('SM189.79A - acordeão de Ativos (390px): abrir outra categoria fecha a primeira', async () => {
  await withApp(390, async page => {
    await openCategory(page, 'Ação');
    await openCategory(page, 'FII');
    const states = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#ativosAccordion details.ag, .assets-premium-shell details.ag')].map(d => [d.dataset.assetGroup, d.open])));
    assert.equal(states['FII'], true, 'FII aberta');
    assert.equal(states['Ação'], false, 'Ação fechada ao abrir FII');
  });
});

// M877 (comportamento, substitui a regex de ordem do markup): carteira vazia mostra o CTA de primeiros passos.
test('SM189.79A - M877 comportamento: carteira vazia expõe Primeiros passos com Cadastrar e Importar', async () => {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await page.evaluate(() => { S.assets = []; S.aportes = []; goInternal('dashboard', false); });
    await page.waitForTimeout(300);
    const region = page.getByRole('region', { name: 'Primeiros passos' });
    assert.equal(await region.count(), 1, 'região Primeiros passos presente');
    assert.equal(await region.getByRole('button', { name: /Cadastrar primeiro ativo/ }).count(), 1, 'botão Cadastrar primeiro ativo');
    assert.equal(await region.getByRole('button', { name: /Importar dados/ }).count(), 1, 'botão Importar dados');
    await region.getByRole('button', { name: /Cadastrar primeiro ativo/ }).click();
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => S.tab), 'ativos', 'Cadastrar leva a Ativos');
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.close();
  }
});

// Detalhes abre o ativo correto (mesmo ticker da linha) e o retorno preserva a categoria aberta.
test('SM189.79A - Detalhes abre o ativo da linha escolhida e Voltar preserva a categoria', async () => {
  await withApp(1366, async page => {
    await openCategory(page, 'Ação');
    const row = page.locator('.ag[open] .ag-table tbody tr').nth(1);
    const ticker = (await row.locator('td').first().innerText()).trim().split(/\s+/)[0];
    await row.locator('.asset-action-trigger').first().click();
    await page.getByRole('menuitem', { name: 'Detalhes', exact: true }).filter({ visible: true }).first().click();
    await page.locator('#asset-detail-title').waitFor({ timeout: 5000 });
    const title = await page.locator('#asset-detail-title').innerText();
    assert.ok(title.includes(ticker), `página aberta é do ativo ${ticker} (título: ${title})`);
    await page.getByRole('button', { name: 'Voltar para a tela anterior' }).click();
    await page.waitForTimeout(150);
    assert.equal(await page.locator('.ag[data-asset-group="Ação"]').evaluate(e => e.open), true, 'categoria Ação continua aberta após voltar');
  });
});

// Seções secundárias de Análise: recolhidas por padrão; a escolha do usuário é mantida após re-renderização.
test('SM189.79A - Análise: seções secundárias recolhidas e preservadas após escolha do usuário', async () => {
  await withApp(1366, async page => {
    await page.evaluate(() => goInternal('analise', false));
    await page.waitForTimeout(250);
    const state = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('details.asset-premium-section')].map(d => [d.dataset.section, d.open])));
    const first = await state();
    assert.equal(first['Maiores altas'], false, 'Maiores altas recolhida por padrão');
    assert.equal(first['Maiores posições'], false, 'Maiores posições recolhida por padrão');
    assert.equal(first['Maiores concentrações'], true, 'concentrações seguem abertas');
    await page.locator('details.asset-premium-section[data-section="Maiores altas"] > summary').click();
    await page.waitForTimeout(100); // o evento toggle é assíncrono ao clique
    await page.evaluate(() => render());
    await page.waitForTimeout(150);
    assert.equal((await state())['Maiores altas'], true, 'escolha do usuário sobrevive à re-renderização');
  });
});
