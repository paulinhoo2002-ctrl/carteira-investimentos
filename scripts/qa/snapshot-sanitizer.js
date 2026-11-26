#!/usr/bin/env node
// Build an immutable, hash-pinned snapshot for execution in Windows Sandbox.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { isBuiltin } = require('node:module');
const { readRegularFile } = require('./secure-file.js');

const ROOT = path.resolve(__dirname, '..', '..');
const LOCAL_IMPORT = /(?:\brequire\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)|\bimport\s*\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)|\bimport\s*['"](\.\.?\/[^'"]+)['"]|\bfrom\s*['"](\.\.?\/[^'"]+)['"])/g;
const MODULE_SPECIFIER = /(?:\brequire\s*\(\s*|\bimport\s*(?:\(\s*)?|\bfrom\s+)(['"])([^'"]+)\1/g;
const NON_LITERAL_IMPORT = /\b(?:import|require)\s*\(\s*(?!['"])/g;
const HASH = /^[a-f0-9]{64}$/i;
const HEAD = /^[a-f0-9]{40}$/i;

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function gitBlobHash(bytes) {
  const header = Buffer.from(`blob ${bytes.length}\0`, 'utf8');
  return crypto.createHash('sha1').update(header).update(bytes).digest('hex');
}

function normalizeCrLf(bytes) {
  if (bytes.includes(0)) return null;
  const normalized = Buffer.allocUnsafe(bytes.length);
  let offset = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    if (bytes[index] === 0x0d) {
      if (bytes[index + 1] !== 0x0a) return null;
      continue;
    }
    normalized[offset++] = bytes[index];
  }
  return normalized.subarray(0, offset);
}

function matchesHeadBlob(bytes, expected) {
  if (gitBlobHash(bytes) === expected.oid) return true;
  if (expected.indexEol !== 'lf' || expected.worktreeEol !== 'crlf') return false;
  const normalized = normalizeCrLf(bytes);
  return normalized !== null && gitBlobHash(normalized) === expected.oid;
}

function readHeadTree(root, head) {
  if (!HEAD.test(head || '')) throw new Error('HEAD_INVALIDO');
  const raw = execFileSync('git', ['ls-tree', '-r', '-z', '--full-tree', head], {
    cwd: root,
    encoding: null,
    maxBuffer: 64 * 1024 * 1024,
  });
  const tree = new Map();
  for (const entry of raw.toString('utf8').split('\0')) {
    if (!entry) continue;
    const tab = entry.indexOf('\t');
    if (tab < 1) throw new Error('ARVORE_GIT_INVALIDA');
    const [mode, type, oid] = entry.slice(0, tab).split(' ');
    const rel = entry.slice(tab + 1);
    if (!rel || !/^[a-f0-9]{40}$/i.test(oid || '') || tree.has(rel)) throw new Error('ARVORE_GIT_INVALIDA');
    tree.set(rel, { mode, type, oid: oid.toLowerCase() });
  }
  const eolRaw = execFileSync('git', ['ls-files', '--eol', '-z'], {
    cwd: root,
    encoding: null,
    maxBuffer: 64 * 1024 * 1024,
  });
  for (const entry of eolRaw.toString('utf8').split('\0')) {
    if (!entry) continue;
    const tab = entry.indexOf('\t');
    if (tab < 1) throw new Error('METADADO_EOL_GIT_INVALIDO');
    const [indexState, worktreeState] = entry.slice(0, tab).trim().split(/\s+/);
    const rel = entry.slice(tab + 1);
    const record = tree.get(rel);
    if (record) {
      record.indexEol = (indexState || '').slice(2);
      record.worktreeEol = (worktreeState || '').slice(2);
    }
  }
  return tree;
}

function relPosix(abs, root = ROOT) {
  return path.relative(root, abs).split(path.sep).join('/');
}

function isWithinRoot(abs, root = ROOT) {
  const rel = path.relative(root, abs);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function loadApprovals(approvalsPath = path.join(ROOT, 'scripts/qa/test-execution-approvals.json'), root = ROOT) {
  const realRoot = fs.realpathSync(root);
  const abs = path.resolve(approvalsPath);
  const relative = path.relative(realRoot, abs);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('APROVACOES_FORA_DA_RAIZ');
  const parsed = JSON.parse(readRegularFile(realRoot, relative.split(path.sep).join('/')).toString('utf8'));
  if (!parsed || typeof parsed.approvals !== 'object' || Array.isArray(parsed.approvals)) {
    throw new Error('APROVACOES_INVALIDAS');
  }
  return parsed.approvals;
}

function approvalFor(approvals, rel, bytes, errors, unapproved) {
  const entry = approvals[rel];
  const currentHash = sha256(bytes);
  if (!entry || !HASH.test(entry.SHA256 || '')) {
    errors.push({ path: rel, reason: 'APROVACAO_AUSENTE_OU_INVALIDA' });
    unapproved.push({ path: rel, reason: 'APROVACAO_AUSENTE_OU_INVALIDA' });
    return { hash: currentHash, approved: false };
  }
  if (entry.SHA256.toLowerCase() !== currentHash) {
    errors.push({ path: rel, reason: 'HASH_DIVERGENTE' });
    unapproved.push({ path: rel, reason: 'HASH_DIVERGENTE' });
    return { hash: currentHash, approved: false };
  }
  return { hash: currentHash, approved: true };
}

function manifestApprovalFor(entry, rel, bytes, approvals, errors, unapproved) {
  if (rel.startsWith('tests/')) {
    const approval = approvalFor(approvals, rel, bytes, errors, unapproved);
    if (entry.SHA256 !== undefined && (!HASH.test(entry.SHA256 || '') || entry.SHA256.toLowerCase() !== approval.hash)) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      return { hash: approval.hash, approved: false };
    }
    return approval;
  }
  if (entry.SHA256 !== undefined) {
    const currentHash = sha256(bytes);
    if (!HASH.test(entry.SHA256 || '')) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_INVALIDO' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_INVALIDO' });
      return { hash: currentHash, approved: false };
    }
    if (entry.SHA256.toLowerCase() !== currentHash) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      return { hash: currentHash, approved: false };
    }
    return { hash: currentHash, approved: true };
  }
  const currentHash = sha256(bytes);
  errors.push({ path: rel, reason: 'HASH_MANIFESTO_AUSENTE' });
  unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_AUSENTE' });
  return { hash: currentHash, approved: false };
}

function buildSnapshot(manifest, options = {}) {
  const root = path.resolve(options.root || ROOT);
  const realRoot = fs.realpathSync(root);
  const approvals = loadApprovals(options.approvalsPath || path.join(root, 'scripts/qa/test-execution-approvals.json'), realRoot);
  const files = Object.create(null);
  const dependencies = Object.create(null);
  const unapproved = [];
  const errors = [];
  const processed = new Set();
  const queue = [];
  const entries = Array.isArray(manifest?.files) ? manifest.files : [];

  if (!HEAD.test(manifest?.head || '')) errors.push({ path: '<manifest>', reason: 'HEAD_INVALIDO' });
  if (!HEAD.test(options.actualHead || '')) errors.push({ path: '<manifest>', reason: 'HEAD_REAL_AUSENTE_OU_INVALIDO' });
  else if (manifest.head !== options.actualHead) errors.push({ path: '<manifest>', reason: 'HEAD_DIVERGENTE' });
  if (typeof manifest?.branch !== 'string' || !manifest.branch.trim()) errors.push({ path: '<manifest>', reason: 'BRANCH_AUSENTE' });
  if (typeof options.actualBranch !== 'string' || !options.actualBranch.trim()) errors.push({ path: '<manifest>', reason: 'BRANCH_REAL_AUSENTE' });
  else if (manifest.branch !== options.actualBranch) errors.push({ path: '<manifest>', reason: 'BRANCH_DIVERGENTE' });
  if (!(options.headTree instanceof Map)) errors.push({ path: '<manifest>', reason: 'ARVORE_HEAD_AUSENTE' });
  if (!entries.length) errors.push({ path: '<manifest>', reason: 'MANIFESTO_VAZIO' });

  const seen = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry.path !== 'string' || !entry.path.trim() || entry.path.includes('\\') || entry.path.includes('\0') || path.posix.isAbsolute(entry.path) || path.win32.isAbsolute(entry.path) || entry.path.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
      errors.push({ path: entry?.path || '', reason: 'CAMINHO_INVALIDO' });
      continue;
    }
    if (entry.readonly !== true) errors.push({ path: entry.path, reason: 'ARQUIVO_DEVE_SER_SOMENTE_LEITURA' });
    const abs = path.resolve(root, entry.path);
    if (!isWithinRoot(abs, root)) {
      errors.push({ path: entry.path, reason: 'FORA_DA_RAIZ' });
      continue;
    }
    const rel = relPosix(abs, root);
    const duplicateKey = process.platform === 'win32' ? rel.toLowerCase() : rel;
    if (seen.has(duplicateKey)) {
      errors.push({ path: rel, reason: 'CAMINHO_DUPLICADO' });
      continue;
    }
    seen.add(duplicateKey);
    queue.push({ abs, rel, rootFile: true, origin: '<manifest>', manifestEntry: entry });
  }

  while (queue.length) {
    const item = queue.shift();
    if (processed.has(item.abs)) continue;
    processed.add(item.abs);
    let bytes;
    try {
      bytes = readRegularFile(realRoot, item.rel);
    } catch (error) {
      errors.push({ path: item.rel, reason: error.code === 'ENOENT' ? 'NAO_ENCONTRADO' : (error.message || 'LEITURA_NEGADA') });
      if (!item.rootFile) dependencies[item.origin].push({ path: item.rel, reason: error.message || 'LEITURA_NEGADA' });
      continue;
    }

    const approval = item.rootFile
      ? manifestApprovalFor(item.manifestEntry, item.rel, bytes, approvals, errors, unapproved)
      : approvalFor(approvals, item.rel, bytes, errors, unapproved);
    let headMatches = true;
    const expected = options.headTree instanceof Map ? options.headTree.get(item.rel) : null;
    if (!expected || expected.type !== 'blob' || !['100644', '100755'].includes(expected.mode)) {
      const reason = 'ARQUIVO_AUSENTE_NA_ARVORE_HEAD';
      errors.push({ path: item.rel, reason });
      unapproved.push({ path: item.rel, reason });
      headMatches = false;
    } else {
      if (!matchesHeadBlob(bytes, expected)) {
        const reason = 'BLOB_DIVERGENTE_DA_ARVORE_HEAD';
        errors.push({ path: item.rel, reason });
        unapproved.push({ path: item.rel, reason });
        headMatches = false;
      }
    }
    const record = {
      sha256: approval.hash,
      bytes: bytes.length,
      readonly: true,
      aprovado: approval.approved && headMatches,
      hashAprovadoConferido: approval.approved && headMatches,
      contentBase64: bytes.toString('base64'),
    };
    if (item.rootFile) files[item.rel] = record;
    else dependencies[item.origin].push({ path: item.rel, ...record });

    const source = bytes.toString('utf8');
    for (const match of source.matchAll(NON_LITERAL_IMPORT)) {
      const finding = { path: item.rel, reason: 'IMPORT_DINAMICO_NAO_RESOLVIDO' };
      errors.push(finding);
      if (!item.rootFile) dependencies[item.origin].push(finding);
    }

    const localSpecs = new Set();
    for (const match of source.matchAll(MODULE_SPECIFIER)) {
      const specifier = match[2];
      if (specifier.startsWith('./') || specifier.startsWith('../')) localSpecs.add(specifier);
      else if (!isBuiltin(specifier)) {
        const finding = { path: item.rel, dependency: specifier, reason: 'DEPENDENCIA_EXTERNA_NAO_PINADA' };
        errors.push(finding);
        if (!item.rootFile) dependencies[item.origin].push(finding);
      }
    }

    const childDeps = [];
    for (const match of source.matchAll(LOCAL_IMPORT)) {
      const specifier = match[1] || match[2] || match[3] || match[4];
      if (localSpecs.has(specifier)) childDeps.push(specifier);
    }
    dependencies[item.rel] = dependencies[item.rel] || [];
    for (const specifier of new Set(childDeps)) {
      const depAbs = path.resolve(path.dirname(item.abs), specifier);
      if (!isWithinRoot(depAbs, realRoot)) {
        const finding = { path: specifier, reason: 'DEPENDENCIA_FORA_DA_RAIZ' };
        dependencies[item.rel].push(finding);
        errors.push({ path: item.rel, ...finding });
        continue;
      }
      const depRel = relPosix(depAbs, realRoot);
      dependencies[item.rel].push({ path: depRel, pending: true });
      queue.push({ abs: depAbs, rel: depRel, rootFile: false, origin: item.rel });
    }
  }

  for (const list of Object.values(dependencies)) {
    for (const dep of list) {
      if (dep.pending) {
        const payload = files[dep.path] || Object.values(dependencies).flat().find(x => x.path === dep.path && x.contentBase64);
        const record = payload || {};
        Object.assign(dep, record);
        delete dep.pending;
        if (!record.contentBase64) {
          dep.reason = 'DEPENDENCIA_NAO_RESOLVIDA';
          errors.push({ path: dep.path, reason: dep.reason });
        }
      }
    }
  }

  const executable = entries.length > 0 && HEAD.test(manifest?.head || '') && errors.length === 0 && unapproved.length === 0;
  const snapshot = {
    generatedAt: options.generatedAt || new Date().toISOString(),
    head: manifest?.head || '',
    branch: manifest?.branch || '',
    runtime: 'node',
    node: options.nodeVersion || process.version,
    policy: 'fail-closed',
    isolamento: { redeExterna: 'somente-configuracao-wsb', processoHost: 'nao-executado' },
    toctou: 'hash-dos-bytes-copiados; leitura-segura-com-validacao-de-caminho',
    executavel: executable,
    files,
    dependencies,
    dependenciasNaoAprovadas: unapproved,
    erros: errors,
  };
  return { ...snapshot, integridade: snapshotIntegrity(snapshot) };
}

