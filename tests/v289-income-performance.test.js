const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyV289VisualFixture } = require('./helpers/v289-visual-fixtures');

const chrome = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function withPage(viewport, run) {
  const harness = await startLocalHttpServer(path.join(__dirname, '..'), 45678);
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(5000);
    page.__v289Errors = { console: [], page: [] };
    page.on('console', message => { if (message.type() === 'error') page.__v289Errors.console.push(message.text()); });
    page.on('pageerror', error => page.__v289Errors.page.push(error.message));
    await page.goto(harness.url, { waitUntil: 'domcontentloaded' });
    await applyV289VisualFixture(page, 'baseline');
    await page.evaluate(() => go('dividendos'));
    await page.locator('.div-premium').waitFor();
    await run(page);
  } finally {
    if (browser) await browser.close();
    harness.server.close();
  }
}

test('V292 D1 Dividendos leads with received income and exposes its distinct modes and action', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const modes = ['Calendário', 'Evolução', 'Histórico'];
    for (const name of modes) {
      const button = page.getByRole('button', { name, exact: true });
      assert.equal(await button.isVisible(), true, `${name} must be discoverable from the initial route`);
    }

    const register = page.getByRole('button', { name: /Registrar provento/ });
    assert.equal(await register.isVisible(), true, 'The existing register action must remain reachable');

    const received = page.locator('.dividend-calendar-primary').getByText('Renda recebida', { exact: true });
    assert.equal(await received.isVisible(), true, 'Received income must lead the calendar view');

    for (const name of modes) {
      await page.getByRole('button', { name, exact: true }).click();
      assert.equal(await page.locator('.div-premium-tab.on').innerText(), name, `${name} must select its own view`);
    }

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
    assert.equal(overflow, false);
  });
});

test('V292 D1 announced and estimated rows never render as received income', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    await page.evaluate(() => {
      S.proventos = [
        { id: 'QA_ANNOUNCED', date: '2026-10-01', paymentDate: '2026-10-12', ticker: 'QAXX3', assetName: 'Pagador anunciado sintético', type: 'Dividendo', value: 17.25, status: 'ANNOUNCED', source: 'QA_SYNTHETIC' },
        { id: 'QA_ESTIMATED', date: '2026-10-01', paymentDate: '2026-10-13', ticker: 'QAYY3', assetName: 'Pagador estimado sintético', type: 'Dividendo', value: 8.50, status: 'ESTIMATED', source: 'QA_SYNTHETIC' },
      ];
      S.rfEvents = [];
      render();
    });

    const primary = page.locator('.dividend-calendar-primary');
    assert.equal(await primary.locator('.div-receipt-card').count(), 0, 'Non-paid synthetic rows must not appear in received cards');
    const primaryText = await primary.innerText();
    assert.match(primaryText, /Nenhum recebimento pago identificado/);
    assert.doesNotMatch(primaryText, /QAXX3|QAYY3/);

    await page.locator('.dividend-secondary-disclosure > summary').click();
    const intelligence = page.locator('.v253-income-intelligence');
    await intelligence.waitFor({ state: 'visible' });
    assert.match(await intelligence.innerText(), /Anunciados[\s\S]*1/);
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});

test('V292 D1 Dividendos stays usable across approved viewport sizes and themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const viewports = [
      [390, 844], [430, 932], [768, 1024], [1366, 768],
      [1440, 900], [1536, 864], [1920, 1080],
    ];
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      for (const theme of ['dark', 'light']) {
        await page.evaluate(themeName => {
          document.documentElement.dataset.theme = themeName;
          document.documentElement.style.colorScheme = themeName;
          render();
        }, theme);
        const layout = await page.evaluate(() => {
          const tabs = [...document.querySelectorAll('.div-premium-tabs > .div-premium-tab')];
          const title = document.querySelector('#dividends-page-title');
          // Ação primária visível: no celular o cabeçalho oculta as ações e expõe '+ Provento' (fp-mobile-actions).
          const action = [...document.querySelectorAll('.div-premium-canon-actions .btn.bp')].find(el => el.getBoundingClientRect().height > 0);
          const metrics = element => {
            const rect = element.getBoundingClientRect();
            return { width: rect.width, height: rect.height, font: Number.parseFloat(getComputedStyle(element).fontSize) };
          };
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            theme: document.documentElement.dataset.theme,
            title: title && metrics(title),
            action: action && metrics(action),
            tabs: tabs.map(metrics),
          };
        });
        assert.equal(layout.theme, theme, `${width}px should render ${theme} theme`);
        assert.equal(layout.overflow, false, `${width}px ${theme} must not overflow the page`);
        assert.ok(layout.title && layout.title.font >= (width <= 768 ? 16 : 20), `${width}px ${theme} title must remain readable`);
        assert.ok(layout.action && layout.action.height >= 44, `${width}px ${theme} primary action must meet touch target size`);
        assert.ok(layout.tabs.length >= 3 && layout.tabs.every(tab => tab.height >= 44 && tab.font >= 12), `${width}px ${theme} modes must remain readable and reachable`);
      }
    }
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});

