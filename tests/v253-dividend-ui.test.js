const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const DividendIntelligence = require('../dividend-intelligence');

const html = fs.readFileSync('index.html', 'utf8');

test('V253 carrega engine puro antes do bootstrap da tela', () => {
  assert.match(html, /<script src="dividend-intelligence\.js"><\/script>/);
  assert.match(html, /function v253DividendIntelligencePanel\(rows\)/);
  assert.match(html, /v253-income-intelligence/);
});

test('painel V253 explicita estados de renda sem oferecer escrita', () => {
  assert.match(html, /anunciados ficam fora do recebido/);
  assert.match(html, /não são recebimentos/);
  assert.doesNotMatch(html, /confirmar.*provento/i);
});

test('V253 distingue validade dos eventos de cobertura mensal confirmada', () => {
  const start = html.indexOf('function v253DividendIntelligencePanel(rows)');
  const end = html.indexOf('\nfunction canonDividendOverview', start);
  assert.ok(start >= 0 && end > start, 'V253 panel source must be bounded');
  const panel = html.slice(start, end);
  assert.match(panel, /const coverageLabel='Cobertura mensal não confirmada'/);
  assert.match(panel, /A cobertura mensal não foi confirmada/);
  assert.match(panel, /const paidMoney=\(value,eventCount\)=>value==null\|\|\(value===0&&!eventCount\)\?'—':fmt\(value\)/);
  assert.doesNotMatch(panel, /eventSetValid/);
  assert.doesNotMatch(panel, /FULL_COVERAGE:'Cobertura completa'/);
  assert.doesNotMatch(panel, /período coberto/);
});

test('V253 mantém YTD e últimos 12 meses desconhecidos sem cobertura do período', () => {
  const start = html.indexOf('function v253DividendIntelligencePanel(rows)');
  const end = html.indexOf('\nfunction canonDividendOverview', start);
  const panel = html.slice(start, end);
  const now = new Date('2026-11-26T12:00:00-03:00');
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
  }
  const context = {
    DividendIntelligence,
    Date: FixedDate,
    rows: [{ id: 'old-paid', date: '2024-01-15', ticker: 'AAA3', type: 'Dividendo', value: 100, source: 'synthetic' }],
    fmt: value => `R$ ${value}`,
    esc: value => String(value),
    brDate: value => value,
  };
  new vm.Script(`${panel}\nrendered = v253DividendIntelligencePanel(rows);`).runInNewContext(context);
  assert.match(context.rendered, /<span>YTD pago<\/span><strong>—<\/strong>/);
  assert.match(context.rendered, /<span>Últimos 12 meses<\/span><strong>—<\/strong>/);
  assert.match(context.rendered, /sem registros · cobertura mensal não confirmada/);
});

test('V253 mostra zero quando existe evento PAID de valor zero', () => {
  const start = html.indexOf('function v253DividendIntelligencePanel(rows)');
  const end = html.indexOf('\nfunction canonDividendOverview', start);
  const panel = html.slice(start, end);
  const now = new Date('2026-11-26T12:00:00-03:00');
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
  }
  const context = {
    DividendIntelligence,
    Date: FixedDate,
    rows: [{ id: 'zero-paid', date: '2026-02-10', ticker: 'QAZ3', type: 'Dividendo', value: 0, state: 'PAID', source: 'synthetic' }],
    fmt: value => `R$ ${value}`,
    esc: value => String(value),
    brDate: value => value,
  };
  new vm.Script(`${panel}\nrendered = v253DividendIntelligencePanel(rows);`).runInNewContext(context);
  assert.match(context.rendered, /<span>YTD pago<\/span><strong>R\$ 0<\/strong><small>evento PAID registrado/);
  assert.match(context.rendered, /<span>Últimos 12 meses<\/span><strong>R\$ 0<\/strong><small>evento PAID registrado/);
  assert.match(context.rendered, /<span>Eventos pagos<\/span><strong>1<\/strong>/);
});
