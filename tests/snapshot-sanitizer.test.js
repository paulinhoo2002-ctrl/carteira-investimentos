'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { buildSnapshot: sanitizeSnapshot, gitBlobHash } = require('../scripts/qa/snapshot-sanitizer.js');

const ROOT = path.resolve(__dirname, '..');
let FIXTURE_ROOT = null;
const FIXTURE_HEAD = 'a'.repeat(40);

function ensureFixtureRoot() {
  if (!FIXTURE_ROOT) FIXTURE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'carteira-snapshot-sanitizer-'));
  return FIXTURE_ROOT;
}

function sha256File(abs) {
  return crypto.createHash('sha256').update(fs.readFileSync(abs, 'utf8'), 'utf8').digest('hex');
}

function writeFileRel(relPath, content) {
  const abs = path.join(ensureFixtureRoot(), relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  content = content.replaceAll('__FIXTURE_REQUIRE__(', 'require(').replaceAll('__FIXTURE_IMPORT__(', 'import(');
  fs.writeFileSync(abs, content, 'utf8');
  return abs;
}

function fileEntry(relPath, readonly = true, includeHash = true) {
  const entry = { path: relPath, readonly };
  if (!includeHash || typeof relPath !== 'string' || relPath.includes('\\') || relPath.includes('\0') || relPath.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) return entry;
  try {
    const root = ensureFixtureRoot();
    let current = root;
    const segments = relPath.split('/');
    for (let index = 0; index < segments.length; index += 1) {
      current = path.join(current, segments[index]);
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || (index < segments.length - 1 && !stat.isDirectory())) return entry;
    }
    if (fs.lstatSync(current).isFile()) entry.SHA256 = sha256File(current);
  } catch {}
  return entry;
}

function writeTempApprovals(approvalsMap) {
  const tempDir = path.join(ensureFixtureRoot(), '_approvals');
  fs.mkdirSync(tempDir, { recursive: true });
  const tempPath = path.join(tempDir, 'approvals-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.json');
  const out = { _doc: 'aprovacoes de teste temporario', approvals: approvalsMap };
  fs.writeFileSync(tempPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  return tempPath;
}

function fixtureHeadTree() {
  const tree = new Map();
  const visit = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) visit(abs);
      else if (entry.isFile()) {
        const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
        const bytes = fs.readFileSync(abs);
        tree.set(rel, { mode: '100644', type: 'blob', oid: gitBlobHash(bytes) });
      }
    }
  };
  visit(ensureFixtureRoot());
  return tree;
}

function cleanup() {
  if (FIXTURE_ROOT && fs.existsSync(FIXTURE_ROOT)) fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
  FIXTURE_ROOT = null;
}

function buildFixtureSnapshot(manifest, options = {}) {
  ensureFixtureRoot();
  const approvalsPath = options.approvalsPath || writeTempApprovals({});
  const head = manifest.head === 'HEAD-ANTIGO' ? manifest.head : FIXTURE_HEAD;
  return sanitizeSnapshot({ ...manifest, head }, { root: FIXTURE_ROOT, approvalsPath, actualHead: FIXTURE_HEAD, actualBranch: 'test', headTree: fixtureHeadTree(), generatedAt: options.generatedAt });
}

test('snapshot-sanitizer: snapshot valido com arquivo existente e aprovado', (t) => {
  cleanup();
  const abs = writeFileRel('valido/a.js', 'export const x = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const hash = sha256File(abs);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hash } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.files[rel]);
  assert.equal(Object.isFrozen(snapshot), true);
  assert.equal(Object.isFrozen(snapshot.files[rel]), true);
  assert.equal(snapshot.files[rel].sha256, hash);
  assert.equal(snapshot.files[rel].aprovado, true);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, true);
  assert.equal(snapshot.executavel, true);
  assert.equal(snapshot.erros.length, 0);
  assert.equal(snapshot.dependenciasNaoAprovadas.length, 0);
  cleanup();
});

