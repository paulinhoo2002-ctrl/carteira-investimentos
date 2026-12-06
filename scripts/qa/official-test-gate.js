'use strict';

const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { buildNpmTestPlan, verifyNpmTestPlan } = require('./npm-test-plan.js');
const { verifyExecutionAuthorization, approvalSha256 } = require('./test-execution-policy.js');
const { parseStrictJSON } = require('./test-execution-approval-core.js');

const GUEST_ROOT = 'C:\\qa\\work';
const GUEST_NODE = 'C:\\qa\\runtime\\node.exe';
const CI_OIDC_AUDIENCE = 'https://github.com/paulinhoo2002-ctrl/carteira-investimentos/master059-import-center';

const CI_FILES = Object.freeze([
  'tests/import-center-core.test.js',
  'tests/v245-import-center-2.test.js',
  'tests/v285-import-center-workflow.test.js',
  'tests/import-center-architecture.test.js',
]);

async function verifyGitHubHostedAttestation(env = process.env) {
  if (!env.ACTIONS_ID_TOKEN_REQUEST_URL || !env.ACTIONS_ID_TOKEN_REQUEST_TOKEN || env.ACTIONS_ID_TOKEN_REQUEST_TOKEN.length > 8192) return false;
  try {
    const tokenEndpoint = new URL(env.ACTIONS_ID_TOKEN_REQUEST_URL);
    if (tokenEndpoint.protocol !== 'https:' || tokenEndpoint.hostname !== 'pipelines.actions.githubusercontent.com'
      || tokenEndpoint.username || tokenEndpoint.password || tokenEndpoint.hash) return false;
    tokenEndpoint.searchParams.set('audience', CI_OIDC_AUDIENCE);
    const request = await fetch(tokenEndpoint, {
      headers: { authorization: 'Bearer ' + env.ACTIONS_ID_TOKEN_REQUEST_TOKEN },
      signal: AbortSignal.timeout(10000),
    });
    if (!request.ok) return false;
    const tokenText = await request.text();
    if (Buffer.byteLength(tokenText) > 32768) return false;
    const tokenPayload = parseStrictJSON(tokenText, 'OIDC_RESPONSE');
    const token = tokenPayload.value;
    if (typeof token !== 'string') return false;
    const parts = token.split('.');
    if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
    const decode = part => {
      const bytes = Buffer.from(part, 'base64url');
      if (bytes.toString('base64url') !== part) throw new Error('OIDC_BASE64_INVALID');
      return bytes;
    };
    const header = parseStrictJSON(decode(parts[0]).toString('utf8'), 'OIDC_HEADER');
    const claims = parseStrictJSON(decode(parts[1]).toString('utf8'), 'OIDC_CLAIMS');
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') return false;
    const jwksResponse = await fetch('https://token.actions.githubusercontent.com/.well-known/jwks', {
      signal: AbortSignal.timeout(10000),
    });
    if (!jwksResponse.ok) return false;
    const jwksText = await jwksResponse.text();
    if (Buffer.byteLength(jwksText) > 65536) return false;
    const jwks = parseStrictJSON(jwksText, 'OIDC_JWKS');
    const jwk = Array.isArray(jwks.keys) && jwks.keys.find(key => key.kid === header.kid && key.kty === 'RSA'
      && (!key.use || key.use === 'sig') && (!key.alg || key.alg === 'RS256'));
    if (!jwk || !crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), crypto.createPublicKey({ key: jwk, format: 'jwk' }), decode(parts[2]))) return false;

    const now = Math.floor(Date.now() / 1000);
    const expectedWorkflowRef = `${env.GITHUB_REPOSITORY}/.github/workflows/import-center-synthetic.yml@${env.GITHUB_REF}`;
    return claims.iss === 'https://token.actions.githubusercontent.com'
      && claims.aud === CI_OIDC_AUDIENCE
      && Number.isInteger(claims.exp) && claims.exp > now
      && Number.isInteger(claims.iat) && claims.iat <= now + 60 && claims.iat >= now - 600
      && (claims.nbf === undefined || (Number.isInteger(claims.nbf) && claims.nbf <= now))
      && claims.repository === 'paulinhoo2002-ctrl/carteira-investimentos'
      && claims.workflow_ref === expectedWorkflowRef && claims.workflow_ref === env.GITHUB_WORKFLOW_REF
      && claims.ref === env.GITHUB_REF && claims.sha === env.GITHUB_SHA
      && String(claims.run_id) === env.GITHUB_RUN_ID
      && claims.event_name === 'workflow_dispatch'
      && claims.actor === 'paulinhoo2002-ctrl' && env.GITHUB_ACTOR === claims.actor
      && claims.runner_environment === 'github-hosted'
      && claims.sub === `repo:${claims.repository}:ref:${claims.ref}`;
  } catch {
    return false;
  }
}

