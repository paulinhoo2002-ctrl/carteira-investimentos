'use strict';

// SM189.79A.3 P0: two synthetic SUZB3 buys through the visible form, then explicit reconciliation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');

const ROOT = path.join(__dirname, '..');

async function openAssetGroup(page, type = 'Ação') {
  const group = page.locator(`.assets-premium-shell details.accordion-category[data-asset-group="${type}"]`);
  await group.waitFor({ state: 'visible' });
  if (!(await group.evaluate(element => element.open))) await group.locator(':scope > summary').click();
  assert.equal(await group.evaluate(element => element.open), true, `grupo ${type} aberto por interação real`);
}

test('SUZB3 P0: duas compras pela interface reconciliam 21 para 36 sem acesso externo', async () => {
  const server = await startLocalHttpServer(ROOT);
  let browser;
  let context;
  try {
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge de QA precisa estar disponível no runtime isolado');
    browser = await chromium.launch({ executablePath, headless: true });
    context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false });
    });
    const page = await context.newPage();
    const outbound = [];
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    const origin = new URL(server.url).origin;
    const evidenceDir = process.env.QA_FILTER_EVIDENCE_DIR;
    if (evidenceDir) {
      assert.equal(path.win32.resolve(evidenceDir).toLowerCase(), 'c:\\qa\\evidence', 'capturas só podem ir para a pasta de evidências isolada');
      await fs.promises.mkdir(evidenceDir, { recursive: true });
    }
    await page.route('**/*', async route => {
      const request = route.request();
      if (new URL(request.url()).origin === origin) return route.continue();
      outbound.push({ method: request.method(), url: request.url() });
      return route.abort();
    });
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && Array.isArray(S.aportes));
    await page.evaluate(() => {
      restoreLocalTestData();
      const active = activeWallet();
      const synthetic = {
        ...active,
        id: 'SM189_79A3_P0_QA',
        name: 'Carteira sintética SM189.79A.3',
        assets: [{ id: 'SUZB3_QA', ticker: 'SUZB3', name: 'SUZB3 sintética', type: 'Ação', sector: 'Papel e celulose', qty: 21, avg_price: 42.85, current_price: 53.44, quoteSource: 'manual', dy: 0 }],
        aportes: [], proventos: [], rfEvents: [], goals: {},
      };
      S.wallets = [{ id: 'SM189_79A3_QA_EMPTY', name: 'Carteira QA vazia', assets: [], aportes: [], proventos: [], rfEvents: [], goals: {} }, synthetic];
      S.activeWalletId = synthetic.id;
      S.assets = synthetic.assets;
      S.aportes = synthetic.aportes;
      S.proventos = synthetic.proventos;
      S.rfEvents = synthetic.rfEvents;
      render();
    });

    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });

    const buy = async ({ date, qty, price }) => {
      await page.locator(".assets-premium-shell > .sh button[onclick=\"openQuickMovement('compra')\"]").click();
      await page.locator('.quick-movement-modal').waitFor({ state: 'visible' });
      await page.locator('#qm-dt').fill(date);
      await page.locator('#qm-ti').fill('SUZB3');
      await page.locator('#qm-qty').fill(String(qty));
      await page.locator('#qm-price').fill(price);
      await page.locator('.quick-movement-modal button.btn.bsv').click();
      try {
        await page.locator('.quick-movement-modal').waitFor({ state: 'detached', timeout: 8000 });
      } catch (error) {
        const state = await page.evaluate(() => ({
          error: S.quickMovementError || null,
          field: S.quickMovementErrorField || null,
          saving: !!S.quickMovementSaving,
          ticker: S.quickMovementDraft?.ticker || null,
          banner: document.querySelector('.quick-movement-error')?.textContent?.trim() || null,
          suzb3Movements: (S.aportes || []).filter(item => item.ticker === 'SUZB3').length,
        }));
        const diag = await page.evaluate(() => {
          const d = window.__QA_DIAG__ || null;
          if (!d) return null;
          const last = d.clickTargets[d.clickTargets.length - 1];
          const btns = [...document.querySelectorAll('.quick-movement-modal button.btn.bsv')].map(b => ({ onclick: b.getAttribute('onclick'), text: b.textContent.trim().slice(0, 40) }));
          return { toasts: d.toasts, saveCalls: d.saveCalls, snapshotOk: d.snapshotOk, renders: d.renders || 0, renderLog: (d.renderLog || []).slice(-15), events: d.events.slice(-30), lastClickTargetConnected: last ? last.isConnected : null, lastClickTargetOnclick: last && last.getAttribute ? last.getAttribute('onclick') : null, saveButtonsNow: btns };
        }).catch(() => null);
        throw new Error(`Quick movement submission did not close: ${JSON.stringify({ state, pageErrors, consoleErrors, diag })}; ${error.message}`);
      }
    };

    // SM189.79A.3 P0 (diagnostico, sem alterar comportamento): observa toasts e chamadas de saveQuickMovement por encaminhamento transparente.
    await page.evaluate(() => {
      window.__QA_DIAG__ = { toasts: [], saveCalls: [], snapshotOk: null, events: [], clickTargets: [] };
      // Diagnostico: registra alvo de pointerdown/click em fase de captura (sem preventDefault nem stopPropagation).
      document.addEventListener('pointerdown', e => { window.__QA_DIAG__.events.push(Math.round(performance.now()) + ' pointerdown:' + (e.target?.tagName || '') + '.' + String(e.target?.className || '').slice(0, 60)); }, true);
      document.addEventListener('pointerup', e => { window.__QA_DIAG__.events.push(Math.round(performance.now()) + ' pointerup:' + (e.target?.tagName || '') + '.' + String(e.target?.className || '').slice(0, 60) + ' connected=' + !!e.target?.isConnected); }, true);
      // Diagnostico: mousedown/click em fase de captura de window (antes do document) e estado do alvo.
      window.addEventListener('mousedown', e => { window.__QA_DIAG__.events.push(Math.round(performance.now()) + ' W-mousedown:' + (e.target?.tagName || '') + ' prevented=' + e.defaultPrevented + ' disabled=' + !!e.target?.disabled); }, true);
      window.addEventListener('click', e => { window.__QA_DIAG__.events.push(Math.round(performance.now()) + ' W-click:' + (e.target?.tagName || '') + ' prevented=' + e.defaultPrevented + ' trusted=' + e.isTrusted); }, true);
      document.addEventListener('mouseup', e => { window.__QA_DIAG__.events.push(Math.round(performance.now()) + ' mouseup:' + (e.target?.tagName || '') + '.' + String(e.target?.className || '').slice(0, 60)); }, true);
      // Diagnostico: registra chamadas de render (somente contagem e instante; repassa a chamada original).
      const origRender = window.render;
      window.render = function (...args) {
        const d = window.__QA_DIAG__;
        d.renders = (d.renders || 0) + 1;
        d.renderLog = (d.renderLog || []).slice(-15).concat([Math.round(performance.now()) + ' render#' + d.renders]);
        return origRender.apply(this, args);
      };
      document.addEventListener('click', e => {
        window.__QA_DIAG__.events.push('click:' + (e.target?.tagName || '') + '.' + String(e.target?.className || '').slice(0, 60) + ' onclick=' + String(e.target?.getAttribute?.('onclick') || '').slice(0, 60));
        window.__QA_DIAG__.clickTargets.push(e.target);
      }, true);
      const origToast = window.toast;
      window.toast = function (...args) { window.__QA_DIAG__.toasts.push(String(args[0]).slice(0, 160)); return origToast.apply(this, args); };
      const origSave = window.saveQuickMovement;
      window.saveQuickMovement = function (...args) {
        const entry = { before: { saving: !!S.quickMovementSaving, open: !!S.quickMovementOpen, error: S.quickMovementError || null, quarantined: S._financialWriteQuarantined === true, persistenceFailure: (typeof persistenceFailure !== 'undefined' && persistenceFailure) ? String(persistenceFailure.kind || '') : null } };
        window.__QA_DIAG__.snapshotOk = !!snapshotFinancialImportState(['aportes', 'proventos', 'assets', 'wallets', 'activeWalletId', 'learnMeta']);
        const result = origSave.apply(this, args);
        entry.after = { saving: !!S.quickMovementSaving, open: !!S.quickMovementOpen, error: S.quickMovementError || null, errorField: S.quickMovementErrorField || null, aportes: (S.aportes || []).filter(item => item.ticker === 'SUZB3').length };
        window.__QA_DIAG__.saveCalls.push(entry);
        return result;
      };
    });
    await buy({ date: '2026-08-05', qty: 21, price: '42,85' });
    await buy({ date: '2026-08-14', qty: 15, price: '42,33' });
    const before = await page.evaluate(() => ({
      movements: S.aportes.filter(item => item.ticker === 'SUZB3').map(item => {
        const date = String(item.date || '');
        const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
        return { id: String(item.id), date: br ? `${br[3]}-${br[2]}-${br[1]}` : date, qty: Number(item.qty), price: Number(item.price) };
      }),
      position: S.assets.find(item => item.ticker === 'SUZB3')?.qty,
      pending: reconAssetState(S.assets.find(item => item.ticker === 'SUZB3'))?.status,
    }));
    assert.equal(before.movements.length, 2, 'duas compras submetidas pelo formulário');
    assert.deepEqual([...before.movements].sort((a, b) => a.date.localeCompare(b.date)).map(item => [item.date, item.qty, Math.round(item.price * 100)]), [
      ['2026-08-05', 21, 4285], ['2026-08-14', 15, 4233],
    ]);
    assert.equal(before.position, 21, 'posição sem prova não deve aumentar automaticamente');

    await openAssetGroup(page);
    const reconciliation = page.locator('.recon-chip[data-ticker="SUZB3"]');
    await reconciliation.waitFor({ state: 'visible' });
    await reconciliation.click();
    const orderedIds = [...before.movements].sort((a, b) => a.date.localeCompare(b.date)).map(item => item.id);
    await page.locator(`[data-recon-inc="${orderedIds[0]}"]`).check();
    await page.locator(`[data-recon-app="${orderedIds[1]}"]`).check();
    await page.locator('#recon-complete-history').check();
    await page.locator('#recon-ack').check();
    await page.locator('#recon-confirm').click();
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 36);

    const result = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      const totalCost = asset.reconciliationBaseline.totalCost;
      const currentValue = assetCurrentValue(asset);
      const resultValue = currentValue - totalCost;
      return {
        qty: asset.qty,
        totalCost,
        avgExact: asset.avg_price,
        quote: asset.current_price,
        currentValue,
        resultValue,
        returnPct: resultValue / totalCost * 100,
        status: reconAssetState(asset).status,
        incorporatedIds: asset.reconciliationBaseline.incorporatedMovementIds,
      };
    });
    assert.equal(result.qty, 36);
    assert.equal(Math.round(result.totalCost * 100), 153480);
    assert.ok(Math.abs(result.avgExact - (1534.8 / 36)) < 1e-10);
    assert.equal(result.quote, 53.44);
    assert.equal(Math.round(result.currentValue * 100), 192384);
    assert.equal(Math.round(result.resultValue * 100), 38904);
    assert.ok(Math.abs(result.returnPct - 25.35) < 0.01);
    assert.equal(result.status, 'CONSISTENT');
    assert.equal(result.incorporatedIds.length, 2);
    await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
    await page.locator('.aporte-history-card').first().waitFor({ state: 'visible' });
    if (evidenceDir) {
      await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-two-purchases.png'), fullPage: true });
    }
    const firstPurchase = page.locator('.aporte-history-card').filter({ hasText: '42,85' }).first();
    await firstPurchase.getByRole('button', { name: 'Editar movimentação' }).click();
    await page.locator('#p-ti').fill('VALE3');
    await page.getByRole('button', { name: 'Salvar edição' }).click();
    await page.getByText('Não é possível trocar o ticker de uma movimentação incorporada', { exact: false }).waitFor({ state: 'visible' });
    const crossTicker = await page.evaluate(() => ({
      movement: S.aportes.find(item => String(item.id) === String(S.editPId)),
      position: S.assets.find(item => item.ticker === 'SUZB3'),
      editOpen: S.showP,
    }));
    assert.equal(crossTicker.movement?.ticker, 'SUZB3', 'edição entre tickers é recusada sem mutar o lançamento');
    assert.equal(crossTicker.position?.qty, 36, 'posição incorporada permanece inalterada');
    assert.equal(crossTicker.editOpen, true, 'formulário permanece aberto para correção consciente');
    await page.getByRole('button', { name: 'Cancelar' }).click();
    if (evidenceDir) {
      await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
      await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
      await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-assets-36.png'), fullPage: true });
    }
    const storage = await page.evaluate(() => ({
      isolated: localStorage.getItem('civ5__localtest'),
      production: localStorage.getItem('civ5'),
    }));
    assert.ok(storage.isolated && storage.isolated.includes('SUZB3'), 'posição e movimentos persistiram na chave QA isolada');
    assert.equal(storage.production, null, 'a chave financeira padrão não foi tocada');
    await page.reload({ waitUntil: 'networkidle' });
    const recovered = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return {
        qty: asset?.qty,
        cost: asset?.reconciliationBaseline?.totalCost,
        status: asset && reconAssetState(asset).status,
        ids: asset?.reconciliationBaseline?.incorporatedMovementIds,
        buys: S.aportes.filter(item => item.ticker === 'SUZB3').length,
      };
    });
    assert.equal(recovered.qty, 36, 'boot restaura 36 ações após reload');
    assert.equal(Math.round(recovered.cost * 100), 153480, 'boot restaura custo R$ 1.534,80');
    assert.equal(recovered.status, 'CONSISTENT');
    assert.deepEqual(recovered.ids, ['7000', '7001']);
    assert.equal(recovered.buys, 2, 'reload não duplica lançamentos');

    await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
    await page.evaluate(() => {
      const imported = S.aportes.find(item => item.ticker === 'SUZB3' && Number(item.qty) === 15 && Number(item.price) === 42.33);
      imported.totalValue = 634.95;
      imported.value = 634.95;
      save();
    });
    const secondPurchase = page.locator('.aporte-history-card').filter({ hasText: '14/08/2026' });
    await secondPurchase.getByRole('button', { name: 'Editar movimentação' }).click();
    await page.locator('#p-qt').waitFor({ state: 'visible' });
    await page.locator('#p-qt').fill('16');
    await page.locator('.ap-form-actions button.btn.bsv').click();
    await page.locator('#p-qt').waitFor({ state: 'detached' });
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 37);
    const edited = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      const movement = S.aportes.find(item => item.ticker === 'SUZB3' && Number(item.qty) === 16 && Number(item.price) === 42.33);
      const reportRow = aporteExtractRows().find(row => String(row.id) === String(movement?.id));
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, movements: S.aportes.filter(item => item.ticker === 'SUZB3').length, totalValue: movement?.totalValue, value: movement?.value, rowTotal: reportRow?.total, contributionTotal: aporteInvestmentStats(S.aportes).total };
    });
    assert.equal(edited.qty, 37, 'edição da compra incorporada recalcula a posição');
    assert.equal(Math.round(edited.cost * 100), 157713, 'custo é recalculado a partir das compras editadas');
    assert.equal(edited.status, 'CONSISTENT');
    assert.equal(edited.movements, 2);
    assert.equal(edited.totalValue, undefined, 'total importado obsoleto é descartado após edição');
    assert.equal(edited.value, undefined, 'valor agregado importado obsoleto é descartado após edição');
    assert.equal(Math.round(edited.rowTotal * 100), 67728, 'linha de lançamentos usa quantidade × preço editados');
    assert.equal(Math.round(edited.contributionTotal * 100), 157713, 'resumo de aportes usa o total recalculado');
    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
    if (evidenceDir) await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-after-edit.png'), fullPage: true });

    await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
    const editedPurchase = page.locator('.aporte-history-card').filter({ hasText: '14/08/2026' });
    page.once('dialog', dialog => dialog.accept());
    await editedPurchase.getByRole('button', { name: 'Excluir lançamento' }).click();
    await page.waitForFunction(() => S.aportes.filter(item => item.ticker === 'SUZB3').length === 1 && S.assets.find(item => item.ticker === 'SUZB3')?.qty === 21);
    const deleted = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, ids: asset?.reconciliationBaseline?.incorporatedMovementIds, movements: S.aportes.filter(item => item.ticker === 'SUZB3').length };
    });
    assert.equal(deleted.qty, 21, 'exclusão pela tela Lançamentos recalcula a posição');
    assert.equal(Math.round(deleted.cost * 100), 89985);
    assert.equal(deleted.status, 'CONSISTENT');
    assert.deepEqual(deleted.ids, ['7000']);
    assert.equal(deleted.movements, 1);
    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
    if (evidenceDir) await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-after-delete.png'), fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    const afterDeleteReload = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      const movement = S.aportes.find(item => item.ticker === 'SUZB3' && Number(item.qty) === 16 && Number(item.price) === 42.33);
      const reportRow = aporteExtractRows().find(row => String(row.id) === String(movement?.id));
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, movements: S.aportes.filter(item => item.ticker === 'SUZB3').length, totalValue: movement?.totalValue, value: movement?.value, rowTotal: reportRow?.total, contributionTotal: aporteInvestmentStats(S.aportes).total };
    });
    assert.equal(afterDeleteReload.qty, 21, 'exclusão persiste após reload');
    assert.equal(Math.round(afterDeleteReload.cost * 100), 89985);
    assert.equal(afterDeleteReload.status, 'CONSISTENT');
    assert.equal(afterDeleteReload.movements, 1);

    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
    await buy({ date: '2026-08-14', qty: 15, price: '42,33' });
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 36);
    const sell = async ({ date, qty, price }) => {
      await page.locator('.asset-quick-sell:visible').first().click();
      await page.locator('.quick-movement-modal').waitFor({ state: 'visible' });
      await page.locator('#qm-dt').fill(date);
      await page.locator('#qm-ti').fill('SUZB3');
      await page.locator('#qm-qty').fill(String(qty));
      await page.locator('#qm-price').fill(price);
      await page.locator('.quick-movement-modal button.btn.bsv').click();
      await page.locator('.quick-movement-modal').waitFor({ state: 'detached' });
    };
    const resolveSale = async (date, expectedDisplayedResult) => {
      await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
      const saleCard = page.locator('.aporte-history-card').filter({ hasText: date });
      await saleCard.getByRole('button', { name: 'Revisar venda' }).click();
      const reviewText = (await page.locator('#recon-dialog').innerText()).replace(/\u00a0/g, ' ');
      assert.match(reviewText, new RegExp(`Resultado realizado\\s*R\\$\\s*${expectedDisplayedResult}`), 'a revisão da venda exibe o resultado confirmado');
      await page.locator('#recon-sale-ack').check();
      await page.locator('#recon-sale-confirm').click();
      await page.locator('#recon-dialog').waitFor({ state: 'hidden' });
    };

    await sell({ date: '2026-08-20', qty: 10, price: '45,00' });
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 36 && S.aportes.some(item => item.ticker === 'SUZB3' && item.reconciliationStatus === 'PENDING_RECONCILIATION'));
    await page.evaluate(() => {
      const sale = S.aportes.find(item => item.ticker === 'SUZB3' && item.operation === 'venda' && item.reconciliationStatus === 'PENDING_RECONCILIATION');
      sale.fees = 0.25;
      save();
    });
    await resolveSale('20/08/2026', '23,42');
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 26);
    const partialSale = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, realizedGross: reconAssetState(asset).realized, fee: S.aportes.find(item => item.ticker === 'SUZB3' && item.operation === 'venda')?.fees };
    });
    assert.equal(partialSale.qty, 26);
    assert.equal(Math.round(partialSale.cost * 100), 110847);
    assert.equal(Math.round(partialSale.realizedGross * 100), 2367, 'histórico preserva o resultado bruto antes das taxas');
    assert.equal(partialSale.fee, 0.25, 'taxa conhecida da venda importada permanece registrada');
    assert.equal(partialSale.status, 'CONSISTENT');
    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
    if (evidenceDir) await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-partial-sale.png'), fullPage: true });

    await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
    const saleToEdit = page.locator('.aporte-history-card').filter({ hasText: '20/08/2026' });
    await saleToEdit.getByRole('button', { name: 'Editar movimentação' }).click();
    await page.locator('#p-qt').fill('8');
    await page.locator('.ap-form-actions button.btn.bsv').click();
    await page.waitForFunction(() => S.aportes.some(item => item.ticker === 'SUZB3' && item.qty === 8 && item.reconciliationStatus === 'PENDING_RECONCILIATION'));
    await resolveSale('20/08/2026', '18,68');
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 28);
    const editedSale = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, realizedGross: asset && reconAssetState(asset).realized, fee: S.aportes.find(item => item.ticker === 'SUZB3' && item.operation === 'venda')?.fees };
    });
    assert.equal(editedSale.qty, 28);
    assert.equal(Math.round(editedSale.cost * 100), 119373);
    assert.equal(Math.round(editedSale.realizedGross * 100), 1893, 'histórico preserva o resultado bruto antes das taxas');
    assert.equal(editedSale.fee, 0.25, 'edição da venda pela interface preserva a taxa conhecida');
    assert.equal(editedSale.status, 'CONSISTENT');

    const editedSaleCard = page.locator('.aporte-history-card').filter({ hasText: '20/08/2026' });
    page.once('dialog', dialog => dialog.accept());
    await editedSaleCard.getByRole('button', { name: 'Excluir lançamento' }).click();
    await page.waitForFunction(() => S.aportes.filter(item => item.ticker === 'SUZB3').length === 2 && S.assets.find(item => item.ticker === 'SUZB3')?.qty === 36);
    const deletedSale = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status };
    });
    assert.equal(deletedSale.qty, 36);
    assert.equal(Math.round(deletedSale.cost * 100), 153480);
    assert.equal(deletedSale.status, 'CONSISTENT');
    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });

    await sell({ date: '2026-08-25', qty: 36, price: '44,00' });
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 36 && S.aportes.filter(item => item.ticker === 'SUZB3' && item.reconciliationStatus === 'PENDING_RECONCILIATION').length === 1);
    await resolveSale('25/08/2026', '49,20');
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 0);
    const fullSale = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, realized: reconAssetState(asset).realized };
    });
    assert.equal(fullSale.qty, 0);
    assert.equal(Math.round(fullSale.cost * 100), 0);
    assert.equal(Math.round(fullSale.realized * 100), 4920, 'venda total reproduz o custo médio da posição de 36 ações');
    assert.equal(fullSale.status, 'CONSISTENT');
    await page.getByRole('button', { name: 'Lançamentos', exact: true }).first().click();
    await page.locator('.aporte-history-card').first().waitFor({ state: 'visible' });
    if (evidenceDir) await page.screenshot({ path: path.join(evidenceDir, 'p0-suzb3-total-sale.png'), fullPage: true });
    assert.deepEqual(outbound.filter(item => /firebase|firestore|identitytoolkit/i.test(item.url)), [], 'nenhuma chamada para Firebase/produção');
    assert.deepEqual(outbound.filter(item => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(item.method)), [], 'nenhuma escrita de rede');

  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    await new Promise(resolve => server.server.close(resolve));
  }
});