test('snapshot-sanitizer: dependencia nao aprovada torna executavel=false', (t) => {
  cleanup();
  const absA = writeFileRel('dep/a.js', '__FIXTURE_REQUIRE__("./b.js");\n');
  const absB = writeFileRel('dep/b.js', 'export const y = 2;\n');
  const relA = path.relative(FIXTURE_ROOT, absA).split(path.sep).join('/');
  const relB = path.relative(FIXTURE_ROOT, absB).split(path.sep).join('/');

  const hashA = sha256File(absA);

  const approvalsPath = writeTempApprovals({ [relA]: { SHA256: hashA } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relA)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.dependenciasNaoAprovadas.length > 0);
  assert.ok(snapshot.dependenciasNaoAprovadas.some(d => d.path === relB));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: dependencia transitiva e resolvida no grafo', (t) => {
  cleanup();
  const absA = writeFileRel('trans/a.js', '__FIXTURE_REQUIRE__("./b.js");\n');
  const absB = writeFileRel('trans/b.js', '__FIXTURE_REQUIRE__("./c.js");\n');
  const absC = writeFileRel('trans/c.js', 'export const z = 3;\n');
  const relA = path.relative(FIXTURE_ROOT, absA).split(path.sep).join('/');
  const relB = path.relative(FIXTURE_ROOT, absB).split(path.sep).join('/');
  const relC = path.relative(FIXTURE_ROOT, absC).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({
    [relA]: { SHA256: sha256File(absA) },
    [relB]: { SHA256: sha256File(absB) },
    [relC]: { SHA256: sha256File(absC) },
  });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relA)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  const depsA = snapshot.dependencies[relA] || [];
  const pathsA = depsA.map(d => d.path);
  const allDependencyPaths = Object.values(snapshot.dependencies).flat().map(d => d.path);
  assert.ok(pathsA.includes(relB), 'deve conter dependencia direta b.js');
  assert.ok(allDependencyPaths.includes(relC), 'deve conter dependencia transitiva c.js');
  assert.equal(snapshot.executavel, true);
  cleanup();
});

test('snapshot-sanitizer: hash divergente entre arquivo e manifesto', (t) => {
  cleanup();
  const abs = writeFileRel('divergente/a.js', 'export const x = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const hashReal = sha256File(abs);
  const hashFalso = crypto.createHash('sha256').update('conteudo-falso', 'utf8').digest('hex');

  assert.notEqual(hashReal, hashFalso);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashFalso } });

  const manifestEntry = fileEntry(rel);
  manifestEntry.SHA256 = hashFalso;
  const manifest = { head: 'abc123', branch: 'test', files: [manifestEntry] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].aprovado, false);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'HASH_MANIFESTO_DIVERGENTE'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: caminho fora da raiz do repositorio gera erro', (t) => {
  cleanup();
  const rel = '../../../outside/evil.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel, true, false)] };
  const snapshot = buildFixtureSnapshot(manifest);

  assert.ok(snapshot.erros.length > 0);
  assert.ok(snapshot.erros.some(e => e.reason === 'FORA_DA_RAIZ' || e.path === rel));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: path traversal com .. e rejeitado', (t) => {
  cleanup();
  const rel = 'subdir/../../../evil.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel, true, false)] };
  const snapshot = buildFixtureSnapshot(manifest);

  assert.ok(snapshot.erros.length > 0);
  assert.ok(snapshot.erros.some(e => e.reason === 'FORA_DA_RAIZ' || e.reason === 'CAMINHO_INVALIDO'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: arquivo nao encontrado gera erro NAO_ENCONTRADO', (t) => {
  cleanup();
  const rel = 'nao-existe/arquivo.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel, true, false)] };
  const snapshot = buildFixtureSnapshot(manifest);

  assert.ok(snapshot.erros.some(e => e.reason === 'NAO_ENCONTRADO'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: symlink e rejeitado (SYMLINK_NAO_PERMITIDO)', (t) => {
  cleanup();
  const absReal = writeFileRel('symlink/alvo.js', 'export const real = 1;\n');
  const absLink = path.join(FIXTURE_ROOT, 'link', 'liga.js');

  try {
    fs.mkdirSync(path.dirname(absLink), { recursive: true });
    fs.symlinkSync(absReal, absLink, 'file');
  } catch (e) {
    t.skip('nao foi possivel criar symlink neste ambiente: ' + e.message);
    cleanup();
    return;
  }

  const relLink = path.relative(FIXTURE_ROOT, absLink).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [relLink]: { SHA256: sha256File(absLink) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relLink)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.erros.some(e => e.reason === 'SYMLINK_NAO_PERMITIDO' || e.path === relLink));
  assert.equal(snapshot.executavel, false);

  try { fs.unlinkSync(absLink); } catch {}
  cleanup();
});

test('snapshot-sanitizer: junction no Windows e rejeitada', (t) => {
  cleanup();
  if (process.platform !== 'win32') {
    t.skip('junction so aplicavel no Windows');
    return;
  }

  const absReal = writeFileRel('juncao/alvo.js', 'export const j = 1;\n');
  const absJuncDir = path.join(FIXTURE_ROOT, 'juncao-link');

  try {
    fs.mkdirSync(path.dirname(absJuncDir), { recursive: true });
    fs.symlinkSync(path.dirname(absReal), absJuncDir, 'junction');
  } catch {
    t.skip('nao foi possivel criar junction neste ambiente');
    cleanup();
    return;
  }

  try {
    const relJunc = path.relative(FIXTURE_ROOT, path.join(absJuncDir, 'alvo.js')).split(path.sep).join('/');
    const approvalsPath = writeTempApprovals({ [relJunc]: { SHA256: sha256File(absReal) } });

    const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relJunc)] };
    const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

    assert.ok(snapshot.erros.some(e => e.reason === 'LINK_NAO_PERMITIDO' || e.path === relJunc));
    assert.equal(snapshot.executavel, false);
  } finally {
    try { fs.unlinkSync(absJuncDir); } catch {}
    cleanup();
  }
});

