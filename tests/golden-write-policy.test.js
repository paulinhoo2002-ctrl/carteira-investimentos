'use strict';
// SM189.79A.3: prova da política de escrita do golden (somente leitura por padrão).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { planGoldenWrite, validateGoldenDestination, writeGoldenAtomically } = require('../scripts/qa/golden-write-policy');

const SAME = '{"a":1}\n';
const DIFF = '{"a":2}\n';

test('positivo: sem --write e conteúdo idêntico não grava nada (dry-run, código 0)', () => {
  const p = planGoldenWrite({ args: [], existingText: SAME, newText: SAME });
  assert.equal(p.action, 'dry-run');
  assert.equal(p.exitCode, 0);
});

test('negativo: sem --write e conteúdo diferente é recusado com código 2 (regeneração acidental detectada)', () => {
  const p = planGoldenWrite({ args: [], existingText: SAME, newText: DIFF });
  assert.equal(p.action, 'dry-run');
  assert.equal(p.exitCode, 2);
  assert.match(p.reason, /nada foi gravado/);
});

test('positivo: --write com conteúdo diferente grava (escrita explícita)', () => {
  const p = planGoldenWrite({ args: ['--write'], existingText: SAME, newText: DIFF });
  assert.equal(p.action, 'write');
  assert.equal(p.exitCode, 0);
});

test('positivo: --write com conteúdo idêntico não regrava', () => {
  const p = planGoldenWrite({ args: ['--write'], existingText: SAME, newText: SAME });
  assert.equal(p.action, 'unchanged');
});

test('sem --write e golden ausente: somente leitura, orienta --write', () => {
  const p = planGoldenWrite({ args: [], existingText: null, newText: DIFF });
  assert.equal(p.action, 'dry-run');
  assert.match(p.reason, /use --write para criar/);
});

test('negativo: conteúdo gerado vazio é recusado', () => {
  const p = planGoldenWrite({ args: ['--write'], existingText: SAME, newText: '' });
  assert.equal(p.action, 'refuse');
  assert.equal(p.exitCode, 3);
});

test('negativo: somente o caminho exato do golden canônico é destino permitido', () => {
  const repo = path.join(__dirname, '..');
  assert.equal(validateGoldenDestination({ requestedPath: 'tests/fixtures/fase1a-golden.json', repoRoot: repo }), true);
  assert.equal(validateGoldenDestination({ requestedPath: 'TESTS/fixtures/fase1a-golden.json', repoRoot: repo }), false);
  assert.equal(validateGoldenDestination({ requestedPath: 'tests/fixtures/../fixtures/fase1a-golden.json', repoRoot: repo }), false);
  assert.equal(validateGoldenDestination({ requestedPath: 'index.html', repoRoot: repo }), false);
  assert.equal(validateGoldenDestination({ requestedPath: '../../outside.json', repoRoot: repo }), false);
});

test('negativo: destino cujo diretório contém junction é recusado', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-golden-junction-'));
  const fixtures = path.join(root, 'tests', 'fixtures');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(path.dirname(fixtures), { recursive: true });
  fs.mkdirSync(outside);
  try {
    fs.symlinkSync(outside, fixtures, 'junction');
  } catch (error) {
    fs.rmSync(root, { recursive: true, force: true });
    if (['EPERM', 'EACCES', 'ENOTSUP'].includes(error.code)) return t.skip(`junction creation unavailable: ${error.code}`);
    throw error;
  }
  try {
    assert.equal(validateGoldenDestination({ requestedPath: 'tests/fixtures/fase1a-golden.json', repoRoot: root }), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('escrita autorizada usa substituição atômica somente no golden temporário canônico', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-golden-write-'));
  const fixtures = path.join(root, 'tests', 'fixtures');
  const target = path.join(fixtures, 'fase1a-golden.json');
  fs.mkdirSync(fixtures, { recursive: true });
  fs.writeFileSync(target, SAME, 'utf8');
  try {
    writeGoldenAtomically({ requestedPath: 'tests/fixtures/fase1a-golden.json', repoRoot: root, content: DIFF });
    assert.equal(fs.readFileSync(target, 'utf8'), DIFF);
    assert.deepEqual(fs.readdirSync(fixtures), ['fase1a-golden.json']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('o gerador de golden usa a política e não grava fora dela', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'qa', 'fase1a-golden.js'), 'utf8');
  assert.match(src, /validateGoldenDestination\(\{ requestedPath: requestedOut, repoRoot: repo \}\)/);
  assert.match(src, /planGoldenWrite\(\{ args, existingText, newText \}\)/);
  assert.match(src, /if \(plan\.action === 'write'\) \{[\s\S]*?writeGoldenAtomically\(\{ requestedPath: requestedOut, repoRoot: repo, content: newText \}\)/);
  assert.equal(/writeFileSync\(out, JSON\.stringify/.test(src), false, 'escrita direta sem política não pode existir');
});
