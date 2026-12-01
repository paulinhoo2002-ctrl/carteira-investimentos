'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApprovalPlan, parseArgs } = require('../scripts/qa/test-execution-approval-core.js');
const { approvalSha256: sha256 } = require('../scripts/qa/test-execution-policy.js');

const path = 'tests/finance-chain.test.js';
const source = 'const amount = 1;\n';
const item = { PATH: path, KIND: 'test', EXECUTED_BY_TEST_CHAIN: true };
const decisions = { [path]: { RUN_POLICY: 'run', JUSTIFICATION: 'Revisao individual; fixture sintetica e sem efeitos externos.' } };

function createPlan({ includeTestChain = false, requestedPaths = [path] } = {}) {
  return createApprovalPlan({
    items: [item], decisions, existing: {}, requestedPaths, includeTestChain,
    readSource: candidate => candidate.PATH === path ? source : null,
  });
}

test('aprovação de teste da cadeia permanece negada sem opt-in explícito', () => {
  const result = createPlan();
  assert.equal(result.canWrite, false);
  assert.equal(result.denied[0].reason, 'TESTE_NAO_ELEGIVEL');
});

test('aprovação da cadeia com opt-in grava somente um teste explicitamente escolhido', () => {
  const args = parseArgs(['--write', '--include-test-chain', '--approve', path]);
  const result = createPlan({ includeTestChain: args.includeTestChain, requestedPaths: args.approvePaths });
  assert.equal(result.canWrite, true);
  assert.deepEqual(result.updated, [path]);
  assert.equal(result.approvals[path].SHA256, sha256(source));
  assert.deepEqual(Object.keys(result.approvals), [path]);
});

test('aprovação da cadeia exige write e um único caminho', () => {
  assert.throws(() => parseArgs(['--include-test-chain', '--approve', path]), /CHAIN_APPROVAL_REQUIRES_WRITE/);
  assert.throws(() => parseArgs(['--write', '--include-test-chain', '--approve', path, '--approve', 'tests/another.test.js']), /CHAIN_APPROVAL_SINGLE_FILE_REQUIRED/);
  assert.equal(createPlan({ includeTestChain: true, requestedPaths: [path, 'tests/another.test.js'] }).canWrite, false);
});
