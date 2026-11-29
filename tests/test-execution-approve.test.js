'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApprovalPlan, parseArgs } = require('../scripts/qa/test-execution-approval-core.js');
const approvalTool = require('../scripts/qa/test-execution-approve.js');
const { parseExisting } = approvalTool;
const { approvalSha256: sha256, matchesApprovalHash } = require('../scripts/qa/test-execution-policy.js');

const sourceA = 'const value = 1;\n';
// SHA-256 literal de sourceA, conferido por hashlib e crypto (nao reusa sha256 do modulo testado).
const SHA_SOURCE_A = '8de5c07db8deb3b75dedd9b5bc999669936cea181ae0033c27c4e2071a6e434d';
const sourceB = 'const value = 2;\n';
const itemA = { PATH: 'tests/a.test.js', KIND: 'test', EXECUTED_BY_TEST_CHAIN: false };
const itemB = { PATH: 'tests/b.test.js', KIND: 'test', EXECUTED_BY_TEST_CHAIN: false };
const decision = { RUN_POLICY: 'run', JUSTIFICATION: 'Teste local puro, sem rede ou escrita.' };

test('approval generator: writer do manifesto nao e exposto ao importar o modulo', () => {
  assert.equal(Object.hasOwn(approvalTool, 'writeAtomically'), false);
});

function plan({ requestedPaths = [], items = [itemA, itemB], decisions = { [itemA.PATH]: decision, [itemB.PATH]: decision }, existing = {}, sources = { [itemA.PATH]: sourceA, [itemB.PATH]: sourceB }, forceRenew = false } = {}) {
  return createApprovalPlan({ items, decisions, existing, requestedPaths, forceRenew, readSource: item => sources[item.PATH] });
}

test('approval generator: gravacao sem arquivo explicitamente selecionado e negada', () => {
  assert.throws(() => parseArgs(['--write']), /EXPLICIT_APPROVAL_REQUIRED/);
});

