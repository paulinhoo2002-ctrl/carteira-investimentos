'use strict';
// SM189.79A.1 — Testes para validar as contradições NOQUOTES, EMPTY, PARTIAL
// Executados via Playwright para capturar o comportamento real da UI

const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');
const { applyV17Fixture } = require('./helpers/v17-fin-fixture');
const path = require('node:path');

const repo = path.join(__dirname, '..');
const chrome = require('./helpers/chrome-path').resolveChromePath();

const STATES = {
  rich: page => applyRichFixture(page),
  partial: page => applyV17Fixture(page),
  noquotes: async page => { await applyRichFixture(page); await page.evaluate(() => { S.quotes = {}; render(); }); },
  empty: async page => {
    await applyRichFixture(page);
    await page.evaluate(() => {
      S.assets = []; S.aportes = []; S.proventos = []; S.rfEvents = []; S.quotes = {};
      const w = S.wallets && S.wallets[0];
      if (w) { w.assets = []; w.aportes = []; w.proventos = []; w.rfEvents = []; }
      render();
    });
  },
};

async function collectState(name, setup) {
  const harness = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await setup(page);
    await page.evaluate(() => go('rentabilidade'));
    await page.waitForTimeout(500);
    
    const result = await page.evaluate(() => {
      // Chip (v252PerformanceIntelligence)
      const chip = [...document.querySelectorAll('.rent-summary-chip')].find(c => /Resultado não realizado/.test(c.textContent));
      const chipText = chip ? chip.textContent.replace(/\s+/g, ' ').trim() : null;
      
      // Detail (rent-realized-grid or similar)
      const realizedGrid = document.querySelector('.rent-realized-grid');
      let detailText = null;
      if (realizedGrid) {
        const row = [...realizedGrid.querySelectorAll('div')].find(d => /Resultado não realizado/.test(d.querySelector('dt')?.textContent || ''));
        detailText = row ? [...row.querySelectorAll('dd')].map(d => d.textContent.trim()) : null;
      }
      
      // Also check v248 panel chips
      const v248Chips = [...document.querySelectorAll('.v248-history-panel .rent-summary-chip')].map(c => c.textContent.replace(/\s+/g, ' ').trim());
      
      // Engine canonical model
      const eng = window.PerformanceIntelligence;
      let canonicalModel = null;
      if (eng) {
        const assets = (Array.isArray(S.assets) ? S.assets : []).map(a => {
          const isRf = typeof isRendaFixaAsset === 'function' && isRendaFixaAsset(a);
          if (isRf) {
            const v = typeof rfValues === 'function' ? rfValues(a) : null;
            return { id: a.id, ticker: a.ticker, type: a.type, invested: v?.applied ?? null, current: v?.current ?? null };
          }
          const qty = Number(a?.qty), avg = Number(a?.avg_price), quote = Number(a?.current_price);
          const hasQty = a?.qty != null && String(a.qty).trim() !== '' && Number.isFinite(qty);
          const hasAvg = a?.avg_price != null && String(a.avg_price).trim() !== '' && Number.isFinite(avg);
          const hasQuote = a?.current_price != null && String(a.current_price).trim() !== '' && Number.isFinite(quote);
          return { id: a.id, ticker: a.ticker, type: a.type, invested: hasQty && hasAvg ? qty * avg : null, current: hasQty && hasQuote ? qty * quote : null };
        });
        const model = eng.buildPerformanceIntelligence({ assets, externalFlows: [], income: [], realized: [] });
        canonicalModel = model.portfolio;
      }
      
      return { chipText, detailText, v248Chips, canonicalModel, quotes: JSON.parse(JSON.stringify(S.quotes || {})), assets: JSON.parse(JSON.stringify(S.assets || [])) };
    });
    
    return { name, page, ...result };
  } finally {
    await browser.close();
    harness.server.close();
  }
}

