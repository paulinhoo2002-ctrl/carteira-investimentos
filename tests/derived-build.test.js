'use strict';
// SM189.79A.3 (Supermissão 34): artefato derivado (modern/dist) — verificação positiva e negativa.
// Fixtures somente em os.tmpdir(); nenhum arquivo do repositório é alterado; sem rede; sem Firebase.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { verifyDerivedDir, sha256, listFiles } = require('../scripts/qa/derived-build.js');

function makeDerived(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-derived-'));
  const outputs = {};
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(root, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, body);
    outputs[rel] = sha256(Buffer.from(body));
  }
  const manifest = { schema: 'derived-build-v1', head: 'a'.repeat(40), outputs, sources: {}, lockfileSha256: 'b'.repeat(64) };
  return { root, manifest };
}

test('derivado: diretório íntegro passa na verificação (positivo)', () => {
  const { root, manifest } = makeDerived({ 'modern/dist/assets/host.js': 'x=1', 'modern/dist/index.html': '<html></html>' });
  try {
    assert.deepEqual(verifyDerivedDir(manifest, root), []);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('derivado: byte alterado é recusado como divergente (negativo)', () => {
  const { root, manifest } = makeDerived({ 'modern/dist/assets/host.js': 'x=1' });
  try {
    fs.writeFileSync(path.join(root, 'modern', 'dist', 'assets', 'host.js'), 'x=2');
    assert.ok(verifyDerivedDir(manifest, root).includes('DERIVADO_HASH_DIVERGENTE:modern/dist/assets/host.js'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('derivado: arquivo ausente e arquivo inesperado são recusados (negativos)', () => {
  const { root, manifest } = makeDerived({ 'modern/dist/a.js': 'a', 'modern/dist/b.js': 'b' });
  try {
    fs.rmSync(path.join(root, 'modern', 'dist', 'b.js'));
    fs.writeFileSync(path.join(root, 'modern', 'dist', 'extra.js'), 'z');
    const reasons = verifyDerivedDir(manifest, root);
    assert.ok(reasons.includes('DERIVADO_ARQUIVO_AUSENTE:modern/dist/b.js'));
    assert.ok(reasons.includes('DERIVADO_ARQUIVO_INESPERADO:modern/dist/extra.js'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('derivado: manifesto inválido ou sem saídas é recusado (negativo)', () => {
  const { root, manifest } = makeDerived({ 'modern/dist/a.js': 'a' });
  try {
    assert.deepEqual(verifyDerivedDir({ schema: 'outro' }, root), ['DERIVADO_MANIFESTO_INVALIDO']);
    assert.ok(verifyDerivedDir({ ...manifest, outputs: {} }, root).includes('DERIVADO_SEM_SAIDAS'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('derivado: link simbólico na área de reconstrução é recusado (negativo)', () => {
  const { root } = makeDerived({ 'modern/dist/a.js': 'a' });
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-derived-out-'));
  try {
    fs.writeFileSync(path.join(outside, 'alvo.js'), 'q');
    try { fs.symlinkSync(path.join(outside, 'alvo.js'), path.join(root, 'modern', 'dist', 'link.js')); } catch { return; }
    assert.throws(() => listFiles(path.join(root, 'modern', 'dist')), /DERIVADO_SYMLINK_RECUSADO/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  }
});
