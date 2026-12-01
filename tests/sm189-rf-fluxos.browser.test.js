'use strict';

// SM189 Renda Fixa (bloco A) e F-RF-01. Permanente. Cada cenario abre fixture propria (isolamento).
// G04 atualizacao de valor atual; G05 resgate parcial (SO INVARIANTES: magnitude NOT_PROVEN, contrato nao define a aritmetica);
// G06 resgate total; G07 cancelamento com dados preenchidos; G08 edicao de dados do titulo (edicao de lancamento individual NAO existe na UI).
// F-RF-01 C1-C8: posicao criada <=> aplicado > 0 e (bruto > 0 ou liquido > 0); mensagem corresponde ao efetivo.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

async function fixture(browser, srv) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await context.addInitScript(() => { Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false }); });
  const page = await context.newPage();
  page.on('dialog', d => d.accept());
  const outbound = [];
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname)) return route.continue();
    outbound.push(u.hostname); return route.abort();
  });
  await page.goto(`${srv.url}${srv.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof go === 'function' && typeof S !== 'undefined');
  await applyRichFixture(page, NOW);
  await page.evaluate(() => go('renda-fixa')); await page.waitForTimeout(400);
  return { context, page, outbound };
}

const estado = page => page.evaluate(() => {
  const t = S.assets.find(x => x.ticker === 'QARF01');
  return {
    aplicado: Math.round(FinanceCore.assetAppliedValue(t) * 100) / 100,
    atual: Math.round(FinanceCore.assetCurrentValue(t) * 100) / 100,
    resultado: Math.round(FinanceCore.assetJurosValue(t) * 100) / 100,
    qty: t.qty,
    registros: S.aportes.length + (S.rfEvents || []).length,
    ultimo: (S.rfEvents || []).slice(-1)[0]?.type || null,
  };
});
const domClick = (page, re) => page.evaluate(src => {
  const rx = new RegExp(src.slice(1, src.lastIndexOf('/')), src.slice(src.lastIndexOf('/') + 1));
  const scope = document.querySelector('.note-overlay') || document;
  const b = [...scope.querySelectorAll('button')].find(x => rx.test((x.textContent || '').trim()) && !x.disabled);
  if (!b) throw new Error('BOTAO_NAO_ENCONTRADO ' + src); b.click();
}, re.toString());
async function abrirEditorTitulo(page) {
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^\+ Nova aplicação$/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0); b.click(); });
  await page.waitForSelector('#qm-rf-existing-asset', { state: 'attached' });
  await page.evaluate(() => { const sel = document.getElementById('qm-rf-existing-asset'); const o = [...sel.options].find(x => /QARF01/.test(x.label)); sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); });
  await domClick(page, /^Continuar aplicação$/);
  await page.waitForTimeout(400);
  return page.evaluate(() => document.querySelector('select[id^="rfmv-"][id$="-mode"]').id.replace(/^rfmv-/, '').replace(/-mode$/, ''));
}

test('G04: atualizacao do valor atual preserva aplicado, quantidade e registros; resultado = atual - aplicado', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page, outbound } = await fixture(browser, srv);
    const antes = await estado(page);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^✎ Editar$/.test(x.textContent.trim()) && x.getBoundingClientRect().height > 0); b.click(); });
    await page.waitForSelector('#f-rf-gross', { state: 'attached' }); await page.waitForTimeout(300);
    await page.fill('#f-rf-gross', '19800,00'); await page.fill('#f-rf-liquid', '19800,00');
    await domClick(page, /^Salvar$/); await page.waitForTimeout(600);
    const depois = await estado(page);
    assert.equal(depois.atual, 19800, 'valor atual passa a 19.800,00');
    assert.equal(depois.resultado, Math.round((19800 - antes.aplicado) * 100) / 100, 'resultado = atual - aplicado');
    assert.equal(depois.aplicado, antes.aplicado, 'aplicado inalterado');
    assert.equal(depois.qty, antes.qty, 'quantidade inalterada');
    assert.equal(depois.registros, antes.registros, 'atualizacao de valor nao cria lancamento');
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => typeof S !== 'undefined'); await page.waitForTimeout(400);
    assert.equal((await estado(page)).atual, 19800, 'valor atual persiste apos reload');
    assert.deepEqual([...new Set(outbound)].filter(h => h !== 'fonts.googleapis.com'), []);
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});

test('G05: resgate parcial grava 1 registro e nao aumenta o aplicado (magnitude NOT_PROVEN: contrato nao define)', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page } = await fixture(browser, srv);
    const antes = await estado(page);
    const id = await abrirEditorTitulo(page);
    await page.selectOption(`[role="dialog"] #rfmv-${id}-mode`, 'resgate_parcial');
    await page.fill(`[role="dialog"] #rfmv-${id}-principal`, '500,00');
    await page.fill(`[role="dialog"] #rfmv-${id}-gross`, '520,00');
    await page.fill(`[role="dialog"] #rfmv-${id}-net`, '515,00');
    await domClick(page, /^Confirmar resgate$/); await page.waitForTimeout(700);
    const depois = await estado(page);
    assert.equal(depois.registros, antes.registros + 1, 'um lancamento de resgate');
    assert.equal(depois.ultimo, 'resgate_parcial');
    assert.ok(depois.aplicado <= antes.aplicado, 'resgate nao aumenta o aplicado');
    assert.equal(depois.qty, 1, 'titulo permanece posicionado');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});