function snapshotIntegrity(snapshot) {
  // Checksum de consistencia, nao assinatura. A confianca do executor vem do blob do HEAD e da aprovacao individual do teste.
  return sha256(Buffer.from(JSON.stringify({
    generatedAt: snapshot.generatedAt,
    head: snapshot.head || '',
    branch: snapshot.branch || '',
    runtime: snapshot.runtime,
    node: snapshot.node,
    policy: snapshot.policy,
    isolamento: snapshot.isolamento,
    toctou: snapshot.toctou,
    executavel: snapshot.executavel,
    files: snapshot.files,
    dependencies: snapshot.dependencies,
    dependenciasNaoAprovadas: snapshot.dependenciasNaoAprovadas,
    erros: snapshot.erros,
  }), 'utf8'));
}

function assertSafeDirectory(dir, root, { allowNonEmpty = false } = {}) {
  const realRoot = fs.realpathSync(root);
  const abs = path.resolve(dir);
  if (!isWithinRoot(abs, realRoot)) throw new Error('DESTINO_FORA_DA_RAIZ');
  let current = realRoot;
  for (const segment of path.relative(realRoot, abs).split(path.sep)) {
    current = path.join(current, segment);
    if (fs.existsSync(current)) {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('DIRETORIO_DESTINO_INVALIDO');
      const real = fs.realpathSync(current);
      if (!isWithinRoot(real, realRoot)) throw new Error('DIRETORIO_DESTINO_FORA_DA_RAIZ');
    } else {
      fs.mkdirSync(current);
    }
  }
  if (!allowNonEmpty && fs.readdirSync(abs).length) throw new Error('DIRETORIO_DESTINO_NAO_VAZIO');
  return abs;
}