test('SUZB3 P0: posição importada com venda parcial só fica consistente após replay completo confirmado', async () => {
  const server = await startLocalHttpServer(ROOT);
  let browser;
  let context;
  try {
    const executablePath = resolveChromePath();
    assert.ok(executablePath, 'Chrome/Edge de QA precisa estar disponível no runtime isolado');
    browser = await chromium.launch({ executablePath, headless: true });
    context = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 });
    await context.addInitScript(() => {
      Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false });
    });
    const page = await context.newPage();
    const origin = new URL(server.url).origin;
    const outbound = [];
    await page.route('**/*', route => {
      const request = route.request();
      if (new URL(request.url()).origin === origin) return route.continue();
      outbound.push({ method: request.method(), url: request.url() });
      return route.abort();
    });
    await page.goto(server.url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof S !== 'undefined' && Array.isArray(S.aportes));
    await page.evaluate(() => {
      restoreLocalTestData();
      const active = activeWallet();
      const history = [
        { id: 'SUZB3_IMPORT_BUY_1', ticker: 'SUZB3', operation: 'compra', date: '2026-08-05', qty: 21, price: 42.85, type: 'Ação' },
        { id: 'SUZB3_IMPORT_BUY_2', ticker: 'SUZB3', operation: 'compra', date: '2026-08-14', qty: 15, price: 42.33, type: 'Ação' },
        { id: 'SUZB3_IMPORT_SALE_1', ticker: 'SUZB3', operation: 'venda', date: '2026-08-20', qty: 10, price: 45, type: 'Ação' },
      ];
      const cost = 1108.47;
      const imported = {
        ...active,
        id: 'SM189_79A3_P0_IMPORTED_QA',
        name: 'Carteira sintética importada SM189.79A.3',
        assets: [{ id: 'SUZB3_IMPORTED_QA', ticker: 'SUZB3', name: 'SUZB3 sintética', type: 'Ação', qty: 26, avg_price: cost / 26, avg_exact: cost / 26, current_price: 53.44, quoteSource: 'manual', dy: 0, source: 'manual' }],
        aportes: history, proventos: [], rfEvents: [], goals: {},
      };
      S.wallets = [imported];
      S.activeWalletId = imported.id;
      S.assets = imported.assets;
      S.aportes = imported.aportes;
      S.proventos = imported.proventos;
      S.rfEvents = imported.rfEvents;
      render();
    });
    await page.getByRole('button', { name: 'Ativos', exact: true }).first().click();
    await page.locator('.assets-premium-shell').waitFor({ state: 'visible' });
    await openAssetGroup(page);
    const reconciliation = page.locator('.recon-chip[data-ticker="SUZB3"]');
    await reconciliation.waitFor({ state: 'visible' });
    await reconciliation.click();
    for (const id of ['SUZB3_IMPORT_BUY_1', 'SUZB3_IMPORT_BUY_2', 'SUZB3_IMPORT_SALE_1']) {
      await page.locator(`[data-recon-inc="${id}"]`).check();
    }
    await page.locator('#recon-complete-history').check();
    await page.locator('#recon-ack').check();
    await page.locator('#recon-confirm').click();
    await page.waitForFunction(() => S.assets.find(item => item.ticker === 'SUZB3')?.qty === 26);
    const result = await page.evaluate(() => {
      const asset = S.assets.find(item => item.ticker === 'SUZB3');
      return { qty: asset?.qty, cost: asset?.reconciliationBaseline?.totalCost, status: asset && reconAssetState(asset).status, proofCount: asset?.reconciliationBaseline?.historyProof?.events?.length };
    });
    assert.deepEqual(result, { qty: 26, cost: 1108.47, status: 'CONSISTENT', proofCount: 3 });
    assert.ok(outbound.every(item => item.method === 'GET' && new URL(item.url).hostname === 'fonts.googleapis.com'), 'somente fontes estáticas são solicitadas; o route handler aborta qualquer origem externa');
    assert.deepEqual(outbound.filter(item => /firebase|firestore|identitytoolkit/i.test(item.url)), [], 'nenhuma chamada para Firebase/produção');
    assert.deepEqual(outbound.filter(item => ['POST', 'PUT', 'PATCH', 'DELETE'].includes(item.method)), [], 'nenhuma escrita de rede');
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    await new Promise(resolve => server.server.close(resolve));
  }
});
