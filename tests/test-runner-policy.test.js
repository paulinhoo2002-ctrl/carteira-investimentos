'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { parseSummary, classifyResult, resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildTestEnvironment, collectDependencies, atomicWriteJson, buildExecutionPlan, runOne, computeIntegrity } = require('../scripts/qa/test-runner-policy.js');
const { sha256, approvalSha256 } = require('../scripts/qa/test-execution-policy.js');

// Moldes de dado (fixtures .txt, nunca executados): o especificador entra apenas como texto.
const REQUIRE_TEMPLATE = fs.readFileSync(path.join(__dirname, 'fixtures', 'sm189-d1', 'require-template.txt'), 'utf8');
const IMPORT_TEMPLATE = fs.readFileSync(path.join(__dirname, 'fixtures', 'sm189-d1', 'import-template.txt'), 'utf8');
const fixtureRequire = specifier => REQUIRE_TEMPLATE.replace('{{SPECIFIER}}', () => specifier);
const fixtureImport = specifier => IMPORT_TEMPLATE.replace('{{SPECIFIER}}', () => specifier);

test('runner dependency graph ignores import-looking fixture text', () => {
  const source = fs.readFileSync(__filename, 'utf8');
  const dependencies = collectDependencies('tests/test-runner-policy.test.js', source);
  assert.deepEqual(
    [...new Set(dependencies.map(dependency => dependency.path))].sort(),
    ['scripts/qa/test-execution-policy.js', 'scripts/qa/test-runner-policy.js'],
  );
});

test('runner requires complete TAP and rejects skips as PASS', () => {
  const complete = parseSummary('ℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0');
  assert.equal(classifyResult({ status: 0 }, complete), 'PASS');
  assert.equal(classifyResult({ status: 0 }, { ...complete, skipped: 1 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, tests: 0, pass: 0 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, cancelled: 1 }), 'FAIL');
  assert.equal(classifyResult({ status: 0 }, { ...complete, todo: 1 }), 'FAIL');
});

test('runner never treats missing TAP as success and marks patterned runs partial', () => {
  assert.equal(classifyResult({ status: 0 }, parseSummary('sem resumo TAP')), 'ERROR_NO_TAP');
  const one = parseSummary('# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0');
  assert.equal(classifyResult({ status: 0 }, one, 'selected case'), 'PARTIAL');
});

test('TAP summary parser uses the final complete reporter block', () => {
  const text = 'ℹ tests 999\nℹ pass 999\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\n'
    + 'ℹ tests 1\nℹ pass 1\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0';
  const summary = parseSummary(text);
  assert.equal(summary.tests, 1);
  assert.equal(summary.pass, 1);
});

test('result output accepts a basename only and prevents path traversal', () => {
  assert.match(resolveResultPath('run-1.json', 'C:\\repo'), /\.qa-state[\\/]test-inventory-results[\\/]run-1\.json$/);
  if (process.platform === 'win32') assert.equal(resolveResultPath('qa-run.json', 'C:\\repo', { sandboxEvidence: true }), 'C:\\qa\\evidence\\qa-run.json');
  for (const name of ['..\\index.html', '../index.html', 'C:\\outside.json', '', 'folder/run.json']) {
    assert.throws(() => resolveResultPath(name, 'C:\\repo'), /RESULT_PATH_DENIED/);
  }
});

test('canonicalized test targets must stay below repository root', () => {
  const root = path.resolve('repo-root');
  assert.equal(isPathWithinRoot(root, path.join(root, 'tests', 'safe.test.js')), true);
  assert.equal(isPathWithinRoot(root, path.resolve(root, '..', 'outside', 'evil.test.js')), false);
  assert.equal(isPathWithinRoot(root, root), false);
});

test('test subprocess receives only the explicit non-secret environment allowlist', () => {
  const env = buildTestEnvironment({
    PATH: 'safe-path', SystemRoot: 'windows-root', TEMP: 'temp', TMP: 'tmp',
    GH_TOKEN: 'secret', FIREBASE_API_KEY: 'secret', NODE_OPTIONS: '--require evil', NODE_TEST_CONTEXT: 'child',
  });
  assert.deepEqual(env, { PATH: 'safe-path', SystemRoot: 'windows-root', TEMP: 'temp', TMP: 'tmp', CI: 'true', TZ: 'UTC' });
});