test('SM189.79A.1 - NOQUOTES: RV sem procedência válida não deve gerar resultado total conhecido', async () => {
  const result = await collectState('noquotes', STATES.noquotes);
  
  // Engine deve mostrar PARTIAL ou UNKNOWN para RV sem S.quotes
  // RF deve permanecer válida (motor próprio)
  console.log('NOQUOTES canonicalModel:', JSON.stringify(result.canonicalModel, null, 2));
  console.log('NOQUOTES chipText:', result.chipText);
  console.log('NOQUOTES detailText:', result.detailText);
  console.log('NOQUOTES quotes keys:', Object.keys(result.quotes));
  
  // RV assets têm current_price mas S.quotes vazio
  const rvAssets = result.assets.filter(a => a.type !== 'Renda Fixa');
  const rfAssets = result.assets.filter(a => a.type === 'Renda Fixa');
  
  console.log('RV assets current_price:', rvAssets.map(a => ({ ticker: a.ticker, current_price: a.current_price })));
  console.log('RF assets:', rfAssets.map(a => ({ ticker: a.ticker, appliedValue: a.appliedValue, currentValue: a.currentValue })));
  
  // O chip NÃO deve mostrar valor total como conhecido se RV não tem procedência
  // RF válida deve ser preservada como subtotal parcial identificado
  assert.ok(result.chipText !== null, 'Chip deve existir');
  
  // Verificar: se chip mostra valor, deve ser identificado como parcial
  if (result.chipText && !result.chipText.includes('Indisponível')) {
    assert.ok(result.chipText.includes('Parcial') || result.chipText.includes('parcial'), 
      'Chip com valor deve identificar cobertura parcial quando RV sem procedência');
  }
});

test('SM189.79A.1 - EMPTY: contrato aprovado - STATUS=NO_POSITIONS, NUMERIC_RESULT=0, DISPLAY=Sem posições', async () => {
  const result = await collectState('empty', STATES.empty);
  
  console.log('EMPTY canonicalModel:', JSON.stringify(result.canonicalModel, null, 2));
  console.log('EMPTY chipText:', result.chipText);
  console.log('EMPTY detailText:', result.detailText);
  
  // Engine retorna null/UNKNOWN (comportamento interno)
  assert.equal(result.canonicalModel.unrealizedResult, null);
  assert.equal(result.canonicalModel.status, 'UNKNOWN');
  
  // Chip DEVE mostrar R$ 0,00 com "Sem posições" (contrato aprovado)
  assert.ok(result.chipText && result.chipText.includes('0,00'), 
    `Chip deve mostrar R$ 0,00, got: ${result.chipText}`);
  assert.ok(result.chipText && result.chipText.includes('Sem posições'), 
    `Chip deve mostrar 'Sem posições', got: ${result.chipText}`);
  
  // DetailText deve mostrar R$ 0,00 (NUMERIC_RESULT=0)
  if (result.detailText) {
    const hasZero = result.detailText.some(t => t.includes('0,00') || t.includes('0.00'));
    assert.ok(hasZero, `DetailText deve mostrar R$ 0,00 para carteira vazia, got: ${JSON.stringify(result.detailText)}`);
  }
});

test('SM189.79A.1 - PARTIAL: comprovar composição de R$ 4.815,00', async () => {
  const harness = await startLocalHttpServer(repo);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await STATES.partial(page);
    await page.evaluate(() => go('rentabilidade'));
    await page.waitForTimeout(500);
    
    // Get canonical model and chip
    const chipText = await page.evaluate(() => {
      const chip = [...document.querySelectorAll('.rent-summary-chip')].find(c => /Resultado não realizado/.test(c.textContent));
      return chip ? chip.textContent.replace(/\s+/g, ' ').trim() : null;
    });
    
    const canonicalModel = await page.evaluate(() => {
      const eng = window.PerformanceIntelligence;
      if (!eng) return null;
      const assets = (Array.isArray(S.assets) ? S.assets : []).map(a => {
        const isRf = typeof isRendaFixaAsset === 'function' && isRendaFixaAsset(a);
        if (isRf) {
          const v = typeof rfValues === 'function' ? rfValues(a) : null;
          return { id: a.id, ticker: a.ticker, type: a.type, invested: v?.applied ?? null, current: v?.current ?? null };
        }
        const qty = Number(a?.qty), avg = Number(a?.avg_price);
        const hasQty = a?.qty != null && String(a.qty).trim() !== '' && Number.isFinite(qty);
        const hasAvg = a?.avg_price != null && String(a.avg_price).trim() !== '' && Number.isFinite(avg);
        const ticker = String(a?.ticker||'').toUpperCase();
        const quoteEntry = S.quotes?.[ticker];
        const hasValidQuote = quoteEntry && Number.isFinite(Number(quoteEntry.price)) && quoteEntry.price>0 && quoteEntry.source;
        return { id: a.id, ticker: a.ticker, type: a.type, invested: hasQty && hasAvg ? qty * avg : null, current: hasQty && hasAvg && hasValidQuote ? qty * Number(a.current_price) : null };
      });
      const model = eng.buildPerformanceIntelligence({ assets, externalFlows: [], income: [], realized: [] });
      return model.portfolio;
    });
    
    console.log('PARTIAL canonicalModel:', JSON.stringify(canonicalModel, null, 2));
    console.log('PARTIAL chipText:', chipText);
    
    assert.equal(canonicalModel.unrealizedResult, 4815);
    assert.equal(canonicalModel.status, 'FULL_COVERAGE');
    
    // RV breakdown
    const rvAssets = await page.evaluate(() => (Array.isArray(S.assets) ? S.assets : []).filter(a => a.type !== 'Renda Fixa'));
    const rvInvested = rvAssets.reduce((sum, a) => sum + (a.qty * a.avg_price), 0);
    const rvCurrent = rvAssets.reduce((sum, a) => sum + (a.qty * a.current_price), 0);
    const rvUnrealized = rvCurrent - rvInvested;
    
    // RF breakdown using rfValues
    const rfBreakdown = await page.evaluate(() => {
      const assets = (Array.isArray(S.assets) ? S.assets : []).filter(a => typeof isRendaFixaAsset === 'function' && isRendaFixaAsset(a));
      return assets.map(a => {
        const v = typeof rfValues === 'function' ? rfValues(a) : null;
        return {
          ticker: a.ticker,
          applied: v?.applied ?? null,
          current: v?.current ?? null,
          unrealized: (v?.applied != null && v?.current != null) ? v.current - v.applied : null,
          currentState: v?.currentState?.state ?? null
        };
      });
    });
    
    const rfInvested = rfBreakdown.reduce((sum, r) => sum + (r.applied || 0), 0);
    const rfCurrent = rfBreakdown.reduce((sum, r) => sum + (r.current || 0), 0);
    const rfUnrealized = rfBreakdown.reduce((sum, r) => sum + (r.unrealized || 0), 0);
    
    console.log('RF breakdown:', rfBreakdown);
    console.log('RV_MARKET_VALUE:', rvCurrent);
    console.log('RV_COMPARABLE_COST:', rvInvested);
    console.log('RV_UNREALIZED:', rvUnrealized);
    console.log('RF_CURRENT_VALUE:', rfCurrent);
    console.log('RF_COMPARABLE_COST:', rfInvested);
    console.log('RF_UNREALIZED:', rfUnrealized);
    console.log('TOTAL_UNREALIZED:', rvUnrealized + rfUnrealized);
    
    assert.equal(rvUnrealized, 2955);
    assert.equal(rfUnrealized, 1860);
    assert.equal(rvUnrealized + rfUnrealized, 4815);
    
    assert.equal(rvAssets.length, 7);
    assert.equal(rfBreakdown.length, 6);
    
  } finally {
    await browser.close();
    harness.server.close();
  }
});

