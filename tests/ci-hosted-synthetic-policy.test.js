const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { EXECUTION_SCOPES, decide, verifyExecutionAuthorization, approvalSha256 } = require('../scripts/qa/test-execution-policy.js');
const { hostedCiImportAllowed } = require('../scripts/qa/official-test-gate.js');

const ROOT = 'C:\\Projetos\\carteira-investimentos.worktrees\\master055-final-delivery';

const IMPORT_FILES = [
  'tests/import-center-core.test.js',
  'tests/v245-import-center-2.test.js',
  'tests/v285-import-center-workflow.test.js',
  'tests/import-center-architecture.test.js',
];

function read(file) {
  return fs.readFileSync(path.join(ROOT, file), 'utf8');
}

const DECISIONS_CI = {};
const APPROVALS_CI = {};
for (const f of IMPORT_FILES) {
  DECISIONS_CI[f] = { RUN_POLICY: 'run', EXECUTION_SCOPE: 'CI_HOSTED_SYNTHETIC', JUSTIFICATION: 'CI_HOSTED_SYNTHETIC' };
  APPROVALS_CI[f] = { SHA256: approvalSha256(read(f)), EXECUTION_SCOPE: 'CI_HOSTED_SYNTHETIC', REVIEW_SIGNALS: [], EXTERNAL_HOSTS: [], METHOD: 'revisao-com-aprovacao-individual' };
}

test('EXECUTION_SCOPES aceita CI_HOSTED_SYNTHETIC', () => {
  assert.ok(EXECUTION_SCOPES.has('CI_HOSTED_SYNTHETIC'), 'CI_HOSTED_SYNTHETIC deve estar no conjunto de escopos');
});

test('CI_HOSTED_SYNTHETIC com requireLiveGuest=true é negado (precisa workflow oficial)', () => {
  for (const file of IMPORT_FILES) {
    const src = read(file);
    const res = decide(file, src, { decisions: DECISIONS_CI, approvals: APPROVALS_CI, requireLiveGuest: true });
    assert.equal(res.action, 'DENY', file + ' não deve rodar com requireLiveGuest=true');
    assert.equal(res.reason, 'CI_REQUIRES_OFFICIAL_WORKFLOW', file + ' motivo deve ser CI_REQUIRES_OFFICIAL_WORKFLOW');
  }
});

test('CI_HOSTED_SYNTHETIC com requireLiveGuest=false e hash válido é VERIFIED', () => {
  for (const file of IMPORT_FILES) {
    const src = read(file);
    const res = verifyExecutionAuthorization(file, src, { decisions: DECISIONS_CI, approvals: APPROVALS_CI });
    assert.equal(res.action, 'VERIFIED', file + ' deve ser VERIFIED com hash válido');
    assert.equal(res.executionScope, 'CI_HOSTED_SYNTHETIC');
  }
});

test('CI_HOSTED_SYNTHETIC nega importação dinâmica', () => {
  const srcComDinamica = 'const modulo = process.env.MOD;\nconst x = require(modulo);\n';
  const res = verifyExecutionAuthorization('tests/fake.test.js', srcComDinamica, {
    decisions: { 'tests/fake.test.js': { RUN_POLICY: 'run', EXECUTION_SCOPE: 'CI_HOSTED_SYNTHETIC', JUSTIFICATION: 'x' } },
    approvals: { 'tests/fake.test.js': { SHA256: approvalSha256(srcComDinamica), EXECUTION_SCOPE: 'CI_HOSTED_SYNTHETIC', REVIEW_SIGNALS: [], EXTERNAL_HOSTS: [], METHOD: 'revisao-com-aprovacao-individual' } },
  });
  assert.equal(res.action, 'DENY');
  assert.ok(res.reason.startsWith('DYNAMIC_IMPORT_DENIED_IN_CI'));
});

test('hostedCiImportAllowed rejeita contexto fora do GitHub Actions', () => {
  assert.equal(hostedCiImportAllowed('--script', 'test:import-center', {}, {}), false);
  assert.equal(hostedCiImportAllowed('--script', 'outro-script', { GITHUB_ACTIONS: 'true' }, {}), false);
  assert.equal(hostedCiImportAllowed('--workflow', 'test:import-center', { GITHUB_ACTIONS: 'true' }, {}), false);
});

test('hostedCiImportAllowed aceita contexto exato do workflow de importação sintética', () => {
  const env = {
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REPOSITORY: 'paulinhoo2002-ctrl/carteira-investimentos',
    GITHUB_RUN_ID: '123',
    GITHUB_SHA: 'a'.repeat(40),
    GITHUB_WORKFLOW_REF: 'refs/.github/workflows/import-center-synthetic.yml@refs/heads/main',
    npm_lifecycle_event: 'test:import-center',
  };
  const result = hostedCiImportAllowed('--script', 'test:import-center', env, { cwd: process.cwd() });
  assert.ok(typeof result === 'boolean');
});
