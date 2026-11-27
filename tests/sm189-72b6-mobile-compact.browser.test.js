'use strict';
// SM189.72-B6: compactação mobile de Relatórios e Dividendos (360–430 px) e preservação do desktop.
// Valida comportamento real: histórico expansível, gráfico de 12 pontos, alvos de toque, overflow, Axe.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');
const { startLocalHttpServer } = require('./local-http-server');

const MOBILE = [[360, 780], [390, 844], [412, 915], [430, 932]];

test.describe('SM189.72-B6 — compactação mobile', () => {
  let server;
  let browser;
  let axeSource;
  test.before(async () => {
    const { chromium } = await import('playwright-core');
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge não encontrado (defina CHROME_PATH)');
    server = await startLocalHttpServer(path.join(__dirname, '..'));
    browser = await chromium.launch({ executablePath, headless: true });
    axeSource = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  });
  test.after(async () => {
    if (browser) await browser.close();
    if (server) server.server.close();
  });

  async function open(route, width, height, { fixture = true, mobile = width <= 430 } = {}) {
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile });
    const page = await ctx.newPage();
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));
    const url = `${server.url}${server.url.includes('?') ? '&' : '?'}testMode=1`;
    await page.goto(url, { waitUntil: 'networkidle' });
    if (fixture) await applyRichFixture(page, new Date(FROZEN_NOW));
    await page.evaluate(r => go(r), route);
    return { ctx, page, errors };
  }

  test('histórico mensal: cabeçalho visível, abre, mostra meses, fecha e opera por teclado', async () => {
    const { ctx, page, errors } = await open('dividendos', 390, 844);
    try {
      await page.evaluate(() => setDividendViewMode('overview'));
      const summary = page.locator('.dividend-history-block > details > summary, .dividend-history-block summary').first();
      await summary.waitFor({ state: 'visible' });
      assert.match(await summary.innerText(), /Histórico mensal/, 'cabeçalho do histórico visível');
      const list = page.locator('.div-year-list');
      assert.equal(await list.isVisible(), false, 'começa fechado');
      await summary.click();
      assert.equal(await list.isVisible(), true, 'abre ao clicar');
      const months = await page.locator('.div-year-month').count();
      assert.ok(months >= 12, `linhas de meses esperadas (encontradas ${months})`);
      await summary.click();
      assert.equal(await list.isVisible(), false, 'fecha ao clicar de novo');
      await summary.focus();
      await page.keyboard.press('Enter');
      assert.equal(await list.isVisible(), true, 'Enter abre');
      await page.keyboard.press('Space');
      assert.equal(await list.isVisible(), false, 'Espaço fecha');
      assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });

  test('histórico mensal sem dados: abre sem texto quebrado e sem valores inventados', async () => {
    const { ctx, page, errors } = await open('dividendos', 390, 844, { fixture: false });
    try {
      await page.evaluate(() => setDividendViewMode('overview'));
      const summary = page.locator('.dividend-history-block summary').first();
      await summary.click();
      const text = await page.locator('.dividend-history-block').innerText();
      assert.doesNotMatch(text, /NaN|undefined|Infinity/, 'sem valores quebrados');
      assert.doesNotMatch(text, /R\$\s*0,00\s*\n\s*MÉDIA/, 'sem média inventada');
      assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
    } finally {
      await ctx.close();
    }
  });

  for (const [w, h] of MOBILE) {
    test(`gráfico de Evolução representa 12 pontos e os meses de Jan a Dez em ${w}px`, async () => {
      const { ctx, page, errors } = await open('dividendos', w, h);
      try {
        await page.evaluate(() => setDividendViewMode('timeline'));
        await page.waitForSelector('.dividend-evolution-chart', { timeout: 5000 });
        const proof = await page.evaluate(() => {
          const svg = document.querySelector('.dividend-evolution-chart');
          const rect = svg.getBoundingClientRect();
          const points = [...svg.querySelectorAll('.chart-data-point')].map(p => p.getBoundingClientRect());
          const texts = [...svg.querySelectorAll('text')].map(t => t.textContent.trim());
          return {
            points: points.length,
            jan: texts.includes('Jan'),
            dez: texts.includes('Dez'),
            inside: points.every(p => p.left >= rect.left - 1 && p.right <= rect.right + 1) && rect.left >= 0 && rect.right <= window.innerWidth,
          };
        });
        // Os rótulos do eixo podem aparecer a cada dois meses; a quantidade de rótulos não é a de pontos.
        assert.ok(proof.points >= 12, `pontos mensais (${proof.points})`);
        assert.equal(proof.jan, true, 'rótulo Jan');
        assert.equal(proof.dez, true, 'rótulo Dez');
        assert.equal(proof.inside, true, 'pontos dentro do gráfico e da viewport');
        assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
      } finally {
        await ctx.close();
      }
    });
  }

  for (const route of ['relatorios', 'dividendos']) {
    for (const [w, h] of MOBILE) {
      test(`${route} sem overflow horizontal e com alvos de toque de 44 px em ${w}px`, async () => {
        const { ctx, page, errors } = await open(route, w, h);
        try {
          const overflow = await page.evaluate(() => {
            const shell = document.querySelector('.shell');
            return Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, shell ? shell.scrollWidth - shell.clientWidth : 0);
          });
          assert.equal(overflow, 0, `overflow horizontal em ${w}px`);
          const small = await page.evaluate(() => {
            const sel = route => route;
            const targets = [...document.querySelectorAll('.reports-export-cta, .reports-filter button, .reports-details > summary, .div-premium-tab, .div-dividend-moreviews-summary, .div-premium-canon-actions .btn')];
            return targets.filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); })
              .map(el => `${el.tagName}.${(el.className || '').toString().split(' ')[0]} ${el.textContent.trim().slice(0, 24)} ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`);
          });
          assert.deepEqual(small, [], `alvos menores que 44 px: ${small.join(' | ')}`);
          assert.deepEqual(errors, [], `erros de console: ${errors.join(' | ')}`);
        } finally {
          await ctx.close();
        }
      });
    }
  }

  test('Exportar abre o painel com CSV, JSON e PDF preservados em 390 px', async () => {
    const { ctx, page } = await open('relatorios', 390, 844);
    try {
      await page.locator('#reports-export-details > summary').click();
      assert.equal(await page.evaluate(() => document.getElementById('reports-export-details').open), true, 'painel abre');
      const text = await page.evaluate(() => document.getElementById('reports-export-details').innerText);
      for (const fmt of ['CSV', 'JSON', 'PDF']) assert.match(text, new RegExp(fmt), `formato ${fmt} preservado`);
    } finally {
      await ctx.close();
    }
  });

  test('Axe WCAG 2.2 AA sem violações em Relatórios e Dividendos, claro e escuro, em 390 px', async () => {
    for (const route of ['relatorios', 'dividendos']) {
      for (const theme of ['light', 'dark']) {
        const { ctx, page } = await open(route, 390, 844);
        try {
          await page.addScriptTag({ content: axeSource });
          await page.evaluate(t => { document.documentElement.dataset.theme = t; }, theme);
          await page.waitForTimeout(200);
          const v = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
            return r.violations.map(x => ({ id: x.id, impact: x.impact, n: x.nodes.length }));
          });
          assert.deepEqual(v, [], `Axe ${route}/${theme}: ${JSON.stringify(v)}`);
        } finally {
          await ctx.close();
        }
      }
    }
  });

  test('desktop 1366 px não herda a compactação mobile e não tem overflow', async () => {
    const { ctx, page } = await open('dividendos', 1366, 768, { mobile: false });
    try {
      const info = await page.evaluate(() => {
        const tabs = document.querySelector('.div-premium-tabs');
        return { display: getComputedStyle(tabs).display, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      assert.notEqual(info.display, 'grid', 'abas no desktop não usam a grade mobile');
      assert.equal(info.overflow, 0, 'sem overflow horizontal no desktop');
    } finally {
      await ctx.close();
    }
  });
});
