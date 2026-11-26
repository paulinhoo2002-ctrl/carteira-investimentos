const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyV289VisualFixture } = require('./helpers/v289-visual-fixtures');
const { navigateToVisibleRoute, openDisclosureByUser } = require('./helpers/grouped-navigation');

for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) {
  test(`Dividendos: cobertura desconhecida nunca vira zero (${viewport.width})`, async () => {
    const root = path.join(__dirname, '..');
    const server = await startLocalHttpServer(root);
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
    try {
      const page = await browser.newPage({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
      const firebase = [], errors = [];
      page.on('request', req => { if (/firestore|firebaseio|identitytoolkit|securetoken/.test(req.url())) firebase.push(req.url()); });
      page.on('pageerror', err => errors.push(err.message));
      await page.goto(server.url + '&testReadOnly=1', { waitUntil: 'networkidle' });
      await applyV289VisualFixture(page, 'baseline');
      await page.evaluate(() => {
        const year = new Date().getFullYear() - 1;
        S.proventos = [{ id: 'QA_COVERAGE', ticker: 'QAFI11', type: 'Rendimento', date: `${year}-01-10`, value: 100, state: 'PAID', source: 'QA_SYNTHETIC' }];
        render();
      });
      await navigateToVisibleRoute(page, 'dividendos');
      const incomeSummary = page.locator('details.dividend-secondary-disclosure');
      await openDisclosureByUser(incomeSummary);
      const intelligence = page.locator('.v253-income-intelligence');
      const coverageStatus = intelligence.locator('.div-premium-status');
      assert.equal(await coverageStatus.isVisible(), true);
      assert.match(await coverageStatus.innerText(), /Cobertura mensal não confirmada/);
      const statusBounds = await coverageStatus.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const parent = element.parentElement.getBoundingClientRect();
        return { left: rect.left, right: rect.right, parentLeft: parent.left, parentRight: parent.right };
      });
      assert.ok(statusBounds.left >= statusBounds.parentLeft - 1 && statusBounds.right <= statusBounds.parentRight + 1, 'coverage status stays inside the panel header');
      assert.doesNotMatch(await intelligence.locator('.v253-income-head').innerText(), /Cobertura completa/);
      if (viewport.width >= 641) assert.match(await intelligence.locator('.premium-panel-sub').innerText(), /cobertura mensal não foi confirmada/);
      await page.getByRole('button', { name: 'Histórico', exact: true }).click();
      await page.getByRole('button', { name: 'Matriz', exact: true }).click();
      const matrix = page.locator('.div-mat-table');
      await matrix.waitFor();
      assert.match(await matrix.textContent(), /—/);
      assert.equal(await matrix.locator('td.mat-zero').count(), 0);
      assert.match(await matrix.locator('.mat-mean').textContent(), /—/);
      assert.match(await matrix.locator('.mat-year').textContent(), /0\/12 completos/);
      assert.ok(await matrix.locator('[title="Cobertura de dados não confirmada para este mês."]').count() >= 11);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      assert.equal(overflow, false);
      const out = path.join(root, '.qa-state/v333/month-coverage');
      await fs.mkdir(out, { recursive: true });
      await page.screenshot({ path: path.join(out, `dividendos-${viewport.width}.png`), fullPage: true });
      await matrix.scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, `matriz-${viewport.width}.png`), fullPage: true });
      await page.getByRole('button', { name: 'Calendário', exact: true }).click();
      const kpiDetails = page.locator('.div-exec-kpis .dividend-executive-kpi-info', { has: page.locator('summary[aria-label="Mais informações sobre Média mensal"]') });
      const coverageSummary = kpiDetails.locator('summary');
      const coverageDetail = kpiDetails.locator('.dividend-executive-kpi-sub');
      assert.equal(await coverageSummary.getAttribute('aria-label'), 'Mais informações sobre Média mensal');
      assert.equal(await coverageDetail.isVisible(), false, 'coverage explanation stays out of the default KPI view');
      const kpiCard = kpiDetails.locator('xpath=..');
      const initialCardHeight = await kpiCard.evaluate(element => element.getBoundingClientRect().height);
      await coverageSummary.press('Enter');
      assert.equal(await coverageDetail.isVisible(), true, 'keyboard opens the coverage explanation');
      assert.match(await coverageDetail.textContent(), /Cobertura confirmada: 0\/12 meses/);
      assert.equal(await kpiCard.evaluate(element => element.getBoundingClientRect().height), initialCardHeight, 'coverage detail must not expand the KPI row');
      assert.equal(await coverageDetail.evaluate(element => getComputedStyle(element).position), 'absolute');
      await coverageSummary.click();
      assert.equal(await coverageDetail.isVisible(), false, 'pointer closes the coverage explanation');
      await coverageSummary.click();
      assert.equal(await coverageDetail.isVisible(), true, 'pointer opens the coverage explanation');
      const kpis = await page.locator('.div-exec-kpis').textContent();
      assert.match(kpis, /Cobertura confirmada: 0\/12 meses/);
      assert.match(kpis, /Projeção anual—ⓘIndisponível · exige 12 meses completos/);
      const result = await page.evaluate(() => dividendAnnualMatrixData([], { '2024-01': { state: 'COMPLETE', fullMonthConfirmed: true, source: 'QA_SYNTHETIC_FULL_MONTH' } })[0]);
      assert.equal(result.months[0].total, 0);
      assert.equal(result.months[1].total, null);
      assert.deepEqual(firebase, []);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
      server.server.closeAllConnections();
      await new Promise(resolve => server.server.close(resolve));
    }
  });
}
