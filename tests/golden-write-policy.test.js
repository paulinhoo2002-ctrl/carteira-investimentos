'use strict';
// SM189.79A.3: prova da política de escrita do golden (somente leitura por padrão).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { planGoldenWrite } = require('../scripts/qa/golden-write-policy');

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

test('o gerador de golden usa a política e não grava fora dela', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'qa', 'fase1a-golden.js'), 'utf8');
  assert.match(src, /planGoldenWrite\(\{ args, existingText, newText \}\)/);
  assert.match(src, /if \(plan\.action === 'write'\) \{[\s\S]*?writeFileSync\(out, newText\)/);
  assert.equal(/writeFileSync\(out, JSON\.stringify/.test(src), false, 'escrita direta sem política não pode existir');
});
