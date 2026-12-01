// SM189.78K (Fase 4): sidebar desktop em 1366×768 — ordem de Tab, Enter/Espaço nos grupos, foco visível,
// rolagem para o item focado e contraste de estados ativo/inativo nos dois temas. Dados sintéticos.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

async function withSidebar(theme, fn) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await page.evaluate(t => applyTheme(t), theme);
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

const SIDEBAR_FOCUSABLE = `[...document.querySelectorAll('.tabs-desktop button, .tabs-desktop summary.nav-group-label')].filter(e => e.getClientRects().length && !e.disabled)`;

test('SM189.78K - sidebar 1366: Tab percorre os itens da sidebar na ordem do DOM com foco visível', async () => {
  await withSidebar('light', async page => {
    // Abre por teclado os grupos recolhidos (Enter no rótulo) para que todos os itens entrem na ordem de Tab.
    const closedCount = await page.evaluate(() => [...document.querySelectorAll('.tabs-desktop details')].filter(d => !d.open).length);
    for (let g = 0; g < closedCount; g++) {
      await page.evaluate(() => { const d = [...document.querySelectorAll('.tabs-desktop details')].find(x => !x.open); d.querySelector(':scope > summary').focus(); });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(80);
    }
    const domOrder = await page.evaluate(`${SIDEBAR_FOCUSABLE}.map(e => e.textContent.trim().slice(0, 30))`);
    assert.ok(domOrder.length >= 18, `itens da sidebar após abrir grupos (${domOrder.length})`);
    await page.evaluate(`${SIDEBAR_FOCUSABLE}[0].focus()`);
    const visited = [];
    for (let i = 0; i < domOrder.length + 2; i++) {
      const info = await page.evaluate(() => {
        const a = document.activeElement;
        const cs = getComputedStyle(a);
        return { label: a.textContent.trim().slice(0, 30), inSidebar: !!a.closest('.tabs-desktop'), outline: cs.outlineStyle, outlineWidth: parseFloat(cs.outlineWidth) || 0, shadow: cs.boxShadow };
      });
      if (!info.inSidebar) break;
      visited.push(info.label);
      assert.ok((info.outline !== 'none' && info.outlineWidth > 0) || info.shadow !== 'none', `foco visível em "${info.label}"`);
      await page.keyboard.press('Tab');
    }
    assert.ok(visited.length >= 18, `Tab visitou ${visited.length} itens da sidebar`);
    assert.deepEqual(visited, domOrder.slice(0, visited.length), 'ordem do Tab coincide com a ordem do DOM');
  });
});

test('SM189.78K - sidebar 1366: Enter e Espaço alternam os grupos de navegação', async () => {
  await withSidebar('dark', async page => {
    const groups = await page.evaluate(() => [...document.querySelectorAll('.tabs-desktop details')].length);
    assert.ok(groups >= 2, 'grupos de navegação presentes');
    for (const key of ['Enter', ' ']) {
      const before = await page.evaluate(() => { const d = document.querySelector('.tabs-desktop details'); d.querySelector(':scope > summary').focus(); return d.open; });
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
      const afterOne = await page.evaluate(() => document.querySelector('.tabs-desktop details').open);
      assert.notEqual(afterOne, before, `tecla "${key}" alterna o grupo`);
      await page.keyboard.press(key);
      await page.waitForTimeout(80);
      const afterTwo = await page.evaluate(() => document.querySelector('.tabs-desktop details').open);
      assert.equal(afterTwo, before, `tecla "${key}" volta ao estado original`);
    }
  });
});

test('SM189.78K - sidebar 1366: item focado é rolado para dentro da área visível da sidebar', async () => {
  await withSidebar('light', async page => {
    await page.evaluate(() => { const b = [...document.querySelectorAll('.tabs-desktop button.tab')].pop(); b.focus(); });
    await page.waitForTimeout(150);
    const inside = await page.evaluate(() => {
      const a = document.activeElement.getBoundingClientRect();
      const side = document.querySelector('.tabs-desktop').getBoundingClientRect();
      return { top: a.top >= side.top - 1, bottom: a.bottom <= side.bottom + 1 || a.bottom <= innerHeight };
    });
    assert.ok(inside.top && inside.bottom, 'último item focado visível na sidebar');
  });
});

for (const theme of ['light', 'dark']) {
  test(`SM189.78K - sidebar 1366 ${theme}: contraste de itens ativo, inativo e rótulos de grupo ≥ 4,5:1`, async () => {
    await withSidebar(theme, async page => {
      const rows = await page.evaluate(() => {
        const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const parse = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(parseFloat); return { c: [p[0], p[1], p[2]], a: p.length > 3 ? p[3] : 1 }; };
        const bgOf = el => { let e = el; while (e) { const p = parse(getComputedStyle(e).backgroundColor); if (p && p.a >= 0.9) return p.c; e = e.parentElement; } return parse(getComputedStyle(document.body).backgroundColor).c; };
        const out = [];
        const pick = (sel, label) => { const el = document.querySelector(sel); if (!el) return; const fg = parse(getComputedStyle(el).color).c; const bg = bgOf(el); const L1 = lum(fg), L2 = lum(bg); out.push({ label, ratio: (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05) }); };
        pick('.tabs-desktop button.tab.on', 'item ativo');
        pick('.tabs-desktop button.tab:not(.on):not(.side-utility)', 'item inativo');
        pick('.tabs-desktop summary.nav-group-label', 'rótulo de grupo');
        return out;
      });
      assert.ok(rows.length >= 3, `estados medidos (${rows.length})`);
      for (const r of rows) assert.ok(r.ratio >= 4.5, `${r.label} com contraste ${r.ratio.toFixed(2)}:1 em ${theme}`);
    });
  });
}