test('snapshot-sanitizer: arquivo com credenciais nao e aprovado (aprovado=false)', (t) => {
  cleanup();
  const abs = writeFileRel('credenciais/a.js', "const key = 'AIzaSyFakePrivateKey1234567890';\n");
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel, true, false)] };
  const snapshot = buildFixtureSnapshot(manifest);

  assert.equal(snapshot.files[rel].aprovado, false);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, false);
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: import dinamico com alvo nao literal bloqueia snapshot', (t) => {
  cleanup();
  const abs = writeFileRel('dinamico/a.js', 'const m = __FIXTURE_IMPORT__(x);\nexport const x = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.erros.some(e => e.reason === 'IMPORT_DINAMICO_NAO_RESOLVIDO'), true);
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: imports em comentarios e strings de fixture nao viram dependencias', () => {
  cleanup();
  const source = [
    'const example = \'__FIXTURE_REQUIRE__("./ghost.js") __FIXTURE_IMPORT__(target)\';',
    '// __FIXTURE_IMPORT__(runtimePath); __FIXTURE_REQUIRE__("./comment-only.js");',
    '/* __FIXTURE_IMPORT__(runtimePath); __FIXTURE_REQUIRE__("./block-comment.js"); */',
    'export const value = 1;',
    '',
  ].join('\n');
  const abs = writeFileRel('fixtures/import-text.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, true);
  assert.deepEqual(snapshot.dependencies[rel], []);
  cleanup();
});