test('V292 D2 Rentabilidade leads with result, period, benchmark basis, coverage, then chart', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    // O grupo Planejamento da barra lateral é recolhível (fechado por padrão): o usuário o expande antes de navegar.
    await page.evaluate(() => { const g = document.querySelector('[data-nav-group="planejamento"]'); if (g && 'open' in g) g.open = true; });
    await page.locator('.tabs-desktop button.tab[aria-label="Rentabilidade"]').click();
    const route = page.locator('.rent-premium');
    await route.waitFor({ state: 'attached' }).catch(async () => {
      const state = await page.evaluate(() => ({ tab: S.tab, root: document.getElementById('root')?.innerText.slice(0, 300) || '', renderError:(()=>{try{rentabilidadeTab();return ''}catch(error){return error.stack}})() }));
      assert.fail(`Rentabilidade route did not render: ${JSON.stringify(state)}; page errors=${page.__v289Errors.page.join(' | ')}`);
    });
    const order = await route.evaluate(root => {
      const selectors = [
        '.rent-primary-result',
        '[aria-label="Período da rentabilidade"]',
        '.rent-primary-context',
        '.rent-primary-coverage',
        '.rent-chartbox',
        '.rent-monthly-details > summary',
        '.rent-evidence-details > summary',
      ];
      const nodes = selectors.map(selector => root.querySelector(selector));
      return nodes.map((node, index) => ({ selector: selectors[index], present: !!node, text: node?.innerText || '' }));
    });
    assert.ok(order.every(item => item.present), `Rentabilidade hierarchy elements missing: ${JSON.stringify(order)}`);
    assert.deepEqual(order.map(item => item.selector), [
      '.rent-primary-result', '[aria-label="Período da rentabilidade"]', '.rent-primary-context',
      '.rent-primary-coverage', '.rent-chartbox', '.rent-monthly-details > summary', '.rent-evidence-details > summary',
    ]);
    const visualOrder = await route.evaluate(root => ({
      chart: root.querySelector('.rent-main').getBoundingClientRect().top,
      secondary: root.querySelector('.rent-secondary-disclosure').getBoundingClientRect().top,
      monthly: root.querySelector('.rent-monthly-details').getBoundingClientRect().top,
      evidence: root.querySelector('.rent-evidence-details').getBoundingClientRect().top,
    }));
    assert.ok(visualOrder.chart < visualOrder.secondary && visualOrder.chart < visualOrder.monthly && visualOrder.chart < visualOrder.evidence,
      `Evolution must visually precede secondary details: ${JSON.stringify(visualOrder)}`);
    assert.match(order[2].text, /fonte\/série histórica indisponível/);
    assert.match(order[2].text, /taxa fixa não é série datada/);
    assert.match(order[3].text, /UNKNOWN|indisponível|desconhecida|parcial|completa/i);
    assert.match(order[4].text, /Sem série histórica certificada|rent-performance-chart/);
    assert.match(await route.locator('.rent-primary-result').innerText(), /Indisponível/);
    await route.locator('.rent-secondary-disclosure > summary').click();
    assert.match(await route.locator('.rent-analysis-note').innerText(), /Proventos no recorte\s+Indisponível/);
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});

