'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyV289VisualFixture } = require('./helpers/v289-visual-fixtures');
const { navigateToGroupedRouteByKeyboard, navigateToVisibleRoute, tabToControl } = require('./helpers/grouped-navigation');

const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const THEMES = ['dark', 'light'];
const MATRIX_VIEWPORTS = [
  { width: 320, height: 800 },
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
  { width: 430, height: 932 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1920, height: 1080 },
];
const ROUTE_VIEWPORTS = MATRIX_VIEWPORTS;
const INTERNAL_ROUTES = new Set(['ranking', 'desempenho']);

async function createRuntime(viewport) {
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: CHROME, headless: true });
    const context = await browser.newContext({
      viewport,
      isMobile: viewport.width <= 430,
      hasTouch: viewport.width <= 430,
      colorScheme: 'dark',
    });
    const page = await context.newPage();
        page.setDefaultTimeout(30000);
    await page.addInitScript(() => {
      window.__V304_QA_WRITE_COUNTS__ = { localStorage: [], financialStateAtBoot: localStorage.getItem('civ5') };
      const originalSetItem = Storage.prototype.setItem;
      const originalRemoveItem = Storage.prototype.removeItem;
      const originalClear = Storage.prototype.clear;
      Storage.prototype.setItem = function (...args) {
        if (this === window.localStorage) window.__V304_QA_WRITE_COUNTS__.localStorage.push({ operation: 'setItem', key: String(args[0]) });
        return originalSetItem.apply(this, args);
      };
      Storage.prototype.removeItem = function (...args) {
        if (this === window.localStorage) window.__V304_QA_WRITE_COUNTS__.localStorage.push({ operation: 'removeItem', key: String(args[0]) });
        return originalRemoveItem.apply(this, args);
      };
      Storage.prototype.clear = function (...args) {
        if (this === window.localStorage) window.__V304_QA_WRITE_COUNTS__.localStorage.push({ operation: 'clear', key: '*' });
        return originalClear.apply(this, args);
      };
    });
    const consoleErrors = [];
    const pageErrors = [];
    const localRequestFailures = [];
    const firebaseRequests = [];
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('request', request => {
      const url = new URL(request.url());
      if (/(?:firebaseio\.com|firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseinstallations\.googleapis\.com)$/i.test(url.hostname)) {
        firebaseRequests.push({ method: request.method(), host: url.hostname });
      }
    });
    page.on('requestfailed', request => {
      if (request.url().startsWith(new URL(harness.url).origin)) {
        localRequestFailures.push(`${request.method()} ${request.url()} (${request.failure()?.errorText || 'unknown'})`);
      }
    });
    await page.goto(harness.url, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() =>
          window.__LOCAL_TEST_MODE__ === true && typeof S !== 'undefined' && typeof render === 'function',
          null, { timeout: 15000 });
    assert.deepEqual(pageErrors, [], 'V289 synthetic runtime has page errors');
    await applyV289VisualFixture(page, 'baseline');
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    return { harness, browser, context, page, consoleErrors, pageErrors, localRequestFailures, firebaseRequests };
  } catch (error) {
    if (browser) await browser.close();
    harness.server.closeAllConnections();
    harness.server.close();
    throw error;
  }
}

async function closeRuntime(runtime) {
  await runtime.context.close();
  await runtime.browser.close();
  runtime.harness.server.closeAllConnections();
  runtime.harness.server.close();
}

async function assertSyntheticReadOnlyRuntime(runtime) {
  const state = await runtime.page.evaluate(() => ({
    localTestMode: window.__LOCAL_TEST_MODE__ === true,
    firebaseInitialized: typeof FB !== 'undefined' && Boolean(FB.app || FB.auth || FB.db),
    localStorageWriteKeys: window.__V304_QA_WRITE_COUNTS__?.localStorage ?? [],
    financialStateAtBoot: window.__V304_QA_WRITE_COUNTS__?.financialStateAtBoot ?? null,
    financialStateNow: localStorage.getItem('civ5'),
  }));
  assert.equal(state.localTestMode, true, 'route smoke must use the isolated localhost synthetic fixture');
  assert.equal(state.firebaseInitialized, false, 'synthetic route smoke must not initialize Firebase');
  assert.equal(state.financialStateNow, state.financialStateAtBoot, 'read-only route smoke changed financial localStorage state');
  const financialStorageWrites = state.localStorageWriteKeys.filter(({ key }) => key === 'civ5');
  assert.deepEqual(financialStorageWrites, [], `read-only route smoke mutated financial storage: ${JSON.stringify(financialStorageWrites)}`);
  const unexpectedStorageWrites = state.localStorageWriteKeys.filter(({ key }) => key !== 'civ5_edit_lock' && !/^v258-monitoring-baseline-v1:QA_/.test(key));
  assert.deepEqual(unexpectedStorageWrites, [], `read-only route smoke mutated unexpected storage key(s): ${JSON.stringify(unexpectedStorageWrites)}`);
  assert.deepEqual(runtime.firebaseRequests, [], `synthetic route smoke contacted Firebase: ${JSON.stringify(runtime.firebaseRequests)}`);
}

async function directRoutes(page) {
  return page.evaluate(excludedRoutes => [...new Set(
    [...content.toString().matchAll(/if\(S\.tab===['"]([^'"]+)['"]\)/g)].map(match => match[1])
  )].filter(route => !excludedRoutes.includes(route)), [...INTERNAL_ROUTES]);
}

async function setThemeAndRoute(page, theme, route) {
  await page.evaluate(({ theme, route }) => {
    applyTheme(theme);
    go(route);
  }, { theme, route });
  await page.waitForFunction(route => S.tab === route, route);
}

async function openFirstAssetCategory(page) {
  const category = page.locator('.assets-premium-shell details.ag').first();
  if (!(await category.getAttribute('open'))) await category.locator(':scope > summary').click();
  return category;
}

async function inspectLayout(page) {
  return page.evaluate(() => {
    const visible = element => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0;
    };
    const root = document.querySelector('#root');
    const routeContent = document.querySelector('#root .wrap');
    const heading = [...(root?.querySelectorAll('h1') || [])].find(visible);
    const clipCandidates = routeContent?.querySelectorAll('button,a,input,select,textarea,[role="button"],.premium-metric-value') || [];
    const clipped = [...clipCandidates].filter(element => {
      if (!visible(element) || (!element.textContent.trim() && !element.getAttribute('aria-label'))) return false;
      const style = getComputedStyle(element);
      const clips = ['hidden', 'clip'].includes(style.overflowX) || ['hidden', 'clip'].includes(style.overflowY) || style.textOverflow === 'ellipsis';
      return clips && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1);
    }).map(element => ({ tag: element.tagName, text: element.textContent.trim().slice(0, 70), className: String(element.className || '').slice(0, 80) }));
    const criticalLabels = [...(routeContent?.querySelectorAll('h1,[role="heading"][aria-level="1"]') || [])]
      .filter(visible).map(element => ({ text: element.textContent.trim(), font: Number.parseFloat(getComputedStyle(element).fontSize) }))
      .filter(item => item.text && item.font < 12);
    const movementTypeLabels = [...(routeContent?.querySelectorAll('.aporte-kind') || [])]
      .filter(visible).map(element => ({ text: element.textContent.trim(), font: Number.parseFloat(getComputedStyle(element).fontSize) }));
    const assetMetricLabels = [...(routeContent?.querySelectorAll('.assets-premium-shell .ag-k') || [])]
      .filter(visible).map(element => ({ text: element.textContent.trim(), font: Number.parseFloat(getComputedStyle(element).fontSize) }));
    return {
      heading: heading?.innerText.trim() || '',
      rootText: routeContent?.innerText.trim() || '',
      pageOverflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > innerWidth,
      clipped,
      criticalLabels,
      movementTypeLabels,
      assetMetricLabels,
      theme: document.documentElement.dataset.theme,
    };
  });
}

