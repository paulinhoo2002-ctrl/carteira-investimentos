// SM189.78J (Fase 4): contratos responsivos permanentes do mobile de Ativos e da navegação inferior.
// Dados 100% sintéticos (fixture rica). Mede layout real; não usa document.scrollWidth como única prova.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { chromium } = require('playwright-core');
const { startLocalHttpServer } = require('./local-http-server');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const chrome = require('./helpers/chrome-path').resolveChromePath();
const ROOT = path.join(__dirname, '..');
const NOW = new Date('2026-11-08T15:00:00.000Z');
const WIDTHS = [320, 360, 390, 412, 430];
const THEMES = ['light', 'dark'];
const BIG_VALUES = ['R$ 100.000.000,00', '-R$ 12.500.000,00', '+R$ 700.000,00', '+1.234,56%', 'R$ 312,45', '23,77% (+13.8 p.p.)'];

async function withAssets(width, theme, fn, { banner = true } = {}) {
  const harness = await startLocalHttpServer(ROOT);
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${harness.url}${harness.url.includes('?') ? '&' : '?'}testMode=1`, { waitUntil: 'networkidle', timeout: 30000 });
    await applyRichFixture(page, NOW);
    await page.evaluate(t => applyTheme(t), theme);
    await page.evaluate(() => goInternal('ativos', false));
    if (!banner) await page.addStyleTag({ content: '.test-mode-banner{display:none!important}' });
    await page.waitForTimeout(250);
    await fn(page);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    await browser.close();
    harness.server.close();
  }
}

// Sobreposição real entre caixas de texto dentro do resumo do card expandido.
const CARD_OVERLAPS = () => {
  const s = [...document.querySelectorAll('.asset-premium-card-summary')].find(x => x.getClientRects().length);
  if (!s) return { error: 'sem resumo visível' };
  const leaves = [...s.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length);
  const boxes = leaves.map(e => {
    const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect();
    return { t: e.textContent.trim().slice(0, 24), x1: b.left, y1: b.top, x2: b.right, y2: b.bottom };
  });
  const hits = [];
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1) > 1 && Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 1) hits.push(`${a.t} x ${b.t}`);
  }
  const sr = s.getBoundingClientRect();
  const spill = boxes.filter(b => b.x2 > sr.right + 1 || b.x1 < sr.left - 1).map(b => b.t);
  return { overlaps: hits, spill };
};

// Valores monetários do cabeçalho de Ativos: nenhum valor pode estourar a própria célula.
const HEADER_VALUE_OVERFLOW = () => [...document.querySelectorAll('#ativosAccordion summary.accordion-header .acc-metric-value')]
  .filter(v => v.getClientRects().length && v.scrollWidth > v.clientWidth + 1)
  .map(v => v.textContent.trim());

test('SM189.78J - navegação inferior: cinco itens na ordem certa, ícones com tamanho e estado ativo correto', async () => {
  for (const width of [320, 390]) {
    await withAssets(width, 'light', async page => {
      const info = await page.evaluate(() => {
        const items = [...document.querySelectorAll('#investBottomNav > button')];
        return items.map(el => {
          const svg = el.querySelector('.ni svg');
          const r = svg ? svg.getBoundingClientRect() : null;
          return { label: el.textContent.trim().replace(/\s+/g, ' '), svgW: r ? Math.round(r.width) : 0, svgH: r ? Math.round(r.height) : 0, current: el.getAttribute('aria-current') };
        });
      });
      assert.equal(info.length, 5, 'cinco itens na navegação inferior');
      const order = info.map(i => i.label.split(' ')[0]);
      assert.deepEqual(order.slice(0, 2), ['Resumo', 'Ativos'], 'ordem inicial');
      assert.ok(/Lan/.test(info[2].label), 'Lançamentos na terceira posição');
      assert.ok(/Dividendos/.test(info[3].label), 'Dividendos na quarta posição');
      assert.ok(/Mais/.test(info[4].label), 'Mais na quinta posição');
      for (const item of info) assert.ok(item.svgW >= 18 && item.svgH >= 18, `ícone visível em ${width}px (${item.label})`);
      const active = info.filter(i => i.current === 'page');
      assert.equal(active.length, 1, 'exatamente um item ativo');
      assert.ok(/Ativos/.test(active[0].label), 'item ativo corresponde à tela de Ativos');
    });
  }
});

for (const width of WIDTHS) for (const theme of THEMES) {
  test(`SM189.78J - Ativos ${width}px ${theme}: valores normais do cabeçalho não estouram a célula`, async () => {
    await withAssets(width, theme, async page => {
      assert.deepEqual(await page.evaluate(HEADER_VALUE_OVERFLOW), []);
      const overflowDoc = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflowDoc <= 0, 'sem overflow horizontal da página');
    });
  });

  test(`SM189.78J - Ativos ${width}px ${theme}: valores grandes, negativos e percentuais seguem sem quebra nem truncamento`, async () => {
    await withAssets(width, theme, async page => {
      await page.evaluate(values => {
        document.querySelectorAll('#ativosAccordion summary.accordion-header .acc-metric-value').forEach((v, i) => { v.textContent = values[i % values.length]; });
        fitAssetAccordionHeaders(document.getElementById('root'));
      }, BIG_VALUES);
      assert.deepEqual(await page.evaluate(HEADER_VALUE_OVERFLOW), []);
      const clipped = await page.evaluate(() => [...document.querySelectorAll('#ativosAccordion summary.accordion-header .acc-metric-value')]
        .filter(v => /…|\.\.\./.test(v.textContent)).length);
      assert.equal(clipped, 0, 'nenhuma reticência em valores monetários');
    });
  });

  test(`SM189.78J - Ativos ${width}px ${theme}: card expandido sem sobreposição entre identificação, chip e valor da posição`, async () => {
    await withAssets(width, theme, async page => {
      await page.evaluate(() => document.querySelector('#ativosAccordion summary.accordion-header').click());
      await page.waitForTimeout(350);
      const r = await page.evaluate(CARD_OVERLAPS);
      assert.ok(!r.error, r.error);
      assert.deepEqual(r.overlaps, []);
      assert.deepEqual(r.spill, []);
    });
  });
}

test('SM189.78J - Ativos 390px sem banner: identificação do primeiro investimento acima da barra inferior', async () => {
  await withAssets(390, 'light', async page => {
    await page.evaluate(() => document.querySelector('#ativosAccordion summary.accordion-header').click());
    await page.waitForTimeout(350);
    const m = await page.evaluate(() => {
      const card = [...document.querySelectorAll('.asset-premium-card')].find(c => c.getClientRects().length);
      const sum = card.querySelector('.asset-premium-card-summary .asset-name');
      const nav = document.querySelector('#investBottomNav').getBoundingClientRect().top;
      return { nameBottom: Math.round(sum.getBoundingClientRect().bottom), navTop: Math.round(nav) };
    });
    assert.ok(m.nameBottom <= m.navTop, `nome do primeiro investimento (${m.nameBottom}px) acima da barra (${m.navTop}px)`);
  }, { banner: false });
});

test('SM189.78J - Ativos 390px com banner: medição registrada, sem prometer visibilidade quando o aviso ocupa a dobra', async () => {
  await withAssets(390, 'light', async page => {
    await page.evaluate(() => document.querySelector('#ativosAccordion summary.accordion-header').click());
    await page.waitForTimeout(350);
    const top = await page.evaluate(() => {
      const card = [...document.querySelectorAll('.asset-premium-card')].find(c => c.getClientRects().length);
      return Math.round(card.getBoundingClientRect().top);
    });
    assert.ok(top > 0, 'primeiro investimento renderizado após a categoria expandida');
  });
});

// Indicadores de Ativos (KPIs): valor monetário não pode ultrapassar a própria célula.
const KPI_VALUE_OVERFLOW = () => [...document.querySelectorAll('.assets-kpi-card .assets-kpi-value')]
  .filter(v => v.getClientRects().length && v.scrollWidth > v.clientWidth + 1)
  .map(v => v.textContent.trim());

for (const width of WIDTHS) {
  test(`SM189.78J - Ativos ${width}px: indicadores (KPIs) sem valor monetário cortado`, async () => {
    await withAssets(width, 'light', async page => {
      assert.deepEqual(await page.evaluate(KPI_VALUE_OVERFLOW), []);
    });
  });
}

test('SM189.78J - Ativos 320px: indicadores com valores grandes passam a duas colunas sem cortar', async () => {
  await withAssets(320, 'dark', async page => {
    await page.evaluate(() => {
      const vals = ['R$ 100.000.000,00', '-R$ 12.500.000,00', '+R$ 700.000,00'];
      document.querySelectorAll('.assets-kpi-card .assets-kpi-value').forEach((v, i) => { v.textContent = vals[i % vals.length]; });
      fitAssetAccordionHeaders(document.getElementById('root'));
    });
    assert.deepEqual(await page.evaluate(KPI_VALUE_OVERFLOW), []);
    const mode = await page.evaluate(() => document.querySelector('.assets-premium-shell .assets-kpi-grid').getAttribute('data-kpi-fit'));
    assert.ok(mode === 'two' || mode === 'stack', `modo de ajuste aplicado (${mode})`);
  });
});