test('V292 D2 Rentabilidade stays readable across approved viewport sizes and themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    // O grupo Planejamento da barra lateral é recolhível (fechado por padrão): o usuário o expande antes de navegar.
    await page.evaluate(() => { const g = document.querySelector('[data-nav-group="planejamento"]'); if (g && 'open' in g) g.open = true; });
    await page.locator('.tabs-desktop button.tab[aria-label="Rentabilidade"]').click();
    const viewports = [[390,844],[430,932],[768,1024],[1366,768],[1440,900],[1536,864],[1920,1080]];
    for (const [width,height] of viewports) {
      await page.setViewportSize({ width, height });
      for (const theme of ['dark','light']) {
        await page.evaluate(themeName => {
          document.documentElement.dataset.theme=themeName;
          document.documentElement.style.colorScheme=themeName;
          render();
        },theme);
        const layout=await page.evaluate(()=>{
          const metrics=element=>{const rect=element.getBoundingClientRect();return{width:rect.width,height:rect.height,font:Number.parseFloat(getComputedStyle(element).fontSize)}};
          const main=document.querySelector('.rent-main');
          const context=document.querySelector('.rent-primary-context');
          return{
            overflow:document.documentElement.scrollWidth>innerWidth,
            controls:[...context.querySelectorAll('select')].map(metrics),
            labels:[...context.querySelectorAll('span,strong')].map(metrics),
            result:metrics(document.querySelector('.rent-primary-result .rent-kpi-value')),
            chart:main.getBoundingClientRect().width>0,
            theme:document.documentElement.dataset.theme,
          };
        });
        assert.equal(layout.theme,theme,`${width}px should render ${theme}`);
        assert.equal(layout.overflow,false,`${width}px ${theme} must not overflow`);
        assert.equal(layout.chart,true,`${width}px ${theme} chart region must be present`);
        assert.ok(layout.result.font>=25,`${width}px ${theme} primary result must stay readable`);
        assert.ok(layout.controls.length===3&&layout.controls.every(control=>control.height>=44&&control.font>=12),`${width}px ${theme} period/source controls must remain usable`);
        assert.ok(layout.labels.every(label=>label.font>=12),`${width}px ${theme} base and coverage labels must remain readable`);
      }
    }
    assert.deepEqual(page.__v289Errors.console,[]);
    assert.deepEqual(page.__v289Errors.page,[]);
  });
});

test('V292 D3 Renda Fixa leads with synthetic positions and maturity, with diagnostics secondary', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    await page.evaluate(() => {
      S.assets = S.assets.map(asset => asset.id === 'QA_ASSET_RF' ? {
        ...asset,
        name: 'CDB sintético de emissor fictício com vencimento em dezembro de 2027 e denominação longa para teste de leitura',
        rf_subtype: 'CDB',
        rf_contract_rate: '105% CDI',
        rf_maturity_date: '2027-12-15',
        fixed_issuer: 'Emissor sintético',
      } : asset);
      render();
      go('renda-fixa');
    });
    const route = page.locator('.premium-rf-page');
    await route.waitFor({ state: 'attached' });
    const order = await route.evaluate(root => {
      const selectors = [
        '.premium-rf-header',
        '.premium-rf-grid',
        '.premium-rf-position-list .premium-rf-position-row',
        '.premium-rf-maturity-list .premium-rf-maturity-row',
        '.premium-rf-secondary-overview',
      ];
      return selectors.map(selector => {
        const node = root.querySelector(selector);
        return { selector, present: !!node, text: node?.innerText || '' };
      });
    });
    assert.ok(order.every(item => item.present), `Renda Fixa primary hierarchy missing: ${JSON.stringify(order)}`);
    assert.ok(order[1].text.includes('CDB sintético de emissor fictício'), 'Synthetic position must lead the route');
    assert.match(order[2].text, /105% CDI|CDI/);
    assert.match(order[2].text, /15\/12\/2027/);
    assert.match(order[3].text, /15\/12\/2027/);
    assert.equal(await route.locator('.premium-rf-secondary-overview').evaluate(node => node.open), false,
      'Trust, summary KPIs, and diagnostics must remain in a closed secondary disclosure');
    assert.ok(await route.evaluate(root => root.querySelector('.premium-rf-grid').compareDocumentPosition(root.querySelector('.premium-rf-secondary-overview')) & Node.DOCUMENT_POSITION_FOLLOWING),
      'Positions and maturities must precede the secondary overview in reading order');
    assert.ok(await route.locator('.premium-rf-header button').evaluateAll(buttons => buttons.every(button => button.getBoundingClientRect().height >= 44)),
      'Primary fixed-income actions must remain reachable');
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});