function materializeSnapshot(snapshot, targetDir, root = ROOT) {
  if (!snapshot || snapshot.policy !== 'fail-closed' || !HEAD.test(snapshot.head || '') || typeof snapshot.branch !== 'string' || !snapshot.branch.trim() || snapshot.executavel !== true || !Array.isArray(snapshot.erros) || snapshot.erros.length || !Array.isArray(snapshot.dependenciasNaoAprovadas) || snapshot.dependenciasNaoAprovadas.length) {
    throw new Error('SNAPSHOT_NAO_EXECUTAVEL');
  }
  if (!HASH.test(snapshot.integridade || '') || snapshotIntegrity(snapshot) !== snapshot.integridade) throw new Error('INTEGRIDADE_DO_SNAPSHOT_INVALIDA');
  const target = assertSafeDirectory(targetDir, path.resolve(root));
  assertSafeDirectory(target, root);
  const entries = [];
  for (const [rel, record] of Object.entries(snapshot.files)) entries.push([rel, record]);
  for (const list of Object.values(snapshot.dependencies)) {
    for (const record of list) if (record.contentBase64) entries.push([record.path, record]);
  }
  const unique = new Map();
  for (const [rel, record] of entries) {
    const existing = unique.get(rel);
    if (existing && (existing.sha256 !== record.sha256 || existing.contentBase64 !== record.contentBase64)) throw new Error('SNAPSHOT_PATH_CONFLICT');
    unique.set(rel, record);
  }
  for (const [rel, record] of unique) {
    const bytes = Buffer.from(record.contentBase64, 'base64');
    if (bytes.length !== record.bytes || sha256(bytes) !== record.sha256) throw new Error('HASH_DE_SNAPSHOT_INVALIDO');
    const dest = path.resolve(target, rel);
    if (!isWithinRoot(dest, target)) throw new Error('DESTINO_DE_ARQUIVO_FORA_DO_SNAPSHOT');
    const parent = path.dirname(dest);
    const relativeParent = path.relative(target, parent);
    let current = target;
    if (relativeParent) {
      for (const segment of relativeParent.split(path.sep)) {
        current = path.join(current, segment);
        if (fs.existsSync(current)) {
          const stat = fs.lstatSync(current);
          if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('DIRETORIO_INTERNO_INVALIDO');
        } else {
          fs.mkdirSync(current);
        }
      }
    }
    fs.writeFileSync(dest, bytes, { flag: 'wx' });
  }
  const manifestPath = path.join(target, '.qa-snapshot.json');
  fs.writeFileSync(manifestPath, JSON.stringify({ head: snapshot.head, branch: snapshot.branch, integridade: snapshot.integridade }, null, 2) + '\n', { flag: 'wx' });
  return target;
}