test('approval generator: caminhos fora das raizes autorizadas e traversal sao negados', () => {
  assert.throws(() => parseArgs(['--write', '--approve', 'scripts/other/example.js']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--write', '--approve', 'tests/../scripts/qa/example.js']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--write', '--approve', 'tests\\..\\scripts\\qa\\example.js']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--write', '--approve', 'tests//example.test.js']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--write', '--approve', 'scripts/qa/../outside.js']), /APPROVE_PATH_INVALID/);
  assert.throws(() => parseArgs(['--write', '--approve', 'scripts/qa/example.txt']), /APPROVE_PATH_INVALID/);
});

test('approval generator: helper QA exige arquivo selecionado e decisao explicita', () => {
  const file = 'scripts/qa/sandbox-launch-core.js';
  const args = parseArgs(['--write', '--approve', file]);
  assert.deepEqual(args.approvePaths, [file]);
  const result = plan({ requestedPaths: args.approvePaths, decisions: { [file]: decision }, sources: { [file]: 'const helper = true;\n' } });
  assert.deepEqual(result.updated, [file]);
  assert.equal(result.canWrite, true);
  const denied = plan({ requestedPaths: args.approvePaths, decisions: {}, sources: { [file]: 'const helper = true;\n' } });
  assert.equal(denied.denied[0].reason, 'RUN_POLICY_E_JUSTIFICATIVA_EXPLICITAS_OBRIGATORIAS');
});

test('approval generator: arquivo oficial malformado ou com caminhos nao canonicos e recusado', () => {
  const valid = { approvals: {
    [itemA.PATH]: { SHA256: 'a'.repeat(64) },
    'scripts/qa/test-runner-policy.js': { SHA256: 'b'.repeat(64) },
  } };
  assert.deepEqual(parseExisting(Buffer.from(JSON.stringify(valid))), valid);
  assert.throws(() => parseExisting(Buffer.from(JSON.stringify({ approvals: [] }))), /APPROVALS_FILE_INVALID/);
  assert.throws(() => parseExisting(Buffer.from(JSON.stringify({ approvals: { 'tests/../outside.js': { SHA256: 'a'.repeat(64) } } }))), /APPROVAL_ENTRY_INVALID/);
  assert.throws(() => parseExisting(Buffer.from(JSON.stringify({ approvals: { [itemA.PATH]: { SHA256: 'bad' } } }))), /APPROVAL_ENTRY_INVALID/);
});

test('approval generator: modos conflitantes e renovacao fora de write sao negados', () => {
  assert.throws(() => parseArgs(['--check', '--write', '--approve', itemA.PATH]), /MODE_CONFLICT/);
  assert.throws(() => parseArgs(['--force-renew', '--approve', itemA.PATH]), /FORCE_RENEW_REQUIRES_WRITE/);
});

test('approval generator: plano atualiza somente arquivo explicitamente indicado', () => {
  const args = parseArgs(['--write', '--approve', itemA.PATH]);
  const result = plan({ requestedPaths: args.approvePaths });
  assert.deepEqual(result.updated, [itemA.PATH]);
  assert.equal(result.canWrite, true);
  assert.equal(result.approvals[itemA.PATH].SHA256, SHA_SOURCE_A);
  assert.equal(Object.hasOwn(result.approvals, itemB.PATH), false);
});

test('approval generator: aprovacoes nao selecionadas sao preservadas', () => {
  const existing = { 'tests/legacy.test.js': { SHA256: 'f'.repeat(64), METHOD: 'reviewed' } };
  const result = plan({ requestedPaths: [itemA.PATH], existing });
  assert.deepEqual(result.approvals['tests/legacy.test.js'], existing['tests/legacy.test.js']);
  assert.equal(result.updated.length, 1);
});

test('approval generator: hash divergente requer revisao explicita do arquivo', () => {
  const existing = { [itemA.PATH]: { SHA256: 'f'.repeat(64) } };
  const denied = plan({ requestedPaths: [itemA.PATH], existing });
  assert.equal(denied.denied.length, 1);
  assert.equal(denied.canWrite, false);
  const renewed = plan({ requestedPaths: [itemA.PATH], existing, forceRenew: true });
  assert.deepEqual(renewed.updated, [itemA.PATH]);
  assert.equal(renewed.approvals[itemA.PATH].SHA256, SHA_SOURCE_A);
});

test('approval generator: revalidacao pos-review aceita somente diferenca CRLF/LF e rejeita conteudo alterado', () => {
  const reviewedHash = SHA_SOURCE_A;
  const crlfSource = sourceA.replace(/\n/g, '\r\n');
  assert.equal(matchesApprovalHash(crlfSource, reviewedHash), true);
  assert.equal(matchesApprovalHash(sourceB, reviewedHash), false);
  assert.equal(matchesApprovalHash(sourceA, 'malformed'), false);
});

test('approval generator: politica ausente ou fonte nao legivel falha fechada', () => {
  const noDecision = plan({ requestedPaths: [itemA.PATH], decisions: {} });
  assert.equal(noDecision.canWrite, false);
  assert.match(noDecision.denied[0].reason, /RUN_POLICY/);
  const noSource = plan({ requestedPaths: [itemA.PATH], sources: {} });
  assert.equal(noSource.canWrite, false);
  assert.equal(noSource.denied[0].reason, 'FONTE_NAO_LEGIVEL');
});

test('approval generator: ALLOW_SIGNALS com formato invalido falha fechado', () => {
  const invalid = plan({ requestedPaths: [itemA.PATH], decisions: { [itemA.PATH]: { ...decision, ALLOW_SIGNALS: 'FS_WRITE' } } });
  assert.equal(invalid.canWrite, false);
  assert.equal(invalid.denied[0].reason, 'ALLOW_SIGNALS_INVALIDOS');
});

test('approval generator: teste executado pela cadeia oficial nao pode receber aprovacao extra', () => {
  const official = { ...itemA, EXECUTED_BY_TEST_CHAIN: true };
  const result = plan({ requestedPaths: [itemA.PATH], items: [official] });
  assert.equal(result.canWrite, false);
  assert.equal(result.denied[0].reason, 'TESTE_NAO_ELEGIVEL');
});