test('V292 D3 Renda Fixa remains readable across approved viewport sizes and themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    await page.evaluate(() => {
      S.assets = S.assets.map(asset => asset.id === 'QA_ASSET_RF' ? {
        ...asset, name: 'CDB sintético de emissor fictício com vencimento em dezembro de 2027 e denominação longa para teste de leitura', rf_subtype: 'CDB',
        rf_contract_rate: '105% CDI', rf_maturity_date: '2027-12-15', fixed_issuer: 'Emissor sintético',
      } : asset);
      go('renda-fixa');
    });
    const viewports = [[390,844],[430,932],[768,1024],[1366,768],[1440,900],[1536,864],[1920,1080]];
    for (const [width,height] of viewports) {
      await page.setViewportSize({ width, height });
      for (const theme of ['dark','light']) {
        await page.evaluate(themeName => {
          document.documentElement.dataset.theme = themeName;
          document.documentElement.style.colorScheme = themeName;
          render();
        }, theme);
        const layout = await page.evaluate(() => {
          const route = document.querySelector('.premium-rf-page');
          const metrics = element => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return { width: rect.width, height: rect.height, font: Number.parseFloat(style.fontSize), right: rect.right, scrollWidth: element.scrollWidth, clientWidth: element.clientWidth };
          };
          const title = route.querySelector('.premium-rf-title');
          const position = route.querySelector('.premium-rf-position-row .premium-rf-row-title');
          const maturity = route.querySelector('.premium-rf-maturity-row');
          const summary = route.querySelector('.premium-rf-secondary-overview > summary');
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            theme: document.documentElement.dataset.theme,
            title: metrics(title),
            position: metrics(position),
            maturity: metrics(maturity),
            summary: metrics(summary),
            diagnosticsClosed: !route.querySelector('.premium-rf-secondary-overview').open,
          };
        });
        assert.equal(layout.theme, theme, `${width}px should render ${theme}`);
        assert.equal(layout.overflow, false, `${width}px ${theme} must not overflow horizontally`);
        assert.ok(layout.title.font >= (width <= 768 ? 16 : 20), `${width}px ${theme} title must remain readable`);
        assert.ok(layout.position.width > 0 && layout.position.right <= width, `${width}px ${theme} position identity must remain visible`);
        assert.ok(layout.position.scrollWidth <= layout.position.clientWidth + 1, `${width}px ${theme} long position name must wrap without clipping`);
        assert.ok(layout.maturity.width > 0, `${width}px ${theme} maturity row must remain visible`);
        assert.ok(layout.summary.height >= 44 && layout.summary.font >= 12, `${width}px ${theme} secondary disclosure must remain usable`);
        assert.equal(layout.diagnosticsClosed, true, `${width}px ${theme} must keep diagnostics secondary`);
      }
    }
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});

test('Renda Fixa labels its issuer filter and position truthfully', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    await page.evaluate(() => {
      S.assets = S.assets.map(asset => asset.id === 'QA_ASSET_RF' ? {
        ...asset, fixed_issuer: 'Emissor sintético', institution: 'Custódia sintética',
      } : asset);
      go('renda-fixa');
    });
    await page.locator('.premium-rf-filter-details summary').click();
    const filter = page.getByRole('combobox', { name: 'Filtrar por emissor' });
    assert.equal(await filter.locator('option', { hasText: 'Emissor sintético' }).count(), 1);
    assert.equal(await filter.locator('option', { hasText: 'Custódia sintética' }).count(), 0);
    await filter.selectOption({ label: 'Emissor sintético' });
    assert.match(await page.locator('.premium-rf-position-row').first().innerText(), /Emissor: Emissor sintético/);
    const kpiColors = await page.locator('.premium-rf-primary-kpi .premium-rf-kpi-value').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color));
    assert.notEqual(kpiColors[0], kpiColors[2], 'valor atual não deve usar a cor de lucro');
    assert.deepEqual(page.__v289Errors.console, []);
    assert.deepEqual(page.__v289Errors.page, []);
  });
});
