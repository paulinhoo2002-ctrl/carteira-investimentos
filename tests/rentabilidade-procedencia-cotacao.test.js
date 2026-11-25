'use strict';
// SM189.79A.1 (rodada 2): procedência de preço do resultado não realizado.
// Positivos e negativos de cotação manual, B3_MARKET, yahoo/brapi, importado ambíguo, preço validado x armazenado,
// custo desconhecido, e preservação de patrimônio e demais indicadores. Dois consumidores reais: chip e detalhe.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const NOW = new Date('2026-11-08T15:00:00.000Z');
const clean = v => String(v ?? '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const unsigned = v => clean(v).replace(/^[+-]\s*/, '');

// Aplica a mesma procedência a todas as posições de renda variável (RF segue o motor de RF).
const stocks = ({ quoteSource, quoteStatus, quotesPrice, avgNull = false } = {}) => page => page.evaluate(
  ({ quoteSource, quoteStatus, quotesPrice, avgNull }) => {
    S.quotes = {};
    S.assets.forEach(a => {
      if (isRendaFixaAsset(a)) return;
      if (quoteSource === undefined) delete a.quoteSource; else a.quoteSource = quoteSource;
      if (quoteStatus === undefined) delete a.quoteStatus; else a.quoteStatus = quoteStatus;
      if (avgNull && a.ticker === 'QAAA3') a.avg_price = null;
      if (quotesPrice !== undefined) S.quotes[String(a.ticker).toUpperCase()] = { price: quotesPrice, source: 'YAHOO_STORE_IGNORED' };
    });
    render();
  },
  { quoteSource, quoteStatus, quotesPrice, avgNull },
);

const SCENARIOS = {
  // Manual válido sem S.quotes: preço informado pelo usuário é aceito.
  manualValido: stocks({ quoteSource: 'manual' }),
  // Sem origem: preço armazenado sem procedência não conta.
  semOrigem: stocks({ quoteSource: undefined }),
  // B3_MARKET sem status de erro: valor de mercado da importação é aceito.
  b3Valido: stocks({ quoteSource: 'B3_MARKET' }),
  // B3_MARKET com status de erro: rejeitado.
  b3Erro: stocks({ quoteSource: 'B3_MARKET', quoteStatus: 'ERROR' }),
  // brapi FRESH: aceito; brapi STALE: rejeitado (validade).
  brapiFresh: stocks({ quoteSource: 'brapi', quoteStatus: 'FRESH' }),
  brapiStale: stocks({ quoteSource: 'brapi', quoteStatus: 'STALE' }),
  // Importado ambíguo: rejeitado mesmo com preço armazenado.
  importadoAmbiguo: stocks({ quoteSource: 'importado' }),
  // Preço validado (yahoo FRESH) é o do ativo; S.quotes com outro preço não altera o cálculo.
  validadoVsArmazenado: stocks({ quoteSource: 'yahoo', quoteStatus: 'FRESH', quotesPrice: 999 }),
  // Valor de mercado conhecido com custo desconhecido: não realizado indisponível.
  custoDesconhecido: stocks({ quoteSource: 'manual', avgNull: true }),
};

async function openScenario(browser, harness, name) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
  await applyRichFixture(page, NOW);
  await SCENARIOS[name](page);
  return { page, context };
}

async function readChips(page) {
  await page.evaluate(() => go('rentabilidade'));
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const chipOf = label => {
      const c = [...document.querySelectorAll('.v252-intelligence-panel .rent-summary-chip')].find(x => x.querySelector('.rent-summary-chip-label')?.textContent.trim() === label);
      return c ? c.querySelector('.rent-summary-chip-value')?.textContent.replace(/\s+/g, ' ').trim() : null;
    };
    const row = [...document.querySelectorAll('.rent-realized-grid > div')].find(d => /Resultado não realizado/.test(d.querySelector('dt')?.textContent || ''));
    const dds = row ? [...row.querySelectorAll('dd')].map(d => d.textContent.replace(/\s+/g, ' ').trim()) : [];
    return { unrealizedChip: chipOf('Resultado não realizado'), patrimonyChip: chipOf('Patrimônio atual'), unrealizedDetail: dds[0] ?? null, unrealizedNote: dds[1] ?? null };
  });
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

async function run(name, assertions) {
  const { page, context } = await openScenario(browser, harness, name);
  try {
    const r = await readChips(page);
    // Consistência: chip e detalhe mostram o mesmo valor (ou ambos indisponíveis).
    assert.equal(unsigned(r.unrealizedDetail), unsigned(r.unrealizedChip), `${name}: chip e detalhe divergem`);
    assertions(r);
  } finally {
    await context.close();
  }
}

const VALUE_4575 = 'R$ 4.575,00';
test('manual válido sem S.quotes entra no não realizado (positivo)', () => run('manualValido', r => {
  assert.equal(unsigned(r.unrealizedChip), VALUE_4575);
  assert.equal(r.unrealizedNote, 'Todas as posições com procedência válida');
}));
test('sem origem de preço: não realizado indisponível (negativo)', () => run('semOrigem', r => {
  assert.equal(r.unrealizedChip, 'Indisponível');
  assert.notEqual(r.unrealizedNote, 'Todas as posições com procedência válida');
}));
test('B3_MARKET sem erro é válido (positivo)', () => run('b3Valido', r => assert.equal(unsigned(r.unrealizedChip), VALUE_4575)));
test('B3_MARKET com status ERROR é rejeitado (negativo)', () => run('b3Erro', r => assert.equal(r.unrealizedChip, 'Indisponível')));
test('brapi FRESH é válido (positivo)', () => run('brapiFresh', r => assert.equal(unsigned(r.unrealizedChip), VALUE_4575)));
test('brapi STALE é rejeitado pela validade (negativo)', () => run('brapiStale', r => assert.equal(r.unrealizedChip, 'Indisponível')));
test('importado ambíguo é rejeitado mesmo com preço armazenado (negativo)', () => run('importadoAmbiguo', r => assert.equal(r.unrealizedChip, 'Indisponível')));
test('o preço validado do ativo é o usado; S.quotes divergente não altera o cálculo', () => run('validadoVsArmazenado', r => {
  assert.equal(unsigned(r.unrealizedChip), VALUE_4575);
}));
test('custo desconhecido com valor de mercado conhecido: não realizado indisponível', () => run('custoDesconhecido', r => {
  assert.equal(r.unrealizedChip, 'Indisponível');
}));
test('patrimônio atual preservado no estado sem origem (mesmo valor do cálculo anterior)', () => run('semOrigem', r => {
  // Patrimônio é outro indicador: não muda com a procedência do não realizado (SM189.79A.1, isolamento).
  assert.equal(unsigned(r.patrimonyChip), 'R$ 82.557,00');
}));
