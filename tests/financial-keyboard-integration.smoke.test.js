'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');

function resolveBrowser() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean).find(candidate => {
    try { fs.accessSync(candidate); return true; } catch { return false; }
  });
}

async function openPurchasePage(kind = 'compra') {
  const executablePath = resolveBrowser();
  assert.ok(executablePath, 'Chrome/Edge nao encontrado para o smoke Playwright');
  const harness = await startLocalHttpServer(path.join(__dirname, '..'));
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto(harness.url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof go === 'function' && typeof openQuickMovement === 'function');
  await page.evaluate(kind => openQuickMovement(kind), kind);
  await page.waitForSelector('.quick-movement-modal', { state: 'visible' });
  return { browser, context, page, harness };
}

async function pressDigits(page, digits) {
  for (const digit of digits) {
    await page.locator('#kb-grid .kb-btn', { hasText: digit }).first().click();
  }
}

test('teclado financeiro atualiza display, campo e draft para quantidade', async () => {
  const { browser, context, page, harness } = await openPurchasePage();
  try {
    await page.locator('#qm-qty').click();
    await page.waitForSelector('#financial-keyboard-container', { state: 'visible' });
    await pressDigits(page, ['1', '2', '3', '4']);

    assert.equal(await page.locator('#kb-display').innerText(), '1.234');
    assert.equal(await page.locator('#qm-qty').inputValue(), '1234');
    assert.equal(await page.evaluate(() => S.quickMovementDraft.qty), '1234');
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});

test('valor monetário existente em pt-BR é carregado e cancelamento restaura o original', async () => {
  const { browser, context, page, harness } = await openPurchasePage();
  try {
    await page.locator('#qm-price').fill('25,50');
    await page.locator('#qm-price').click();
    await page.waitForSelector('#financial-keyboard-container', { state: 'visible' });
    assert.equal(await page.locator('#kb-display').innerText(), 'R$25,50');

    await pressDigits(page, ['9']);
    assert.notEqual(await page.locator('#qm-price').inputValue(), '25.5');
    await page.keyboard.press('Escape');

    assert.equal(await page.locator('#qm-price').inputValue(), '25.5');
    assert.equal(await page.evaluate(() => S.quickMovementDraft.price), '25.5');
    assert.equal(await page.locator('#financial-keyboard-container').evaluate(el => getComputedStyle(el).display), 'none');
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});

test('limpar deixa campo e draft vazios, nunca zero', async () => {
  const { browser, context, page, harness } = await openPurchasePage();
  try {
    await page.locator('#qm-price').fill('25,50');
    await page.locator('#qm-price').click();
    await page.waitForSelector('#financial-keyboard-container', { state: 'visible' });
    await page.locator('#kb-clear').click();

    assert.equal(await page.locator('#kb-display').innerText(), '—');
    assert.equal(await page.locator('#qm-price').inputValue(), '');
    assert.equal(await page.evaluate(() => S.quickMovementDraft.price), '');
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});

test('edição de ativo mobile usa pares lado a lado e preserva o desktop', async () => {
  const { browser, context, page, harness } = await openPurchasePage();
  try {
    await page.evaluate(() => closeQuickMovement());
    await page.evaluate(() => {
      const asset = S.assets.find(item => !isRendaFixaAsset(item));
      edA(asset.id);
    });
    await page.waitForSelector('.note-overlay[aria-label="Editar ativo"] .note-body > .fc > .fg', { state: 'visible' });

    const mobile = await page.evaluate(() => {
      const grid = document.querySelector('.note-overlay[aria-label="Editar ativo"] .note-body > .fc > .fg');
      const details = document.querySelector('.note-overlay[aria-label="Editar ativo"] details');
      const modal = document.querySelector('.note-overlay[aria-label="Editar ativo"] .note-modal');
      return {
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        detailsOpen: details ? details.open : null,
        overflowX: modal.scrollWidth - modal.clientWidth,
      };
    });
    assert.equal(mobile.columns, 2);
    assert.equal(mobile.detailsOpen, false);
    assert.equal(mobile.overflowX, 0);

    await page.setViewportSize({ width: 1366, height: 768 });
    const desktopColumns = await page.evaluate(() =>
      getComputedStyle(document.querySelector('.note-overlay[aria-label="Editar ativo"] .note-body > .fc > .fg')).gridTemplateColumns.split(' ').length);
    assert.ok(desktopColumns > 2, `desktop deveria manter múltiplas colunas, recebeu ${desktopColumns}`);
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});

test('modal mobile abre o seletor real de tipo de ativo e aplica a escolha', async () => {
  const { browser, context, page, harness } = await openPurchasePage();
  try {
    await page.locator('#qm-type').dispatchEvent('pointerdown');
    await page.waitForSelector('#mobile-selection-modal-overlay', { state: 'visible' });
    await page.locator('#mobile-selection-modal-overlay .ms-item', { hasText: 'FII' }).click();

    assert.equal(await page.locator('#qm-type').inputValue(), 'FII');
    assert.equal(await page.evaluate(() => S.quickMovementDraft.type), 'FII');
    assert.equal(await page.locator('#mobile-selection-modal-overlay').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'qm-type');
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});

test('cancelar o modal mobile preserva valor e retorna foco ao seletor', async () => {
  const { browser, context, page, harness } = await openPurchasePage('provento');
  try {
    const originalType = await page.locator('#qm-event').inputValue();
    await page.locator('#qm-event').dispatchEvent('pointerdown');
    await page.waitForSelector('#mobile-selection-modal-overlay', { state: 'visible' });
    await page.locator('#mobile-selection-modal-overlay .ms-close').click();

    assert.equal(await page.locator('#qm-event').inputValue(), originalType);
    assert.equal(await page.locator('#mobile-selection-modal-overlay').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.id), 'qm-event');
  } finally {
    await context.close();
    await browser.close();
    harness.server.close();
  }
});
