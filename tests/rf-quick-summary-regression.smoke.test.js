const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { navigateToVisibleRoute } = require('./helpers/grouped-navigation');

test('selecionar título RF mantém o editor funcional sem resumo opcional', async () => {
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
  });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  try {
    await page.goto(harness.url, { waitUntil: 'networkidle' });
    await page.evaluate(() => restoreLocalTestData());
    await navigateToVisibleRoute(page, 'aportes');
    await page.getByRole('button', { name: '+ Nova movimentação', exact: true }).click();
    await page.locator('.quick-movement-modal').getByRole('button', { name: /Renda Fixa$/ }).click();
    await page.selectOption('#qm-rf-existing-asset', 'rf-cra24');
    await page.getByRole('button', { name: 'Continuar aplicação' }).click();
    assert.ok(await page.locator('#rfmv-rf-cra24-principal').isVisible());
    assert.equal(errors.length, 0, errors.join(' | '));
  } finally {
    await browser.close();
    await new Promise(resolve => harness.server.close(resolve));
  }
});
