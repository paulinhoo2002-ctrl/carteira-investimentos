'use strict';

// SM189 F-RF-01 — matriz C1–C8 de novo titulo de renda fixa. Permanente. Cada caso em fixture propria.
// Expectativa independente do motor: posicao criada <=> aplicado > 0 e (bruto > 0 ou liquido > 0).
// Mensagem deve corresponder ao efetivo (nunca dizer "nao criada" quando criada, nem "criada" quando nao).
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { resolveChromePath } = require('./helpers/chrome-path');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');

const CASOS = [
  { id: 'C1 so aplicado, sem confirmacao', applied: '5000,00', gross: '', liquid: '', ack: false, cancel: false, criada: false, gravou: false },
  { id: 'C2 so aplicado, confirmado (somente historico)', applied: '5000,00', gross: '', liquid: '', ack: true, cancel: false, criada: false, gravou: true },
  { id: 'C3 so aplicado, confirmado e cancelado', applied: '5000,00', gross: '', liquid: '', ack: true, cancel: true, criada: false, gravou: false },
  { id: 'C4 com bruto', applied: '5000,00', gross: '5000,00', liquid: '', ack: false, cancel: false, criada: true, gravou: true },
  { id: 'C5 com liquido sem bruto', applied: '5000,00', gross: '', liquid: '4900,00', ack: false, cancel: false, criada: true, gravou: true },
  { id: 'C6 com bruto e liquido', applied: '5000,00', gross: '5200,00', liquid: '5100,00', ack: false, cancel: false, criada: true, gravou: true },
  { id: 'C7 valor invalido (texto)', applied: 'abc', gross: '', liquid: '', ack: false, cancel: false, criada: false, gravou: false },
  { id: 'C8 aplicado zero', applied: '0,00', gross: '5000,00', liquid: '', ack: false, cancel: false, criada: false, gravou: false },
];

for (const c of CASOS) {
  test(`F-RF-01 ${c.id}`, async () => {
    const srv = await startLocalHttpServer(ROOT);
    const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
    try {
      const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
      await context.addInitScript(() => { Object.defineProperty(window, '__LOCAL_TEST_STORAGE_HARNESS__', { value: true, writable: false, configurable: false }); });
      const page = await context.newPage();
      page.on('dialog', d => d.accept());
      await page.route('**/*', route => {
        const u = new URL(route.request().url());
        return ['127.0.0.1', 'localhost'].includes(u.hostname) ? route.continue() : route.abort();
      });
      await page.goto(`${srv.url}${srv.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => typeof go === 'function' && typeof S !== 'undefined');
      await applyRichFixture(page, NOW);
      await page.evaluate(() => go('renda-fixa')); await page.waitForTimeout(400);
      const snap = () => page.evaluate(() => ({
        rf: S.assets.filter(x => x.type === 'Renda Fixa').length,
        capital: Math.round(S.assets.filter(x => x.type === 'Renda Fixa').reduce((s, x) => s + FinanceCore.assetAppliedValue(x), 0) * 100) / 100,
        registros: S.aportes.length + (S.rfEvents || []).length,
      }));
      const antes = await snap();
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^\+ Nova aplicação$/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0); b.click(); });
      await page.waitForTimeout(300);
      await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /^Novo título$/.test(x.textContent.trim()) && x.getBoundingClientRect().width > 0); b.click(); });
      await page.waitForTimeout(300);
      await page.fill('#qm-rf-name', 'QARF-F01 matriz');
      await page.fill('#qm-rf-app-date', '2026-11-10');
      await page.fill('#qm-rf-due', '2028-11-10');
      await page.fill('#qm-rf-applied', c.applied);
      if (c.gross) await page.fill('#qm-rf-gross', c.gross);
      if (c.liquid) await page.fill('#qm-rf-liquid', c.liquid);
      if (c.ack) await page.evaluate(() => { const i = document.getElementById('qm-rf-history-only'); if (i && !i.checked) i.click(); });
      await page.evaluate(src => {
        const rx = new RegExp(src.slice(1, src.lastIndexOf('/')));
        const scope = document.querySelector('.note-overlay') || document;
        const b = [...scope.querySelectorAll('button')].find(x => rx.test((x.textContent || '').trim()) && !x.disabled);
        if (b) b.click();
      }, c.cancel ? '/^Cancelar$/' : '/^Salvar renda fixa$/');
      await page.waitForTimeout(700);
      const depois = await snap();
      const msgs = await page.evaluate(() => [...document.querySelectorAll('.toast,[role=alert],[role=status]')].map(e => (e.innerText || '').trim()).filter(t => t && !/Dados sintéticos/.test(t)).join(' | '));
      assert.equal(depois.rf > antes.rf, c.criada, 'posicao criada conforme o motor');
      assert.equal(depois.registros > antes.registros, c.gravou, 'registro gravado conforme esperado');
      if (c.criada) {
        const valor = Number(c.applied.replace(/\./g, '').replace(',', '.'));
        assert.equal(Math.round((depois.capital - antes.capital) * 100) / 100, valor, 'capital aplicado sobe o valor aplicado');
        assert.doesNotMatch(msgs, /não foi criada|somente no histórico|não será criada/, 'mensagem nao diz que a posicao nao foi criada');
      } else {
        assert.equal(depois.capital, antes.capital, 'capital inalterado sem posicao');
      }
      if (c.gravou && !c.criada) assert.match(msgs, /somente no histórico|Registrado somente/, 'mensagem explicita de somente historico');
      await context.close();
    } finally { await browser.close(); srv.server.closeAllConnections(); srv.server.close(); }
  });
}
