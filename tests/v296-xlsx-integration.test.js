const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyV289VisualFixture } = require('./helpers/v289-visual-fixtures');

const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const XLSX_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'import-center', 'v296-synthetic-b3-movements.xlsx');
async function createApp({ xlsxMode = 'network' } = {}) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: CHROME, headless: true });
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => requests.push(request.url()));
  try {
    if (xlsxMode === 'network-failure') await page.route('**/xlsx.full.min.js*', route => route.abort());
    if (xlsxMode === 'missing-library') await page.route('**/xlsx.full.min.js*', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* synthetic script without XLSX */' }));
    if (xlsxMode === 'missing-library') await page.addInitScript(() => {
      const descriptor=Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype,'integrity');
      Object.defineProperty(HTMLScriptElement.prototype,'integrity',{configurable:true,get(){return descriptor.get.call(this);},set(value){descriptor.set.call(this,this.src.includes('xlsx.full.min.js')?'':value);}});
    });
    await page.goto(harness.url, { waitUntil: 'networkidle' });
    await applyV289VisualFixture(page, 'baseline');
    await openImportCenter(page);
    await page.evaluate(() => {
      const active = activeWallet();
      const testWallet = { ...active, id: 'QA_WALLET_XLSX', name: 'Carteira sintética XLSX', assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals };
      const primaryWallet = { id: 'QA_WALLET_PRIMARY', name: 'Carteira principal sintética', assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} };
      S.wallets = [primaryWallet, testWallet];
      S.activeWalletId = testWallet.id;
      window.__v296SaveCalls = 0;
      window.__v296OriginalSave = window.save;
      window.save = function (...args) {
        window.__v296SaveCalls += 1;
        return window.__v296OriginalSave.apply(this, args);
      };
      window.__v296XlsxReadCalls = 0;
      window.__v296SheetExtractionCalls = 0;
      S.aportes.push({ id: 'QA_XLSX_EXISTING_DUPLICATE', date: '2026-09-15', ticker: 'QAAA3', qty: 2, price: 10, operation: 'compra' });
      window.__v296StorageBefore = JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));
      window.__v296FinancialStateBefore = JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals });
    });
    return { browser, context, page, harness, errors, requests };
  } catch (error) {
    await browser.close();
    harness.server.closeAllConnections();
    harness.server.close();
    throw error;
  }
}

async function openImportCenter(page) {
  // SM189.72: o item fica no grupo Mais, recolhido por padrão; abre o grupo se necessário.
  const mais = page.locator('nav.tabs-desktop details[data-nav-group="mais"]');
  if (await mais.count() && !(await mais.evaluate(d => d.open))) await mais.locator('> summary').click();
  await page.getByRole('button', { name: 'Importar dados', exact: true }).click();
}

async function closeApp(app) {
  await app.browser.close();
  app.harness.server.closeAllConnections();
  app.harness.server.close();
}

async function instrumentLoadedXlsx(page) {
  await page.evaluate(async () => {
    await ensureXLSX();
    const originalRead = XLSX.read;
    XLSX.read = function (...args) { window.__v296XlsxReadCalls += 1; return originalRead.apply(this, args); };
    const originalSheetToJson = XLSX.utils.sheet_to_json;
    XLSX.utils.sheet_to_json = function (...args) { window.__v296SheetExtractionCalls += 1; return originalSheetToJson.apply(this, args); };
  });
}

async function assertXlsxLoadFailure(mode, code) {
  const app = await createApp({ xlsxMode: mode });
  try {
    await app.page.evaluate(() => {
      window.__v296SaveCalls = 0;
      window.__v296OriginalSave = window.save;
      window.save = function (...args) { window.__v296SaveCalls += 1; return window.__v296OriginalSave.apply(this, args); };
      window.__v296Before = JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals });
      window.__v296StorageBefore = JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));
    });
    await selectAndParse(app, {
      name: 'QA_XLSX_SYNTHETIC_load_failure.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: readSyntheticWorkbook(),
    });
    const failed = await app.page.evaluate(() => ({
      status: S.importCenterSession?.result?.status,
      reason: S.importCenterSession?.result?.reason,
      error: S.importCenterSession?.result?.error?.message || '',
      saveCalls: window.__v296SaveCalls,
      before: window.__v296Before,
      after: JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals }),
      storage: JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])),
    }));
    assert.equal(failed.status, 'FAILED');
    assert.equal(failed.reason, 'FILE_READ_OR_PARSE_FAILED');
    assert.equal(failed.error, code);
    assert.equal(failed.saveCalls, 0);
    assert.equal(failed.after, failed.before);
    assert.equal(failed.storage, await app.page.evaluate(() => window.__v296StorageBefore));
  } finally {
    await closeApp(app);
  }
}

function readSyntheticWorkbook() {
  const buffer = fs.readFileSync(XLSX_FIXTURE);
  assert.equal(buffer.subarray(0, 2).toString(), 'PK', 'fixture must be a ZIP-based XLSX workbook');
  assert.ok(buffer.length > 1000 && buffer.length < 50000, 'synthetic workbook should remain small');
  return buffer;
}

