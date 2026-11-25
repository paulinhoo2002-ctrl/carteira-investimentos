'use strict';
// SM189.79A.1 — Resultado não realizado: chip e detalhe devem usar a mesma base financeira.
// Cobre rich, partial, noquotes, empty e ativos importados sem prova de preço, nos dois consumidores reais (DOM).

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { applyV17Fixture } = require('./helpers/v17-fin-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const NOW = new Date('2026-11-08T15:00:00.000Z');

const STATES = {
  rich: p => applyRichFixture(p, NOW),
  partial: p => applyV17Fixture(p, NOW),
  noquotes: async p => { await applyRichFixture(p, NOW); await p.evaluate(() => { S.quotes = {}; render(); }); },
  empty: async p => {
    await applyRichFixture(p, NOW);
    await p.evaluate(() => {
      S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = []; S.quotes = {};
      const w = S.wallets && S.wallets[0];
      if (w) { w.assets = []; w.aportes = []; w.proventos = []; w.rfEvents = []; }
      render();
    });
  },
  // Procedência fail-closed: preço armazenado com origem importada/legada e sem cotação comprovada.
  legacyImported: async p => {
    await applyRichFixture(p, NOW);
    await p.evaluate(() => {
      S.quotes = {};
      S.assets.forEach(a => { a.quoteSource = 'importado'; delete a.quoteStatus; });
      render();
    });
  },
};

async function readUnrealized(page) {
  await page.evaluate(() => go('rentabilidade'));
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const chip = [...document.querySelectorAll('.rent-summary-chip')].find(c => /Resultado não realizado/.test(c.textContent));
    const row = [...document.querySelectorAll('.rent-realized-grid > div')].find(d => /Resultado não realizado/.test(d.querySelector('dt')?.textContent || ''));
    const dds = row ? [...row.querySelectorAll('dd')].map(d => d.textContent.replace(/\s+/g, ' ').trim()) : null;
    return {
      chip: chip ? chip.querySelector('.rent-summary-chip-value')?.textContent.replace(/\s+/g, ' ').trim() : null,
      chipSub: chip ? chip.querySelector('.rent-summary-chip-sub')?.textContent.replace(/\s+/g, ' ').trim() : null,
      detailValue: dds ? dds[0] : null,
      detailNote: dds ? dds[1] : null,
    };
  });
}

// O chip mostra sinal ('+'); o detalhe não. Compara-se o valor sem sinal e o sinal separadamente.
const clean = v => String(v).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const unsigned = v => clean(v).replace(/^[+-]\s*/, '');

function assertSameBase(state, r) {
  assert.ok(r.chip !== null, `${state}: chip deve existir`);
  assert.ok(r.detailValue !== null, `${state}: detalhe deve existir`);
  assert.equal(unsigned(r.detailValue), unsigned(r.chip), `${state}: chip (${r.chip}) e detalhe (${r.detailValue}) divergem`);
  // Sinal negativo precisa aparecer nos dois consumidores (o chip também mostra '+' em positivos).
  assert.equal(clean(r.chip).startsWith('-'), clean(r.detailValue).startsWith('-'), `${state}: sinal divergente`);
}

let harness;
let browser;

test.before(async () => {
  harness = await startLocalHttpServer(path.join(__dirname, '..'));
  browser = await chromium.launch({ executablePath: chrome, headless: true });
});

test.after(async () => {
  if (browser) await browser.close();
  if (harness) harness.server.close();
});

async function openState(name) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
  await STATES[name](page);
  return { page, context };
}

for (const name of ['rich', 'partial', 'noquotes', 'empty', 'legacyImported']) {
  test(`SM189.79A.1 - chip e detalhe usam a mesma base (${name})`, async () => {
    const { page, context } = await openState(name);
    try {
      const r = await readUnrealized(page);
      assertSameBase(name, r);
      if (name === 'rich') assert.equal(unsigned(r.chip), 'R$ 4.575,00');
      if (name === 'partial') {
        // Contrato: R$ 4.815,00 nos dois consumidores, com Renda Fixa valorada pelo motor de RF.
        assert.equal(unsigned(r.chip), 'R$ 4.815,00');
        assert.equal(r.detailNote, 'Todas as posições com procedência válida');
      }
      if (name === 'noquotes' || name === 'legacyImported') {
        // Sem prova de preço de mercado: indisponível, nunca cobertura completa.
        assert.equal(r.chip, 'Indisponível');
        assert.notEqual(r.detailNote, 'Todas as posições com procedência válida');
      }
      if (name === 'empty') {
        // Contrato: NO_POSITIONS, resultado numérico zero, apresentação "Sem posições".
        assert.equal(unsigned(r.chip), 'R$ 0,00');
        assert.equal(r.chipSub, 'Sem posições');
        assert.equal(unsigned(r.detailValue), 'R$ 0,00');
        assert.equal(r.detailNote, 'Sem posições');
      }
    } finally {
      await context.close();
    }
  });
}