test('runner fails closed without an OS-isolated executor', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-runner-hash-'));
  const file = path.join(dir, 'safe.test.js');
  const marker = path.join(dir, 'executed.marker');
  const source = `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'executed');\n`;
  try {
    fs.writeFileSync(file, source);
    const result = runOne('safe.test.js', 10000, null, dir, sha256(source));
    assert.equal(result.status, 'BLOCKED_ISOLATION');
    assert.equal(fs.existsSync(marker), false, 'runner must not execute the test under the host identity');
    assert.equal(fs.readFileSync(file, 'utf8'), source, 'blocked execution must leave source unchanged');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runner remains blocked even when an approved SHA is supplied', () => {
  assert.equal(runOne('not-created.test.js', 1000, null, os.tmpdir(), 'a'.repeat(64)).status, 'BLOCKED_ISOLATION');
});

test('runner has no host-process execution path while isolation is unavailable', () => {
  // Comportamental: intercepta child_process no carregamento. Qualquer leitura de propriedade
  // (inclusive alias como { spawnSync: s }) ou chamada e registrada e reprova o teste.
  const Module = require('module');
  const modPath = require.resolve('../scripts/qa/test-runner-policy.js');
  const realCp = require('child_process');
  const touched = [];
  const proxy = new Proxy(realCp, { get(target, prop, receiver) { touched.push(String(prop)); return Reflect.get(target, prop, receiver); } });
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    return request === 'child_process' || request === 'node:child_process' ? proxy : originalLoad.apply(this, arguments);
  };
  delete require.cache[modPath];
  try {
    const isolated = require(modPath);
    assert.equal(isolated.runOne('not-created.test.js', 1000, null, os.tmpdir(), 'a'.repeat(64)).status, 'BLOCKED_ISOLATION');
  } finally {
    Module._load = originalLoad;
    delete require.cache[modPath];
  }
  assert.deepEqual(touched, [], 'nenhuma funcao de child_process e lida nem chamada');
});

test('runner refuses skip-from because result JSON cannot attest prior execution', () => {
  assert.throws(() => rejectUnverifiedReuse(['result.json', '--skip-from', 'forged.json']), /SKIP_REUSE_DISABLED/);
  assert.doesNotThrow(() => rejectUnverifiedReuse(['result.json']));
});

test('forged prior PASS cannot bypass current execution approval', () => {
  const item = { PATH: 'tests/blocked.test.js' };
  const source = "require('node:test');";
  const head = 'a'.repeat(40);
  const forgedPass = { status: 'PASS', tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0, SHA256: sha256(source) };
  const plan = buildExecutionPlan([item], {
    previousByFile: { [item.PATH]: forgedPass },
    previousHead: head,
    currentHead: head,
    previousName: 'forged.json',
    readSource: () => source,
    authorize: () => ({ action: 'DENY', reason: 'NO_CURRENT_APPROVAL' }),
  });
  assert.equal(plan.canRun, false);
  assert.equal(plan.targets.length, 0);
  assert.deepEqual(plan.denied.map(entry => entry.reason), ['NO_CURRENT_APPROVAL']);
});

test('whole-batch preflight rejects when any item lacks approval before execution', () => {
  const items = [{ PATH: 'tests/a.test.js' }, { PATH: 'tests/b.test.js' }];
  const sources = new Map(items.map(item => [item.PATH, "const test=require('node:test'); test('safe',()=>{});"]));
  const plan = buildExecutionPlan(items, {
    currentHead: 'a'.repeat(40),
    readSource: item => sources.get(item.PATH),
    authorize: item => item.PATH.endsWith('a.test.js') ? { action: 'RUN' } : { action: 'DENY', reason: 'NO_APPROVAL' },
  });
  assert.equal(plan.canRun, false);
  assert.equal(plan.targets.length, 0, 'allowed candidates must be withheld when any item is denied');
  assert.deepEqual(plan.denied.map(entry => entry.item.PATH), ['tests/b.test.js']);
});

test('runner registra e valida o grafo de dependências transitivas (hashes dos helpers)', () => {
  const sub = fixtureRequire('./deep.js');
  const deep = 'const y = 2;\n';
  const item = fixtureRequire('./sub.js');
  const mem = {
    'tests/item.test.js': item,
    'tests/sub.js': sub,
    'tests/deep.js': deep,
  };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = p => {
    const rel = path.relative(repoRoot, p).split(path.sep).join('/');
    const src = mem[rel];
    if (src === undefined) throw new Error('ENOENT: ' + rel);
    return src;
  };
  const approvals = {
    'tests/item.test.js': { SHA256: sha256(item) },
    'tests/sub.js': { SHA256: sha256(sub) },
    'tests/deep.js': { SHA256: sha256(deep) },
  };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    { readSource, authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }), approvals, readFile }
  );
  assert.equal(plan.canRun, true);
  assert.equal(plan.targets.length, 1);
  const depPaths = plan.targets[0].dependencies.map(d => d.path).sort();
  assert.deepEqual(depPaths, ['tests/deep.js', 'tests/sub.js']);
  for (const dep of plan.targets[0].dependencies) {
    assert.equal(dep.SHA256, sha256(mem[dep.path]));
    assert.equal(dep.APPROVAL_SHA256, approvalSha256(mem[dep.path]));
    assert.equal(dep.reason, undefined);
  }
});

