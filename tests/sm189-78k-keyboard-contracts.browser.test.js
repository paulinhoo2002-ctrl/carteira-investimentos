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

test('SM189.78J - movimentação: alternar entre opções do diálogo mantém o foco dentro dele', async () => {
  await withPage(390, async page => {
    await page.evaluate(() => openQuickMovement('compra'));
    await page.waitForTimeout(300);
    const chips = await page.evaluate(() => [...document.querySelectorAll('.quick-movement-modal .dash-chip, .quick-movement-modal [role="tab"]')].length);
    if (chips === 0) return; // diálogo sem alternativas nesta fixture: nada a alternar
    const target = await page.evaluate(() => { const c = [...document.querySelectorAll('.quick-movement-modal .dash-chip, .quick-movement-modal [role="tab"]')].find(c => c.getAttribute('aria-pressed') !== 'true' && c.getAttribute('aria-selected') !== 'true'); if (!c) return false; c.focus(); return true; });
    if (!target) return;
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    const inside = await page.evaluate(() => !!document.activeElement.closest('.quick-movement-modal'));
    assert.ok(inside, 'após Enter na opção o foco continua no diálogo');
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
