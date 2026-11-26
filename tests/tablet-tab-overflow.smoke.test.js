const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');
const { navigateToVisibleRoute } = require('./helpers/grouped-navigation');

function resolveBrowser() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean).find(candidate => {
    try { fs.accessSync(candidate); return true; } catch { return false; }
  });
}

const mainTabs = [
  { route: 'dashboard', label: 'Dashboard' },
  { route: 'ativos', label: 'Ativos' },
  { route: 'aportes', label: 'Aportes' },
  { route: 'metas', label: 'Metas' },
  { route: 'dividendos', label: 'Dividendos' },
  { route: 'rentabilidade', label: 'Rentabilidade' },
  { route: 'ajudar', label: 'Rebalancear' },
  { route: 'ia', label: 'Insights' },
  { route: 'settings', label: 'Configurações' }
];
const reportGroupItems = ['Relatórios', 'Eventos societários', 'IRPF', 'Auditoria'];

function tabMatchesRoute(tab, route, label) {
  const text = (tab.textContent || '').trim();
  const onclick = tab.getAttribute('onclick') || '';
  const routeKey = route.replace(/'/g, "\\'");
  return text.includes(label) || onclick.includes(`go('${routeKey}')`);
}

const mobileMatchScript = (tabs) => {
  const mobileTabs = [...document.querySelectorAll('.tabs-mobile button.tab')];
  return tabs.map(tab => mobileTabs.some(btn => {
    const text = (btn.textContent || '').trim();
    const onclick = btn.getAttribute('onclick') || '';
    const routeKey = tab.route.replace(/'/g, "\\'");
    return text.includes(tab.label) || onclick.includes(`go('${routeKey}')`);
  }));
};

const viewports = [
  { width: 960, height: 768, label: '960x768', desktopTabs: false },
  { width: 961, height: 768, label: '961x768', desktopTabs: false },
  { width: 1024, height: 768, label: '1024x768', desktopTabs: false },
  { width: 1100, height: 768, label: '1100x768', desktopTabs: false },
  { width: 1180, height: 768, label: '1180x768', desktopTabs: false },
  { width: 1200, height: 768, label: '1200x768', desktopTabs: true },
  { width: 1366, height: 768, label: '1366x768', desktopTabs: true },
];

for (const viewport of viewports) {
  test(`Tabs overflow 1024px - ${viewport.label}`, async () => {
    const executablePath = resolveBrowser();
    assert.ok(executablePath, 'Chrome/Edge nao encontrado para o smoke de tabs');
    const { chromium } = await import('playwright-core');
    const harness = await startLocalHttpServer(path.join(__dirname, '..'));
    const browser = await chromium.launch({ executablePath, headless: true });
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    const errors = [];
    const failures = [];
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
    page.on('requestfailed', request => failures.push(request.url()));

    try {
      await page.goto(harness.url, { waitUntil: 'networkidle' });

      const result = await page.evaluate(() => {
        const desktop = document.querySelector('.tabs-desktop');
        const mobile = document.querySelector('.tabs-mobile');
        const visible = element => {
          if (!element) return false;
          const box = element.getBoundingClientRect();
          return getComputedStyle(element).display !== 'none' && box.width > 0 && box.height > 0;
        };
        return {
          pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
          desktopVisible: visible(desktop),
          mobileVisible: visible(mobile),
          mobileTabLabels: mobile ? [...mobile.querySelectorAll('button.tab')].map(b => b.textContent.trim()) : [],
          groupLabel: mobile ? (mobile.querySelector('details.tab-menu summary.tab') || { textContent: '' }).textContent.trim() : '',
        };
      });

      assert.equal(result.pageOverflow, 0, `pageOverflow deve ser 0 em ${viewport.label}`);
      assert.equal(result.desktopVisible, viewport.desktopTabs, `tabs-desktop esperadas como ${viewport.desktopTabs} em ${viewport.label}`);
      assert.equal(result.mobileVisible, !viewport.desktopTabs, `tabs-mobile esperadas como ${!viewport.desktopTabs} em ${viewport.label}`);

      if (!viewport.desktopTabs) {
        const matches = await page.evaluate(mobileMatchScript, mainTabs);
        for (let i = 0; i < mainTabs.length; i++) {
          assert.ok(matches[i], `tab '${mainTabs[i].label}' (${mainTabs[i].route}) acessivel via tabs-mobile em ${viewport.label}`);
        }
        assert.ok(result.groupLabel.includes('Relatórios'), `grupo 'Relatórios' acessivel via tabs-mobile em ${viewport.label}`);
        const reportGroup = page.locator('.tabs-mobile details.tab-menu');
        const reportSummary = reportGroup.locator(':scope > summary');
        if (!(await reportGroup.evaluate(element => element.open))) await reportSummary.click();
        await page.waitForFunction(() => document.querySelector('.tabs-mobile details.tab-menu')?.open === true);
        assert.equal(await reportGroup.evaluate(element => element.open), true, `grupo Relatórios deve abrir por interação em ${viewport.label}`);
        const groupItems = await reportGroup.locator('.tab-menu-panel button').allInnerTexts();
        assert.equal(groupItems.length, 4, `grupo Relatórios com 4 itens em ${viewport.label}`);
        for (const item of reportGroupItems) {
          assert.ok(groupItems.some(text => text.includes(item)), `item '${item}' do grupo acessivel em ${viewport.label}`);
        }
        await navigateToVisibleRoute(page, 'auditoria');
        assert.equal(await page.evaluate(() => S.tab), 'auditoria', `navegacao via grupo funciona em ${viewport.label}`);
        await page.click('.tabs-mobile button.tab:text("Dividendos")');
        await page.waitForTimeout(60);
        assert.equal(await page.evaluate(() => S.tab), 'dividendos', `navegacao por tab funciona em ${viewport.label}`);
        const settingsTab = page.locator(`.tabs-mobile button.tab[onclick="go('settings')"]`);
        await settingsTab.focus();
        const settingsTabGeometry = await settingsTab.evaluate(element => {
          const item = element.getBoundingClientRect();
          const nav = element.closest('.tabs-mobile').getBoundingClientRect();
          return { left: item.left, right: item.right, navLeft: nav.left, navRight: nav.right };
        });
        assert.ok(settingsTabGeometry.left >= settingsTabGeometry.navLeft - 1 && settingsTabGeometry.right <= settingsTabGeometry.navRight - 24,
          `Configurações deve ficar visível antes da seta de continuação em ${viewport.label}: ${JSON.stringify(settingsTabGeometry)}`);
        await settingsTab.click();
        await page.waitForTimeout(60);
        assert.equal(await page.evaluate(() => S.tab), 'settings', `Configurações acessíveis no tablet em ${viewport.label}`);
      } else {
        const desktopRouteCount = await page.locator('.tabs-desktop [onclick*="go("]').count();
        const desktopGroupCount = await page.locator('.tabs-desktop details.nav-group > summary').count();
        assert.ok(desktopRouteCount >= mainTabs.length + reportGroupItems.length, `destinos desktop mantidos nos grupos em ${viewport.label}: ${desktopRouteCount}`);
        assert.ok(desktopGroupCount >= 2, `grupos desktop recolhíveis disponíveis em ${viewport.label}: ${desktopGroupCount}`);
        await navigateToVisibleRoute(page, 'rentabilidade');
      }

      assert.deepEqual(errors, []);
      assert.deepEqual(failures, []);
    } finally {
      await context.close();
      await browser.close();
      harness.server.close();
    }
  });
}