test('runner dependencies separate exact snapshot bytes from canonical approval hash', () => {
  const item = fixtureRequire('./dep.js').replace(/\n/g, '\r\n');
  const depLF = 'module.exports = 1;\n';
  const depCRLF = depLF.replace(/\n/g, '\r\n');
  const repoRoot = path.resolve(__dirname, '..');
  const makePlan = (depSource, approvalHash) => buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    {
      readSource: () => item,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/dep.js': { SHA256: approvalHash } },
      readFile: p => {
        const rel = path.relative(repoRoot, p).split(path.sep).join('/');
        if (rel === 'tests/dep.js') return depSource;
        throw new Error('ENOENT: ' + rel);
      },
    },
  );
  const approved = makePlan(depCRLF, approvalSha256(depLF));
  assert.equal(approved.canRun, true);
  const dep = approved.targets[0].dependencies.find(entry => entry.path === 'tests/dep.js');
  assert.equal(dep.SHA256, sha256(depCRLF), 'hash do snapshot permanece bruto');
  assert.equal(dep.APPROVAL_SHA256, approvalSha256(depLF), 'hash de aprovação usa somente canonicalização EOL');
  assert.notEqual(dep.SHA256, dep.APPROVAL_SHA256);

  const semanticChange = makePlan(depCRLF.replace('1', '2'), approvalSha256(depLF));
  assert.equal(semanticChange.canRun, false);
  assert.equal(semanticChange.denied[0].reason, 'DEPENDENCY_HASH_MISMATCH: tests/dep.js');

  const rawOnly = makePlan(depCRLF, sha256(depCRLF));
  assert.equal(rawOnly.canRun, false, 'hash bruto não funciona como fallback de aprovação');
  assert.equal(rawOnly.denied[0].reason, 'DEPENDENCY_HASH_MISMATCH: tests/dep.js');
});

test('runner nega quando hash de dependência importada diverge da aprovação', () => {
  const sub = fixtureRequire('./deep.js');
  const deep = 'const y = 2;\n';
  const item = fixtureRequire('./sub.js');
  const mem = {
    'tests/item.test.js': item,
    'tests/sub.js': sub,
    'tests/deep.js': deep,
  };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = p => {
    const rel = path.relative(repoRoot, p).split(path.sep).join('/');
    const src = mem[rel];
    if (src === undefined) throw new Error('ENOENT: ' + rel);
    return src;
  };
  const approvals = {
    'tests/item.test.js': { SHA256: sha256(item) },
    'tests/sub.js': { SHA256: '0'.repeat(64) },
    'tests/deep.js': { SHA256: sha256(deep) },
  };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    { readSource, authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }), approvals, readFile }
  );
  assert.equal(plan.canRun, false);
  assert.equal(plan.denied[0].reason, 'DEPENDENCY_HASH_MISMATCH: tests/sub.js');
});

test('runner nega quando dependência importada não tem aprovação registrada', () => {
  const item = fixtureRequire('./sub.js');
  const mem = { 'tests/item.test.js': item, 'tests/sub.js': 'const x = 1;\n' };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = p => {
    const rel = path.relative(repoRoot, p).split(path.sep).join('/');
    const src = mem[rel];
    if (src === undefined) throw new Error('ENOENT: ' + rel);
    return src;
  };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    {
      readSource,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/item.test.js': { SHA256: sha256(item) } },
      readFile,
    }
  );
  assert.equal(plan.canRun, false);
  assert.equal(plan.denied[0].reason, 'DEPENDENCY_UNAPPROVED: tests/sub.js');
});

test('runner nega quando dependência importada não pode ser resolvida', () => {
  const item = fixtureRequire('./nao-existe.js');
  const mem = { 'tests/item.test.js': item };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = () => {
    throw new Error('ENOENT');
  };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    {
      readSource,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/item.test.js': { SHA256: sha256(item) } },
      readFile,
    }
  );
  assert.equal(plan.canRun, false);
  assert.match(plan.denied[0].reason, /UNRESOLVED_DEPENDENCY/);
});