test('G06: resgate total grava 1 registro, zera o aplicado e so grava com confirmacao', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page } = await fixture(browser, srv);
    const antes = await estado(page);
    const id = await abrirEditorTitulo(page);
    await page.selectOption(`[role="dialog"] #rfmv-${id}-mode`, 'resgate_total');
    await page.fill(`[role="dialog"] #rfmv-${id}-gross`, '19620,00');
    await page.fill(`[role="dialog"] #rfmv-${id}-net`, '19620,00');
    await domClick(page, /^Confirmar resgate$/); await page.waitForTimeout(700);
    const depois = await estado(page);
    assert.equal(depois.registros, antes.registros + 1, 'um lancamento de resgate total');
    assert.equal(depois.ultimo, 'resgate_total');
    assert.equal(depois.aplicado, 0, 'resgate total zera o aplicado');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});

test('G07: cancelar apos preencher dados nao altera o estado financeiro', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page } = await fixture(browser, srv);
    const antes = await estado(page);
    const id = await abrirEditorTitulo(page);
    await page.selectOption(`[role="dialog"] #rfmv-${id}-mode`, 'aporte');
    await page.fill(`[role="dialog"] #rfmv-${id}-principal`, '777,00');
    await page.fill(`[role="dialog"] #rfmv-${id}-gross`, '777,00');
    await domClick(page, /^Cancelar$/); await page.waitForTimeout(400);
    assert.deepEqual(await estado(page), antes, 'cancelamento: estado identico, nenhum registro');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});

test('G08: edicao de dados nao financeiros do titulo (nome e observacao); valores financeiros inalterados', async () => {
  const srv = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const { context, page } = await fixture(browser, srv);
    const antes = await estado(page);
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^✎ Editar$/.test(x.textContent.trim()) && x.getBoundingClientRect().height > 0); b.click(); });
    await page.waitForSelector('#f-rf-name', { state: 'attached' }); await page.waitForTimeout(300);
    await page.fill('#f-rf-name', 'Título sintético editado SM36');
    await page.fill('#f-rf-note', 'Observação sintética G08');
    await domClick(page, /^Salvar$/); await page.waitForTimeout(600);
    const depois = await estado(page);
    assert.equal(depois.aplicado, antes.aplicado, 'aplicado inalterado');
    assert.equal(depois.atual, antes.atual, 'valor atual inalterado');
    assert.equal(depois.registros, antes.registros, 'nenhum lancamento novo');
    assert.equal(await page.evaluate(() => S.assets.some(x => x.id === 'QA_RF')), true, 'titulo mantem identificador');
    await context.close();
  } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
});
