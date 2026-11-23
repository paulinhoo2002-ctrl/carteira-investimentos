'use strict';
// SM189.72 (unidade A, decisão aprovada): barra lateral de 216 px com rolagem própria, grupos recolhíveis
// (Principal aberto; Análise e planejamento e Mais recolhidos), grupo da página ativa expandido, conteúdo
// centralizado com largura máxima de 1240 px e sem rolagem horizontal da página.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.72 — unidade A: barra lateral e centralização', () => {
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

  async function open(width, height, route = 'dashboard') {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(r => go(r), route);
    // Abaixo de 1180 px o menu desktop fica oculto e a navegação inferior assume; só exigimos que exista.
    await page.waitForSelector('nav.tabs-desktop', { state: 'attached' });
    return page;
  }

  test('barra lateral tem 216 px e rolagem própria, com cabeçalho e preferências fora da área rolável', async () => {
    const page = await open(1366, 768);
    try {
      const info = await page.evaluate(() => {
        const nav = document.querySelector('nav.tabs-desktop');
        const scroll = nav.querySelector('.nav-scroll');
        const r = nav.getBoundingClientRect();
        return {
          width: Math.round(r.width),
          scrollable: !!scroll && getComputedStyle(scroll).overflowY !== 'visible',
          brandInsideScroll: !!scroll?.querySelector('.side-brand'),
          utilitiesInsideScroll: !!scroll?.querySelector('.side-utilities'),
        };
      });
      assert.equal(info.width, 216, 'largura da barra lateral');
      assert.equal(info.scrollable, true, 'grupos ficam em área com rolagem própria');
      assert.equal(info.brandInsideScroll, false, 'marca fica fora da área rolável');
      assert.equal(info.utilitiesInsideScroll, false, 'preferências ficam fora da área rolável');
    } finally {
      await page.close();
    }
  });

  test('Principal aberto; Análise e planejamento e Mais recolhidos por padrão', async () => {
    const page = await open(1366, 768, 'dashboard');
    try {
      const state = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('nav.tabs-desktop details.nav-group')].map(d => [d.dataset.navGroup, d.open])));
      assert.deepEqual(state, { principal: true, planejamento: false, mais: false });
    } finally {
      await page.close();
    }
  });

  test('o grupo da página ativa é expandido automaticamente', async () => {
    const page = await open(1366, 768, 'ajudar');
    try {
      const state = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('nav.tabs-desktop details.nav-group')].map(d => [d.dataset.navGroup, d.open])));
      assert.equal(state.planejamento, true, 'Rebalancear (página ativa) expande Análise e planejamento');
      assert.equal(state.mais, false, 'Mais continua recolhido');
    } finally {
      await page.close();
    }
  });

  test('grupos abrem e fecham por mouse, e o estado sobrevive a re-renderização', async () => {
    const page = await open(1366, 768, 'dashboard');
    try {
      const summary = page.locator('nav.tabs-desktop details[data-nav-group="mais"] > summary');
      await summary.click();
      assert.equal(await page.evaluate(() => document.querySelector('details[data-nav-group="mais"]').open), true, 'clique abre Mais');
      await page.evaluate(() => go('metas'));
      await page.waitForSelector('details[data-nav-group="mais"]');
      assert.equal(await page.evaluate(() => document.querySelector('details[data-nav-group="mais"]').open), true, 'estado aberto persiste após re-renderização');
    } finally {
      await page.close();
    }
  });

  test('grupos abrem e fecham por teclado (Enter no resumo do grupo)', async () => {
    const page = await open(1366, 768, 'dashboard');
    try {
      const summary = page.locator('nav.tabs-desktop details[data-nav-group="planejamento"] > summary');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.querySelector('details[data-nav-group="planejamento"]').open), true, 'Enter abre o grupo');
      const height = await summary.evaluate(el => el.getBoundingClientRect().height);
      assert.ok(height >= 44, `alvo do resumo do grupo com ao menos 44 px (atual ${Math.round(height)})`);
    } finally {
      await page.close();
    }
  });

  test('conteúdo principal centralizado com largura máxima de 1240 px em 1920', async () => {
    const page = await open(1920, 1080, 'dashboard');
    try {
      const box = await page.evaluate(() => {
        const wrap = document.querySelector('.shell-main .wrap') || document.querySelector('.wrap');
        const nav = document.querySelector('nav.tabs-desktop').getBoundingClientRect();
        const r = wrap.getBoundingClientRect();
        const columnRight = window.innerWidth;
        return { width: Math.round(r.width), leftGap: Math.round(r.left - nav.right), rightGap: Math.round(columnRight - r.right) };
      });
      assert.ok(box.width <= 1240, `largura do conteúdo ${box.width} deve ser no máximo 1240`);
      assert.ok(Math.abs(box.leftGap - box.rightGap) <= 2, `centralizado na coluna (esquerda ${box.leftGap}, direita ${box.rightGap})`);
    } finally {
      await page.close();
    }
  });

  for (const [w, h] of [[360, 800], [390, 844], [412, 915], [768, 1024], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
    test(`sem rolagem horizontal da página em ${w}×${h}`, async () => {
      const page = await open(w, h, 'dashboard');
      try {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.equal(overflow, 0, `overflow horizontal em ${w}px`);
      } finally {
        await page.close();
      }
    });
  }
});
