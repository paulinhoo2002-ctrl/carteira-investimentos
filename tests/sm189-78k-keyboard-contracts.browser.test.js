// SM189.78J (Fase 5): contratos funcionais de teclado e foco nos fluxos de movimentação e navegação inferior.
// Dados sintéticos; verifica comportamento real (Tab, Shift+Tab, Escape, retorno de foco), não apenas atributos.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

async function withPage(width, fn) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: width < 768, hasTouch: width < 768 });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await page.evaluate(() => goInternal('dashboard', false));
    await page.waitForTimeout(250);
    await fn(page);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.close();
  }
}

const FOCUSABLE_IN_MODAL = `(() => {
  const m = document.querySelector('.quick-movement-modal');
  if (!m) return [];
  return [...m.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter(e => !e.disabled && e.getClientRects().length);
})()`;

test('SM189.78J - movimentação: Tab e Shift+Tab não escapam do diálogo e Escape devolve o foco ao gatilho', async () => {
  await withPage(1366, async page => {
    await page.evaluate(() => {
      const trigger = [...document.querySelectorAll('button')].find(b => /Novo lançamento/.test(b.textContent));
      if (trigger) trigger.focus();
      openQuickMovement('compra');
    });
    await page.waitForTimeout(300);
    const count = await page.evaluate(`${FOCUSABLE_IN_MODAL}.length`);
    assert.ok(count >= 2, 'diálogo com controles focáveis');
    let escapes = 0;
    for (let i = 0; i < count * 3; i++) {
      await page.keyboard.press('Tab');
      const inside = await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal'));
      if (!inside) escapes += 1;
    }
    for (let i = 0; i < count * 3; i++) {
      await page.keyboard.press('Shift+Tab');
      const inside = await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal'));
      if (!inside) escapes += 1;
    }
    assert.equal(escapes, 0, 'foco permanece no diálogo com Tab e Shift+Tab');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    const open = await page.evaluate(() => !!document.querySelector('.quick-movement-modal'));
    assert.equal(open, false, 'Escape fecha o diálogo');
    const restored = await page.evaluate(() => /Novo lançamento/.test(document.activeElement?.textContent || ''));
    assert.ok(restored, 'foco volta ao gatilho que abriu o diálogo');
  });
});

test('SM189.78J - movimentação: alternativas reais são alternadas por teclado, com ordem de foco, contenção e retorno verificados', async () => {
  await withPage(390, async page => {
    await page.evaluate(() => {
      const t = [...document.querySelectorAll('button')].find(b => /Novo lançamento/.test(b.textContent));
      if (!t) throw new Error('gatilho "Novo lançamento" ausente');
      t.focus();
      openQuickMovement('compra');
    });
    await page.waitForTimeout(300);
    // Sem alternativas o teste falha explicitamente (não há aprovação silenciosa).
    const alternatives = await page.evaluate(() => [...document.querySelectorAll('.quick-movement-modal .dash-chip')].map(b => b.textContent.trim()));
    assert.ok(alternatives.length >= 5, `alternativas do diálogo ausentes (encontradas: ${alternatives.length})`);
    const focusables = await page.evaluate(() => [...document.querySelectorAll('.quick-movement-modal button:not([disabled]),.quick-movement-modal input:not([disabled]),.quick-movement-modal select:not([disabled]),.quick-movement-modal textarea:not([disabled])')].filter(e => e.getClientRects().length).length);
    assert.ok(focusables >= alternatives.length, 'diálogo com controles focáveis');
    // Ordem de foco: primeiro controle recebe o foco ao abrir.
    const first = await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal'));
    assert.ok(first, 'foco entra no diálogo ao abrir');
    // Alterna cada alternativa por teclado e confirma que o foco permanece nela.
    for (const label of alternatives.slice(0, 5)) {
      // Após a alternativa de Renda Fixa o diálogo mostra abas de RF; volta à base para testar as demais.
      if (!(await page.evaluate(() => document.querySelectorAll('.quick-movement-modal .dash-chip').length))) {
        await page.evaluate(() => openQuickMovement('compra'));
        await page.waitForTimeout(250);
      }
      const reached = await page.evaluate(label => {
        const chip = [...document.querySelectorAll('.quick-movement-modal .dash-chip')].find(b => b.textContent.trim() === label);
        if (!chip) return false;
        chip.focus();
        return document.activeElement === chip;
      }, label);
      assert.ok(reached, `alternativa focável: ${label}`);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(250);
      const after = await page.evaluate(() => ({ text: document.activeElement.textContent.trim(), inModal: !!document.activeElement.closest('.quick-movement-modal'), open: !!document.querySelector('.quick-movement-modal') }));
      assert.equal(after.open, true, `diálogo permanece aberto após ${label}`);
      assert.ok(after.inModal, `foco permanece no diálogo após ${label}`);
      // Renda Fixa troca o layout do diálogo (as alternativas dão lugar às abas de RF): o foco segue para a primeira aba de RF, ainda no diálogo.
      const expectedText = label === '💼 Renda Fixa' ? 'Aplicar' : label;
      assert.equal(after.text, expectedText, `foco na alternativa escolhida ou no primeiro controle do novo conteúdo (${label}); foco atual: ${after.text}`);
    }
    // Tab e Shift+Tab não escapam do diálogo após as trocas.
    let escapes = 0;
    for (let i = 0; i < 30; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal')))) escapes++; }
    for (let i = 0; i < 30; i++) { await page.keyboard.press('Shift+Tab'); if (!(await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal')))) escapes++; }
    assert.equal(escapes, 0, 'Tab e Shift+Tab contidos no diálogo');
    // Escape fecha e devolve o foco ao gatilho original.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => !!document.querySelector('.quick-movement-modal')), false, 'Escape fecha o diálogo');
    assert.match(await page.evaluate(() => document.activeElement.textContent.trim()), /Novo lançamento/, 'foco volta ao gatilho original');
  });
});

test('SM189.78J - navegação inferior: itens acessíveis por teclado com Enter e foco visível', async () => {
  await withPage(390, async page => {
    const items = await page.evaluate(() => [...document.querySelectorAll('#investBottomNav > button')].length);
    assert.equal(items, 5, 'cinco destinos na navegação inferior');
    await page.evaluate(() => document.querySelector('#investBottomNav > button:nth-child(2)').focus());
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => document.activeElement.closest('#investBottomNav') ? document.activeElement.textContent.trim() : '');
    assert.match(focused, /Ativos/);
    const outline = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return { style: cs.outlineStyle, width: cs.outlineWidth, shadow: cs.boxShadow }; });
    assert.ok((outline.style !== 'none' && parseFloat(outline.width) > 0) || outline.shadow !== 'none', 'foco visível no item da navegação inferior');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const active = await page.evaluate(() => document.querySelector('#investBottomNav [aria-current="page"]')?.textContent.trim() || '');
    assert.match(active, /Ativos/);
  });
});
