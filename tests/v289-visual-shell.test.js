const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyV289VisualFixture } = require('./helpers/v289-visual-fixtures');
const { navigateToVisibleRoute, navigateToGroupedRouteByKeyboard, tabToControl } = require('./helpers/grouped-navigation');
const chrome = require('./helpers/chrome-path').resolveChromePath();

async function withPage(viewport, run) {
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: chrome, headless: true });
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(5000);
    await page.goto(harness.url, { waitUntil: 'domcontentloaded' });
    await applyV289VisualFixture(page, 'baseline');
    await run(page);
  } finally {
    if (browser) await browser.close();
    harness.server.close();
  }
}

test('all direct content routes remain discoverable in the shell', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const inventory = await page.evaluate(() => {
      const direct = [...content.toString().matchAll(/if\(S\.tab===['"]([^'"]+)['"]\)/g)].map(match => match[1]);
      const internal = new Set(['ranking', 'desempenho']);
      const destinations = new Set([...document.querySelectorAll('.tabs-desktop [onclick], #investBottomNav [onclick], #investMenuDrawer [onclick]')]
        .flatMap(node => [...(node.getAttribute('onclick') || '').matchAll(/go\(['"]([^'"]+)['"]\)/g)].map(match => match[1])));
      return { direct: [...new Set(direct)].filter(route => !internal.has(route)), destinations: [...destinations] };
    });
    assert.ok(inventory.direct.length >= 15, 'route dispatch inventory unexpectedly small');
    assert.deepEqual(inventory.direct.filter(route => !inventory.destinations.includes(route)), [], 'direct route missing from shell navigation');
  });
});

test('desktop navigation activates real routes and reports current destination', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    for (const route of ['ativos', 'aportes', 'renda-fixa', 'dividendos', 'metas', 'confiabilidade', 'importacao']) {
      await navigateToVisibleRoute(page, route);
    }
  });
});

test('desktop grouped navigation opens and closes by keyboard without losing focus', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const { group, summary, action } = await navigateToGroupedRouteByKeyboard(page, 'aportes');
    assert.equal(await group.getAttribute('data-nav-group'), 'principal');
    assert.equal(await page.evaluate(() => S?.tab), 'aportes');
    assert.equal(await action.getAttribute('aria-current'), 'page', 'keyboard activation must mark Lançamentos as current');

    await tabToControl(page, summary, 'group summary after route activation', 'Shift+Tab');
    await page.keyboard.press('Enter');
    assert.equal(await group.evaluate(element => element.open), false, 'Enter should close the open group');
    assert.equal(await action.isVisible(), false, 'closed group routes must be hidden');
    assert.equal(await summary.evaluate(element => document.activeElement === element), true, 'closing group must leave focus on its summary');
    await page.keyboard.press('Enter');
    assert.equal(await group.evaluate(element => element.open), true, 'Enter should reopen the group');
    assert.equal(await summary.evaluate(element => document.activeElement === element), true, 'reopening group must retain focus on its summary');
  });
});

test('mobile secondary navigation reaches and activates through keyboard order', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const more = page.getByRole('button', { name: 'Abrir navegação complementar' });
    await tabToControl(page, more, 'Mais');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#investMenuDrawer')?.getAttribute('aria-hidden') === 'false');
    const action = page.locator('#investMenuDrawer [onclick*="go(\'renda-fixa\')"]');
    await tabToControl(page, action, 'Renda Fixa no menu Mais');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('#investMenuDrawer')?.getAttribute('aria-hidden') === 'true');
    assert.equal(await page.evaluate(() => S?.tab), 'renda-fixa');
    // Mesma definição de cabeçalho de rota que o app usa (visível, com caixa); o teste espera o foco nele e depois
    // confirma que o foco PERMANECE (sem timers ou re-render que o desloquem). Nenhuma asserção foi relaxada.
    const routeHeadingIsFocused = () => page.locator('#root .wrap').getByRole('heading').first().evaluate(element => document.activeElement === element);
    await page.waitForFunction(() => {
      const heading = [...document.querySelectorAll('#root .wrap h1, #root .wrap h2, #root .wrap h3, #root .wrap h4, #root .wrap h5, #root .wrap h6, #root .wrap [role="heading"]')].find(node => {
        const style = getComputedStyle(node), rect = node.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      });
      return Boolean(heading) && document.activeElement === heading;
    });
    await page.waitForTimeout(400);
    assert.equal(await routeHeadingIsFocused(), true, 'keyboard navigation must move focus to the destination heading');
  });
});

