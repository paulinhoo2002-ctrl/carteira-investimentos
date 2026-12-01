'use strict';
// SM189.77F: semântica de Proventos por cobertura (UNKNOWN != ZERO) e separação de registros do badge.
// Cenários sintéticos chamam a função pura reportsIncomeKpi(data) já carregada na página;
// o cenário de badge usa o fixture rico com um registro pendente real.
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { startLocalHttpServer } = require('./local-http-server');
const { resolveChromePath } = require('./helpers/chrome-path');
const { applyRichFixture } = require('./helpers/fp-rich-fixture');

const repo = path.join(__dirname, '..');

async function withPage(fn) {
  const harness = await startLocalHttpServer(repo);
  const { chromium } = require('playwright-core');
  const browser = await chromium.launch({ executablePath: resolveChromePath(), headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.goto(harness.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await fn(page);
  } finally {
    await browser.close();
    harness.server.close();
  }
}

const kpi = (page, data) => page.evaluate(d => reportsIncomeKpi(d), data);
const base = { proventosCount: 0, incomePeriodTotal: 0, income: { completeMonthCount: 0 } };

test('A: carteira vazia, sem registros e cobertura 0/12 mostra "—" e Sem histórico comprovado', () => withPage(async page => {
  const r = await kpi(page, base);
  assert.equal(r.value, '—');
  assert.equal(r.state, 'Sem histórico comprovado');
}));

test('B: registros parciais com cobertura incompleta mostram o valor registrado, sinalizado como parcial', () => withPage(async page => {
  const r = await kpi(page, { proventosCount: 2, incomePeriodTotal: 150, income: { completeMonthCount: 4 } });
  assert.match(r.value, /150,00/);
  assert.equal(r.state, 'Registrado · cobertura parcial');
}));

test('C: cobertura completa sem recebimentos registrados permite R$ 0,00 (zero conhecido)', () => withPage(async page => {
  const r = await kpi(page, { proventosCount: 0, incomePeriodTotal: 0, income: { completeMonthCount: 12 } });
  assert.equal(r.value.replace(/ /g, ' '), 'R$ 0,00');
  assert.equal(r.state, 'Zero conhecido: cobertura completa');
}));

test('D: cobertura completa com recebimentos mostra o total confirmado', () => withPage(async page => {
  const r = await kpi(page, { proventosCount: 3, incomePeriodTotal: 420.5, income: { completeMonthCount: 12 } });
  assert.match(r.value, /420,50/);
  assert.equal(r.state, 'Confirmado');
}));

test('UNKNOWN != ZERO: sem registros e cobertura parcial nunca produz R$ 0,00', () => withPage(async page => {
  for (const cov of [0, 1, 11]) {
    const r = await kpi(page, { proventosCount: 0, incomePeriodTotal: 0, income: { completeMonthCount: cov } });
    assert.notEqual(r.value, 'R$ 0,00', `cobertura ${cov}/12 não pode virar zero`);
  }
}));

test('Relatórios: badge de registros é separado em confirmados e pendentes, sem pendentes nos totais', () => withPage(async page => {
  await applyRichFixture(page);
  await page.evaluate(() => {
    const base = S.aportes.find(a => String(a.operation).toLowerCase() === 'compra') || S.aportes[0];
    S.aportes.unshift({ ...base, id: 'SM77F_PENDING', date: base.date, reconciliationStatus: 'PENDING_RECONCILIATION' });
    go('relatorios');
  });
  await page.waitForFunction(() => [...document.querySelectorAll('.reports-footnote')].some(n => /pendente/.test(n.textContent)));
  const text = await page.evaluate(() => [...document.querySelectorAll('.reports-footnote')].map(n => n.textContent).find(t => /pendente/.test(t)) || '');
  const normalized = text.replace(/ /g, ' ');
  const match = normalized.match(/(\d+) confirmados · (\d+) pendentes?/);
  assert.ok(match, `rodapé de confirmados/pendentes ausente: ${normalized}`);
  const pending = Number(match[2]);
  assert.ok(pending >= 1, 'o pendente inserido precisa aparecer no rodapé');
  const total = await page.evaluate(() => {
    const badge = [...document.querySelectorAll('.reports-panel .reports-badge')]
      .find(b => /registros/.test(b.textContent));
    return Number((badge?.textContent || '').match(/\d+/)?.[0]);
  });
  assert.equal(Number(match[1]) + pending, total, 'confirmados + pendentes deve igualar o total declarado no badge');
}));