test('V289 final route matrix renders 18 routes at 12 viewports in both themes', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    const routes = await directRoutes(runtime.page);
    assert.equal(routes.length, 18, `route dispatch inventory changed (${routes.length})`);
    for (const viewport of ROUTE_VIEWPORTS) {
      await runtime.page.setViewportSize(viewport);
      for (const theme of THEMES) {
        for (const route of routes) {
          await setThemeAndRoute(runtime.page, theme, route);
          const layout = await inspectLayout(runtime.page);
          assert.equal(layout.theme, theme, `${route} did not retain ${theme} theme`);
          assert.ok(layout.heading || layout.rootText.length > 20, `${route} rendered no visible route content at ${viewport.width}px/${theme}`);
          assert.equal(layout.pageOverflow, false, `${route} horizontal page overflow at ${viewport.width}px/${theme}`);
          assert.deepEqual(layout.clipped, [], `${route} contains internally clipped control at ${viewport.width}px/${theme}: ${JSON.stringify(layout.clipped)}`);
          assert.deepEqual(layout.criticalLabels, [], `${route} has an essential heading below 12px at ${viewport.width}px/${theme}`);
          if (route === 'aportes') {
            assert.ok(layout.movementTypeLabels.length > 0, `Aportes synthetic movement labels missing at ${viewport.width}px/${theme}`);
            assert.ok(layout.movementTypeLabels.every(item => item.font >= 12), `Aportes movement type labels below 12px at ${viewport.width}px/${theme}: ${JSON.stringify(layout.movementTypeLabels)}`);
          }
          if (route === 'ativos') {
            assert.ok(layout.assetMetricLabels.length > 0, `Ativos synthetic metric labels missing at ${viewport.width}px/${theme}`);
            assert.ok(layout.assetMetricLabels.every(item => item.font >= 12), `Ativos metric labels below 12px at ${viewport.width}px/${theme}: ${JSON.stringify(layout.assetMetricLabels)}`);
          }
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V328 Patrimônio abre pela navegação desktop e mobile', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await navigateToVisibleRoute(runtime.page, 'patrimonio');
    assert.equal(await runtime.page.locator('.patrimonio-premium').count(), 1);

    await runtime.page.setViewportSize({ width: 390, height: 844 });
    await navigateToVisibleRoute(runtime.page, 'patrimonio');
    assert.equal(await runtime.page.locator('.patrimonio-premium').count(), 1);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});
test('V328 premium screens remain readable across the responsive viewport matrix', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  const screens = [
    ['Dividendos', 'dividendos'],
    ['Dashboard', 'dashboard'],
    ['Patrimônio', 'patrimonio'],
    ['Metas', 'metas'],
    ['Rentabilidade', 'rentabilidade'],
    ['Rebalancear', 'ajudar'],
    ['Ativos', 'ativos'],
  ];
  try {
    for (const viewport of MATRIX_VIEWPORTS) {
      await runtime.page.setViewportSize(viewport);
      await applyV289VisualFixture(runtime.page, 'baseline');
      for (const theme of THEMES) {
        for (const [screen, route] of screens) {
          if (route === 'patrimonio') {
            await runtime.page.evaluate(({ theme }) => {
              applyTheme(theme);
              S.tab = 'patrimonio';
              render();
            }, { theme });
            await runtime.page.waitForFunction(() => S.tab === 'patrimonio');
          } else {
            await setThemeAndRoute(runtime.page, theme, route);
          }
          const layout = await inspectLayout(runtime.page);
          assert.ok(layout.heading || layout.rootText.length > 20, `${screen} has no visible content at ${viewport.width}px/${theme}`);
          assert.equal(layout.pageOverflow, false, `${screen} overflows at ${viewport.width}px/${theme}`);
          assert.deepEqual(layout.clipped, [], `${screen} clips a visible control at ${viewport.width}px/${theme}: ${JSON.stringify(layout.clipped)}`);
          assert.deepEqual(layout.criticalLabels, [], `${screen} has an unreadable heading at ${viewport.width}px/${theme}`);
          if (screen === 'Patrimônio') {
            assert.match(layout.rootText, /Aportes líquidos acumulados/, 'Patrimônio contribution series label missing at ' + viewport.width + 'px/' + theme);
            assert.match(layout.rootText, /Histórico patrimonial indisponível/i, 'Patrimônio history availability missing at ' + viewport.width + 'px/' + theme);
            assert.doesNotMatch(layout.rootText, /Evolução do Patrimônio|Melhor evolução estimada|Pior evolução estimada/, 'Patrimônio must not present estimates as historical valuation at ' + viewport.width + 'px/' + theme);
          }
          if (screen === 'Ativos') {
            assert.ok(layout.assetMetricLabels.length > 0, `Ativos group metrics missing at ${viewport.width}px/${theme}`);
            assert.ok(layout.assetMetricLabels.every(item => item.font >= 12), `Ativos group labels too small at ${viewport.width}px/${theme}`);
          }
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V330 daily-use visual evidence captures premium screens with synthetic data', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  const screenshotDir = path.join(__dirname, '..', '.qa-state', 'v330-daily-use');
  const screenshots = [
    { route: 'ativos', width: 1366, height: 768 },
    { route: 'ativos', width: 390, height: 844 },
    { route: 'dividendos', width: 1366, height: 768 },
    { route: 'dividendos', width: 390, height: 844 },
    { route: 'dashboard', width: 1366, height: 768 },
    { route: 'patrimonio', width: 1366, height: 768 },
    { route: 'metas', width: 1366, height: 768 },
    { route: 'rentabilidade', width: 1366, height: 768 },
    { route: 'ajudar', width: 1366, height: 768 },
  ];
  try {
    await fs.mkdir(screenshotDir, { recursive: true });
    for (const item of screenshots) {
      await runtime.page.setViewportSize({ width: item.width, height: item.height });
      await applyV289VisualFixture(runtime.page, 'baseline');
      await setThemeAndRoute(runtime.page, 'dark', item.route);
      if (item.route === 'ativos') await openFirstAssetCategory(runtime.page);
      const layout = await inspectLayout(runtime.page);
      assert.equal(layout.pageOverflow, false, `${item.route} overflows at ${item.width}x${item.height}`);
      assert.deepEqual(layout.clipped, [], `${item.route} clips controls at ${item.width}x${item.height}`);
      if (item.route === 'ativos') {
        assert.ok(layout.assetMetricLabels.length > 0, `Ativos information metrics missing at ${item.width}px`);
        assert.ok(layout.assetMetricLabels.every(label => label.font >= 12), `Ativos metric label too small at ${item.width}px`);
        if (item.width > 430) {
          const headers = await runtime.page.locator('.assets-table thead th').allTextContents();
          for (const label of ['Setor', 'Quantidade', 'Preço médio', 'Preço atual / posição', 'Resultado R$', 'Rentabilidade', 'Valor total', '% carteira', 'Fonte / atualização', 'DY', 'Estimativa mensal', 'Ações']) {
            assert.ok(headers.some(header => header.trim() === label), `Ativos table is missing ${label}`);
          }
        } else {
          const card = runtime.page.locator('.asset-mobile-cards .asset-premium-card').first();
          const summary = await card.locator('summary').innerText();
          for (const label of ['Tipo', 'Valor da posição', 'Resultado R$', 'Rentabilidade', '% Carteira']) assert.ok(summary.includes(label), `Ativos mobile summary is missing ${label}`);
          await card.locator('summary').click();
          const details = await card.innerText();
          for (const label of ['Setor', 'Quantidade', 'Preço médio', 'Preço atual / posição', 'Resultado R$', 'Rentabilidade', 'Valor total', 'DY', 'Estimativa mensal', 'Fonte / atualização']) {
            assert.ok(details.includes(label), `Ativos mobile details are missing ${label}`);
          }
        }
      }
      if (item.route === 'dividendos') {
        const dividendText = layout.rootText.toLocaleLowerCase('pt-BR');
        for (const label of ['Recebido', 'Média mensal', 'Último mês', 'Projeção anual', 'Histórico mensal', 'Evolução da renda', 'Top ativos', 'Resumo por ano']) {
          assert.ok(dividendText.includes(label.toLocaleLowerCase('pt-BR')), `Dividendos overview is missing ${label}`);
        }
        const currentMonthKpi = await runtime.page.locator('.fp-kpi-strip-item').nth(0).innerText();
        assert.match(currentMonthKpi, /Recebido este mês/i, 'primary Dividendos KPI must identify the current calendar month');
        assert.match(currentMonthKpi, /—/, 'a month without complete evidence must remain unavailable');
        const received12MonthsKpi = await runtime.page.locator('.fp-kpi-strip-item').nth(1).innerText();
        assert.match(received12MonthsKpi, /Recebido nos últimos 12 meses/i, 'Dividendos must expose received income over the rolling 12-month period');
        assert.match(received12MonthsKpi, /R\$\s*19,37/, 'synthetic paid receipt in the known 12-month period must be included once');
      }
      await runtime.page.screenshot({
        path: path.join(screenshotDir, `${item.route}-${item.width}x${item.height}.png`),
        fullPage: true,
      });
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
    console.log(`V330 daily-use screenshots: ${screenshotDir}`);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V289 representative Dashboard, Ativos and Confiabilidade matrix covers remaining widths', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    for (const viewport of MATRIX_VIEWPORTS) {
      await runtime.page.setViewportSize(viewport);
      const scenario = viewport.width === 430 ? 'long-label-large-value' : viewport.width === 768 ? 'partial' : viewport.width === 1440 ? 'stale' : 'baseline';
      await applyV289VisualFixture(runtime.page, scenario);
      for (const theme of THEMES) {
        for (const route of ['dashboard', 'ativos', 'confiabilidade']) {
          await setThemeAndRoute(runtime.page, theme, route);
          const layout = await inspectLayout(runtime.page);
          assert.equal(layout.theme, theme, `${route} did not retain ${theme} theme at ${viewport.width}px`);
          assert.ok(layout.heading || layout.rootText.length > 20, `${route} rendered no content at ${viewport.width}px/${theme}`);
          assert.equal(layout.pageOverflow, false, `${route} horizontal page overflow at ${viewport.width}px/${theme}`);
          assert.deepEqual(layout.clipped, [], `${route} contains internally clipped content at ${viewport.width}px/${theme}: ${JSON.stringify(layout.clipped)}`);
          assert.deepEqual(layout.criticalLabels, [], `${route} has an essential heading below 12px at ${viewport.width}px/${theme}`);
          if (route === 'ativos') {
            assert.ok(layout.assetMetricLabels.length > 0, `Ativos synthetic metric labels missing at ${viewport.width}px/${theme}`);
            assert.ok(layout.assetMetricLabels.every(item => item.font >= 12), `Ativos metric labels below 12px at ${viewport.width}px/${theme}: ${JSON.stringify(layout.assetMetricLabels)}`);
          }
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V329 trust states render across premium routes on mobile and desktop', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    const states = [
      { scenario: 'baseline', expected: 'Disponível; verificação não informada' },
      { scenario: 'verified', expected: 'Disponível; verificação não informada' },
      { scenario: 'partial', expected: ['Parcial', 'Desconhecida'] },
      { scenario: 'stale', expected: 'Desatualizada' },
      { scenario: 'unknown', expected: 'Desconhecida' },
    ];
    for (const state of states) {
      await applyV289VisualFixture(runtime.page, state.scenario === 'verified' ? 'baseline' : state.scenario);
      if (state.scenario === 'verified') {
        await runtime.page.evaluate(() => { S.assets[0].verified = true; render(); });
      }
      for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
        await runtime.page.setViewportSize(viewport);
        for (const route of ['dashboard', 'ativos', 'dividendos', 'patrimonio', 'confiabilidade']) {
          await setThemeAndRoute(runtime.page, 'dark', route);
          const layout = await inspectLayout(runtime.page);
          assert.ok(layout.heading || layout.rootText.length > 20, `${route} rendered no content for ${state.scenario}/${viewport.width}px`);
          assert.equal(layout.pageOverflow, false, `${route} overflow for ${state.scenario}/${viewport.width}px`);
          assert.deepEqual(layout.clipped, [], `${route} clipped controls for ${state.scenario}/${viewport.width}px`);
          if (route === 'confiabilidade') {
            await runtime.page.locator('#data-trust-diagnostics > summary').click();
            const details = await runtime.page.locator('#data-trust-diagnostics').innerText();
            for (const expected of Array.isArray(state.expected) ? state.expected : [state.expected]) {
              assert.ok(details.includes(expected), 'expected trust state is missing');
            }
          }
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V329 all-unknown allocation does not render zero totals or an unsupported date', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await runtime.page.evaluate(() => {
      S.assets = [
        { id: 'synthetic-known-date', ticker: 'SYN1', type: 'Ação', qty: 2, current_price: 10, current_value: 20, currentValue: 20, quoteUpdatedAt: '2026-10-07' },
        { id: 'synthetic-missing-date', ticker: 'SYN2', type: 'Ação', qty: 2, current_price: 10, current_value: 20, currentValue: 20, quoteUpdatedAt: '' },
      ];
      render();
    });
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const panel = await runtime.page.evaluate(() => {
      const element = document.createElement('div');
      element.innerHTML = dashboardAllocationIntelligencePanel();
      return element.textContent;
    });
    assert.ok(panel.includes('Data-base dos valores: não uniforme ou não informada'));
    assert.ok(!panel.includes('07/10/2026'));
    await runtime.page.evaluate(() => {
      S.assets = [{ id: 'synthetic-all-unknown', ticker: 'SYN3', type: 'Ação', qty: 2, current_price: null, current_value: null, currentValue: null, quoteUpdatedAt: '' }];
      render();
    });
    const refreshed = await runtime.page.evaluate(() => {
      const element = document.createElement('div');
      element.innerHTML = dashboardAllocationIntelligencePanel();
      return element.textContent;
    });
    assert.match(refreshed, /Patrimônio conhecido—/);
    assert.match(refreshed, /Sem classe informada—/);
    assert.doesNotMatch(refreshed, /R\$\s*0,00/);
    const compact = await runtime.page.locator('.dashboard-v3-allocation').innerText();
    assert.ok(compact.includes('Valores atuais indisponíveis.'));
    assert.ok(compact.includes('Cobertura institucional:'));
    assert.ok(compact.includes('Data-base dos valores:'));
    assert.doesNotMatch(compact, /R\$\s*0,00/);
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
  } finally {
    await closeRuntime(runtime);
  }
});

test('M524 Hide Values removes original Dashboard amounts from text and value-bearing attributes', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'light', 'dashboard');
    const dashboard = runtime.page.locator('.premium-dashboard.canon-dashboard');
    const before = await dashboard.innerText();
    const tokens = [...new Set((before.match(/R\$\s*[\d.]+,\d{2}|[+-]?\d+[,.]\d+%/g) || []).map(value => value.replace(/\s+/g, ' ')))];
    assert.ok(tokens.length > 0, 'synthetic Dashboard must expose values before Hide Values');

    await runtime.page.getByRole('button', { name: 'Ocultar valores' }).click();
    const leaks = await dashboard.evaluate((root, sensitiveTokens) => {
      const nodes = [root, ...root.querySelectorAll('*')];
      const values = nodes.flatMap(node => [
        { source: 'text', value: node.textContent || '' },
        ...[...node.attributes].map(attribute => ({ source: attribute.name, value: attribute.value }))
      ]);
      return sensitiveTokens.flatMap(token => values.filter(entry => entry.value.replace(/\s+/g, ' ').includes(token)).map(entry => entry.source));
    }, tokens);
    assert.deepEqual(leaks, [], 'masked amounts must not remain in Dashboard text, aria labels, titles, or data attributes');
    assert.equal(await runtime.page.getByRole('button', { name: 'Mostrar valores' }).count(), 1, 'Hide Values control remains accessible');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});
test('V329 hide-values mode also hides institutional identities, coverage and dates', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await runtime.page.evaluate(() => {
      S.assets = [{ id: 'synthetic-private', ticker: 'SYN4', type: 'Ação', qty: 2, current_price: 10, current_value: 20, currentValue: 20, institution: 'Custodiante Sintético', quoteUpdatedAt: '2026-10-07' }];
      S.hideValues = false;
      render();
    });
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const visible = await runtime.page.locator('.dashboard-v3-allocation').innerText();
    assert.ok(visible.includes('Custodiante Sintético'));
    assert.ok(visible.includes('Cobertura institucional:'));
    await runtime.page.evaluate(() => { S.hideValues = true; render(); });
    const hidden = await runtime.page.locator('.dashboard-v3-allocation').innerText();
    assert.ok(hidden.includes('Composição oculta'));
    assert.ok(!hidden.includes('Custodiante Sintético'));
    assert.ok(!hidden.includes('Cobertura institucional:'));
    assert.ok(!hidden.includes('07/10/2026'));
    assert.ok(!hidden.includes('%'));
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos mantém valor indisponível como desconhecido, nunca como zero', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'partial');
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    const row = runtime.page.locator('.assets-premium-shell .assets-table tr[data-id="QA_ASSET_B"]');
    const values = await row.evaluate(element => Object.fromEntries(
      [...element.closest('table').querySelectorAll('thead th')].map((header, index) => [header.textContent.trim(), element.cells[index]?.textContent.trim()])
    ));
    assert.equal(values['Preço atual / posição'], '—', 'valor atual ausente deve ficar indisponível');
    assert.equal(values['Rentabilidade'], '—', 'rentabilidade sem valor atual deve ficar indisponível');
    assert.equal(values['% carteira'], '—', 'peso sem valor atual deve ficar indisponível');
    assert.equal(values['Valor total'], '—', 'valor total sem preço deve ficar indisponível');
    // Regra de produto F-01 (aprovada): com capital aplicado completo, o "Total investido" é conhecido e
    // aparece, mesmo com valor atual incompleto; valor atual, resultado e rentabilidade seguem indisponíveis.
    const kpiValues = await runtime.page.locator('.assets-kpi-value').allInnerTexts();
    const applied = await runtime.page.evaluate(() => ({ complete: cx().appliedComplete, total: cx().tI }));
    assert.equal(applied.complete, true, 'o capital aplicado da fixture parcial é completo');
    assert.equal(
      kpiValues[0].replace(/\s/g, ' '),
      new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(applied.total).replace(/\s/g, ' '),
      'Total investido mostra o capital aplicado conhecido'
    );
    assert.deepEqual(
      kpiValues.slice(1),
      ['—', '—', '—'],
      'valor atual, resultado e rentabilidade não podem ser apresentados como completos quando falta valor corrente'
    );
    const categoryMetrics = await runtime.page.locator('.assets-premium-shell details.ag[data-asset-group="FII"] .acc-metric-value').allInnerTexts();
    assert.deepEqual(categoryMetrics.slice(1), ['—', '—', '—', '—'], 'agregados da categoria incompleta não podem transformar valor ausente em perda ou peso zero');
    const rowWeights = await runtime.page.locator('.assets-premium-shell .assets-table tbody tr').evaluateAll(rows => rows.map(row => {
      const headers = [...row.closest('table').querySelectorAll('thead th')].map(header => header.textContent.trim());
      return row.cells[headers.indexOf('% carteira')]?.textContent.trim();
    }));
    assert.ok(rowWeights.length > 0 && rowWeights.every(value => value.trim() === '—'), 'pesos individuais também ficam indisponíveis quando o denominador da carteira é parcial');
    assert.match(await runtime.page.locator('.assets-coverage-note').innerText(), /parcial|indisponível/i);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos apresenta resultado zero de forma neutra no resumo da categoria', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await runtime.page.evaluate(() => {
      S.assets = [{ id:'QA_ZERO', ticker:'QA0', name:'Ativo zero sintético', type:'Ação', qty:10, avg_price:10, current_price:10 }];
      S.aportes = []; S.proventos = []; S.rfEvents = []; S.assetsSearch = ''; S.assetsFilterClasses = [];
      render();
    });
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    const category = runtime.page.locator('.assets-premium-shell details.ag[data-asset-group="Ação"]');
    const result = category.locator('.acc-metric-value').nth(2);
    assert.equal((await result.innerText()).replace(/\u00a0/g, ' ').trim(), 'R$ 0,00');
    assert.equal(await result.evaluate(element => element.classList.contains('positive-text') || element.classList.contains('negative-text')), false, 'resultado zero deve permanecer neutro');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Patrimônio mantém valores correntes e base aplicada indisponíveis quando a carteira é parcial', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'partial');
    await runtime.page.evaluate(() => {
      S.tab = 'patrimonio';
      render();
    });
    await runtime.page.waitForFunction(() => S.tab === 'patrimonio');
    const current = await runtime.page.locator('.patrimonio-kpi-main .patrimonio-kpi-value').innerText();
    const result = await runtime.page.locator('.patrimonio-kpi').nth(1).innerText();
    assert.equal(current.trim(), '—', 'total da carteira parcial não pode parecer completo');
    assert.match(result, /indisponível|parcial|incompleta/i, 'resultado não pode ser calculado com valores correntes parciais');
    assert.equal(await runtime.page.locator('.patrimony-month-row').count(), 1, 'meses sem movimento não podem aparecer como aporte acumulado zero');
    await runtime.page.evaluate(() => {
      S.assets.forEach(asset => { asset.avg_price = null; asset.appliedValue = null; });
      render();
    });
    const applied = await runtime.page.locator('.patrimonio-kpi').nth(2).innerText();
    const percent = await runtime.page.locator('.patrimonio-kpi').nth(3).innerText();
    assert.match(applied, /indisponível|desconhecida/i, 'base aplicada ausente deve permanecer desconhecida');
    assert.match(percent, /indisponível|desconhecida/i, 'percentual sem base aplicada não pode ser exibido como zero');
    await runtime.page.evaluate(() => {
      S.assets.forEach(asset => { asset.type = 'Ação'; asset.avg_price = 0; });
      render();
    });
    const zeroBasis = await runtime.page.locator('.patrimonio-kpi').nth(3).innerText();
    assert.match(zeroBasis, /indisponível|desconhecida/i, 'percentual sem capital aplicado não pode sugerir retorno de zero');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Análise abre a tela LEGACY de Rebalancear pelo CTA contextual', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await runtime.page.evaluate(() => goInternal('analise', false));
    await runtime.page.getByRole('button', { name: 'Abrir rebalanceamento' }).click();
    await runtime.page.waitForFunction(() => S.tab === 'ajudar');
    assert.match(await runtime.page.locator('#root .wrap').innerText(), /Rebalancear|alocação atual/i);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V289 final route matrix keeps Dashboard first-fold, mobile order and navigation tasks', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const desktop = await runtime.page.evaluate(() => {
      const bottom = selector => document.querySelector(selector)?.getBoundingClientRect().bottom ?? null;
      const top = selector => document.querySelector(selector)?.getBoundingClientRect().top ?? null;
      return {
        kpisBottom: bottom('.dashboard-executive-kpis'),
        upcomingIncomeTop: top('.home-upcoming'),
        highlightsTop: top('.dashboard-home-highlights'),
      };
    });
    // A primeira dobra prioriza KPIs e início da evolução/alocação; destaques vêm após renda recebida, conforme o canon.
    assert.ok(desktop.kpisBottom !== null && desktop.kpisBottom <= 768, `Dashboard KPIs are below the 1366x768 first fold (${desktop.kpisBottom})`);
    assert.ok(desktop.upcomingIncomeTop !== null && desktop.highlightsTop !== null && desktop.upcomingIncomeTop < desktop.highlightsTop, `upcoming-income panel must precede highlights: ${JSON.stringify(desktop)}`);
    const belowFoldAllowedTop = await runtime.page.evaluate(() => Object.fromEntries(['.dashboard-evolution-card', '.dashboard-v3-allocation'].map(selector => [selector, document.querySelector(selector)?.getBoundingClientRect().top ?? null])));
    for (const [selector, top] of Object.entries(belowFoldAllowedTop)) {
      assert.ok(top !== null && top < 768, `${selector} must start inside the 1366x768 first fold (${top})`);
    }

    await runtime.page.setViewportSize({ width: 390, height: 844 });
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const mobile = await runtime.page.evaluate(() => {
      const selectors = ['.dashboard-page-heading', '[data-testid="metric-patrimonio-atual"]', '[data-testid="metric-recebido-no-mes"]', '[data-testid="metric-resultado-da-posicao"]', '.dashboard-evolution-card', '.dashboard-v3-allocation'];
      return { positions: selectors.map(selector => document.querySelector(selector)?.getBoundingClientRect().top), tables: document.querySelectorAll('.premium-dashboard table').length };
    });
    assert.ok(mobile.positions.every(Number.isFinite), `mobile Dashboard essentials missing: ${mobile.positions}`);
    assert.ok(mobile.positions.every((top, index) => index === 0 || top >= mobile.positions[index - 1]), `mobile Dashboard order changed: ${mobile.positions}`);
    assert.equal(mobile.tables, 0, 'mobile Dashboard must not use a wide table');

    await runtime.page.locator('#investBottomNav > button:last-child').click();
    await runtime.page.waitForFunction(() => document.querySelector('#investMenuDrawer')?.getAttribute('aria-hidden') === 'false');
    const drawer = runtime.page.locator('#investMenuDrawer');
    assert.equal(await drawer.isVisible(), true, 'Mais should open its real drawer');
    assert.ok(await drawer.locator('.sheet-grid button').count() > 0, 'Mais should expose labeled routes');
    await runtime.page.keyboard.press('Escape');
    assert.equal(await runtime.page.locator('#investMenuDrawer').getAttribute('aria-hidden'), 'true', 'Escape should close the real Mais drawer');

    await navigateToVisibleRoute(runtime.page, 'confiabilidade');
    assert.equal(await runtime.page.evaluate(() => document.documentElement.dataset.theme), 'dark', 'theme should survive route rendering');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V2 tablet navigation stays in one reachable row without page overflow', async () => {
  const runtime = await createRuntime({ width: 768, height: 1024 });
  try {
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const before = await runtime.page.locator('.tabs-mobile').evaluate(element => ({
      wrap: getComputedStyle(element).flexWrap,
      height: element.getBoundingClientRect().height,
      children: [...element.children].map(child => child.getBoundingClientRect().top),
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      pageWidth: document.documentElement.scrollWidth,
    }));
    assert.equal(before.wrap, 'nowrap', 'tablet navigation must not wrap into multiple rows');
    assert.ok(before.children.every(top => Math.abs(top - before.children[0]) < 1), 'tablet navigation items must share one row');
    assert.ok(before.scrollWidth >= before.clientWidth, 'navigation items must remain inside the local scroll region');
    assert.ok(before.pageWidth <= 768, 'tablet navigation must not create document overflow');

    const first = runtime.page.locator('.tabs-mobile > button.tab').first();
    await tabToControl(runtime.page, first, 'tablet first navigation destination');
    await runtime.page.keyboard.press('Tab');
    const keyboardFocus = await runtime.page.evaluate(() => ({
      isNavigationItem: document.activeElement?.matches('.tabs-mobile > button.tab'),
      outline: getComputedStyle(document.activeElement).outlineStyle,
      outlineWidth: getComputedStyle(document.activeElement).outlineWidth,
    }));
    assert.equal(keyboardFocus.isNavigationItem, true, 'Tab should reach the next navigation destination');
    assert.notEqual(keyboardFocus.outlineStyle, 'none', 'keyboard focus must remain visible');
    assert.notEqual(keyboardFocus.outlineWidth, '0px', 'keyboard focus must have a visible width');

    const navigationItems = runtime.page.locator('.tabs-mobile > button.tab');
    const lastNavigationItem = navigationItems.last();
    await tabToControl(runtime.page, lastNavigationItem, 'tablet last navigation destination');
    await lastNavigationItem.evaluate(element => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const lastItemReachable = await lastNavigationItem.evaluate(element => {
      const viewport = element.parentElement.getBoundingClientRect();
      const item = element.getBoundingClientRect();
      return item.left >= viewport.left && item.right <= viewport.right;
    });
    assert.equal(lastItemReachable, true, 'keyboard focus must scroll the last navigation destination fully into view');

    await navigateToVisibleRoute(runtime.page, 'patrimonio');
    assert.ok(await runtime.page.locator('#root .wrap').innerText().then(text => text.trim().length > 0), 'tablet route should render after navigation');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos keeps primary category metrics readable and unclipped on tablet', async () => {
  for (const width of [768, 1024]) {
    const runtime = await createRuntime({ width, height: 1024 });
    try {
      await setThemeAndRoute(runtime.page, 'dark', 'ativos');
      const category = runtime.page.locator('.assets-premium-shell details.ag').first();
      await category.waitFor({ state: 'visible' });
      const metrics = await category.locator(':scope > summary .acc-metric-label').evaluateAll(labels => labels.map(label => {
        const value = label.parentElement.querySelector('.acc-metric-value');
        const rect = label.getBoundingClientRect();
        const summary = label.closest('summary').getBoundingClientRect();
        const style = getComputedStyle(label);
        const valueStyle = getComputedStyle(value);
        return {
          label: label.textContent.trim(),
          visible: rect.width > 0 && rect.height > 0,
          labelFontSize: parseFloat(style.fontSize),
          valueFontSize: parseFloat(valueStyle.fontSize),
          labelClipped: label.scrollWidth > label.clientWidth + 1,
          valueClipped: value.scrollWidth > value.clientWidth + 1,
          insideSummary: rect.left >= summary.left - 1 && rect.right <= summary.right + 1,
        };
      }));
      for (const label of ['Atual', 'Resultado', /^Rentab/]) {
        const metric = metrics.find(item => typeof label === 'string' ? item.label === label : label.test(item.label));
        const labelText = typeof label === 'string' ? label : 'Rentabilidade';
        assert.ok(metric?.visible, `${width}px: ${labelText} must appear in the category summary`);
        assert.ok(metric.labelFontSize >= 12, `${width}px: ${labelText} label must be readable`);
        assert.ok(metric.valueFontSize >= 12, `${width}px: ${labelText} value must be readable`);
        assert.equal(metric.labelClipped, false, `${width}px: ${labelText} label must not be clipped`);
        assert.equal(metric.valueClipped, false, `${width}px: ${labelText} value must not be clipped`);
        assert.equal(metric.insideSummary, true, `${width}px: ${labelText} must stay inside its category card`);
      }
      if (!(await category.getAttribute('open'))) await category.locator(':scope > summary').click();
      const table = category.locator('.assets-table-wrap table');
      assert.ok(await table.isVisible(), `${width}px: expanding a category must reveal its detail table`);
      const headers = (await table.locator('thead th').allTextContents()).map(label => label.trim().toLowerCase());
      assert.ok(headers.includes('investido'), `${width}px: Investido must remain available in expanded details`);
      assert.ok(headers.includes('% carteira'), `${width}px: portfolio weight must remain available in expanded details`);
      assert.ok(await runtime.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: Ativos must not overflow the viewport`);
      await assertSyntheticReadOnlyRuntime(runtime);
    } finally {
      await closeRuntime(runtime);
    }
  }
});

test('tablet navigation exposes its scroll affordance and every route by keyboard', async () => {
  for (const width of [768, 1024]) {
    const runtime = await createRuntime({ width, height: 1024 });
    try {
      const nav = runtime.page.locator('.tabs-mobile');
      const controls = runtime.page.locator('.tabs-mobile > .tab, .tabs-mobile > details > summary');
      const count = await controls.count();
      assert.ok(count > 0, `${width}px: main navigation must render`);
      const initial = await nav.evaluate(element => ({
        overflow: element.scrollWidth > element.clientWidth + 1,
        scrollbarWidth: getComputedStyle(element).scrollbarWidth,
        continuationHint: getComputedStyle(element, '::after').content,
      }));
      if (initial.overflow) {
        assert.equal(initial.scrollbarWidth, 'thin', `${width}px: overflowing tablet navigation must show a scroll affordance`);
        assert.equal(initial.continuationHint, '"›"', `${width}px: overflowing tablet navigation must show a visible continuation cue`);
      }
      await tabToControl(runtime.page, controls.first(), `${width}px: first navigation control`);
      for (let index = 0; index < count; index += 1) {
        if (index > 0) await runtime.page.keyboard.press('Tab');
        const control = runtime.page.locator('.tabs-mobile :focus');
        assert.equal(await control.count(), 1, `${width}px: keyboard focus must remain on a navigation control`);
        const reachable = await control.evaluate(element => {
          const nav = element.closest('.tabs-mobile');
          const navRect = nav.getBoundingClientRect();
          const rect = element.getBoundingClientRect();
          return {
            inside: rect.left >= navRect.left - 1 && rect.right <= navRect.right + 1,
            item: { left: rect.left, right: rect.right, width: rect.width },
            nav: { left: navRect.left, right: navRect.right, width: navRect.width, scrollLeft: nav.scrollLeft, scrollWidth: nav.scrollWidth, clientWidth: nav.clientWidth },
          };
        });
        assert.equal(reachable.inside, true, `${width}px: navigation item ${index + 1} must scroll into view when focused: ${JSON.stringify(reachable)}`);
      }
      const fixedIncomeRoute = nav.locator(':scope > button.tab').filter({ hasText: 'Renda Fixa' });
      assert.equal(await fixedIncomeRoute.count(), 1, `${width}px: Renda Fixa must be directly discoverable in tablet navigation`);
      await tabToControl(runtime.page, fixedIncomeRoute, `${width}px: Renda Fixa navigation control`, 'Shift+Tab');
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(() => S.tab === 'renda-fixa');
      await fixedIncomeRoute.click();
      await runtime.page.waitForFunction(() => S.tab === 'renda-fixa');

      const reportGroup = nav.locator(':scope > details.tab-menu');
      const reportSummary = reportGroup.locator(':scope > summary');
      await tabToControl(runtime.page, reportSummary, `${width}px: Relatórios group summary after route change`, 'Shift+Tab');
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu')?.open === true);
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu > summary')?.getAttribute('aria-expanded') === 'true');
      assert.equal(await reportSummary.getAttribute('aria-expanded'), 'true', `${width}px: Reports group must expose its expanded state`);
      const reportAction = reportGroup.locator('.tab-menu-panel button').first();
      assert.ok(await reportAction.isVisible(), `${width}px: keyboard must reveal nested routes`);
      const reportRoute = (await reportAction.getAttribute('onclick')).match(/go\('([^']+)'\)/)?.[1];
      assert.ok(reportRoute, `${width}px: nested navigation action must map to a route`);
      const { action: keyboardReportAction, summary: keyboardReportSummary, group: keyboardReportGroup } =
        await navigateToGroupedRouteByKeyboard(runtime.page, reportRoute);
      assert.equal(await keyboardReportGroup.evaluate(element => element.open), false, `${width}px: selected route should leave its disclosure collapsed`);
      assert.equal(await keyboardReportSummary.getAttribute('aria-expanded'), 'false', `${width}px: collapsed group must expose its actual state`);
      assert.equal(await keyboardReportAction.isVisible(), false, `${width}px: nested route must be hidden while its group is collapsed`);
      await tabToControl(runtime.page, keyboardReportSummary, `${width}px: report group summary after route activation`, 'Shift+Tab');
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu')?.open === true);
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu > summary')?.getAttribute('aria-expanded') === 'true');
      assert.equal(await keyboardReportSummary.getAttribute('aria-expanded'), 'true', `${width}px: reopened report group must expose its expanded state`);
      assert.equal(await keyboardReportAction.isVisible(), true, `${width}px: opening group must reveal its nested route`);
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu')?.open === false);
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu > summary')?.getAttribute('aria-expanded') === 'false');
      assert.equal(await keyboardReportSummary.getAttribute('aria-expanded'), 'false', `${width}px: closed report group must expose its collapsed state`);
      assert.equal(await keyboardReportAction.isVisible(), false, `${width}px: closing group must hide its nested route`);
      assert.equal(await keyboardReportSummary.evaluate(element => document.activeElement === element), true, `${width}px: closing group must retain focus on its summary`);
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu')?.open === true);
      await runtime.page.waitForFunction(() => document.querySelector('.tabs-mobile > details.tab-menu > summary')?.getAttribute('aria-expanded') === 'true');
      await runtime.page.keyboard.press('Tab');
      assert.equal(await keyboardReportAction.evaluate(element => document.activeElement === element), true, `${width}px: Tab must reach the first nested route`);
      await runtime.page.keyboard.press('Enter');
      await runtime.page.waitForFunction(route => S.tab === route, reportRoute);
      assert.equal(await keyboardReportGroup.evaluate(element => element.open), false, `${width}px: route selection must collapse the disclosure`);
      assert.equal(await keyboardReportSummary.getAttribute('aria-expanded'), 'false', `${width}px: collapsed selection must remain accurately announced`);
      assert.ok(await runtime.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px: selecting nested routes must not overflow the page`);
      await assertSyntheticReadOnlyRuntime(runtime);
    } finally {
      await closeRuntime(runtime);
    }
  }
});

test('Relatórios scopes complete value coverage to positions in the current report', async () => {
  const runtime = await createRuntime({ width: 390, height: 844 });
  try {
    await setThemeAndRoute(runtime.page, 'light', 'relatorios');
    await runtime.page.locator('.reports-data-overview > summary').click();
    const coverage = await runtime.page.locator('.reports-intelligence-strip').innerText();
    assert.match(coverage, /100% das posições deste recorte têm valor atual informado/i);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Relatórios mantém detalhes secundários fechados e abre exportação pela ação principal', async () => {
  const runtime = await createRuntime({ width: 390, height: 844 });
  try {
    await setThemeAndRoute(runtime.page, 'light', 'relatorios');
    assert.equal(await runtime.page.locator('.reports-details').first().getAttribute('open'), null, 'histórico e detalhes devem começar recolhidos');
    const exportDetails = runtime.page.locator('#reports-export-details');
    assert.equal(await exportDetails.getAttribute('open'), null, 'formatos devem aguardar a escolha explícita de exportação');
    // O botão "Exportar" duplicado no topo foi intencionalmente removido (f13d481).
    // A funcionalidade de exportação é acessível pelo summary "Exportar relatórios"
    // dentro do <details id="reports-export-details"> (desktop e mobile, teclado).
    await runtime.page.locator('#reports-export-details summary:has-text("Exportar relatórios")').first().click();
    await runtime.page.waitForFunction(() => document.querySelector('#reports-export-details')?.open === true);
    assert.equal(await runtime.page.locator('.reports-export-grid').isVisible(), true, 'ação principal deve revelar relatórios e formatos');
    const firstReport = runtime.page.locator('.reports-export-grid details.report-export-card').first();
    assert.equal(await firstReport.getAttribute('open'), null, 'formatos de um relatório não devem aparecer antes da seleção');
    await tabToControl(runtime.page, firstReport.locator(':scope > summary'), 'first report summary');
    await runtime.page.keyboard.press('Enter');
    await runtime.page.waitForFunction(() => document.querySelector('.reports-export-grid details.report-export-card')?.open === true);
    assert.equal(await firstReport.locator('.report-export-actions').isVisible(), true, 'teclado deve abrir os formatos do relatório escolhido');
    await firstReport.locator(':scope > summary').click();
    await firstReport.locator(':scope > summary').click();
    assert.equal(await firstReport.locator('.report-export-actions').isVisible(), true, 'ponteiro deve abrir os formatos do relatório escolhido');
    assert.ok(await runtime.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Relatórios não deve criar overflow mobile');
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V2 responsive contract keeps primary routes within the viewport in both themes', async () => {
  const routes = ['dashboard', 'ativos', 'aportes', 'renda-fixa', 'dividendos', 'rentabilidade', 'ajudar', 'metas', 'relatorios', 'irpf', 'settings'];
  const widths = [360, 390, 412, 430, 768, 1024, 1366, 1440, 1920];
  const runtime = await createRuntime({ width: 1366, height: 900 });
  try {
    for (const width of widths) {
      await runtime.page.setViewportSize({ width, height: width < 500 ? 844 : width < 1200 ? 1024 : 900 });
      for (const theme of THEMES) {
        for (const route of routes) {
          await setThemeAndRoute(runtime.page, theme, route);
          const layout = await runtime.page.evaluate(() => ({
            heading: document.querySelector('#root .wrap h1')?.innerText.trim() || '',
            contentLength: document.querySelector('#root .wrap')?.innerText.trim().length || 0,
            documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
            viewportWidth: innerWidth,
          }));
          assert.ok(layout.heading || layout.contentLength > 20, `${route} did not render at ${width}px/${theme}`);
          assert.ok(layout.documentWidth <= layout.viewportWidth, `${route} has global horizontal overflow at ${width}px/${theme}: ${JSON.stringify(layout)}`);
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, []);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos tabela rola por teclado sem ampliar a pagina e preserva cards mobile', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    await openFirstAssetCategory(runtime.page);
    const table = runtime.page.locator('.assets-table-wrap').first();
    await tabToControl(runtime.page, table, 'assets table scroll region');
    const before = await table.evaluate(element => ({
      focused: document.activeElement === element,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      outlineStyle: getComputedStyle(element).outlineStyle,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }));
    assert.equal(before.focused, true);
    assert.notEqual(before.outlineStyle, 'none', 'keyboard focus must be visible');
    assert.ok(before.pageWidth <= before.viewportWidth, 'desktop page must not scroll horizontally');
    // Tabela compacta que cabe na região não precisa rolar; a rolagem por teclado só se aplica quando ela transborda.
    if (before.scrollWidth > before.clientWidth) {
      await runtime.page.keyboard.press('ArrowRight');
      assert.ok(await table.evaluate(element => element.scrollLeft > 0), 'ArrowRight should scroll the focused table region');
      await table.evaluate(element => { element.scrollLeft = 0; });
      const box = await table.boundingBox();
      await runtime.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await runtime.page.keyboard.down('Shift');
      await runtime.page.mouse.wheel(0, 320);
      await runtime.page.keyboard.up('Shift');
      assert.ok(await table.evaluate(element => element.scrollLeft > 0), 'horizontal mouse wheel should scroll inside the table region');
      assert.ok(await runtime.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'mouse scrolling must stay inside Ativos');
      await runtime.page.keyboard.press('Tab');
      assert.equal(await table.evaluate(element => document.activeElement !== element), true, 'Tab must leave the region');
    }

    await runtime.page.setViewportSize({ width: 390, height: 844 });
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    await openFirstAssetCategory(runtime.page);
    const mobile = await runtime.page.evaluate(() => ({
      tableVisible: getComputedStyle(document.querySelector('.assets-table-wrap')).display !== 'none',
      cards: document.querySelectorAll('.asset-mobile-cards > *').length,
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
    }));
    assert.equal(mobile.tableVisible, false);
    assert.ok(mobile.cards > 0, 'mobile must retain asset cards');
    assert.ok(mobile.pageWidth <= mobile.viewportWidth, 'mobile page must not scroll horizontally');
    await assertSyntheticReadOnlyRuntime(runtime);
    assert.deepEqual(runtime.pageErrors, []);
    assert.deepEqual(runtime.firebaseRequests, []);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos cards respondem ao toque sem disparar acoes financeiras', async () => {
  const runtime = await createRuntime({ width: 390, height: 844 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    await openFirstAssetCategory(runtime.page);
    const summary = runtime.page.locator('.asset-premium-card-summary').first();
    await summary.tap();
    assert.equal(await summary.evaluate(element => element.parentElement?.open), true);
    const mobile = await runtime.page.evaluate(() => ({ pageWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth }));
    assert.ok(mobile.pageWidth <= mobile.viewportWidth, 'touch interaction must not create page overflow');
    const labelSizes = await runtime.page.evaluate(() => [...document.querySelectorAll('.asset-mobile-cards .asset-premium-card-meta > div > span, .asset-mobile-cards .asset-ticker')]
      .map(element => ({ label: element.textContent.trim(), size: Number.parseFloat(getComputedStyle(element).fontSize) })));
    assert.ok(labelSizes.length > 0 && labelSizes.every(item => item.size >= 12), `mobile asset labels must be readable: ${JSON.stringify(labelSizes)}`);
    await assertSyntheticReadOnlyRuntime(runtime);
    assert.deepEqual(runtime.pageErrors, []);
    assert.deepEqual(runtime.firebaseRequests, []);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos inicia por categoria e concentra acoes contextuais em um menu acessivel', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'ativos');
    const categories = runtime.page.locator('.assets-premium-shell details.ag');
    assert.ok(await categories.count() > 0, 'Ativos deve manter categorias');
    assert.equal(await runtime.page.locator('.assets-premium-shell details.ag[open]').count(), 0, 'a leitura inicial deve começar recolhida');
    assert.deepEqual(await runtime.page.evaluate(() => {
      const ids = [...document.querySelectorAll('#root [id]')].map(element => element.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    }), [], 'Ativos não pode repetir ids entre representações desktop e mobile');

    const searchedTicker = await runtime.page.evaluate(() => String(S.assets[0]?.ticker || ''));
    await runtime.page.locator('#assets-premium-search').fill(searchedTicker);
    await runtime.page.waitForFunction(ticker => S.assetsSearch === ticker.toLowerCase() && document.querySelector('details.ag[open]')?.open === true, searchedTicker);
    assert.equal(await runtime.page.locator('details.ag[open]').count(), 1, 'a busca deve revelar somente a categoria compatível');

    const menuTrigger = runtime.page.getByRole('button', { name: /^Mais ações para / }).first();
    await menuTrigger.click();
    const menuId = await menuTrigger.getAttribute('aria-controls');
    const menu = runtime.page.locator(`#${menuId}`);
    assert.equal(await menu.getAttribute('role'), 'menu');
    assert.deepEqual(await menu.getByRole('menuitem').allInnerTexts(), ['Detalhes', 'Editar', 'Excluir ativo']);
    assert.equal(await menuTrigger.getAttribute('aria-expanded'), 'true');
    await runtime.page.keyboard.press('Escape');
    assert.equal(await menuTrigger.getAttribute('aria-expanded'), 'false', 'Escape must close the asset action menu');
    assert.equal(await menu.isVisible(), false, 'Escape must hide the asset action menu');
    assert.equal(await runtime.page.evaluate(() => document.activeElement?.getAttribute('aria-controls')), menuId, 'Escape must restore focus to the menu trigger');
    await menuTrigger.click();
    assert.equal(await menuTrigger.getAttribute('aria-expanded'), 'true');
    await menu.getByRole('menuitem', { name: 'Detalhes', exact: true }).click();
    await runtime.page.locator('.asset-detail-page').waitFor({ state: 'visible' });
    assert.ok((await runtime.page.locator('.asset-detail-page').innerText()).includes(searchedTicker), 'Detalhes must open for the active synthetic asset');
    await assertSyntheticReadOnlyRuntime(runtime);
    assert.deepEqual(runtime.pageErrors, []);
    assert.deepEqual(runtime.consoleErrors, []);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Auditoria em tablet não amplia a página pelo submenu Relatórios', async () => {
  const runtime = await createRuntime({ width: 768, height: 1024 });
  try {
    await applyV289VisualFixture(runtime.page, 'baseline');
    await setThemeAndRoute(runtime.page, 'dark', 'auditoria');
    // M567.2: submenu Relatórios agora inicia recolhido (default-collapsed);
    // abre pelo summary para exercitar o mesmo estado aberto do contrato.
    const reportsGroup = runtime.page.locator('.tabs-mobile details.tab-menu').last();
    await reportsGroup.locator('summary').click();
    await runtime.page.waitForFunction(() => {
      const menus = document.querySelectorAll('.tabs-mobile details.tab-menu');
      return menus.length > 0 && menus[menus.length - 1].open === true;
    });
    const overflow = await runtime.page.evaluate(() => ({
      documentWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      viewportWidth: innerWidth,
    }));
    assert.ok(overflow.documentWidth <= overflow.viewportWidth, `Auditoria tablet page overflow: ${JSON.stringify(overflow)}`);
    const panel = runtime.page.locator('.tabs-mobile .tab-menu-panel').last();
    assert.equal(await panel.isVisible(), true, 'the active Reports submenu must remain visible');
    const corporateEvents = panel.getByRole('button', { name: /Eventos societários/ });
    assert.equal(await corporateEvents.isVisible(), true, 'long submenu item must remain available');
    const itemBounds = await corporateEvents.boundingBox();
    const itemLayout = await corporateEvents.evaluate(element => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    assert.ok(itemBounds.x >= 0 && itemBounds.x + itemBounds.width <= 768, 'submenu item must stay within viewport width');
    assert.ok(itemBounds.y >= 0 && itemBounds.y + itemBounds.height <= 1024, 'submenu item must stay within viewport height');
    assert.ok(itemLayout.scrollWidth <= itemLayout.clientWidth, `submenu label must not clip horizontally: ${JSON.stringify(itemLayout)}`);
    await tabToControl(runtime.page, corporateEvents, 'Eventos societários route');
    await runtime.page.keyboard.press('Enter');
    await runtime.page.waitForFunction(() => S.tab === 'corporate-eventos');
    assert.ok(await runtime.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'keyboard navigation must preserve page width');
    assert.deepEqual(runtime.pageErrors, []);
  } finally {
    await closeRuntime(runtime);
  }
});

test('V289 changed routes pass axe in dark/light and respect reduced motion', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 768 }]) {
      await runtime.page.setViewportSize(viewport);
      for (const theme of THEMES) {
        for (const route of await directRoutes(runtime.page)) {
          await setThemeAndRoute(runtime.page, theme, route);
          const result = await runtime.page.evaluate(async () => axe.run('#root .wrap', {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          }));
          assert.deepEqual(result.violations.map(item => ({ id:item.id, nodes:item.nodes.map(node => ({ target:node.target, failureSummary:node.failureSummary })) })), [], `${route}/${theme}/${viewport.width}px axe violations`);
        }
      }
    }
    await runtime.page.emulateMedia({ reducedMotion: 'reduce' });
    await setThemeAndRoute(runtime.page, 'dark', 'dashboard');
    const motion = await runtime.page.evaluate(() => [...document.querySelectorAll('.premium-metric, .dashboard-evolution-card')]
      .map(element => getComputedStyle(element).transitionDuration)
      .filter(value => (value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000) > 0.01));
    assert.deepEqual(motion, [], `reduced motion still animates Dashboard surfaces: ${motion}`);
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    assert.deepEqual(runtime.localRequestFailures, [], `local request failures: ${runtime.localRequestFailures.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});

test('Ativos, Lançamentos and Relatórios pass axe across mobile and tablet widths', async () => {
  const runtime = await createRuntime({ width: 1366, height: 768 });
  try {
    for (const width of [390, 768, 1024, 1366]) {
      await runtime.page.setViewportSize({ width, height: width < 500 ? 844 : 1024 });
      for (const theme of THEMES) {
        for (const route of ['ativos', 'aportes', 'relatorios']) {
          await setThemeAndRoute(runtime.page, theme, route);
          await runtime.page.waitForFunction(() => {
            const probe = document.createElement('div');
            probe.style.cssText = 'position:fixed;visibility:hidden;background:var(--bg)';
            document.body.append(probe);
            const expected = getComputedStyle(probe).backgroundColor;
            probe.remove();
            return getComputedStyle(document.body).backgroundColor === expected;
          });
          const result = await runtime.page.evaluate(async () => axe.run('#root .wrap', {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          }));
          assert.deepEqual(result.violations.map(item => ({ id:item.id, nodes:item.nodes.map(node => ({ target:node.target, failureSummary:node.failureSummary })) })), [], `${route}/${theme}/${width}px axe violations`);
        }
      }
    }
    assert.deepEqual(runtime.pageErrors, [], `page errors: ${runtime.pageErrors.join(' | ')}`);
    assert.deepEqual(runtime.consoleErrors, [], `console errors: ${runtime.consoleErrors.join(' | ')}`);
    await assertSyntheticReadOnlyRuntime(runtime);
  } finally {
    await closeRuntime(runtime);
  }
});