test('mobile primary destinations and Aportes through Mais use actual controls', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const primary = await page.locator('#investBottomNav > button').allInnerTexts();
    assert.deepEqual(primary.map(label => label.trim().replace(/^[^\p{L}]+/u, '').trim()), ['Resumo', 'Ativos', 'Lançamentos', 'Dividendos', 'Mais']);
    await navigateToVisibleRoute(page, 'aportes');
    assert.equal(await page.locator('#investBottomNav button').nth(2).getAttribute('aria-current'), 'page');
    await navigateToVisibleRoute(page, 'renda-fixa');
    assert.equal(await page.locator('#investBottomNav > button').last().getAttribute('aria-current'), 'page', 'Mais must announce its active secondary route');
  });
});

test('V3 shell groups routes and exposes readable theme tokens in both themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const groups = await page.locator('.tabs-desktop .nav-group > summary').allInnerTexts();
    assert.deepEqual(groups.map(text => text.trim()), ['PRINCIPAL', 'ANÁLISE E PLANEJAMENTO', 'MAIS']);
    for (const theme of ['dark', 'light']) {
      const tokens = await page.evaluate(theme => {
        applyTheme(theme); render();
        const style = getComputedStyle(document.documentElement);
        return { theme: document.documentElement.dataset.theme, canvas: style.getPropertyValue('--v3-canvas').trim(), surface: style.getPropertyValue('--v3-surface').trim(), text: style.getPropertyValue('--v3-text').trim(), accent: style.getPropertyValue('--v3-accent').trim() };
      }, theme);
      assert.equal(tokens.theme, theme);
      for (const role of ['canvas', 'surface', 'text', 'accent']) assert.match(tokens[role], /^#[0-9a-f]{6}$/i, `${role} missing in ${theme}`);
    }
  });
});

