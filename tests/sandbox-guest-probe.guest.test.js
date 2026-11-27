'use strict';
// Diagnóstico de boot dentro do guest (SM189.79A.3, Supermissão 34). Não é suíte de regressão.
// Reproduz o início da suíte V215 (mesmo waitUntil e navegação) e grava console, erros de página,
// requisições falhas e o estado da navegação em C:\qa\evidence\probe-v215.json. Não altera o snapshot.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server.js');
const { navigateToVisibleRoute } = require('./helpers/grouped-navigation.js');

const ROOT = path.resolve(__dirname, '..');
const EVIDENCE_DIR = 'C:\\qa\\evidence';

test('diagnóstico de boot do app no guest (console, erros e navegação)', async () => {
  const out = { generatedAt: new Date().toISOString(), node: process.version, viewport: { width: 1920, height: 1080 }, console: [], pageErrors: [], requestFailures: [], steps: [] };
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:\\qa\\runtime\\chromium\\chrome.exe', headless: true });
  try {
    const context = await browser.newContext({ viewport: out.viewport, isMobile: false, hasTouch: false });
    const page = await context.newPage();
    page.on('console', message => { if (out.console.length < 60) out.console.push({ type: message.type(), text: message.text().slice(0, 300) }); });
    page.on('pageerror', error => { if (out.pageErrors.length < 30) out.pageErrors.push(String(error.message).slice(0, 300)); });
    page.on('requestfailed', request => { if (out.requestFailures.length < 60) out.requestFailures.push({ url: request.url().slice(0, 160), failure: request.failure() && request.failure().errorText }); });
    try {
      await page.goto(harness.url, { waitUntil: 'networkidle', timeout: 60000 });
      out.steps.push({ step: 'goto-networkidle', ok: true });
    } catch (error) {
      out.steps.push({ step: 'goto-networkidle', ok: false, error: String(error.message).slice(0, 300) });
    }
    const state = () => page.evaluate(() => ({
      testMode: window.__LOCAL_TEST_MODE__ === true,
      hasGo: typeof go === 'function',
      tabsDesktop: !!document.querySelector('.tabs-desktop'),
      tabsMobile: !!document.querySelector('.tabs-mobile'),
      investBottomNav: !!document.getElementById('investBottomNav'),
      investMenuDrawer: !!document.getElementById('investMenuDrawer'),
      bodyTextLength: document.body ? document.body.innerText.length : -1,
      readyState: document.readyState,
    })).catch(error => ({ error: String(error.message).slice(0, 200) }));
    out.stateAfterLoad = await state();
    try {
      await navigateToVisibleRoute(page, 'renda-fixa');
      out.steps.push({ step: 'navigate-renda-fixa', ok: true });
    } catch (error) {
      out.steps.push({ step: 'navigate-renda-fixa', ok: false, error: String(error.message).slice(0, 300) });
    }
    out.stateAfterNavigation = await state();
    try {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, 'probe-v215-1920.png'), fullPage: false });
      out.steps.push({ step: 'screenshot', ok: true });
    } catch (error) {
      out.steps.push({ step: 'screenshot', ok: false, error: String(error.message).slice(0, 200) });
    }
  } finally {
    await browser.close();
    harness.server.closeAllConnections();
    harness.server.close();
  }
  out.integrity = crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex');
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  fs.writeFileSync(path.join(EVIDENCE_DIR, 'probe-v215.json'), JSON.stringify(out, null, 1));
  assert.ok(out.stateAfterLoad, 'estado registrado');
});