function main() {
  const [manifestoPath, saidaDir] = process.argv.slice(2);
  if (!manifestoPath || !saidaDir || process.argv.length !== 4) {
    throw new Error('USO: node scripts/qa/snapshot-sanitizer.js <manifesto.json> <pasta-evidence>');
  }
  const manifestAbs = path.resolve(ROOT, manifestoPath);
  const evidenceDir = path.resolve(ROOT, saidaDir);
  const expectedEvidenceDir = path.resolve(ROOT, '.qa-state/sandbox-executor/evidence');
  if (manifestAbs !== path.resolve(ROOT, '.qa-state/sandbox-executor/manifesto-entrada.json')) throw new Error('MANIFESTO_FORA_DO_DESTINO_APROVADO');
  if (evidenceDir !== expectedEvidenceDir) throw new Error('SAIDA_FORA_DO_DESTINO_APROVADO');

  const manifestBytes = readRegularFile(ROOT, path.relative(ROOT, manifestAbs).split(path.sep).join('/'));
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const actualHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const actualBranch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const headTree = readHeadTree(ROOT, actualHead);
  const snapshot = buildSnapshot(manifest, { actualHead, actualBranch, headTree, nodeVersion: process.version });
  console.log(JSON.stringify({ pastaSaida: saidaDir, arquivos: Object.keys(snapshot.files).length, dependenciasNaoAprovadas: snapshot.dependenciasNaoAprovadas.length, erros: snapshot.erros.length, executavel: snapshot.executavel, integridade: snapshot.integridade }));
  if (!snapshot.executavel) {
    process.exitCode = 1;
    return;
  }
  const outputAbs = path.join(evidenceDir, `snapshot-${snapshot.integridade.slice(0, 12)}.json`);
  if (fs.existsSync(outputAbs)) throw new Error('SAIDA_EXISTENTE_PRESERVADA');

  const snapshotDir = path.join(ROOT, '.qa-state/sandbox-executor', `snapshot-${snapshot.integridade.slice(0, 12)}`);
  const resultDir = path.join(ROOT, '.qa-state/sandbox-executor', `evidence-write-${snapshot.integridade.slice(0, 12)}`);
  const wsbPath = path.join(evidenceDir, `executor-${snapshot.integridade.slice(0, 12)}.wsb`);
  assertSafeDirectory(evidenceDir, ROOT, { allowNonEmpty: true });
  if (fs.existsSync(snapshotDir)) throw new Error('SNAPSHOT_EXISTENTE_PRESERVADO');
  if (fs.existsSync(resultDir)) throw new Error('PASTA_DE_EVIDENCIAS_EXISTENTE_PRESERVADA');
  if (fs.existsSync(wsbPath)) throw new Error('EXECUTOR_EXISTENTE_PRESERVADO');
  const tempDir = path.join(ROOT, '.qa-state/sandbox-executor', `.snapshot-tmp-${process.pid}-${crypto.randomBytes(8).toString('hex')}`);
  materializeSnapshot(snapshot, tempDir, ROOT);
  fs.renameSync(tempDir, snapshotDir);
  assertSafeDirectory(resultDir, ROOT);
  const escapeXml = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const wsb = `<Configuration><Networking>Disable</Networking><vGPU>Disable</vGPU><ProtectedClient>Enable</ProtectedClient><ClipboardRedirection>Disable</ClipboardRedirection><AudioInput>Disable</AudioInput><VideoInput>Disable</VideoInput><PrinterRedirection>Disable</PrinterRedirection><MappedFolders><MappedFolder><HostFolder>${escapeXml(snapshotDir)}</HostFolder><SandboxFolder>C:\\qa\\snapshot</SandboxFolder><ReadOnly>true</ReadOnly></MappedFolder><MappedFolder><HostFolder>${escapeXml(resultDir)}</HostFolder><SandboxFolder>C:\\qa\\evidence</SandboxFolder><ReadOnly>false</ReadOnly></MappedFolder></MappedFolders></Configuration>`;
  const tempSuffix = `.tmp-${process.pid}-${crypto.randomBytes(8).toString('hex')}`;
  const tempOutput = outputAbs + tempSuffix;
  const tempWsb = wsbPath + tempSuffix;
  const outputTempFd = fs.openSync(tempOutput, 'wx', 0o600);
  try { fs.writeFileSync(outputTempFd, JSON.stringify(snapshot, null, 2) + '\n', 'utf8'); fs.fsyncSync(outputTempFd); } finally { fs.closeSync(outputTempFd); }
  const wsbTempFd = fs.openSync(tempWsb, 'wx', 0o600);
  try { fs.writeFileSync(wsbTempFd, wsb, 'utf8'); fs.fsyncSync(wsbTempFd); } finally { fs.closeSync(wsbTempFd); }
  fs.linkSync(tempWsb, wsbPath);
  fs.unlinkSync(tempWsb);
  fs.linkSync(tempOutput, outputAbs);
  fs.unlinkSync(tempOutput);
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message || error); process.exitCode = 1; }
}

module.exports = { buildSnapshot, sha256, gitBlobHash, matchesHeadBlob, readHeadTree, relPosix, isWithinRoot, loadApprovals, materializeSnapshot };