async function hostedCiImportAllowed(kind, name, env = process.env, context = {}) {
  if (kind !== '--script' || name !== 'test:import-center') return false;
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch'
    || env.GITHUB_REPOSITORY !== 'paulinhoo2002-ctrl/carteira-investimentos'
    || env.GITHUB_ACTOR !== 'paulinhoo2002-ctrl'
    || !/^\d+$/.test(env.GITHUB_RUN_ID || '')
    || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA || '')
    || !String(env.GITHUB_REF || '').startsWith('refs/heads/')
    || env.GITHUB_WORKFLOW_REF !== `${env.GITHUB_REPOSITORY}/.github/workflows/import-center-synthetic.yml@${env.GITHUB_REF}`
    || env.npm_lifecycle_event !== name) return false;
  if (!await verifyGitHubHostedAttestation(env)) return false;
  try {
    const root = path.resolve(context.cwd || process.cwd());
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 10000 }).trim();
    if (git('rev-parse', 'HEAD') !== env.GITHUB_SHA || git('status', '--porcelain', '--untracked-files=all')) return false;
    const pkg = parseStrictJSON(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), 'PACKAGE');
    const ciScript = 'node scripts/qa/official-test-gate.js --script test:import-center && node --test ' + CI_FILES.join(' ');
    if (pkg.scripts['test:import-center'] !== ciScript || pkg.scripts['pretest:import-center'] || pkg.scripts['posttest:import-center']) return false;
    const plan = buildNpmTestPlan({ scripts: pkg.scripts, root, rootScript: name });
    if (!verifyNpmTestPlan(plan) || JSON.stringify(plan.files.map(file => file.path).sort()) !== JSON.stringify([...CI_FILES].sort())) return false;
    const decisions = parseStrictJSON(fs.readFileSync(path.join(root, 'scripts/qa/test-inventory-decisions.json'), 'utf8'), 'DECISIONS');
    const approvals = parseStrictJSON(fs.readFileSync(path.join(root, 'scripts/qa/test-execution-approvals.json'), 'utf8'), 'APPROVALS').approvals;
    for (const file of CI_FILES) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      if (decisions[file]?.RUN_POLICY !== 'run' || decisions[file]?.EXECUTION_SCOPE !== 'CI_HOSTED_SYNTHETIC'
        || approvals[file]?.EXECUTION_SCOPE !== 'CI_HOSTED_SYNTHETIC'
        || verifyExecutionAuthorization(file, source, { decisions, approvals }).action !== 'VERIFIED') return false;
    }
    console.log('CI_IMPORT_PREFLIGHT=' + JSON.stringify({ runId: env.GITHUB_RUN_ID, sha: env.GITHUB_SHA, tests: CI_FILES }));
    return true;
  } catch {
    return false;
  }
}

function guestBatchAllowed(kind, name, env = process.env, context = {}) {
  if (kind !== '--script' || !name || !/^[A-Za-z0-9:_-]+$/.test(name)) return false;
  const cwd = path.win32.resolve(context.cwd || process.cwd()).toLowerCase();
  const execPath = path.win32.resolve(context.execPath || process.execPath).toLowerCase();
  const username = String(context.username || os.userInfo().username).toLowerCase();
  if (process.platform !== 'win32' || username !== 'wdagutilityaccount'
    || cwd !== GUEST_ROOT.toLowerCase() || execPath !== GUEST_NODE.toLowerCase()) return false;
  const lifecycle = String(env.npm_lifecycle_event || '');
  if (!lifecycle || ![name, 'pre' + name, 'post' + name].includes(lifecycle)) return false;
  if (!env.npm_package_json || path.win32.resolve(env.npm_package_json).toLowerCase() !== path.win32.resolve(GUEST_ROOT, 'package.json').toLowerCase()) return false;
  const expectedPlan = env.SM189_NPM_TEST_PLAN_SHA256;
  if (!/^[a-f0-9]{64}$/.test(expectedPlan || '')) return false;
  try {
    const root = path.resolve(process.cwd());
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const plan = buildNpmTestPlan({ scripts: pkg.scripts, root, rootScript: name });
    return verifyNpmTestPlan(plan) && plan.integrity === expectedPlan
      && plan.invocations.some(item => item.name === lifecycle)
      && plan.invocations.some(item => item.name === name || item.name === 'pre' + name || item.name === 'post' + name);
  } catch {
    return false;
  }
}

async function main(args = process.argv.slice(2)) {
  const [kind, name, ...rest] = args;
  if (!['--script', '--workflow'].includes(kind) || !/^[A-Za-z0-9:_-]+$/.test(name || '') || rest.length) {
    console.error('OFFICIAL_TEST_GATE_USAGE: use --script <npm-test-script> or --workflow <workflow-job>.');
    process.exitCode = 2;
    return;
  }

  const target = `${kind.slice(2)}:${name}`;
  if (kind === '--script' && await hostedCiImportAllowed(kind, name)) {
    console.log(`OFFICIAL_TEST_CI_SYNTHETIC: ${target}; verified reviewed-commit import suite.`);
    return;
  }
  if (kind === '--script' && guestBatchAllowed(kind, name)) {
    console.log(`OFFICIAL_TEST_GUEST_BATCH: ${target}; snapshot-closed npm lifecycle authorized.`);
    return;
  }
  console.error(`OFFICIAL_TEST_BATCH_BLOCKED: ${target}; verified guest npm batch context unavailable; no test source was executed.`);
  process.exitCode = 2;
}

if (require.main === module) main().catch(error => { console.error(error.message || error); process.exitCode = 2; });
module.exports = { main, guestBatchAllowed, hostedCiImportAllowed, verifyGitHubHostedAttestation };
