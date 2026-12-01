'use strict';
// SM189.79A.3 (Supermissão 29): ativo de navegador (kind: browser-asset) no sanitizador.
// Positivo: index.html tracked entra como ativo de navegador sem análise de módulo Node.
// Negativos: kind desconhecido e ativo de navegador em tests/ ou scripts/ são recusados.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { buildSnapshot, readHeadTree } = require('../scripts/qa/snapshot-sanitizer.js');

const ROOT = path.resolve(__dirname, '..');
const HEAD = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const BRANCH = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();

function manifestFor(entries) {
  return { head: HEAD, branch: BRANCH, files: entries };
}

function runWith(entries) {
  return buildSnapshot(manifestFor(entries), {
    root: ROOT,
    actualHead: HEAD,
    actualBranch: BRANCH,
    headTree: readHeadTree(ROOT, HEAD),
    nodeVersion: process.version,
  });
}

function sha(rel) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, rel))).digest('hex');
}

test('ativo de navegador: index.html tracked entra sem análise de módulo Node (positivo)', () => {
  const snap = runWith([{ path: 'index.html', readonly: true, SHA256: sha('index.html'), kind: 'browser-asset' }]);
  assert.equal(snap.erros.filter(e => e.path === 'index.html').length, 0, 'sem erros para index.html: ' + JSON.stringify(snap.erros));
  assert.ok(snap.files['index.html'], 'index.html presente no snapshot');
  assert.equal(snap.files['index.html'].sha256, sha('index.html'));
});

test('kind desconhecido é recusado (negativo)', () => {
  const snap = runWith([{ path: 'index.html', readonly: true, SHA256: sha('index.html'), kind: 'qualquer-coisa' }]);
  assert.ok(snap.erros.some(e => e.path === 'index.html' && e.reason === 'KIND_DESCONHECIDO'));
});

test('ativo de navegador em tests/ é recusado (negativo: código executado pelo Node)', () => {
  const rel = 'tests/snapshot-sanitizer.test.js';
  const snap = runWith([{ path: rel, readonly: true, SHA256: sha(rel), kind: 'browser-asset' }]);
  assert.ok(snap.erros.some(e => e.path === rel && e.reason === 'BROWSER_ASSET_EM_CAMINHO_NODE'));
});
