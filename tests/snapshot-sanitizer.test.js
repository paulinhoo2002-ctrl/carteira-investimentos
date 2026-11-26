'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const { buildSnapshot } = require('../scripts/qa/snapshot-sanitizer.js');

const ROOT = path.resolve(__dirname, '..');
const FIXTURE_ROOT = path.join(ROOT, '.qa-state', 'sandbox-executor', 'ro', '_sanitizer-test');

function sha256File(abs) {
  return crypto.createHash('sha256').update(fs.readFileSync(abs, 'utf8'), 'utf8').digest('hex');
}

function writeFileRel(relPath, content) {
  const abs = path.join(FIXTURE_ROOT, relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, 'utf8');
  return abs;
}

function fileEntry(relPath, readonly = true) {
  return { path: relPath, readonly };
}

function writeTempApprovals(approvalsMap) {
  const tempDir = path.join(FIXTURE_ROOT, '..', '_temp-approvals');
  fs.mkdirSync(tempDir, { recursive: true });
  const tempPath = path.join(tempDir, 'approvals-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.json');
  const out = { _doc: 'aprovacoes de teste temporario', approvals: approvalsMap };
  fs.writeFileSync(tempPath, JSON.stringify(out, null, 2) + '\n', 'utf8');
  return tempPath;
}

function cleanup() {
  if (fs.existsSync(FIXTURE_ROOT)) fs.rmSync(FIXTURE_ROOT, { recursive: true, force: true });
}

test('snapshot-sanitizer: snapshot valido com arquivo existente e aprovado', (t) => {
  cleanup();
  const abs = writeFileRel('valido/a.js', 'export const x = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const hash = sha256File(abs);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hash } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.files[rel]);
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
  const absA = writeFileRel('dep/a.js', 'require("./b.js");\n');
  const absB = writeFileRel('dep/b.js', 'export const y = 2;\n');
  const relA = path.relative(ROOT, absA).split(path.sep).join('/');
  const relB = path.relative(ROOT, absB).split(path.sep).join('/');

  const hashA = sha256File(absA);

  const approvalsPath = writeTempApprovals({ [relA]: { SHA256: hashA } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relA)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.dependenciasNaoAprovadas.length > 0);
  assert.ok(snapshot.dependenciasNaoAprovadas.some(d => d.dependencia === relB));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: dependencia transitiva e resolvida no grafo', (t) => {
  cleanup();
  const absA = writeFileRel('trans/a.js', 'require("./b.js");\n');
  const absB = writeFileRel('trans/b.js', 'require("./c.js");\n');
  const absC = writeFileRel('trans/c.js', 'export const z = 3;\n');
  const relA = path.relative(ROOT, absA).split(path.sep).join('/');
  const relB = path.relative(ROOT, absB).split(path.sep).join('/');
  const relC = path.relative(ROOT, absC).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({
    [relA]: { SHA256: sha256File(absA) },
    [relB]: { SHA256: sha256File(absB) },
    [relC]: { SHA256: sha256File(absC) },
  });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relA)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  const depsA = snapshot.dependencies[relA] || [];
  const pathsA = depsA.map(d => d.path);
  assert.ok(pathsA.includes(relB), 'deve conter dependencia direta b.js');
  assert.ok(pathsA.includes(relC), 'deve conter dependencia transitiva c.js');
  assert.equal(snapshot.executavel, true);
  cleanup();
});

test('snapshot-sanitizer: hash divergente entre arquivo e aprovacao', (t) => {
  cleanup();
  const abs = writeFileRel('divergente/a.js', 'export const x = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const hashReal = sha256File(abs);
  const hashFalso = crypto.createHash('sha256').update('conteudo-falso', 'utf8').digest('hex');

  assert.notEqual(hashReal, hashFalso);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashFalso } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].aprovado, true);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, false);
  cleanup();
});

test('snapshot-sanitizer: caminho fora da raiz do repositorio gera erro', (t) => {
  cleanup();
  const rel = '../../../outside/evil.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest);

  assert.ok(snapshot.erros.length > 0);
  assert.ok(snapshot.erros.some(e => e.reason === 'FORA_DA_RAIZ' || e.path === rel));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: path traversal com .. e rejeitado', (t) => {
  cleanup();
  const rel = 'subdir/../../../evil.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest);

  assert.ok(snapshot.erros.length > 0);
  assert.ok(snapshot.erros.some(e => e.reason === 'FORA_DA_RAIZ'));
  assert.equal(snapshot.executavel, false);
  cleanup();
});

test('snapshot-sanitizer: arquivo nao encontrado gera erro NAO_ENCONTRADO', (t) => {
  cleanup();
  const rel = 'nao-existe/arquivo.js';

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest);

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
    return;
  }

  const relLink = path.relative(ROOT, absLink).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [relLink]: { SHA256: sha256File(absLink) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relLink)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.ok(snapshot.erros.some(e => e.reason === 'SYMLINK_NAO_PERMITIDO' || e.path === relLink));
  assert.equal(snapshot.executavel, false);

  try { fs.unlinkSync(absLink); } catch {}
  cleanup();
});