test('snapshot-sanitizer: divisao numerica nao mascara dependencia estatica seguinte', () => {
  cleanup();
  const source = [
    'const unitPrice = 634.95 / 15;',
    'const normalized = .75 / 3;',
    'const annualized = 1e3 / 10;',
    'const integerRatio = 12n / 3n;',
    'const legacyOctal = 077 / 7;',
    'const legacyDecimal = 08.2 / 2;',
    'const leadingZeroDecimal = 009e1 / 3;',
    'const numberProperty = 1 .toString();',
    "__FIXTURE_REQUIRE__('./visible.js');",
    '',
  ].join('\n');
  const abs = writeFileRel('numeric-division/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'NAO_ENCONTRADO' && error.path === 'numeric-division/visible.js'));
  assert.equal(snapshot.erros.some(error => error.reason === 'ANALISE_DE_FONTE_FALHOU' && error.path === rel), false);
  cleanup();
});

test('snapshot-sanitizer: literais numericos malformados falham fechado', () => {
  cleanup();
  const malformed = ['1e', '0x', '1__2', '0_1', '1.2n', '0b102', '0b1.2', '0x1.2', '1n.2', '077.1', '077e1', '1.2.3', '1..2', '1 .2'];
  for (const [index, value] of malformed.entries()) {
    const source = `const invalid = ${value};\n`;
    const rel = `numeric-invalid/${index}.js`;
    const abs = writeFileRel(rel, source);
    const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
    const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
    assert.equal(snapshot.executavel, false, `${value} deve ser recusado`);
    assert.ok(snapshot.erros.some(error => error.reason === 'ANALISE_DE_FONTE_FALHOU' && error.path === rel), `${value} deve falhar fechado`);
  }
  cleanup();
});

test('snapshot-sanitizer: alias de require sem alvo rastreavel falha fechado', () => {
  cleanup();
  const abs = writeFileRel('dynamic-loader/a.js', 'const load = require;\nload("./runtime-path.js");\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'IMPORT_DINAMICO_NAO_RESOLVIDO'));
  cleanup();
});

test('snapshot-sanitizer: regex depois de condicao nao esconde require seguinte', () => {
  cleanup();
  const source = "if (true) /\\/\\//.test('x'); __FIXTURE_REQUIRE__('./hidden.js');\n";
  const abs = writeFileRel('regex-context/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'NAO_ENCONTRADO' && error.path === 'regex-context/hidden.js'));
  cleanup();
});

test('snapshot-sanitizer: regex depois do bloco de controle nao esconde require seguinte', () => {
  cleanup();
  const source = "if (true) {} /\\/\\//.test('x'); __FIXTURE_REQUIRE__('./hidden.js');\n";
  const abs = writeFileRel('regex-block-context/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'NAO_ENCONTRADO' && error.path === 'regex-block-context/hidden.js'));
  cleanup();
});

test('snapshot-sanitizer: regex apos declaracao de funcao ou classe nao esconde require', () => {
  cleanup();
  const source = [
    "function declared() {} /\\/\\//.test('x'); __FIXTURE_REQUIRE__('./function-hidden.js');",
    "class Declared {} /\\/\\//.test('x'); __FIXTURE_REQUIRE__('./class-hidden.js');",
    '',
  ].join('\n');
  const abs = writeFileRel('regex-declaration-context/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'NAO_ENCONTRADO' && error.path === 'regex-declaration-context/function-hidden.js'));
  assert.ok(snapshot.erros.some(error => error.reason === 'NAO_ENCONTRADO' && error.path === 'regex-declaration-context/class-hidden.js'));
  cleanup();
});

test('snapshot-sanitizer: divisao ambigua apos expressao async function falha fechado', () => {
  cleanup();
  const source = "const expression = async function() {} / /\\/\\//.test('x'); __FIXTURE_REQUIRE__('./hidden.js');\n";
  const abs = writeFileRel('regex-async-expression/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => (error.reason === 'ANALISE_DE_FONTE_FALHOU' && error.path === rel)
    || (error.reason === 'NAO_ENCONTRADO' && error.path === 'regex-async-expression/hidden.js')));
  cleanup();
});

test('snapshot-sanitizer: alias de eval, Function e require computado falham fechado', () => {
  cleanup();
  const source = [
    'const run = eval; run("__FIXTURE_REQUIRE__(\\\'./eval-hidden.js\\\')");',
    'const Build = Function; new Build("__FIXTURE_REQUIRE__(\\\'./function-hidden.js\\\')")();',
    'const requireAlias = require;',
    'const load = module["require"]; load("./computed-hidden.js");',
    '',
  ].join('\n');
  const abs = writeFileRel('dynamic-aliases/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'CODIGO_DINAMICO_NAO_RESOLVIDO'));
  assert.ok(snapshot.erros.some(error => error.reason === 'IMPORT_DINAMICO_NAO_RESOLVIDO'));
  cleanup();
});

test('snapshot-sanitizer: loaders do processo, Module e vm falham fechado', () => {
  cleanup();
  const source = [
    'process.mainModule["require"]("./process-hidden.js");',
    'process["mainModule"]["require"]("./computed-process-hidden.js");',
    'Module._load("./module-hidden.js");',
    'module._compile("__FIXTURE_REQUIRE__(\\\'./compile-hidden.js\\\')", "fixture.js");',
    'const F = ({}).constructor; F("__FIXTURE_REQUIRE__(\\\'./constructor-hidden.js\\\')")();',
    'vm.runInThisContext("__FIXTURE_REQUIRE__(\\\'./vm-hidden.js\\\')");',
    'vm["runInThisContext"]("__FIXTURE_REQUIRE__(\\\'./computed-vm-hidden.js\\\')");',
    '',
  ].join('\n');
  const abs = writeFileRel('dynamic-node-loaders/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'CODIGO_DINAMICO_NAO_RESOLVIDO'));
  cleanup();
});

test('snapshot-sanitizer: identificadores Unicode escapados falham fechado', () => {
  cleanup();
  const source = [
    'const load = ' + String.raw`\u0072equire` + "; load('./unicode-hidden.js');",
    'const run = ' + String.raw`\u0065val` + '; run("__FIXTURE_REQUIRE__(\\\'./unicode-eval-hidden.js\\\')");',
    'const a = 1; const x = {} /' + String.raw`\u0061` + String.raw` / /\/\//.test('x'); __FIXTURE_REQUIRE__('./unicode-divider-hidden.js');`,
    '',
  ].join('\n');
  const abs = writeFileRel('unicode-escaped-loader/a.js', source);
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'ANALISE_DE_FONTE_FALHOU' && error.path === rel));
  cleanup();
});

test('snapshot-sanitizer: barra ambígua após expressão function/class falha fechado', () => {
  cleanup();
  const sources = [
    String.raw`const x = !function f() {} / /\/\//.test('x'); __FIXTURE_REQUIRE__('./hidden-function.js');`,
    String.raw`const x = !class C {} / /\/\//.test('x'); __FIXTURE_REQUIRE__('./hidden-class.js');`,
    String.raw`const x = new class C {} / /\/\//.test('x'); __FIXTURE_REQUIRE__('./hidden-new-class.js');`,
    String.raw`const x = void class C {} / /\/\//.test('x'); __FIXTURE_REQUIRE__('./hidden-void-class.js');`,
    String.raw`const x = typeof class C {} / /\/\//.test('x'); __FIXTURE_REQUIRE__('./hidden-typeof-class.js');`,
  ];
  for (const [index, source] of sources.entries()) {
    const abs = writeFileRel(`ambiguous-expression/${index}.js`, source);
    const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
    const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
    const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
    assert.equal(snapshot.executavel, false);
    assert.ok(snapshot.erros.some(error => error.reason === 'ANALISE_DE_FONTE_FALHOU' && error.path === rel));
  }
  cleanup();
});

test('snapshot-sanitizer: arvore HEAD de repositorio Git nao pode ser injetada pelo chamador', () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'carteira-snapshot-git-tree-'));
  try {
    execFileSync('git', ['init', '-b', 'test'], { cwd: tempRoot, stdio: 'ignore' });
    execFileSync('git', ['-c', 'user.name=Snapshot Test', '-c', 'user.email=snapshot-test@example.invalid', 'config', 'core.autocrlf', 'false'], { cwd: tempRoot, stdio: 'ignore' });
    fs.mkdirSync(path.join(tempRoot, 'scripts', 'qa'), { recursive: true });
    const source = Buffer.from('export const pinned = true;\n');
    fs.writeFileSync(path.join(tempRoot, 'source.js'), source);
    fs.writeFileSync(path.join(tempRoot, 'scripts', 'qa', 'test-execution-approvals.json'), JSON.stringify({ approvals: {} }));
    execFileSync('git', ['add', 'source.js', 'scripts/qa/test-execution-approvals.json'], { cwd: tempRoot, stdio: 'ignore' });
    execFileSync('git', ['-c', 'user.name=Snapshot Test', '-c', 'user.email=snapshot-test@example.invalid', 'commit', '-m', 'fixture'], { cwd: tempRoot, stdio: 'ignore' });

    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: tempRoot, encoding: 'utf8' }).trim();
    const branch = execFileSync('git', ['branch', '--show-current'], { cwd: tempRoot, encoding: 'utf8' }).trim();
    const manifest = { head, branch, files: [{ path: 'source.js', readonly: true, SHA256: crypto.createHash('sha256').update(source).digest('hex') }] };
    const forgedTree = new Map([['source.js', { mode: '100644', type: 'blob', oid: '0'.repeat(40) }]]);
    const snapshot = sanitizeSnapshot(manifest, { root: tempRoot, actualHead: head, actualBranch: branch, headTree: forgedTree });

    assert.equal(snapshot.executavel, true);
    assert.equal(snapshot.erros.length, 0);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('snapshot-sanitizer: build artifact adulterado (hash diverge do aprovado)', (t) => {
  cleanup();
  const abs = writeFileRel('modern/dist/assets/build-artifact.js', 'console.log("build");\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const hashReal = sha256File(abs);
  const hashAntigo = crypto.createHash('sha256').update('versao-antiga-do-build', 'utf8').digest('hex');

  assert.notEqual(hashReal, hashAntigo);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashAntigo, buildArtifact: true } });

  const entry = fileEntry(rel);
  entry.SHA256 = hashAntigo;
  const manifest = { head: 'abc123', branch: 'test', files: [entry] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].aprovado, false);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'HASH_MANIFESTO_DIVERGENTE'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: invalidacao do snapshot quando HEAD nao confere', (t) => {
  cleanup();
  const abs = writeFileRel('head/a.js', 'export const h = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'HEAD-ANTIGO', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.head, 'HEAD-ANTIGO');

  assert.ok(snapshot.erros.some(error => error.reason === 'HEAD_INVALIDO' || error.reason === 'HEAD_DIVERGENTE'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: integridade do snapshot e deterministica para mesmos bytes', (t) => {
  cleanup();
  const abs = writeFileRel('det/a.js', 'export const d = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const generatedAt = '2026-01-01T00:00:00.000Z';
  const s1 = buildFixtureSnapshot(manifest, { approvalsPath, generatedAt });
  const s2 = buildFixtureSnapshot(manifest, { approvalsPath, generatedAt });

  assert.equal(s1.integridade, s2.integridade);
  cleanup();
});

test('snapshot-sanitizer: integridade muda quando conteudo do arquivo muda', (t) => {
  cleanup();
  const abs = writeFileRel('mut/a.js', 'export const m = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const generatedAt = '2026-01-01T00:00:00.000Z';
  const s1 = buildFixtureSnapshot(manifest, { approvalsPath, generatedAt });

  fs.writeFileSync(abs, 'export const m = 2;\n', 'utf8');
  const s2 = buildFixtureSnapshot(manifest, { approvalsPath, generatedAt });

  assert.notEqual(s1.integridade, s2.integridade, 'integridade deve mudar com conteudo alterado');
  cleanup();
});

test('snapshot-sanitizer: arquivo vazio e aceito com SHA-256 de string vazia', (t) => {
  cleanup();
  const abs = writeFileRel('vazio/a.js', '');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const hashVazio = crypto.createHash('sha256').update('', 'utf8').digest('hex');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashVazio } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildFixtureSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].sha256, hashVazio);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, true);
  assert.equal(snapshot.executavel, true);
  cleanup();
});

