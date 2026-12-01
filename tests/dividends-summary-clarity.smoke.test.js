const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { FROZEN_NOW } = require('./helpers/fase1-snapshot');

function resolveBrowser() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean).find(c => { try { fs.accessSync(c); return true; } catch { return false; } });
}

// O modo de teste exige o marcador de runtime QA injetado pelo servidor oficial (tests/local-http-server.js).
async function startServer(rootDir) {
  const { startLocalHttpServer } = require('./local-http-server');
  const harness = await startLocalHttpServer(rootDir);
  return { server: harness.server, url: harness.url };
}

const viewports = [
  { w: 390, h: 844, label: '390x844' },
  { w: 768, h: 1024, label: '768x1024' },
  { w: 1366, h: 768, label: '1366x768' },
  { w: 1920, h: 1080, label: '1920x1080' },
];

viewports.forEach(vp => {
  test(`dividends summary clarity - ${vp.label}`, async () => {
    const exe = resolveBrowser();
    if (!exe) return;

    const h = await startServer(path.join(__dirname, '..'));
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: exe, headless: true });
    try {
      const ctx = await browser.newContext({
        viewport: { width: vp.w, height: vp.h },
        hasTouch: vp.w <= 430,
        isMobile: vp.w <= 430,
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', err => errors.push(err.message));

      await page.goto(h.url, { waitUntil: 'networkidle' });

      await page.evaluate(() => go('dividendos'));
      await page.waitForFunction(() => document.querySelector('.div-premium') !== null, { timeout: 5000 });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false, `Overflow horizontal em ${vp.label}`);
      assert.equal(errors.length, 0, `Erros no console em ${vp.label}: ${errors.join(' | ')}`);

      const kpisOk = await page.evaluate(() => {
        const k = document.querySelector('.div-exec-kpis');
        return k && k.textContent.includes('Recebido') && k.textContent.includes('Média mensal');
      });
      assert.equal(kpisOk, true, `KPIs ausentes em ${vp.label}`);

      const overviewContract = await page.evaluate(() => ({
        distributionAbsent: !document.querySelector('.div-dist-panel'),
        reviewAbsent: !document.querySelector('.div-review-queue'),
        filtersAbsent: !document.querySelector('.div-overview-filters'),
      }));
      assert.deepEqual(overviewContract, {
        distributionAbsent: true,
        reviewAbsent: true,
        filtersAbsent: true,
      }, `A Visão geral deve conter apenas a leitura financeira principal em ${vp.label}`);

      const gridOk = await page.evaluate(() => !!document.querySelector('.div-exec-overview'));
      assert.equal(gridOk, true, `Grid exec-overview ausente em ${vp.label}`);

      await ctx.close();
    } finally {
      await browser.close();
      h.server.close();
    }
  });
});

for (const vp of [{ w: 390, h: 844 }, { w: 430, h: 932 }]) {
  test(`dividends mobile chart fits all official months - ${vp.w}px`, async () => {
    const exe = resolveBrowser();
    if (!exe) return;
    const h = await startServer(path.join(__dirname, '..'));
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: exe, headless: true });
    try {
      const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', err => errors.push(err.message));
      // O gráfico mensal vive no modo "Evolução" (timeline); a visão geral não o renderiza.
      // A fixture rica fornece meses com dados (sem ela há poucos pontos).
      await page.goto(`${h.url}${h.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle' });
      await applyRichFixture(page, new Date(FROZEN_NOW));
      await page.evaluate(() => go('dividendos'));
      await page.evaluate(() => setDividendViewMode('timeline'));
      await page.waitForFunction(() => document.querySelector('.dividend-evolution-chart') !== null, { timeout: 5000 });
      const proof = await page.evaluate(() => {
        const svg = document.querySelector('.dividend-evolution-chart');
        const rect = svg.getBoundingClientRect();
        const points = [...svg.querySelectorAll('.chart-data-point')].map(point => point.getBoundingClientRect());
        const texts = [...svg.querySelectorAll('text')].map(text => text.textContent.trim());
        return {
          points: points.length,
          // lineChart rotula o eixo a cada 2 meses em gráfico normal (labelStep); Jan e Dez precisam aparecer.
          firstMonthLabel: texts.includes('Jan'),
          lastMonthLabel: texts.includes('Dez'),
          firstVisible: points[0].left >= rect.left && points[0].right <= rect.right,
          lastVisible: points.at(-1).left >= rect.left && points.at(-1).right <= rect.right,
          withinViewport: rect.left >= 0 && rect.right <= window.innerWidth,
        };
      });
      assert.equal(proof.points >= 12, true);
      assert.equal(proof.firstMonthLabel, true, 'eixo sem rótulo de Jan');
      assert.equal(proof.lastMonthLabel, true, 'eixo sem rótulo de Dez');
      assert.equal(proof.firstVisible, true);
      assert.equal(proof.lastVisible, true);
      assert.equal(proof.withinViewport, true);
      assert.equal(errors.length, 0, `Erros no console em ${vp.w}px: ${errors.join(' | ')}`);
      await ctx.close();
    } finally {
      await browser.close();
      h.server.close();
    }
  });
}

viewports.forEach(vp => {
test(`dividends overview monthly progressive disclosure - ${vp.label}`, async () => {
    const exe = resolveBrowser();
    if (!exe) return;

    const h = await startServer(path.join(__dirname, '..'));
    const { chromium } = await import('playwright-core');
    const browser = await chromium.launch({ executablePath: exe, headless: true });
    try {
      const ctx = await browser.newContext({
        viewport: { width: vp.w, height: vp.h },
        hasTouch: vp.w <= 430,
        isMobile: vp.w <= 430,
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      page.on('pageerror', err => errors.push(err.message));

      await page.goto(h.url, { waitUntil: 'networkidle' });
      await page.evaluate(() => go('dividendos'));
      await page.waitForFunction(() => document.querySelector('.div-premium') !== null, { timeout: 5000 });

      // O overview canônico mantém o histórico principal visível; no mobile,
      // somente a tabela pode rolar internamente quando necessário.
      const historyVisible = await page.evaluate(() => {
        // SM189.72-B4: o histórico é recolhível; o cabeçalho "Histórico de Proventos" deve estar visível.
        const heading = [...document.querySelectorAll('.div-premium .div-monthly-title, .div-premium .dividend-history-heading')].find(h => /Histórico/.test(h.textContent));
        return Boolean(heading && heading.getBoundingClientRect().height > 0);
      });
      assert.equal(historyVisible, true, `Historico mensal ausente em ${vp.label}`);

      // Sem overflow horizontal
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false, `Overflow horizontal em ${vp.label}`);
      assert.equal(errors.length, 0, `Erros no console em ${vp.label}: ${errors.join(' | ')}`);

      await ctx.close();
    } finally {
      await browser.close();
      h.server.close();
    }
  });
});
