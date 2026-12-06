const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const { EXECUTION_SCOPES, decide, verifyExecutionAuthorization, approvalSha256 } = require('../scripts/qa/test-execution-policy.js');
const { hostedCiImportAllowed, verifyGitHubHostedAttestation } = require('../scripts/qa/official-test-gate.js');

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

test('hostedCiImportAllowed rejeita contexto fora do GitHub Actions', async () => {
  assert.equal(await hostedCiImportAllowed('--script', 'test:import-center', {}, {}), false);
  assert.equal(await hostedCiImportAllowed('--script', 'outro-script', { GITHUB_ACTIONS: 'true' }, {}), false);
  assert.equal(await hostedCiImportAllowed('--workflow', 'test:import-center', { GITHUB_ACTIONS: 'true' }, {}), false);
});

test('hostedCiImportAllowed rejeita variáveis forjadas sem token OIDC assinado', async () => {
  const repo = 'paulinhoo2002-ctrl/carteira-investimentos';
  const ref = 'refs/heads/master055-final-delivery';
  const env = {
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REPOSITORY: repo,
    GITHUB_RUN_ID: '123',
    GITHUB_SHA: 'a'.repeat(40),
    GITHUB_REF: ref,
    GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/import-center-synthetic.yml@${ref}`,
    npm_lifecycle_event: 'test:import-center',
  };
  assert.equal(await hostedCiImportAllowed('--script', 'test:import-center', env, { cwd: process.cwd() }), false);
});

test('verifyGitHubHostedAttestation aceita apenas token OIDC assinado com claims do workflow exato', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const repo = 'paulinhoo2002-ctrl/carteira-investimentos';
  const ref = 'refs/heads/master055-final-delivery';
  const audience = 'https://github.com/paulinhoo2002-ctrl/carteira-investimentos/master059-import-center';
  const workflowRef = `${repo}/.github/workflows/import-center-synthetic.yml@${ref}`;
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'unit-key' })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({
    iss: 'https://token.actions.githubusercontent.com', aud: audience,
    exp: Math.floor(Date.now() / 1000) + 300, iat: Math.floor(Date.now() / 1000),
    repository: repo, workflow_ref: workflowRef, ref, sha: 'a'.repeat(40), run_id: '123',
    event_name: 'workflow_dispatch', actor: 'paulinhoo2002-ctrl', runner_environment: 'github-hosted', sub: `repo:${repo}:ref:${ref}`,
  })).toString('base64url');
  const signingInput = `${header}.${claims}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput), privateKey).toString('base64url');
  const token = `${signingInput}.${signature}`;
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'unit-key', use: 'sig', alg: 'RS256' };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async input => String(input).startsWith('https://pipelines.actions.githubusercontent.com/')
    ? new Response(JSON.stringify({ value: token }), { status: 200 })
    : new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
  try {
    assert.equal(await verifyGitHubHostedAttestation({
      ACTIONS_ID_TOKEN_REQUEST_URL: 'https://pipelines.actions.githubusercontent.com/unit?version=2',
      ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test-only-token', GITHUB_REPOSITORY: repo,
      GITHUB_WORKFLOW_REF: workflowRef, GITHUB_REF: ref, GITHUB_SHA: 'a'.repeat(40),
      GITHUB_RUN_ID: '123', GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR: 'paulinhoo2002-ctrl',
    }), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