test('snapshot-sanitizer: hash no manifesto nao substitui aprovacao individual de teste', () => {
  cleanup();
  const abs = writeFileRel('tests/unreviewed.test.js', "__FIXTURE_REQUIRE__('node:test');\n");
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({});
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  assert.equal(snapshot.files[rel].aprovado, false);
  assert.ok(snapshot.erros.some(error => error.reason === 'APROVACAO_AUSENTE_OU_INVALIDA'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: SHA atualizado no manifesto nao aprova helper fora do blob do HEAD', () => {
  cleanup();
  const original = Buffer.from('export const value = "original";\n', 'utf8');
  const checkoutBytes = Buffer.from('export const value = "original";\r\n', 'utf8');
  const abs = writeFileRel('scripts/helper.js', checkoutBytes.toString('utf8'));
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({});
  const headTree = new Map([[rel, { mode: '100644', type: 'blob', oid: gitBlobHash(original), indexEol: 'lf', worktreeEol: 'crlf' }]]);
  const manifest = { head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] };
  const options = {
    root: FIXTURE_ROOT,
    approvalsPath,
    actualHead: FIXTURE_HEAD,
    actualBranch: 'test',
    headTree,
  };

  const valid = sanitizeSnapshot(manifest, options);
  assert.equal(valid.executavel, true);
  assert.equal(valid.files[rel].aprovado, true);

  const tampered = Buffer.from('export const value = "tampered";\r\n', 'utf8');
  fs.writeFileSync(abs, tampered);
  const forgedManifest = { ...manifest, files: [fileEntry(rel)] };
  const rejected = sanitizeSnapshot(forgedManifest, options);
  assert.equal(rejected.executavel, false);
  assert.equal(rejected.files[rel].aprovado, false);
  assert.ok(rejected.erros.some(error => error.reason === 'BLOB_DIVERGENTE_DA_ARVORE_HEAD'));
  cleanup();
});

test('snapshot-sanitizer: manifesto vazio ou com HEAD/branch divergentes falha fechado', () => {
  cleanup();
  const empty = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [] });
  assert.equal(empty.executavel, false);
  assert.ok(empty.erros.some(error => error.reason === 'MANIFESTO_VAZIO'));

  const branch = sanitizeSnapshot({ head: FIXTURE_HEAD, branch: 'outra-branch', files: [fileEntry('missing.js')] }, {
    root: ensureFixtureRoot(),
    approvalsPath: writeTempApprovals({}),
    actualHead: FIXTURE_HEAD,
    actualBranch: 'test',
    headTree: fixtureHeadTree(),
  });
  assert.equal(branch.executavel, false);
  assert.ok(branch.erros.some(error => error.reason === 'BRANCH_DIVERGENTE'));
  cleanup();
});

