'use strict';
// SM189.72 (unidade A): menu lateral desktop com Relatórios como item principal, grupos identificados
// e nenhuma rota removida. Mede o DOM renderizado em 1366×768 (altura de notebook de 14 polegadas).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

// Rotas que já existiam no menu desktop antes desta unidade (nenhuma pode sumir).
const ROUTES_BEFORE = ['dashboard', 'ativos', 'aportes', 'dividendos', 'analise', 'settings', 'ia', 'metas', 'patrimonio', 'rentabilidade', 'renda-fixa', 'ajudar', 'importacao', 'confiabilidade'];

test.describe('SM189.72 — menu lateral desktop', () => {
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

  async function openDesktop(width = 1366, height = 768) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(() => go('dashboard'));
    await page.waitForSelector('nav.tabs-desktop');
    return page;
  }

  test('Relatórios aparece como item principal, fora de grupo recolhido', async () => {
    const page = await openDesktop();
    try {
      const info = await page.evaluate(() => {
        const btn = document.querySelector('nav.tabs-desktop button[onclick="go(\'relatorios\')"]');
        return { found: !!btn, group: btn?.closest('details')?.dataset.navGroup || null, groupOpen: !!btn?.closest('details')?.open };
      });
      assert.equal(info.found, true, 'item Relatórios existe no menu desktop');
      assert.equal(info.group, 'principal', 'Relatórios fica no grupo Principal');
      assert.equal(info.groupOpen, true, 'o grupo Principal (com Relatórios) começa aberto');
    } finally {
      await page.close();
    }
  });

  test('Relatórios fica visível sem rolagem em 1366×768', async () => {
    const page = await openDesktop(1366, 768);
    try {
      const box = await page.evaluate(() => {
        const btn = document.querySelector('nav.tabs-desktop button[onclick="go(\'relatorios\')"]');
        const r = btn.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, vh: window.innerHeight };
      });
      assert.ok(box.bottom <= box.vh, `Relatórios deve caber na altura visível (bottom=${box.bottom}, vh=${box.vh})`);
    } finally {
      await page.close();
    }
  });

  test('grupos do menu são identificados: Principal, Análise e planejamento, Mais', async () => {
    const page = await openDesktop();
    try {
      const groups = await page.evaluate(() => [...document.querySelectorAll('nav.tabs-desktop [data-nav-group]')].map(g => g.dataset.navGroup));
      for (const name of ['principal', 'planejamento', 'mais']) {
        assert.ok(groups.includes(name), `grupo "${name}" deve existir (encontrados: ${groups.join(', ')})`);
      }
    } finally {
      await page.close();
    }
  });

  test('nenhuma rota existente foi removida do menu desktop', async () => {
    const page = await openDesktop();
    try {
      const reportKeys = await page.evaluate(() => REPORT_TABS.map(t => t[0]));
      const present = await page.evaluate(() => [...document.querySelectorAll('nav.tabs-desktop [onclick]')].map(el => (el.getAttribute('onclick').match(/go\('([^']+)'\)/) || [])[1]).filter(Boolean));
      for (const key of [...ROUTES_BEFORE, ...reportKeys]) {
        assert.ok(present.includes(key), `rota "${key}" deve continuar no menu desktop`);
      }
    } finally {
      await page.close();
    }
  });

  test('item ativo é destacado e marcado como página atual', async () => {
    const page = await openDesktop();
    try {
      await page.evaluate(() => go('relatorios'));
      await page.waitForSelector('nav.tabs-desktop button[onclick="go(\'relatorios\')"].on');
      const aria = await page.evaluate(() => document.querySelector('nav.tabs-desktop button[onclick="go(\'relatorios\')"]').getAttribute('aria-current'));
      assert.equal(aria, 'page');
    } finally {
      await page.close();
    }
  });
});
