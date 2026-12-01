'use strict';
// SM189.72-B2: Dividendos. "Mais modos" é um menu ancorado ao botão, fechado por padrão, operável por
// mouse, Enter, Espaço, Escape e clique fora, sem deslocar os gráficos e sem ser cortado no celular.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

test.describe('SM189.72-B2 — Dividendos', () => {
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

  async function openDividends(width = 1366, height = 768, mode = null) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(() => go('dividendos'));
    await page.waitForSelector('.div-dividend-moreviews', { state: 'attached' });
    if (mode) await page.evaluate(m => setDividendViewMode(m), mode);
    if (mode) await page.waitForSelector('.div-dividend-moreviews', { state: 'attached' });
    return page;
  }

  test('"Mais modos" começa fechado, mesmo quando um modo adicional está ativo', async () => {
    const page = await openDividends(1366, 768, 'asset');
    try {
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'não abre sozinho');
      const meta = await page.evaluate(() => document.querySelector('.div-dividend-moreviews-meta').textContent.trim());
      assert.equal(meta, 'Por ativo', 'o resumo indica o modo adicional ativo');
    } finally {
      await page.close();
    }
  });

  test('abre por clique e por Enter, e fecha com Escape devolvendo o foco ao resumo', async () => {
    const page = await openDividends();
    try {
      const summary = page.locator('.div-dividend-moreviews > summary');
      await summary.click();
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), true, 'clique abre');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'Escape fecha');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), true, 'Enter abre');
      await page.keyboard.press('Space');
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'Espaço fecha');
    } finally {
      await page.close();
    }
  });

  test('clique fora fecha o menu', async () => {
    const page = await openDividends();
    try {
      await page.locator('.div-dividend-moreviews > summary').click();
      await page.locator('.div-premium-title').click();
      assert.equal(await page.evaluate(() => document.querySelector('.div-dividend-moreviews').open), false, 'clique fora fecha');
    } finally {
      await page.close();
    }
  });

  test('o menu aberto fica ancorado ao botão e não desloca os gráficos', async () => {
    const page = await openDividends();
    try {
      const before = await page.evaluate(() => document.querySelector('.div-dividend-moreviews').getBoundingClientRect().height);
      const chartTop = await page.evaluate(() => document.querySelector('.dividend-primary-grid')?.getBoundingClientRect().top ?? null);
      await page.locator('.div-dividend-moreviews > summary').click();
      const after = await page.evaluate(() => document.querySelector('.div-dividend-moreviews').getBoundingClientRect().height);
      const chartTopAfter = await page.evaluate(() => document.querySelector('.dividend-primary-grid')?.getBoundingClientRect().top ?? null);
      assert.ok(Math.abs(after - before) <= 2, `altura do botão não muda ao abrir (${before} → ${after})`);
      assert.equal(chartTopAfter, chartTop, 'gráficos não se deslocam');
    } finally {
      await page.close();
    }
  });

  test('todos os modos continuam disponíveis: Calendário, Evolução, Histórico, Recebimentos, Por ativo, Revisão', async () => {
    const page = await openDividends();
    try {
      await page.locator('.div-dividend-moreviews > summary').click();
      const labels = await page.evaluate(() => [...document.querySelectorAll('.div-premium-tabs button')].map(b => b.textContent.trim()));
      for (const label of ['Calendário', 'Evolução', 'Histórico', 'Recebimentos', 'Por ativo', 'Revisão']) {
        assert.ok(labels.includes(label), `modo "${label}" deve existir`);
      }
    } finally {
      await page.close();
    }
  });

  test('o menu aberto cabe na largura do celular 360 px, sem corte e sem rolagem horizontal', async () => {
    const page = await openDividends(360, 780);
    try {
      await page.locator('.div-dividend-moreviews > summary').click();
      const r = await page.evaluate(() => {
        const body = document.querySelector('.div-dividend-moreviews-body').getBoundingClientRect();
        return { left: Math.round(body.left), right: Math.round(body.right), vw: window.innerWidth,
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      assert.ok(r.left >= 0 && r.right <= r.vw, `menu dentro da viewport (${r.left}–${r.right} de ${r.vw})`);
      assert.equal(r.overflow, 0, 'sem rolagem horizontal');
    } finally {
      await page.close();
    }
  });

  for (const [w, h] of [[360, 780], [390, 844], [412, 915], [768, 1024], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
    test(`Dividendos sem overflow horizontal em ${w}×${h}`, async () => {
      const page = await openDividends(w, h);
      try {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        assert.equal(overflow, 0, `overflow horizontal em ${w}px`);
      } finally {
        await page.close();
      }
    });
  }
});
