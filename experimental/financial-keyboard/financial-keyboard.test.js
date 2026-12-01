'use strict';
// SM189 — Hermes Master V2 — Teclado financeiro personalizado (candidata experimental isolada).
// TDD: teste primeiro. Nenhuma implementação ainda.
const assert = require('node:assert/strict');
const test = require('node:test');

// Carrega o módulo sob teste (não existe ainda -> falha de importação é o estado RED esperado).
let FinancialKeyboard;
try {
  FinancialKeyboard = require('./financial-keyboard.js');
} catch (e) {
  FinancialKeyboard = null;
}

// Helpers de variante
const VARIANT = { MONEY: 'MONEY', DECIMAL: 'DECIMAL', QUANTITY: 'QUANTITY', PERCENTAGE: 'PERCENTAGE' };

function makeKeyboard(variant = VARIANT.MONEY, initialValue = '') {
  if (!FinancialKeyboard) throw new Error('financial-keyboard.js não implementado (RED)');
  return FinancialKeyboard.create({ variant, initialValue });
}

test('RED: financial-keyboard module exists', () => {
  assert.ok(FinancialKeyboard, 'módulo financial-keyboard.js deve existir');
});

test('RED: MONEY escala de centavos — 1 = R$0,01', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1');
  assert.equal(k.formatted(), 'R$0,01');
  assert.equal(k.rawValue(), 0.01);
});

test('RED: MONEY 12 = R$0,12', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2');
  assert.equal(k.formatted(), 'R$0,12');
  assert.equal(k.rawValue(), 0.12);
});

test('RED: MONEY 123 = R$1,23', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2'); k.pressDigit('3');
  assert.equal(k.formatted(), 'R$1,23');
  assert.equal(k.rawValue(), 1.23);
});

test('RED: MONEY 123456 = R$1.234,56', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  for (const d of '123456') k.pressDigit(d);
  assert.equal(k.formatted(), 'R$1.234,56');
  assert.equal(k.rawValue(), 1234.56);
});

test('RED: MONEY não aplica escala centavos a DECIMAL', () => {
  const k = makeKeyboard(VARIANT.DECIMAL);
  k.pressDigit('1'); k.pressDigit('2'); k.pressDigit('3');
  assert.notEqual(k.formatted(), 'R$1,23');
});

test('RED: campo vazio não é zero', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  assert.equal(k.isEmpty(), true);
  assert.equal(k.rawValue(), null);
});

test('RED: zero explícito é diferente de vazio', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('0');
  assert.equal(k.isEmpty(), false);
  assert.equal(k.rawValue(), 0);
  assert.equal(k.formatted(), 'R$0,00');
});

test('RED: apagar último dígito (backspace)', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2'); k.pressDigit('3');
  k.backspace();
  assert.equal(k.formatted(), 'R$0,12');
  k.backspace(); k.backspace();
  assert.equal(k.isEmpty(), true);
});

test('RED: limpar (C) retorna a vazio', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2');
  k.clear();
  assert.equal(k.isEmpty(), true);
  assert.equal(k.rawValue(), null);
});

test('RED: cancelar preserva valor original', () => {
  const k = makeKeyboard(VARIANT.MONEY, 'R$10,00');
  k.pressDigit('5');
  const cancelled = k.cancel();
  assert.equal(cancelled, 'R$10,00');
  assert.equal(k.formatted(), 'R$10,00');
});

test('RED: confirmar retorna valor atual', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2'); k.pressDigit('3');
  assert.equal(k.confirm(), 'R$1,23');
});

test('RED: edição carrega valor existente', () => {
  const k = makeKeyboard(VARIANT.MONEY, 'R$25,50');
  assert.equal(k.formatted(), 'R$25,50');
  assert.equal(k.rawValue(), 25.50);
});

test('RED: reabertura mantém valor confirmado', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('0');
  const confirmed = k.confirm(); // R$0,10
  k.reopen();
  assert.equal(k.formatted(), confirmed);
});

test('RED: DECIMAL respeita precisão própria (não escala centavos)', () => {
  const k = makeKeyboard(VARIANT.DECIMAL);
  k.pressDigit('1'); k.pressDigit('2'); k.pressDigit('3');
  // DECIMAL não deve dividir por 100 como MONEY: 123 dígitos = 123, não 1,23
  assert.equal(k.rawValue(), 123);
  // Sem separador decimal, formato mostra inteiro com separador de milhar
  assert.equal(k.formatted(), '123');
});

test('RED: QUANTITY aceita inteiro e fracionário', () => {
  const k = makeKeyboard(VARIANT.QUANTITY);
  k.pressDigit('1'); k.pressDigit('0');
  assert.equal(k.rawValue(), 10);
  k.pressDecimalSeparator();
  k.pressDigit('5');
  assert.equal(k.rawValue(), 10.5);
});

test('RED: PERCENTAGE aceita valor percentual', () => {
  const k = makeKeyboard(VARIANT.PERCENTAGE);
  k.pressDigit('3'); k.pressDigit('5');
  assert.equal(k.rawValue(), 35);
});

test('RED: não arredonda valor existente ao abrir/fechar editor', () => {
  const k = makeKeyboard(VARIANT.MONEY, 'R$1,234,567,89');
  const before = k.rawValue();
  k.reopen();
  k.cancel();
  assert.equal(k.rawValue(), before);
});

test('RED: não confunde vazio com zero em validação', () => {
  const empty = makeKeyboard(VARIANT.MONEY);
  const zero = makeKeyboard(VARIANT.MONEY);
  zero.pressDigit('0');
  assert.notEqual(empty.rawValue(), zero.rawValue());
});

test('RED: teclado físico — tecla numérica entra como dígito', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.onKey('1');
  assert.equal(k.formatted(), 'R$0,01');
});

test('RED: teclado físico — Backspace apaga último dígito', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  k.pressDigit('1'); k.pressDigit('2');
  k.onKey('Backspace');
  assert.equal(k.formatted(), 'R$0,01');
});

test('RED: acessibilidade — aria-label presente', () => {
  const k = makeKeyboard(VARIANT.MONEY);
  assert.ok(k.ariaLabel && k.ariaLabel.length > 0);
});