test('snapshot-sanitizer: caminho nao canonico e rejeitado e chave __proto__ e preservada como dado', () => {
  cleanup();
  const invalid = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry('tests\\..\\escape.js')] });
  assert.equal(invalid.executavel, false);
  assert.ok(invalid.erros.some(error => error.reason === 'CAMINHO_INVALIDO'));

  const abs = writeFileRel('__proto__', 'const safe = true;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  assert.equal(Object.hasOwn(snapshot.files, '__proto__'), true);
  assert.equal(snapshot.executavel, true);
  cleanup();
});

test('snapshot-sanitizer: materializacao preserva um destino ja existente', () => {
  cleanup();
  const abs = writeFileRel('materialize/a.js', 'export const a = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'already-there');
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'keep.txt'), 'preserve', 'utf8');
  assert.throws(() => require('../scripts/qa/snapshot-sanitizer.js').materializeSnapshot(snapshot, target, FIXTURE_ROOT), /DESTINO_NAO_VAZIO|DESTINO_EXISTENTE_PRESERVADO/);
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'preserve');
  cleanup();
});

test('snapshot-sanitizer: materializacao inclui copia byte a byte do snapshot para o launcher', () => {
  cleanup();
  const abs = writeFileRel('materialize/snapshot-source.js', 'export const a = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'snapshot-copy');
  const { materializeSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');
  materializeSnapshot(snapshot, target, FIXTURE_ROOT);
  const copy = fs.readFileSync(path.join(target, 'snapshot.json'));
  assert.deepEqual(copy, Buffer.from(JSON.stringify(snapshot, null, 2) + '\n', 'utf8'));
  assert.equal(JSON.parse(copy.toString('utf8')).integridade, snapshot.integridade);
  cleanup();
});

test('snapshot-sanitizer: reserva os caminhos de metadata antes da materializacao', () => {
  cleanup();
  const abs = writeFileRel('snapshot.json', '{}\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'metadata-path-conflict');
  const { materializeSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');
  assert.throws(() => materializeSnapshot(snapshot, target, FIXTURE_ROOT), /SNAPSHOT_METADATA_PATH_CONFLICT/);
  assert.equal(fs.existsSync(target), false);
  cleanup();
});

test('snapshot-sanitizer: materializacao rejeita metadata alterada antes de criar destino', () => {
  cleanup();
  const abs = writeFileRel('integrity/a.js', 'export const a = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'tampered-snapshot');

  const { materializeSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');
  const mutations = [
    { generatedAt: '2000-01-01T00:00:00.000Z' },
    { runtime: 'altered-runtime' },
    { node: 'v0.0.0' },
    { branch: 'other' },
    { isolamento: { ...snapshot.isolamento, redeExterna: 'habilitada' } },
    { toctou: 'nao-verificado' },
    { files: { ...snapshot.files, [rel]: { ...snapshot.files[rel], contentBase64: Buffer.from('alterado').toString('base64') } } },
  ];
  for (const change of mutations) {
    assert.throws(
      () => materializeSnapshot({ ...snapshot, ...change }, target, FIXTURE_ROOT),
      /INTEGRIDADE_DO_SNAPSHOT_INVALIDA/,
    );
  }
  assert.throws(() => materializeSnapshot({ ...snapshot, executavel: false }, target, FIXTURE_ROOT), /SNAPSHOT_NAO_EXECUTAVEL/);
  assert.equal(fs.existsSync(target), false, 'snapshot alterado nao deve criar arquivos de destino');
  cleanup();
});

test('snapshot-sanitizer: metadata e bytes forjados com checksum recalculado sao rejeitados', () => {
  cleanup();
  const abs = writeFileRel('integrity/recomputed/a.js', 'export const a = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'recomputed-tampered-snapshot');
  const { materializeSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');
  const bytes = Buffer.from('export const a = 999;\n', 'utf8');
  const forged = {
    ...snapshot,
    files: { ...snapshot.files, [rel]: { ...snapshot.files[rel], bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), contentBase64: bytes.toString('base64') } },
  };
  const proofFields = {
    generatedAt: forged.generatedAt,
    head: forged.head || '',
    branch: forged.branch || '',
    runtime: forged.runtime,
    node: forged.node,
    policy: forged.policy,
    isolamento: forged.isolamento,
    toctou: forged.toctou,
    executavel: forged.executavel,
    files: forged.files,
    dependencies: forged.dependencies,
    dependenciasNaoAprovadas: forged.dependenciasNaoAprovadas,
    erros: forged.erros,
  };
  forged.integridade = crypto.createHash('sha256').update(Buffer.from(JSON.stringify(proofFields), 'utf8')).digest('hex');

  assert.throws(() => materializeSnapshot(forged, target, FIXTURE_ROOT), /SNAPSHOT_PROVENIENCIA_INVALIDA/);
  assert.equal(fs.existsSync(target), false, 'snapshot forjado nao deve criar arquivos de destino');
  cleanup();
});

test('snapshot-sanitizer: fonte alterada apos validacao invalida a materializacao', () => {
  cleanup();
  const abs = writeFileRel('integrity/source/a.js', 'export const a = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
  const target = path.join(FIXTURE_ROOT, 'source-changed-snapshot');
  const { materializeSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');
  fs.writeFileSync(abs, 'export const a = 999;\n', 'utf8');

  assert.throws(() => materializeSnapshot(snapshot, target, FIXTURE_ROOT), /SNAPSHOT_FONTE_DIVERGENTE/);
  assert.equal(fs.existsSync(target), false, 'fonte divergente nao deve criar arquivos de destino');
  cleanup();
});

// Teste de regressao: o arquivo oficial de aprovacoes NAO deve ser modificado pela suite
test('snapshot-sanitizer: arquivo oficial de aprovacoes permanece inalterado', (t) => {
  const officialPath = path.join(ROOT, 'scripts', 'qa', 'test-execution-approvals.json');
  const beforeHash = fs.existsSync(officialPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(officialPath, 'utf8'), 'utf8').digest('hex')
    : null;

  cleanup();
  const abs = writeFileRel('regressao/a.js', 'export const r = 1;\n');
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  buildFixtureSnapshot(manifest, { approvalsPath });

  const afterHash = fs.existsSync(officialPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(officialPath, 'utf8'), 'utf8').digest('hex')
    : null;

  assert.equal(beforeHash, afterHash, 'arquivo oficial de aprovacoes nao deve ser modificado pelos testes');
  cleanup();
});

test('snapshot-sanitizer: array literal com nomes perigosos nao e codigo dinamico; o proprio sanitizador passa no scanner', () => {
  cleanup();
  const abs = writeFileRel('literal-names/a.js', "const DANGEROUS = new Set(['require', 'eval', 'Function', 'Script']);\nconst L = ['require', 'eval'];\nexport { DANGEROUS, L };\n");
  const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
  const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });

  assert.equal(snapshot.executavel, true);
  assert.equal(snapshot.erros.some(error => error.reason === 'CODIGO_DINAMICO_NAO_RESOLVIDO'), false);
  cleanup();
});

test('snapshot-sanitizer: chave dinamica perigosa em colchete de acesso falha fechado', () => {
  cleanup();
  const cases = [
    "a['require']('./x.js');",
    "a[(['require'])]('x');",
    "a[['require'][0]]('x');",
    "b?.['eval']('1');",
    "const m = 'mainModule'; process[m];",
    "module[k];",
    "globalThis[k];",
  ];
  for (const [index, source] of cases.entries()) {
    const abs = writeFileRel(`member-key-${index}/a.js`, source + '\n');
    const rel = path.relative(FIXTURE_ROOT, abs).split(path.sep).join('/');
    const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });
    const snapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(rel)] }, { approvalsPath });
    assert.equal(snapshot.executavel, false, `caso deveria falhar fechado: ${source}`);
    assert.ok(snapshot.erros.some(error => error.reason === 'CODIGO_DINAMICO_NAO_RESOLVIDO'), `motivo ausente: ${source}`);
  }
  cleanup();
});

test('snapshot-sanitizer: acesso process.env e uso de Reflect falham fechado apenas no segundo caso', () => {
  cleanup();
  const env = writeFileRel('env-access/a.js', 'const v = process.env.NAME;\nexport { v };\n');
  const envRel = path.relative(FIXTURE_ROOT, env).split(path.sep).join('/');
  const envApprovals = writeTempApprovals({ [envRel]: { SHA256: sha256File(env) } });
  const envSnapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(envRel)] }, { approvalsPath: envApprovals });
  assert.equal(envSnapshot.executavel, true, 'process.env.NAME nao e acesso dinamico ao modulo');

  const reflect = writeFileRel('reflect-access/a.js', "const m = Reflect.get(process, 'mainModule');\nexport { m };\n");
  const reflectRel = path.relative(FIXTURE_ROOT, reflect).split(path.sep).join('/');
  const reflectApprovals = writeTempApprovals({ [reflectRel]: { SHA256: sha256File(reflect) } });
  const reflectSnapshot = buildFixtureSnapshot({ head: FIXTURE_HEAD, branch: 'test', files: [fileEntry(reflectRel)] }, { approvalsPath: reflectApprovals });
  assert.equal(reflectSnapshot.executavel, false, 'Reflect e recusado por ser superficie de acesso dinamico');
  cleanup();
});