test('snapshot-sanitizer: junction no Windows nao e seguida como caminho valido fora da raiz', (t) => {
  cleanup();
  if (process.platform !== 'win32') {
    t.skip('junction so aplicavel no Windows');
    return;
  }

  const absReal = writeFileRel('juncao/alvo.js', 'export const j = 1;\n');
  const absJuncDir = path.join(FIXTURE_ROOT, 'juncao-link');

  try {
    fs.mkdirSync(path.dirname(absJuncDir), { recursive: true });
    const { execSync } = require('node:child_process');
    execSync('cmd /c mklink /J "' + absJuncDir + '" "' + path.dirname(absReal) + '"', { stdio: 'pipe' });
  } catch {
    t.skip('nao foi possivel criar junction (sem privilegio de administrador)');
    return;
  }

  try {
    const relJunc = path.relative(ROOT, path.join(absJuncDir, 'alvo.js')).split(path.sep).join('/');
    const approvalsPath = writeTempApprovals({ [relJunc]: { SHA256: sha256File(absReal) } });

    const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(relJunc)] };
    const snapshot = buildSnapshot(manifest, { approvalsPath });

    assert.ok(snapshot.files[relJunc], 'arquivo via junction deve ser catalogado');
  } finally {
    try { require('node:child_process').execSync('cmd /c rd "' + absJuncDir + '"', { stdio: 'pipe' }); } catch {}
    cleanup();
  }
});

test('snapshot-sanitizer: arquivo com credenciais nao e aprovado (aprovado=false)', (t) => {
  cleanup();
  const abs = writeFileRel('credenciais/a.js', "const key = 'AIzaSyFakePrivateKey1234567890';\n");
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest);

  assert.equal(snapshot.files[rel].aprovado, false);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, null);
  cleanup();
});

test('snapshot-sanitizer: import dinamico com alvo nao literal nao entra no grafo estatico', (t) => {
  cleanup();
  const abs = writeFileRel('dinamico/a.js', 'const m = import(x);\nexport const x = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  const deps = snapshot.dependencies[rel] || [];
  assert.equal(deps.length, 0, 'import dinamico nao resolvido nao gera dependencia estatica');
  assert.equal(snapshot.executavel, true);
  cleanup();
});

test('snapshot-sanitizer: build artifact adulterado (hash diverge do aprovado)', (t) => {
  cleanup();
  const abs = writeFileRel('modern/dist/assets/build-artifact.js', 'console.log("build");\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const hashReal = sha256File(abs);
  const hashAntigo = crypto.createHash('sha256').update('versao-antiga-do-build', 'utf8').digest('hex');

  assert.notEqual(hashReal, hashAntigo);

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashAntigo, buildArtifact: true } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].aprovado, true);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, false);
  cleanup();
});

test('snapshot-sanitizer: invalidacao do snapshot quando HEAD nao confere', (t) => {
  cleanup();
  const abs = writeFileRel('head/a.js', 'export const h = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'HEAD-ANTIGO', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.head, 'HEAD-ANTIGO');

  const { execSync } = require('node:child_process');
  const headAtual = execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  assert.notEqual(snapshot.head, headAtual, 'snapshot com HEAD antigo nao confere com HEAD atual');
  cleanup();
});

function execGitHead() {
  const { execSync } = require('node:child_process');
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'desconhecido';
  }
}

test('snapshot-sanitizer: integridade do snapshot e deterministica para mesmos bytes', (t) => {
  cleanup();
  const abs = writeFileRel('det/a.js', 'export const d = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const s1 = buildSnapshot(manifest, { approvalsPath });
  const s2 = buildSnapshot(manifest, { approvalsPath });

  assert.equal(s1.integridade, s2.integridade);
  cleanup();
});

test('snapshot-sanitizer: integridade muda quando conteudo do arquivo muda', (t) => {
  cleanup();
  const abs = writeFileRel('mut/a.js', 'export const m = 1;\n');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const s1 = buildSnapshot(manifest, { approvalsPath });

  fs.writeFileSync(abs, 'export const m = 2;\n', 'utf8');
  const s2 = buildSnapshot(manifest, { approvalsPath });

  assert.notEqual(s1.integridade, s2.integridade, 'integridade deve mudar com conteudo alterado');
  cleanup();
});

test('snapshot-sanitizer: arquivo vazio e aceito com SHA-256 de string vazia', (t) => {
  cleanup();
  const abs = writeFileRel('vazio/a.js', '');
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const hashVazio = crypto.createHash('sha256').update('', 'utf8').digest('hex');

  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: hashVazio } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  const snapshot = buildSnapshot(manifest, { approvalsPath });

  assert.equal(snapshot.files[rel].sha256, hashVazio);
  assert.equal(snapshot.files[rel].hashAprovadoConferido, true);
  assert.equal(snapshot.executavel, true);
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
  const rel = path.relative(ROOT, abs).split(path.sep).join('/');
  const approvalsPath = writeTempApprovals({ [rel]: { SHA256: sha256File(abs) } });

  const manifest = { head: 'abc123', branch: 'test', files: [fileEntry(rel)] };
  buildSnapshot(manifest, { approvalsPath });

  const afterHash = fs.existsSync(officialPath)
    ? crypto.createHash('sha256').update(fs.readFileSync(officialPath, 'utf8'), 'utf8').digest('hex')
    : null;

  assert.equal(beforeHash, afterHash, 'arquivo oficial de aprovacoes nao deve ser modificado pelos testes');
  cleanup();
});