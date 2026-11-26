const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');

const browserTest = test;

function resolveBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);

  return candidates.find((candidate) => fs.existsSync(candidate));
}

browserTest('active wallet host smoke navigation', async () => {
  const projectRoot = path.join(__dirname, '..');
  const serverHandle = await startLocalHttpServer(projectRoot);
  const activeWalletUrl = new URL(serverHandle.url);
  activeWalletUrl.searchParams.set('activeWalletHost', '1');
  const smokeUrl = activeWalletUrl.toString();
  const executablePath = resolveBrowserExecutable();
  assert.ok(executablePath, 'Chrome or Edge executable not found for active wallet host smoke test');

  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  try {
    await runViewportScenario(browser, smokeUrl, { width: 1366, height: 768 }, async (page) => {
      await assertPageReady(page);
      await page.locator('#modern-sidebar .sidebar__item').filter({ hasText: 'Relatorios' }).click();
      await assert.equal(await page.locator('h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
      await assert.equal(await page.locator('.assets-report__refresh-button').count(), 1);
      await assert.equal(await page.locator('.assets-report__table').count(), 1);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('PETR4').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('ITUB4').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('WEGE3').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('MXRF11').count(), 0);
      await assert.equal(
        await page.locator('.assets-report__notice').textContent(),
        'Snapshot legado somente leitura. React nao escreve na fonte.',
      );
      await assert.match(await page.locator('.assets-report__diagnostic').innerText(), /Fonte demonstrativa/);
      await assert.match(await page.locator('.assets-report__diagnostic').innerText(), /3 ativos/);
      await assert.match(await page.locator('.assets-report__diagnostic').innerText(), /Leitura inicial pronta/);
      await assert.equal(await page.locator('.assets-report__diagnostic').getAttribute('data-origin-mode'), 'demo-source');
      await assert.equal(await page.locator('.assets-report__diagnostic').getAttribute('data-refresh-status'), 'idle');
      await page.locator('#modern-sidebar .sidebar__item').filter({ hasText: 'Renda fixa' }).click();
      await assert.equal(await page.locator('#active-wallet-host-root #page-fixed-income').textContent(), 'Renda fixa');
      await assert.equal(
        await page.locator('#active-wallet-host-root .fixed-income-readonly__table-wrap').evaluate((element) => getComputedStyle(element).overflowX),
        'auto',
      );
    });

    await runViewportScenario(browser, smokeUrl, { width: 390, height: 844 }, async (page) => {
      await assertPageReady(page);
      const menuButton = page.locator('.modern-menu-button');
      await menuButton.focus();
      await menuButton.press('Enter');
      await assert.equal(await menuButton.getAttribute('aria-expanded'), 'true');
      await page.locator('#modern-sidebar .sidebar__item').filter({ hasText: 'Relatorios' }).press('Enter');
      await assert.equal(await page.locator('h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
      await assert.equal(await page.locator('.assets-report__refresh-button').count(), 1);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('PETR4').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('ITUB4').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('WEGE3').count() > 0, true);
      await assert.equal(await page.locator('#active-wallet-host-root').getByText('MXRF11').count(), 0);
      await assert.equal(await menuButton.getAttribute('aria-expanded'), 'false');
      await assert.equal(await page.locator('.assets-report__diagnostic').getAttribute('data-origin-mode'), 'demo-source');
      await assert.equal(await page.locator('.assets-report__diagnostic').getAttribute('data-refresh-status'), 'idle');
    });
  } finally {
    await browser.close();
    await new Promise((resolve) => {
      if (!serverHandle) return resolve();
      serverHandle.server.close(() => resolve());
    });
  }
});

browserTest('legacy reports experimental entry opens host and returns to legacy', async () => {
  const projectRoot = path.join(__dirname, '..');
  const serverHandle = await startLocalHttpServer(projectRoot);
  const activeWalletUrl = new URL(serverHandle.url);
  activeWalletUrl.searchParams.set('activeWalletHost', '1');
  const smokeUrl = activeWalletUrl.toString();
  const legacyUrl = buildLegacyUrl(smokeUrl);
  const executablePath = resolveBrowserExecutable();
  assert.ok(executablePath, 'Chrome or Edge executable not found for legacy entry smoke test');

  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({
    executablePath,
    headless: true,
  });

  try {
    await runViewportScenario(browser, legacyUrl, { width: 1366, height: 768 }, async (page) => {
      await assertLegacyPageReady(page);
      await page.evaluate(() => go('relatorios'));
      await assert.equal(await page.locator('.reports-experiment-entry').count(), 1);
      await assert.match(
        await page.locator('.reports-experiment-entry__title').textContent(),
        /Relat.rio experimental somente leitura/,
      );

      await assert.equal(await page.getByRole('button', { name: /Abrir.*experimental/i }).count(), 1);
      await page.getByRole('button', { name: /Abrir.*experimental/i }).click();
      await page.waitForURL((url) => url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await page.locator('#readonly-reports-experimental-banner').waitFor();
      await assert.equal(await page.locator('#readonly-reports-experimental-banner').count(), 1);
      await assert.equal(await page.locator('#active-wallet-host-root h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
      await assert.match(
        await page.locator('#readonly-reports-experimental-banner .reports-experiment-entry__title').textContent(),
        /Relat.rio experimental somente leitura/,
      );
      await assert.equal(await page.getByRole('button', { name: 'Voltar ao legado' }).count(), 1);
      const returnButton = page.getByRole('button', { name: 'Voltar ao legado' });
      await returnButton.focus();
      await returnButton.press('Enter');
      await page.waitForURL((url) => !url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await assert.equal(await page.locator('#root').isVisible(), true);
      await assert.equal(await page.locator('#readonly-reports-experimental-banner').count(), 0);
      await assert.equal(await page.locator('.hdr-title').textContent(), 'Carteira');
      await assert.equal(await page.locator('.reports-experiment-entry').count(), 0);

      await page.evaluate(() => go('relatorios'));
      await page.getByRole('button', { name: /Abrir.*experimental/i }).click();
      await page.waitForURL((url) => url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await page.locator('#readonly-reports-experimental-banner').waitFor();
      await assert.equal(await page.locator('#active-wallet-host-root h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
    });

    await runViewportScenario(browser, legacyUrl, { width: 390, height: 844 }, async (page) => {
      await assertLegacyPageReady(page);
      await page.evaluate(() => go('relatorios'));
      await assert.equal(await page.locator('.reports-experiment-entry').count(), 1);
      await page.getByRole('button', { name: /Abrir.*experimental/i }).click();
      await page.waitForURL((url) => url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await page.locator('#readonly-reports-experimental-banner').waitFor();
      await assert.equal(await page.locator('#readonly-reports-experimental-banner').count(), 1);
      const menuButton = page.locator('.modern-menu-button');
      await menuButton.press('Enter');
      await assert.equal(await page.locator('#active-wallet-host-root h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
      const returnButton = page.getByRole('button', { name: 'Voltar ao legado' });
      await returnButton.focus();
      await returnButton.press('Enter');
      await page.waitForURL((url) => !url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await assert.equal(await page.locator('#root').isVisible(), true);
      await assert.equal(await page.locator('#readonly-reports-experimental-banner').count(), 0);
      await assert.equal(await page.locator('.hdr-title').textContent(), 'Carteira');
      await assert.equal(await page.locator('.reports-experiment-entry').count(), 0);

      await page.evaluate(() => go('relatorios'));
      await page.getByRole('button', { name: /Abrir.*experimental/i }).click();
      await page.waitForURL((url) => url.href.includes('activeWalletHost=1') && url.searchParams.get('testMode') === '1');
      await page.locator('#readonly-reports-experimental-banner').waitFor();
      await menuButton.press('Enter');
      await assert.equal(await page.locator('#active-wallet-host-root h2#page-reports').textContent(), 'Previa somente leitura de Relatorios');
    });
  } finally {
    await browser.close();
    await new Promise((resolve) => {
      if (!serverHandle) return resolve();
      serverHandle.server.close(() => resolve());
    });
  }
});

async function runViewportScenario(browser, url, viewport, scenario) {
  const context = await browser.newContext({
    viewport,
    hasTouch: viewport.width <= 430,
    isMobile: viewport.width <= 430,
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const failedRequests = [];
  const pageErrors = [];
  const forbiddenExternalRequests = [];
  const syntheticExternalHosts = [];

  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(message.text());
    }
  });

  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  page.on('requestfailed', (request) => {
    failedRequests.push(request.url());
  });

  const localOrigin = new URL(url).origin;
  await page.route('**/*', route => {
    const requestUrl = new URL(route.request().url());
    const hostname = requestUrl.hostname.toLowerCase();
    if (requestUrl.origin === localOrigin) return route.continue();
    if (hostname === 'fonts.googleapis.com') {
      syntheticExternalHosts.push(hostname);
      return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: '' });
    }
    forbiddenExternalRequests.push(hostname);
    return route.abort();
  });
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.__SM189_SYNTHETIC_EXTERNAL_FETCHES__ = [];
    window.fetch = (input, init) => {
      const rawUrl = typeof input === 'string' ? input : input?.url;
      const requestUrl = new URL(rawUrl, window.location.href);
      if (requestUrl.hostname === 'api.bcb.gov.br') {
        window.__SM189_SYNTHETIC_EXTERNAL_FETCHES__.push(requestUrl.hostname);
        return Promise.resolve(new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }));
      }
      return nativeFetch(input, init);
    };
  });

  await page.goto(url, { waitUntil: 'networkidle' });

  await scenario(page);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.equal(overflow, true, 'Horizontal overflow detected');
  assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`);
  assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
  assert.equal(failedRequests.length, 0, `Failed requests: ${failedRequests.join(' | ')}`);
  assert.deepEqual(forbiddenExternalRequests, [], `Forbidden Firebase or financial API requests: ${forbiddenExternalRequests.join(', ')}`);
  const syntheticFetchHosts = await page.evaluate(() => window.__SM189_SYNTHETIC_EXTERNAL_FETCHES__ || []);
  assert.ok(syntheticFetchHosts.every(host => host === 'api.bcb.gov.br'), `unexpected synthetic fetch hosts: ${syntheticFetchHosts.join(', ')}`);

  const requestOrigins = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => {
        try {
          return new URL(entry.name).origin;
        } catch {
          return 'invalid';
        }
      }),
  );

  const allowedOrigin = url ? new URL(url).origin : null;
  const allowedStaticOrigins = new Set([
    'https://fonts.googleapis.com',
  ]);
  const unexpectedExternalRequests = requestOrigins.filter(
    origin => origin !== allowedOrigin && origin !== 'null' && !allowedStaticOrigins.has(origin),
  );
  assert.deepEqual(unexpectedExternalRequests, [], `Unexpected external requests found: ${unexpectedExternalRequests.join(', ')}`);

  await context.close();
}

async function assertPageReady(page) {
  await page.locator('#modern-sidebar').waitFor({ state: 'attached' });
  await assert.equal(await page.locator('#modern-sidebar').isVisible(), await page.evaluate(() => innerWidth >= 1024));
  await assert.equal(await page.locator('#root').isHidden(), true);
  await assert.equal(await page.locator('link[data-active-wallet-host-styles]').count(), 1);
  await assert.equal(
    await page.locator('link[data-active-wallet-host-styles]').evaluate((element) => Boolean(element.sheet?.cssRules.length)),
    true,
  );
  assert.equal(await page.evaluate(() => Object.prototype.hasOwnProperty.call(window, 'buildReportAssetRow')), false);
  assert.equal(await page.evaluate(() => Object.prototype.hasOwnProperty.call(window, 'createLegacyReportsReadonlySource')), false);
}

async function assertLegacyPageReady(page) {
  await assert.equal(
    await page.locator('#root').isHidden(),
    false,
    `Legacy route unexpectedly hidden for query ${new URL(page.url()).search}`,
  );
  const headerTitle = page.locator('.shell .hdr-title').first();
  await assert.equal(await headerTitle.textContent(), 'Carteira');
  await assert.equal(await headerTitle.getAttribute('title'), 'Carteira de Investimentos');
  await assert.match(await page.locator('.shell .hdr-sub').first().textContent(), /TESTE LOCAL/);
  await assert.equal(await page.locator('.shell .tab').count() >= 7, true);
}

function buildLegacyUrl(urlLike) {
  const url = new URL(urlLike);
  url.searchParams.delete('activeWalletHost');
  url.searchParams.set('testMode', '1');
  return url.toString();
}