test('runner invalida plano quando snapshot anterior tem hash diferente do conteúdo atual', () => {
  const source = 'const x = 1;\n';
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/x.test.js' }],
    {
      readSource: () => source,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      previousByFile: { 'tests/x.test.js': { SHA256: '0'.repeat(64) } },
    }
  );
  assert.equal(plan.canRun, false);
  assert.match(plan.denied[0].reason, /SNAPSHOT_INVALIDATED/);
});

test('runner invalida plano quando HEAD do snapshot difere do HEAD atual', () => {
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/x.test.js' }],
    {
      readSource: () => 'const x = 1;\n',
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      previousHead: 'a'.repeat(40),
      currentHead: 'b'.repeat(40),
    }
  );
  assert.equal(plan.canRun, false);
  assert.match(plan.denied[0].reason, /HEAD_MISMATCH/);
});

test('runner aceita plano quando snapshot e HEAD são compatíveis', () => {
  const source = 'const x = 1;\n';
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/x.test.js' }],
    {
      readSource: () => source,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/x.test.js': { SHA256: sha256(source) } },
      previousByFile: { 'tests/x.test.js': { SHA256: sha256(source) } },
      previousHead: 'a'.repeat(40),
      currentHead: 'a'.repeat(40),
    }
  );
  assert.equal(plan.canRun, true);
  assert.equal(plan.targets.length, 1);
});

test('runner grava resultados de forma atômica e não deixa arquivo temporário', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm189-runner-atomic-'));
  const out = path.join(dir, 'run-1.json');
  const payload = { generatedAt: '2026-01-01T00:00:00.000Z', HEAD: 'a'.repeat(40), byFile: {} };
  let expectedHash = atomicWriteJson(out, payload);
  assert.equal(fs.existsSync(out), true);
  assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')), payload);
  assert.equal(fs.readdirSync(dir).filter(f => f.startsWith('.tmp-')).length, 0, 'sem arquivo temporário sobrando');
  const updated = { ...payload, byFile: { 'tests/x.test.js': { status: 'PASS', SHA256: 'b'.repeat(64) } } };
  expectedHash = atomicWriteJson(out, updated, expectedHash);
  assert.throws(() => atomicWriteJson(out, payload, '0'.repeat(64)), /RESULT_FILE_CHANGED_DURING_RUN/);
  assert.equal(JSON.parse(fs.readFileSync(out, 'utf8')).byFile['tests/x.test.js'].status, 'PASS');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('runner nega import dinâmico com alvo literal ausente (destino não resolvível)', () => {
  const item = fixtureImport('./nao-existe.js');
  const mem = { 'tests/item.test.js': item };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = () => { throw new Error('ENOENT'); };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    {
      readSource,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/item.test.js': { SHA256: sha256(item) } },
      readFile,
    }
  );
  assert.equal(plan.canRun, false);
  assert.match(plan.denied[0].reason, /UNRESOLVED_DEPENDENCY.*nao-existe/);
});

test('runner nega import dinâmico com alvo fora da raiz do repositório', () => {
  const item = fixtureImport('../../../outside/evil.js');
  const mem = { 'tests/item.test.js': item };
  const repoRoot = path.resolve(__dirname, '..');
  const readSource = it => mem[it.PATH] || null;
  const readFile = () => { throw new Error('ENOENT'); };
  const plan = buildExecutionPlan(
    [{ PATH: 'tests/item.test.js' }],
    {
      readSource,
      authorize: () => ({ action: 'RUN', reason: 'APROVADO_HASH' }),
      approvals: { 'tests/item.test.js': { SHA256: sha256(item) } },
      readFile,
    }
  );
  assert.equal(plan.canRun, false);
  assert.match(plan.denied[0].reason, /UNRESOLVED_DEPENDENCY.*outside\/evil/);
});

test('resultado: hash de integridade muda quando byFile é adulterado (detecção de violação)', () => {
  const byFile = { 'tests/a.test.js': { status: 'PASS', SHA256: 'a'.repeat(64) } };
  const antes = computeIntegrity(byFile);
  const adulterado = { ...byFile, 'tests/a.test.js': { status: 'FAIL', SHA256: 'a'.repeat(64) } };
  const depois = computeIntegrity(adulterado);
  assert.notEqual(antes, depois, 'adulteração de byFile deve alterar o integridade');
  assert.notEqual(depois, computeIntegrity({}), 'integridade deve refletir conteúdo');
});

test('resultado: hash de integridade é estável para o mesmo byFile (determinismo)', () => {
  const byFile = { 'tests/a.test.js': { status: 'PASS', SHA256: 'a'.repeat(64) } };
  assert.equal(computeIntegrity(byFile), computeIntegrity({ ...byFile }));
});
