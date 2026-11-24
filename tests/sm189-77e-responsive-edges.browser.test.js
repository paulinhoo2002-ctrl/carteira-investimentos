'use strict';
// SM189.77E: cobertura responsiva de borda (320, 360, 390, 412, 430 px).
// Substitui por geometria a verificação "conteúdo final alcançável": a última seção precisa ficar
// dentro da área de rolagem, acima da navegação inferior, sem overflow horizontal e com controles
// acionáveis (>= 44 px). Captura de tela não é evidência suficiente, por isso nada aqui depende de imagem.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const repo = path.join(__dirname, '..');
const WIDTHS = [320, 360, 390, 412, 430];
const ROUTES = ['relatorios', 'dividendos'];

async function measure(page, route) {
  await page.evaluate(name => go(name), route);
  await page.waitForTimeout(300);
  return measureNow(page);
}

async function measureNow(page) {
  return page.evaluate(() => {
    const shell = document.querySelector('.shell') || document.scrollingElement;
    if (shell) shell.scrollTop = shell.scrollHeight;
    const nav = document.querySelector('#investBottomNav');
    const navVisible = Boolean(nav && getComputedStyle(nav).display !== 'none' && nav.getBoundingClientRect().height > 0);
    const navTop = navVisible ? nav.getBoundingClientRect().top : innerHeight;
    const sections = [...document.querySelectorAll('.wrap > *, .reports-premium-shell > *')]
      .filter(node => node.getBoundingClientRect().height > 0);
    const last = sections.at(-1);
    const lastRect = last ? last.getBoundingClientRect() : null;
    const shellRect = shell && shell !== document.scrollingElement ? shell.getBoundingClientRect() : { top: 0, bottom: innerHeight };
    const interactive = [...document.querySelectorAll('#investBottomNav button, #investBottomNav a, .wrap button, .wrap a.btn')]
      .filter(el => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      });
    const smallTargets = interactive
      .filter(el => { const r = el.getBoundingClientRect(); return r.height < 44 || r.width < 44; })
      .map(el => `${el.tagName.toLowerCase()}:${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}:${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
    return {
      overflowX: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - innerWidth,
      navVisible,
      lastBottom: lastRect ? Math.round(lastRect.bottom) : null,
      lastTop: lastRect ? Math.round(lastRect.top) : null,
      shellBottom: Math.round(shellRect.bottom),
      navTop: Math.round(navTop),
      hasLast: Boolean(last),
      smallTargets,
      interactiveCount: interactive.length,
    };
  });
}

for (const width of WIDTHS) {
  test(`SM189.77E responsivo ${width}px: última seção alcançável, sem overflow, sem encobrir e controles acionáveis`, async () => {
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome não encontrado');
    const harness = await startLocalHttpServer(repo);
    const { chromium } = require('playwright-core');
    const browser = await chromium.launch({ executablePath, headless: true });
    const errors = [];
    try {
      const page = await browser.newPage({ viewport: { width, height: 740 } });
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await applyRichFixture(page);
      for (const route of ROUTES) {
        const m = await measure(page, route);
        const where = `${route}@${width}px`;
        assert.equal(m.overflowX <= 0, true, `${where}: overflow horizontal de ${m.overflowX}px`);
        assert.equal(m.hasLast, true, `${where}: nenhuma seção renderizada`);
        // A última seção termina dentro da área visível e acima da navegação inferior (quando visível).
        assert.ok(m.lastBottom <= m.navTop + 1, `${where}: última seção (bottom ${m.lastBottom}) encoberta pela navegação (top ${m.navTop})`);
        assert.ok(m.lastBottom <= m.shellBottom + 1, `${where}: última seção fora da área de rolagem`);
        assert.ok(m.lastTop >= 0 || m.lastBottom > 0, `${where}: última seção fora da viewport`);
        assert.deepEqual(m.smallTargets, [], `${where}: alvos menores que 44px`);
        assert.ok(m.interactiveCount > 0, `${where}: nenhum controle encontrado`);
      }
      assert.deepEqual(errors, [], `erros de página em ${width}px`);
    } finally {
      await browser.close();
      harness.server.close();
    }
  });
}

test('SM189.77E controle negativo: navegação que encobre o conteúdo é detectada pela medição (390px)', async () => {
  const harness = await startLocalHttpServer(repo);
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 740 } });
    await page.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await applyRichFixture(page);
    await page.evaluate(() => go('relatorios'));
    await page.waitForTimeout(300);
    // Mutação em página descartável: a navegação passa a ocupar 60% da tela.
    await page.evaluate(() => {
      const nav = document.querySelector('#investBottomNav');
      for (const [prop, value] of [['display', 'block'], ['position', 'fixed'], ['left', '0'], ['right', '0'], ['bottom', '0'], ['height', '60vh'], ['z-index', '99999']]) nav.style.setProperty(prop, value, 'important');
    });
    const m = await measureNow(page);
    assert.ok(m.lastBottom > m.navTop, `a medição deveria detectar encobrimento (bottom ${m.lastBottom} > navTop ${m.navTop})`);
  } finally {
    await browser.close();
    harness.server.close();
  }
});