async function selectAndParse(app, file) {
  await app.page.locator('#import-center-file-input').setInputFiles(file);
  const selected = await app.page.evaluate(() => ({
    step: S.importCenterSession?.step,
    status: S.importCenterSession?.result?.status || null,
    fileName: S.importCenterSession?.files?.[0]?.name,
    saveCalls: window.__v296SaveCalls,
  }));
  assert.equal(selected.step, 2);
  assert.equal(selected.status, null, 'selection must not parse or imply commitment');
  assert.equal(selected.fileName, file.name);
  assert.equal(selected.saveCalls, 0);
  await app.page.getByRole('button', { name: 'Ler e abrir revisão' }).click();
  await app.page.waitForFunction(() => S.importCenterSession?.result?.status !== 'PARSING', null, { timeout: 15000 });
}

test('V296: browser loads production SheetJS CDN and decodes synthetic XLSX before protected confirmation', async () => {
  const app = await createApp();
  try {
    await instrumentLoadedXlsx(app.page);
    const workbook = readSyntheticWorkbook();
    await selectAndParse(app, {
      name: 'QA_XLSX_SYNTHETIC_movements_2026-09-17.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: workbook,
    });
    const preview = await app.page.evaluate(() => ({
      status: S.importCenterSession?.result?.status,
      sourceType: S.importCenterSession?.result?.sourceType,
      xlsxVersion: window.XLSX?.version || '',
      recordCount: S.importCenterSession?.result?.recordCount,
      confirmationRequired: S.importCenterSession?.result?.confirmationRequired,
      writeCount: S.importCenterSession?.result?.writeCount,
      readCalls: window.__v296XlsxReadCalls,
      sheetExtractions: window.__v296SheetExtractionCalls,
      items: S.b3MovementReview?.items || [],
      summary: b3MovementSummary(),
      saveCalls: window.__v296SaveCalls,
      storage: JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])),
      financialState: JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals }),
    }));
    assert.equal(preview.status, 'REVIEW_OPEN');
    assert.equal(preview.sourceType, 'B3_MOVEMENTS_XLSX');
    assert.equal(preview.xlsxVersion, '0.18.5', 'the application loader must obtain the production SheetJS runtime');
    assert.equal(preview.recordCount, 2);
    assert.equal(preview.confirmationRequired, true);
    assert.equal(preview.writeCount, 0);
    assert.ok(preview.readCalls > 0, 'real XLSX.read must decode workbook bytes');
    assert.ok(preview.sheetExtractions > 0, 'real SheetJS worksheet extraction must run');
    assert.equal(preview.items.length, 2, 'the incomplete row must not become an accepted zero-valued record');
    assert.equal(preview.summary.duplicates, 1, 'existing synthetic duplicate must remain identified');
    assert.equal(preview.summary.count, 1, 'only the new eligible synthetic row may be selected');
    assert.equal(preview.saveCalls, 0, 'select, parse and preview must not call save');
    assert.equal(preview.storage, await app.page.evaluate(() => window.__v296StorageBefore));
    assert.equal(preview.financialState, await app.page.evaluate(() => window.__v296FinancialStateBefore));
    assert.ok(preview.items.every(item => !Object.hasOwn(item, 'tax') && !Object.hasOwn(item, 'currency') && !Object.hasOwn(item, 'authority')),
      'missing optional tax, currency and authority must remain absent');
    assert.match(await app.page.getByRole('dialog').innerText(), /QAFI11/);
    assert.match(await app.page.locator('.import-safety-result').innerText(), /Registros gravados\s+0/i);

    await app.page.evaluate(() => {
      window.__v296ConfirmCalls = 0;
      window.__v296ConfirmAnswer = false;
      window.__v296Alerts = [];
      window.confirm = () => { window.__v296ConfirmCalls += 1; return window.__v296ConfirmAnswer; };
      window.alert = message => window.__v296Alerts.push(String(message));
      window.__v296ExistingPosition = JSON.stringify(S.assets.filter(asset => asset.ticker === 'QAFI11').map(({ ticker, qty, avg_price, current_price }) => ({ ticker, qty, avg_price, current_price })));
      window.__v296AportesBefore = S.aportes.length;
    });
    await app.page.getByRole('dialog').getByRole('button', { name: 'Aplicar na carteira atual' }).last().click();
    assert.equal(await app.page.evaluate(() => window.__v296ConfirmCalls), 1, 'user can cancel before any ledger write');
    assert.equal(await app.page.evaluate(() => window.__v296SaveCalls), 0, 'cancelled import performs no persistence call');
    assert.equal(await app.page.evaluate(() => S.importCenterSession?.result?.status), 'REVIEW_OPEN');
    assert.equal(await app.page.evaluate(() => S.aportes.length), await app.page.evaluate(() => window.__v296AportesBefore));

    await app.page.evaluate(() => { window.__v296ConfirmAnswer = true; });
    await app.page.getByRole('dialog').getByRole('button', { name: 'Aplicar na carteira atual' }).last().click();
    await app.page.waitForFunction(() => S.importCenterSession?.result?.status === 'IMPORTED', null, { timeout: 10000 });
    const applied = await app.page.evaluate(() => ({
      confirmCalls: window.__v296ConfirmCalls,
      alerts: window.__v296Alerts,
      saveCalls: window.__v296SaveCalls,
      storage: JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])),
      aporteDelta: S.aportes.length - window.__v296AportesBefore,
      newRecord: S.aportes.find(item => item.ticker === 'QAFI11'),
      missingValueWritten: S.aportes.some(item => item.ticker === 'QAZZ3'),
      positionAfter: JSON.stringify(S.assets.filter(asset => asset.ticker === 'QAFI11').map(({ ticker, qty, avg_price, current_price }) => ({ ticker, qty, avg_price, current_price }))),
      reviewOpen: Boolean(S.b3MovementReview),
    }));
    assert.equal(applied.confirmCalls, 2, 'one explicit confirmation per attempt');
    assert.deepEqual(applied.alerts, []);
    assert.ok(applied.saveCalls > 0, 'confirmed ledger import reaches the existing save boundary');
    assert.equal(applied.storage, await app.page.evaluate(() => window.__v296StorageBefore), 'testMode save remains in-memory only');
    assert.equal(applied.aporteDelta, 1, 'only the new eligible synthetic movement enters the ledger');
    assert.equal(applied.newRecord.qty, 1);
    assert.equal(applied.newRecord.price, 15);
    assert.equal(applied.newRecord.totalValue, 15);
    assert.equal(applied.missingValueWritten, false, 'missing price and value stay excluded, not zero-valued');
    assert.equal(applied.positionAfter, await app.page.evaluate(() => window.__v296ExistingPosition), 'incomplete imported coverage does not rewrite the asset position');
    assert.equal(applied.reviewOpen, false, 'successful import closes the review');
    assert.deepEqual(app.requests.filter(url => /(?:firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|firebaseio\.com|firebasestorage\.googleapis\.com)/i.test(url)), []);
    assert.deepEqual(app.errors, []);
  } finally {
    await closeApp(app);
  }
});

