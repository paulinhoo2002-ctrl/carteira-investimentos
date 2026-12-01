'use strict';
// SM189.79A.3 (Supermissão 19): pin externo do manifesto e runtime dedicado — positivos e negativos.
// Fixtures somente em os.tmpdir(); nenhum arquivo do repositório é alterado.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { computeBinding, verifyPin, writePin, readPin, sha256 } = require('../scripts/qa/sandbox-pin.js');
const { buildRuntime, verifyRuntime } = require('../scripts/qa/sandbox-runtime.js');

const ROOT = path.join(__dirname, '..');
const HEAD = 'a'.repeat(40);

function tmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeManifest(dir, body = 'files: []') {
  const p = path.join(dir, 'manifesto.json');
  fs.writeFileSync(p, body);
  return p;
}

test('pin: vinculo recalculado confere com o pin gravado (positivo)', () => {
  const dir = tmp('sm189-pin-ok-');
  try {
    const manifestPath = makeManifest(dir);
    const current = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b', snapshotIntegrity: 'c'.repeat(64) });
    const pinPath = path.join(dir, 'PIN.json');
    writePin({ pinPath, current, confirm: current.binding, reviewer: 'revisor-teste', justification: 'fixture' });
    assert.deepEqual(verifyPin(readPin(pinPath), current), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pin: manifesto adulterado com hashes recalculados diverge do pin (negativo)', () => {
  const dir = tmp('sm189-pin-adult-');
  try {
    const manifestPath = makeManifest(dir);
    const current = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b' });
    const pinPath = path.join(dir, 'PIN.json');
    writePin({ pinPath, current, confirm: current.binding, reviewer: 'r', justification: 'j' });
    fs.writeFileSync(manifestPath, 'files: [{"path":"forjado.js","SHA256":"' + 'd'.repeat(64) + '"}]');
    const tampered = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b' });
    const reasons = verifyPin(readPin(pinPath), tampered);
    assert.ok(reasons.includes('MANIFESTO_DIVERGE_DO_PIN'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pin: HEAD ou branch diferentes divergem (negativo)', () => {
  const dir = tmp('sm189-pin-head-');
  try {
    const manifestPath = makeManifest(dir);
    const current = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b' });
    const pinPath = path.join(dir, 'PIN.json');
    writePin({ pinPath, current, confirm: current.binding, reviewer: 'r', justification: 'j' });
    const other = computeBinding({ root: ROOT, manifestPath, head: 'e'.repeat(40), branch: 'outra' });
    const reasons = verifyPin(readPin(pinPath), other);
    assert.ok(reasons.includes('HEAD_DIVERGE_DO_PIN'));
    assert.ok(reasons.includes('BRANCH_DIVERGE_DO_PIN'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pin: ausencia de pin falha fechado; regravacao sem confirmacao exata e recusada', () => {
  const dir = tmp('sm189-pin-write-');
  try {
    const manifestPath = makeManifest(dir);
    const current = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b' });
    assert.deepEqual(verifyPin(readPin(path.join(dir, 'nao-existe.json')), current), ['PIN_AUSENTE_OU_INVALIDO']);
    const pinPath = path.join(dir, 'PIN.json');
    assert.throws(() => writePin({ pinPath, current, confirm: 'f'.repeat(64), reviewer: 'r', justification: 'j' }), /CONFIRMACAO_DE_VINCULO_NAO_CONFERE/);
    assert.equal(fs.existsSync(pinPath), false, 'confirmacao errada nao grava pin');
    writePin({ pinPath, current, confirm: current.binding, reviewer: 'r', justification: 'j' });
    assert.throws(() => writePin({ pinPath, current, confirm: current.binding, reviewer: 'r', justification: 'j' }), /PIN_EXISTENTE_PRESERVADO/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pin: alteracao de arquivo de politica diverge do pin (negativo)', () => {
  const dir = tmp('sm189-pin-policy-');
  try {
    const manifestPath = makeManifest(dir);
    const current = computeBinding({ root: ROOT, manifestPath, head: HEAD, branch: 'b' });
    const forged = { ...current, files: { ...current.files, 'scripts/qa/secure-file.js': sha256(Buffer.from('x')) } };
    const reasons = verifyPin(current, forged);
    assert.ok(reasons.includes('ARQUIVO_DIVERGE_DO_PIN:scripts/qa/secure-file.js'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('runtime: montagem e verificacao com manifesto de hashes (positivo)', () => {
  const dir = tmp('sm189-rt-ok-');
  try {
    const node = path.join(dir, 'fake-node.exe'); fs.writeFileSync(node, 'NODE');
    const pw = path.join(dir, 'pw'); fs.mkdirSync(pw); fs.writeFileSync(path.join(pw, 'index.js'), 'module.exports={}');
    const chrome = path.join(dir, 'chrome'); fs.mkdirSync(chrome); fs.writeFileSync(path.join(chrome, 'chrome.exe'), 'CHROME');
    const dest = path.join(dir, 'runtime');
    const manifest = buildRuntime({ dest, nodeExe: node, playwrightDir: pw, chromeAppDir: chrome });
    assert.equal(Object.keys(manifest.files).length, 3);
    assert.deepEqual(verifyRuntime(dest), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('runtime: link simbolico, destino existente e arquivo adulterado sao recusados (negativo)', () => {
  const dir = tmp('sm189-rt-neg-');
  try {
    const node = path.join(dir, 'node.exe'); fs.writeFileSync(node, 'NODE');
    const pw = path.join(dir, 'pw'); fs.mkdirSync(pw); fs.writeFileSync(path.join(pw, 'a.js'), 'a');
    const chrome = path.join(dir, 'chrome'); fs.mkdirSync(chrome); fs.writeFileSync(path.join(chrome, 'c.exe'), 'c');
    const dest = path.join(dir, 'runtime');
    buildRuntime({ dest, nodeExe: node, playwrightDir: pw, chromeAppDir: chrome });
    assert.throws(() => buildRuntime({ dest, nodeExe: node, playwrightDir: pw, chromeAppDir: chrome }), /RUNTIME_DESTINO_EXISTENTE_PRESERVADO/);

    fs.writeFileSync(path.join(dest, 'node.exe'), 'ADULTERADO');
    assert.ok(verifyRuntime(dest).some(r => r.startsWith('HASH_DIVERGENTE:node.exe')));
    fs.writeFileSync(path.join(dest, 'extra.bin'), 'x');
    assert.ok(verifyRuntime(dest).some(r => r === 'ARQUIVO_EXTRA:extra.bin'));

    const linkDir = path.join(dir, 'pw-link');
    try { fs.symlinkSync(pw, linkDir, 'junction'); } catch { return; }
    assert.throws(() => buildRuntime({ dest: path.join(dir, 'r2'), nodeExe: node, playwrightDir: linkDir, chromeAppDir: chrome }), /ORIGEM_SIMBOLICA_RECUSADA/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