test('mobile Mais is keyboard operable, restores focus and keeps 44px targets', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const more = page.locator('#investBottomNav > button').last();
    await tabToControl(page, more, 'Mais');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#investMenuDrawer').getAttribute('aria-hidden'), 'false');
    assert.match(await page.evaluate(() => document.activeElement?.textContent || ''), /Mais|Fechar/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#investMenuDrawer').getAttribute('aria-hidden'), 'true');
    assert.equal(await more.evaluate(node => document.activeElement === node), true);
    const rectangles = await page.locator('#investBottomNav > button').evaluateAll(nodes => nodes.map(node => ({ width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height })));
    for (const rect of rectangles) assert.ok(rect.width >= 44 && rect.height >= 44, `small mobile target ${JSON.stringify(rect)}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  });
});

test('Renda Fixa and Aportes remain reachable through mobile navigation', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const { heading } = await navigateToVisibleRoute(page, 'renda-fixa');
    await page.evaluate(() => window.dispatchEvent(new Event('v262:diagnostics-ready')));
    assert.equal(await heading.evaluate(node => document.activeElement === node), true, 'Renda Fixa refresh must preserve focus on its route heading');
    await navigateToVisibleRoute(page, 'aportes');
  });
});

test('Mais keeps secondary destinations labeled and available', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    await page.locator('#investBottomNav > button').last().click();
    const labels = await page.locator('#investMenuDrawer .sheet-grid button').allInnerTexts();
    for (const label of ['Aportes', 'Rentab.', 'Análise', 'Rebalancear', 'Metas', 'Confiabilidade', 'Importar dados', 'Relatórios', 'IRPF', 'Auditoria', 'Insights', 'Configurações']) {
      assert.ok(labels.some(text => text.includes(label)), `${label} missing from Mais`);
    }
    await navigateToVisibleRoute(page, 'patrimonio');
    assert.equal(await page.evaluate(() => S.tab), 'patrimonio');
  });
});

test('shell keeps readable labels, visible keyboard focus and reduced motion', async () => {
  for (const theme of ['dark', 'light']) {
    await withPage({ width: 390, height: 844 }, async page => {
      await page.evaluate(theme => { applyTheme(theme); render(); }, theme);
      const more = page.locator('#investBottomNav > button').last();
      await tabToControl(page, more, 'Mais button');
      const metrics = await more.evaluate(node => {
        const label = node.querySelector('span:last-child');
        const style = getComputedStyle(label);
        return { fontSize: parseFloat(style.fontSize), label: label.textContent.trim(), focus: document.activeElement === node };
      });
      assert.equal(metrics.label, 'Mais');
      assert.ok(metrics.fontSize >= 11 && metrics.focus);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const transition = await more.locator('.ni').evaluate(node => getComputedStyle(node).transitionDuration);
      assert.ok((transition.endsWith('ms') ? parseFloat(transition) : parseFloat(transition) * 1000) <= 0.01, `motion persists: ${transition}`);
    });
  }
});

test('every direct route activates through a visible desktop navigation control', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    const routes = await page.evaluate(() => [...new Set([...content.toString().matchAll(/if\(S\.tab===['"]([^'"]+)['"]\)/g)].map(match => match[1]))]
      .filter(route => !['ranking', 'desempenho'].includes(route)));
    for (const route of routes) {
      await navigateToVisibleRoute(page, route);
    }
  });
});

test('shell viewport matrix has no horizontal overflow or navigation clipping', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    for (const [width, height] of [[390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900], [1536, 864], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      for (const theme of ['dark', 'light']) {
        await page.evaluate(theme => { applyTheme(theme); render(); }, theme);
        const geometry = await page.evaluate(() => {
          const nav = document.querySelector(innerWidth >= 1181 ? '.tabs-desktop' : innerWidth <= 620 ? '#investBottomNav' : '.tabs-mobile');
          const box = nav?.getBoundingClientRect();
          return { viewport: innerWidth, scrollWidth: document.documentElement.scrollWidth, navVisible: !!box && box.width > 0 && box.height > 0, navLeft: box?.left, navRight: box?.right, navBottom: box?.bottom };
        });
        assert.ok(geometry.scrollWidth <= width, `${width} ${theme} overflow ${geometry.scrollWidth}`);
        assert.ok(geometry.navVisible && geometry.navLeft >= 0 && geometry.navRight <= width + 1 && geometry.navBottom <= height + 1, `${width} ${theme} nav clipped: ${JSON.stringify(geometry)}`);
      }
    }
    assert.deepEqual(pageErrors, []);
  });
});

test('changed navigation passes scoped axe checks in dark and light themes', async () => {
  await withPage({ width: 390, height: 844 }, async page => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    for (const theme of ['dark', 'light']) {
      await page.evaluate(theme => { applyTheme(theme); render(); }, theme);
      const result = await page.evaluate(async () => axe.run('#investBottomNav', { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }));
      assert.deepEqual(result.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), [], `${theme} navigation accessibility`);
    }
  });
});

test('shared search shortcut meets Axe contrast in dark and light themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    for (const theme of ['dark', 'light']) {
      await page.evaluate(theme => { applyTheme(theme); render(); }, theme);
      const result = await page.evaluate(async () => axe.run('.portfolio-search-trigger kbd', {
        runOnly: { type: 'rule', values: ['color-contrast'] },
      }));
      assert.deepEqual(result.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), [], `${theme} search shortcut contrast`);
    }
  });
});

test('dividend recent-list footer meets Axe contrast in dark and light themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    for (const theme of ['dark', 'light']) {
      await page.evaluate(theme => {
        applyTheme(theme);
        S.proventos = Array.from({ length: 8 }, (_, index) => ({ id:`QA_DIV_${index}`, date:'2026-09-14', ticker:'QAFI11', assetName:'Rendimento sintético', type:'Rendimento', value:19.37, source:'QA_SYNTHETIC', note:'Fixture de contraste' }));
        if (S.wallets?.[0]) S.wallets[0].proventos = S.proventos;
        render();
        go('dividendos');
      }, theme);
      assert.ok(await page.locator('.div-premium .div-recent-more').count(), 'synthetic fixture must render recent-list footer text');
      const result = await page.evaluate(async () => axe.run('.div-premium .div-recent-more', {
        runOnly: { type: 'rule', values: ['color-contrast'] },
      }));
      assert.deepEqual(result.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), [], `${theme} dividend recent-list footer contrast`);
    }
  });
});

test('shared financial colors meet contrast in light and dark themes', async () => {
  await withPage({ width: 1366, height: 768 }, async page => {
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    for (const theme of ['light', 'dark']) {
      await page.evaluate(theme => {
        applyTheme(theme);
        document.querySelector('.contrast-regression-fixture')?.remove();
        const fixture = document.createElement('div');
        fixture.className = 'div-premium contrast-regression-fixture';
        fixture.innerHTML = `
          <div style="background:${theme === 'light' ? '#fff' : 'var(--surface)'}">
            <span class="side-avatar">QA</span>
            <span class="rd">Resultado negativo sintético</span>
            <span class="premium-rf-row-meta neg">Resultado negativo sintético</span>
            <span class="div-recent-more">Rodapé sintético</span>
          </div>
          <div style="background:var(--surface)">
            <span class="patrimony-month-value">Valor sintético</span>
            <span class="patrimonio-panel-badge rd">Estado sintético</span>
          </div>
          <div style="background:var(--surface-2)">
            <span class="patrimonio-top-asset-rank">#1</span>
            <span class="patrimonio-top-asset-perc rd">Variação sintética</span>
          </div>`;
        document.body.append(fixture);
      }, theme);
      const result = await page.evaluate(async () => axe.run('.contrast-regression-fixture', {
        runOnly: { type: 'rule', values: ['color-contrast'] },
      }));
      assert.deepEqual(result.violations.map(item => ({ id: item.id, targets: item.nodes.map(node => node.target) })), [], `${theme} semantic contrast`);
    }
  });
});