test('V296: malformed synthetic XLSX fails visibly without partial write', async () => {
  const app = await createApp();
  try {
    await instrumentLoadedXlsx(app.page);
    await app.page.evaluate(() => {
      window.__v296SaveCalls = 0;
      window.__v296OriginalSave = window.save;
      window.save = function (...args) { window.__v296SaveCalls += 1; return window.__v296OriginalSave.apply(this, args); };
      window.__v296StorageBefore = JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));
      window.__v296FinancialStateBefore = JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals });
    });
    await selectAndParse(app, { name: 'QA_XLSX_SYNTHETIC_malformed.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('PK\x03\x04synthetic invalid workbook') });
    const failed = await app.page.evaluate(() => ({
      status: S.importCenterSession?.result?.status,
      reason: S.importCenterSession?.result?.reason,
      error: S.importCenterSession?.result?.error?.message || '',
      readCalls: window.__v296XlsxReadCalls,
      saveCalls: window.__v296SaveCalls,
      pendingReview: Boolean(S.importCenterSession?.pendingReview),
      storage: JSON.stringify(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])),
      financialState: JSON.stringify({ assets: S.assets, aportes: S.aportes, proventos: S.proventos, rfEvents: S.rfEvents, goals: S.goals }),
      resultText: document.querySelector('.import-review-list')?.innerText || '',
    }));
    assert.equal(failed.status, 'FAILED');
    assert.equal(failed.reason, 'FILE_READ_OR_PARSE_FAILED');
    assert.ok(failed.readCalls > 0, 'malformed workbook must reach the real SheetJS decoder');
    assert.ok(failed.error, 'malformed XLSX error must remain observable');
    assert.equal(failed.pendingReview, false);
    assert.equal(failed.saveCalls, 0);
    assert.match(failed.resultText, /FAILED|FILE_READ_OR_PARSE_FAILED/);
    assert.equal(failed.storage, await app.page.evaluate(() => window.__v296StorageBefore));
    assert.equal(failed.financialState, await app.page.evaluate(() => window.__v296FinancialStateBefore));
    assert.deepEqual(app.requests.filter(url => /(?:firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|firebaseio\.com|firebasestorage\.googleapis\.com)/i.test(url)), []);
    assert.deepEqual(app.errors, []);
  } finally {
    await closeApp(app);
  }
});

test('V296: CDN failure and script without XLSX fail clearly without financial writes', async () => {
  await assertXlsxLoadFailure('network-failure', 'XLSX_LOAD_FAILED');
  await assertXlsxLoadFailure('missing-library', 'XLSX_UNAVAILABLE');
});