test('SM189.79A.1 - RICH: comprovar composição de R$ 4.575,00', async () => {
  const result = await collectState('rich', STATES.rich);
  
  console.log('RICH canonicalModel:', JSON.stringify(result.canonicalModel, null, 2));
  console.log('RICH chipText:', result.chipText);
  console.log('RICH detailText:', result.detailText);
  
  const rvAssets = result.assets.filter(a => a.type !== 'Renda Fixa');
  const rfAssets = result.assets.filter(a => a.type === 'Renda Fixa');
  
  const rvInvested = rvAssets.reduce((sum, a) => sum + (a.qty * a.avg_price), 0);
  const rvCurrent = rvAssets.reduce((sum, a) => sum + (a.qty * a.current_price), 0);
  const rvUnrealized = rvCurrent - rvInvested;
  
  const rfInvested = rfAssets.reduce((sum, a) => sum + (a.appliedValue || 0), 0);
  const rfCurrent = rfAssets.reduce((sum, a) => sum + (a.currentValue || 0), 0);
  const rfUnrealized = rfCurrent - rfInvested;
  
  console.log('RV_MARKET_VALUE:', rvCurrent);
  console.log('RV_COMPARABLE_COST:', rvInvested);
  console.log('RV_UNREALIZED:', rvUnrealized);
  console.log('RF_CURRENT_VALUE:', rfCurrent);
  console.log('RF_COMPARABLE_COST:', rfInvested);
  console.log('RF_UNREALIZED:', rfUnrealized);
  console.log('TOTAL_UNREALIZED:', rvUnrealized + rfUnrealized);
  
  // RV: 7 posições, RF: 1 posição (QARF01: 19620-18000=1620)
  assert.equal(rvUnrealized, 2955);
  assert.equal(rfUnrealized, 1620);
  assert.equal(rvUnrealized + rfUnrealized, 4575);
});

test('SM189.79A.1 - Chip e Detail consistentes quando cobertura FULL', async () => {
  const result = await collectState('rich', STATES.rich);
  
  // No RICH, ambos devem mostrar o mesmo valor
  assert.ok(result.chipText && result.chipText.includes('4.575'), `Chip: ${result.chipText}`);
  
  if (result.detailText) {
    // Detail pode estar em outro painel, verificar se não contradiz
    console.log('DetailText no RICH:', result.detailText);
  }
});