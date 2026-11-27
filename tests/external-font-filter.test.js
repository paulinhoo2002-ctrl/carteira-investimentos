'use strict';
// SM189.79A.3 (Supermissão 34): filtro estrito de falhas de fontes externas — positivos e negativos.
// Testa a classificação pura; não acessa rede nem páginas.
const assert = require('node:assert/strict');
const test = require('node:test');
const { isExpectedFailure, classifyConsoleErrors, EXPECTED_CONSOLE_TEXT } = require('./helpers/external-font-failures.js');

const FONT = 'https://fonts.gstatic.com/s/inter/v20/abc.woff2';
const CSS = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap';
const fontFail = { url: FONT, resourceType: 'font', errorText: 'net::ERR_INTERNET_DISCONNECTED' };
const cssFail = { url: CSS, resourceType: 'stylesheet', errorText: 'net::ERR_INTERNET_DISCONNECTED' };
const consoleFor = url => ({ text: EXPECTED_CONSOLE_TEXT, url });

test('positivo: erro de console de fonte bloqueada pelo isolamento é isento e registrado', () => {
  const r = classifyConsoleErrors({ consoleErrors: [consoleFor(FONT), consoleFor(CSS)], requestFailures: [fontFail, cssFail] });
  assert.equal(r.unexpected.length, 0);
  assert.equal(r.expected.length, 2);
  assert.equal(r.expected[0].matchedFailure, FONT);
});

test('negativo: falha de fonte sem erro de console correspondente não gera isenção', () => {
  const r = classifyConsoleErrors({ consoleErrors: [], requestFailures: [fontFail] });
  assert.equal(r.expected.length, 0);
});

test('negativo: erro de console sem falha correspondente continua inesperado', () => {
  const r = classifyConsoleErrors({ consoleErrors: [consoleFor(FONT)], requestFailures: [] });
  assert.equal(r.unexpected.length, 1);
});

test('negativo: uma falha não isenta dois erros (pareamento um a um)', () => {
  const r = classifyConsoleErrors({ consoleErrors: [consoleFor(FONT), consoleFor(FONT)], requestFailures: [fontFail] });
  assert.equal(r.expected.length, 1);
  assert.equal(r.unexpected.length, 1);
});

test('negativo: host que não é de fonte do Google não é isentado', () => {
  const api = 'https://api.example.com/cotacoes.json';
  const f = { url: api, resourceType: 'fetch', errorText: 'net::ERR_INTERNET_DISCONNECTED' };
  assert.equal(isExpectedFailure(f), false);
  const r = classifyConsoleErrors({ consoleErrors: [consoleFor(api)], requestFailures: [f] });
  assert.equal(r.unexpected.length, 1);
});

test('negativo: recurso local (asset do app) não é isentado mesmo que falhe por rede', () => {
  const local = 'http://127.0.0.1:4173/portfolio-monitoring.js?v=v258-1';
  const f = { url: local, resourceType: 'script', errorText: 'net::ERR_INTERNET_DISCONNECTED' };
  assert.equal(isExpectedFailure(f), false);
});

test('negativo: script externo do Google (não fonte) não é isentado', () => {
  const script = 'https://fonts.googleapis.com/some.js';
  assert.equal(isExpectedFailure({ url: script, resourceType: 'script', errorText: 'net::ERR_INTERNET_DISCONNECTED' }), false);
});

test('negativo: erro de rede diferente de ERR_INTERNET_DISCONNECTED não é isentado', () => {
  assert.equal(isExpectedFailure({ url: FONT, resourceType: 'font', errorText: 'net::ERR_ABORTED' }), false);
  assert.equal(isExpectedFailure({ url: FONT, resourceType: 'font', errorText: 'net::ERR_CONNECTION_REFUSED' }), false);
});

test('negativo: erro de console com texto de JavaScript do app não é isentado', () => {
  const r = classifyConsoleErrors({
    consoleErrors: [{ text: 'TypeError: Cannot read properties of undefined', url: FONT }],
    requestFailures: [fontFail],
  });
  assert.equal(r.unexpected.length, 1);
  assert.equal(r.expected.length, 0);
});

test('negativo: Firebase e API do app que falham não são isentados', () => {
  const fb = 'https://firestore.googleapis.com/v1/projects/x/documents';
  assert.equal(isExpectedFailure({ url: fb, resourceType: 'fetch', errorText: 'net::ERR_INTERNET_DISCONNECTED' }), false);
});
