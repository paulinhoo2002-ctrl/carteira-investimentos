'use strict';
// SM189.79A.3: validador estrutural de index.html — positivos, negativos e o arquivo real.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { validateIndexHtml, MIN_BYTES } = require('../scripts/qa/index-html-guard');

const FULL_HEAD = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head><meta charset="utf-8"></head>\n<body>\n<script>function go(t){S.tab=t;}</script>\n';
const PADDING = '<!-- ' + 'x'.repeat(MIN_BYTES) + ' -->\n';
const VALID = FULL_HEAD + PADDING + '</body>\n</html>\n';

test('positivo: documento completo com shell e tamanho mínimo passa', () => {
  assert.deepEqual(validateIndexHtml(VALID), []);
});

test('negativo: fragmento de tela (sem DOCTYPE, html, go) é rejeitado', () => {
  const frag = '<div class="div-premium"><h2>Dividendos</h2></div>\n';
  const p = validateIndexHtml(frag);
  assert.ok(p.some(x => /pequeno demais/.test(x)));
  assert.ok(p.some(x => /DOCTYPE ausente/.test(x)));
  assert.ok(p.some(x => /<html> ausente/.test(x)));
  assert.ok(p.some(x => /go\(\) deve aparecer/.test(x)));
});

test('negativo: documento vazio é rejeitado', () => {
  assert.ok(validateIndexHtml('').some(x => /vazio/.test(x)));
  assert.ok(validateIndexHtml('   \n  ').some(x => /vazio/.test(x)));
});

test('negativo: truncamento (sem </html> final) é detectado', () => {
  const truncated = VALID.slice(0, VALID.length - 20);
  assert.ok(validateIndexHtml(truncated).some(x => /truncamento/.test(x)));
});

test('negativo: função go() duplicada é rejeitada', () => {
  const dup = VALID.replace('</body>', '<script>function go(t){}</script></body>');
  assert.ok(validateIndexHtml(dup).some(x => /exatamente uma vez \(encontradas: 2\)/.test(x)));
});

test('negativo: entrada não textual é rejeitada', () => {
  assert.deepEqual(validateIndexHtml(null), ['conteúdo ausente ou não textual']);
});

test('index.html versionado do repositório passa na validação estrutural', () => {
  const root = path.join(__dirname, '..');
  const text = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.deepEqual(validateIndexHtml(text), []);
});
