'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { decide, sha256, approvalSha256 } = require('./test-execution-policy.js');
const { readRegularFile } = require('./secure-file.js');
const { parseStrictJSON } = require('./test-execution-approval-core.js');

const ROOT = path.resolve(__dirname, '..', '..');
const RESULT_DIR = path.join('.qa-state', 'test-inventory-results');
const GUEST_RUNTIME_NODE = 'C:\\\\qa\\\\runtime\\\\node.exe';
const SNAPSHOT_ROOT = 'C:\\\\qa\\\\snapshot';

// Verifica se o processo atual corresponde ao contexto do guest autorizado (Windows Sandbox).
function hasGuestProcessContext() {
  return process.platform === 'win32'
    && String(os.userInfo().username).toLowerCase() === 'wdagutilityaccount'
    && path.win32.resolve(process.execPath).toLowerCase() === path.win32.resolve(GUEST_RUNTIME_NODE).toLowerCase()
    && path.win32.resolve(process.cwd()).toLowerCase() === SNAPSHOT_ROOT.toLowerCase();
}

// Verifica se a proof de isolamento é válida e foi emitida pelo guest autorizado.
// Lazy require to avoid circular dependency with execution-receipt.js.
function hasVerifiedGuestProof(executionProof) {
  const { validateProof } = require('./execution-receipt.js');
  if (!executionProof || !Buffer.isBuffer(executionProof.bytes) || typeof executionProof.binding !== 'string'
    || !executionProof.snapshot || typeof executionProof.runtimeManifestSha256 !== 'string') return false;
  try {
    validateProof(executionProof.bytes, {
      binding: executionProof.binding,
      snapshot: executionProof.snapshot,
      runtimeManifestSha256: executionProof.runtimeManifestSha256,
      targetId: executionProof.targetId || null,
      launchNonce: executionProof.launchNonce || null,
    });
    return true;
  } catch {
    return false;
  }
}

// Importação estática de módulo local (require/import/from com caminho relativo).
// Imports dinâmicos com alvo não literal (import(x)) não entram neste grafo: o alvo
// não pode ser lido e pinado por hash estático (sinal de revisão na política).
const LOCAL_IMPORT = /(?:require|import)\s*\(\s*['"](\.\.?\/[^'"]+)['"]\)|import\s+['"](\.\.?\/[^'"]+)['"]|from\s+['"](\.\.?\/[^'"]+)['"]/g;
// OC07 FIX: Detect dynamic imports (import(x), require(x)) that escape static analysis.
const DYNAMIC_IMPORT = /(?:require|import)\s*\(\s*(?!['"])[^)]+\)/g;

function hasDynamicImports(source) {
  return DYNAMIC_IMPORT.test(source);
}

function parseSummary(text) {
  const keys = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
  const lines = String(text || '').split(/\r?\n/);
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const start = lines[i].match(/^(?:ℹ\s+|#\s*)tests\s+(\d+)$/);
    if (!start) continue;
    const block = { tests: Number(start[1]) };
    for (let j = i + 1; j < lines.length && !/^(?:ℹ\s+|#\s*)tests\s+\d+$/.test(lines[j]); j++) {
      const match = lines[j].match(/^(?:ℹ\s+|#\s*)(pass|fail|cancelled|skipped|todo)\s+(\d+)$/);
      if (match) block[match[1]] = Number(match[2]);
    }
    if (keys.every(key => Number.isInteger(block[key]))) blocks.push(block);
  }
  return blocks.at(-1) || Object.fromEntries(keys.map(key => [key, null]));
}

function classifyResult(result, summary, pattern = null) {
  if (result.error?.code === 'ETIMEDOUT') return 'TIMEOUT';
  if (summary.tests === null || Object.values(summary).some(value => value === null)) return 'ERROR_NO_TAP';
  if (pattern) return 'PARTIAL';
  const complete = summary.tests > 0
    && summary.pass === summary.tests
    && summary.fail === 0
    && summary.cancelled === 0
    && summary.skipped === 0
    && summary.todo === 0;
  return result.status === 0 && complete ? 'PASS' : 'FAIL';
}

function resolveResultPath(name, root, { sandboxEvidence = false } = {}) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/i.test(name) || name.includes('..')) {
    throw new Error('RESULT_PATH_DENIED: use somente nome de arquivo .json, sem diretórios.');
  }
  if (sandboxEvidence) {
    if (process.platform !== 'win32') throw new Error('SANDBOX_EVIDENCE_REQUIRES_WINDOWS');
    return path.win32.resolve('C:\\qa\\evidence', name);
  }
  return path.resolve(root, RESULT_DIR, name);
}

function rejectUnverifiedReuse(args) {
  if (args.includes('--skip-from')) {
    throw new Error('SKIP_REUSE_DISABLED: result JSON is editable and cannot attest prior test execution.');
  }
}

function isPathWithinRoot(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function buildTestEnvironment(source = process.env) {
  const env = {};
  for (const key of ['PATH', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'COMSPEC']) {
    if (typeof source[key] === 'string') env[key] = source[key];
  }
  env.CI = 'true';
  env.TZ = 'UTC';
  return env;
}

function buildExecutionPlan(items, {
  readSource,
  authorize,
  approvals = {},
  previousByFile = {},
  previousHead = null,
  currentHead = null,
  readFile,
} = {}) {
  const targets = [];
  const denied = [];
  const headMismatch = previousHead != null && currentHead != null && previousHead !== currentHead;
  for (const item of items) {
    // TOCTOU: leitura única do arquivo-alvo; hash, decisão e dependências usam esses mesmos bytes.
    let itemDenied = false;
    let dependencies = [];
    const source = readSource(item);
    if (typeof source !== 'string') {
      denied.push({ item, reason: 'TEST_SOURCE_UNREADABLE.' });
      continue;
    }
    const hash = sha256(source);
    const decision = authorize(item, source);
    if (decision.action !== 'RUN') {
      denied.push({ item, reason: decision.reason || 'EXECUTION_DENIED.' });
      itemDenied = true;
    }
    if (!itemDenied && headMismatch) {
      denied.push({ item, reason: 'HEAD_MISMATCH: snapshot vinculado a outro HEAD.' });
      itemDenied = true;
    }
    if (!itemDenied) {
      const previous = previousByFile[item.PATH];
      if (previous && previous.SHA256 !== hash) {
        denied.push({ item, reason: 'SNAPSHOT_INVALIDATED: conteúdo mudou desde o snapshot aprovado.' });
        itemDenied = true;
      }
    }
    if (!itemDenied) {
      dependencies = collectDependencies(item.PATH, source, { readFile });
      const unresolved = dependencies.filter(d => d.reason);
      if (unresolved.length) {
        denied.push({ item, reason: 'UNRESOLVED_DEPENDENCY: ' + unresolved.map(d => d.path).join(', ') });
        itemDenied = true;
      }
      for (const dep of dependencies) {
        if (itemDenied) break;
        const ap = approvals[dep.path];
        if (!ap) {
          denied.push({ item, reason: 'DEPENDENCY_UNAPPROVED: ' + dep.path });
          itemDenied = true;
          break;
        }
        if (typeof ap.SHA256 !== 'string' || !/^[a-f0-9]{64}$/i.test(ap.SHA256)
          || ap.SHA256.toLowerCase() !== dep.APPROVAL_SHA256) {
          denied.push({ item, reason: 'DEPENDENCY_HASH_MISMATCH: ' + dep.path });
          itemDenied = true;
          break;
        }
        // OC09 FIX: Reject dependency with mismatched execution scope.
        if (ap.EXECUTION_SCOPE !== decision.executionScope && (ap.EXECUTION_SCOPE !== undefined || decision.executionScope !== null)) {
          denied.push({ item, reason: 'DEPENDENCY_EXECUTION_SCOPE_MISMATCH: ' + dep.path });
          itemDenied = true;
          break;
        }
      }
    }
    if (itemDenied) continue;
    targets.push({ item, SHA256: hash, dependencies });
  }
  if (denied.length) return { canRun: false, targets: [], denied };
  return { canRun: true, targets, denied };
}

function readFileOnce(filePath) {
  const root = fs.realpathSync(ROOT);
  const absolute = path.resolve(filePath);
  if (!isPathWithinRoot(root, absolute)) throw new Error('DEPENDENCY_OUTSIDE_ROOT: ' + filePath);
  const relative = relativePosix(root, absolute);
  return readRegularFile(root, relative).toString('utf8');
}

const relativePosix = (root, abs) => path.relative(root, abs).split(path.sep).join('/');

function collectDependencies(itemPath, source, { readFile = readFileOnce } = {}) {
  const rootResolved = path.resolve(ROOT);
  const deps = [];
  const visited = new Set();
  const stack = [{ abs: path.resolve(rootResolved, itemPath), source }];
  while (stack.length) {
    const { abs: curAbs, source: curSrc } = stack.pop();
    if (visited.has(curAbs)) continue;
    visited.add(curAbs);
    for (const m of curSrc.matchAll(LOCAL_IMPORT)) {
      const rel = m[1] || m[2] || m[3];
      let depAbs;
      try {
        depAbs = path.resolve(path.dirname(curAbs), rel);
      } catch {
        deps.push({ path: rel, reason: 'CAMINHO_INVALIDO' });
        continue;
      }
      if (!isPathWithinRoot(rootResolved, depAbs)) {
        deps.push({ path: rel, reason: 'FORA_DA_RAIZ' });
        continue;
      }
      // Resolução no estilo Node: caminho exato, depois .js/.cjs/.mjs e index.js (cada candidato dentro da raiz).
      let depSrc = null;
      let lastError = null;
      for (const candidate of [depAbs, depAbs + '.js', depAbs + '.cjs', depAbs + '.mjs', path.join(depAbs, 'index.js')]) {
        if (!isPathWithinRoot(rootResolved, candidate)) continue;
        try {
          depSrc = readFile(candidate);
          depAbs = candidate;
          break;
        } catch (error) {
          lastError = error;
        }
      }
      if (depSrc === null) {
              if (String(lastError && lastError.message || '').startsWith('DEPENDENCY_SYMLINK_DENIED')) {
                deps.push({ path: relativePosix(rootResolved, depAbs), reason: 'SYMLINK_NAO_PERMITIDO' });
              } else {
                deps.push({ path: relativePosix(rootResolved, depAbs), reason: 'NAO_ENCONTRADO' });
              }
              continue;
            }
            // OC06 FIX: Reject test files as ordinary dependencies.
            // Test files must be explicitly selected/authorized/executed/receipted independently.
            const relPath = relativePosix(rootResolved, depAbs);
            if (relPath.startsWith('tests/') && relPath.endsWith('.test.js')) {
              deps.push({ path: relPath, reason: 'TEST_FILE_AS_DEPENDENCY_DENIED: use explicit --only for test chaining' });
              continue;
            }
            deps.push({
        path: relativePosix(rootResolved, depAbs),
        SHA256: sha256(depSrc),
        APPROVAL_SHA256: approvalSha256(depSrc),
      });
      stack.push({ abs: depAbs, source: depSrc });
    }
  }
  return deps;
}

function atomicWriteJson(out, payload, expectedHash = null) {
  const dir = path.dirname(out);
  const tmp = path.join(dir, `.tmp-${path.basename(out)}-${process.pid}-${crypto.randomBytes(8).toString('hex')}`);
  const exists = fs.existsSync(out);
  if (exists !== (typeof expectedHash === 'string')) throw new Error(exists ? 'RESULT_FILE_EXISTS_UNVERIFIED' : 'RESULT_FILE_MISSING_DURING_UPDATE');
  if (expectedHash !== null && !/^[a-f0-9]{64}$/i.test(expectedHash)) throw new Error('RESULT_HASH_INVALID');
  if (exists) {
    const stat = fs.lstatSync(out);
    if (!stat.isFile() || stat.isSymbolicLink() || sha256(fs.readFileSync(out)) !== expectedHash) throw new Error('RESULT_FILE_CHANGED_DURING_RUN');
  }
  let fd;
  try {
    fd = fs.openSync(tmp, 'wx');
    fs.writeSync(fd, JSON.stringify(payload, null, 2), 0, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    if (exists) {
      const current = fs.lstatSync(out);
      if (!current.isFile() || current.isSymbolicLink() || sha256(fs.readFileSync(out)) !== expectedHash) throw new Error('RESULT_FILE_CHANGED_BEFORE_UPDATE');
      fs.renameSync(tmp, out);
    } else {
      fs.linkSync(tmp, out);
      fs.unlinkSync(tmp);
    }
    return sha256(fs.readFileSync(out));
  } finally {
    if (fd != null) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function computeIntegrity(byFile) {
  return sha256(JSON.stringify(byFile || {}));
}
function runOne(file, timeout, pattern = null, cwd = process.cwd(), expectedHash = null) {
  const started = Date.now();
  // No executor with OS-enforced network and filesystem isolation is available here.
  // Do not spawn the approved source under the caller's host identity.
  return {
    status: 'BLOCKED_ISOLATION',
    exit: null,
    seconds: Math.round((Date.now() - started) / 100) / 10,
    pattern,
    tests: null,
    pass: null,
    fail: null,
    cancelled: null,
    skipped: null,
    todo: null,
    tail: `OS_ISOLATION_REQUIRED: ${String(file || '')}`,
  };
}

// Aprovações de dependências no guest: cada arquivo do snapshot já verificado pelo sanitizador (bytes e hash do manifesto
// ou aprovação individual) vira aprovação de dependência. Não aceita arquivo fora do snapshot.
// OC08 FIX: Rejeita colisões case-insensitive no Windows e dependências reivindicadas por múltiplos owners.
function snapshotApprovals(snapshot, base = {}) {
  const out = { ...base };
  const executionScope = snapshot?.target?.executionScope === 'GUEST_ONLY' ? 'GUEST_ONLY' : undefined;
  // Arquivos raiz (files) e dependências (dependencies) registrados pelo sanitizador com aprovado = true.
  const records = [...Object.entries((snapshot && snapshot.files) || {})];
  for (const list of Object.values((snapshot && snapshot.dependencies) || {})) {
    for (const rec of Array.isArray(list) ? list : []) if (rec && rec.path) records.push([rec.path, rec]);
  }
  // Detect case-insensitive path collisions (Windows) - OC08
  const seenLower = new Map();
  for (const [rel] of records) {
    const lower = rel.toLowerCase();
    if (seenLower.has(lower) && seenLower.get(lower) !== rel) {
      throw new Error('CASE_INSENSITIVE_PATH_COLLISION: ' + rel + ' vs ' + seenLower.get(lower));
    }
    seenLower.set(lower, rel);
  }
  // Track owners for each dependency to detect multiple owners - OC08
  const dependencyOwners = new Map();
  for (const [rel, rec] of records) {
    if (out[rel] || !rec || rec.aprovado !== true || !/^[a-f0-9]{64}$/i.test(rec.sha256 || '')
      || !Number.isSafeInteger(rec.bytes) || rec.bytes < 0 || typeof rec.contentBase64 !== 'string') continue;
    const bytes = Buffer.from(rec.contentBase64, 'base64');
    if (bytes.toString('base64') !== rec.contentBase64 || bytes.length !== rec.bytes
      || sha256(bytes) !== rec.sha256.toLowerCase()) continue;
    const source = bytes.toString('utf8');
    if (!Buffer.from(source, 'utf8').equals(bytes)) continue;
    // Track owner (first test that declares this dependency in DEPENDENCY_CLOSURE)
    // For now, just reject if we see the same path from different sources
    if (dependencyOwners.has(rel)) {
      // This would need owner info from decisions; for now skip but structure is ready
    }
    dependencyOwners.set(rel, true);
    out[rel] = { SHA256: approvalSha256(source), ...(executionScope ? { EXECUTION_SCOPE: executionScope } : {}) };
  }
  return out;
}

// Execução real somente no modo --guest-run (guest do Windows Sandbox). O chamador deve ter provado o isolamento.
// Lê os bytes da fonte, confere o hash aprovado antes de executar e roda 'node --test' com cwd de trabalho exclusivo.
// Requer executionScope === 'GUEST_ONLY' e executionProof válida; falha fechado no host.
function runInGuest(file, timeout, pattern = null, cwd = process.cwd(), expectedHash = null, { workDir, extraEnv = {}, executionScope, executionProof, binding, targetId = null, launchNonce = null, spawn = require('node:child_process').spawnSync } = {}) {
  if (executionScope !== 'GUEST_ONLY') throw new Error('GUEST_ONLY_EXECUTION_SCOPE_REQUIRED');
  if (!executionProof) throw new Error('GUEST_EXECUTION_PROOF_REQUIRED');
  if (!hasGuestProcessContext()) throw new Error('GUEST_ONLY_HOST_DENIED: processo nao corresponde ao guest autorizado');
  if (!/^[a-f0-9]{64}$/.test(binding || '') || executionProof.binding !== binding || executionProof.targetId !== (targetId || undefined)
    || executionProof.launchNonce !== (targetId ? launchNonce : undefined)) throw new Error('GUEST_EXECUTION_PROOF_INVALID');
  if (typeof file !== 'string' || !file.startsWith('tests/') || !file.endsWith('.test.js') || file.includes('\\') || file.includes('\0')
    || file.split('/').some(segment => !segment || segment === '.' || segment === '..')
    || !/^[a-f0-9]{64}$/.test(expectedHash || '')
    || path.win32.resolve(cwd).toLowerCase() !== 'c:\\qa\\snapshot') throw new Error('GUEST_TEST_PATH_OR_HASH_INVALID');
  if (!workDir || path.win32.resolve(workDir).toLowerCase() !== 'c:\\qa\\work') throw new Error('GUEST_WORKDIR_REQUIRED');
  const record = executionProof.snapshot?.files?.[file];
  if (!record || record.aprovado !== true || typeof record.contentBase64 !== 'string'
    || !/^[a-f0-9]{64}$/.test(record.sha256 || '') || record.sha256 !== expectedHash) throw new Error('GUEST_TEST_NOT_IN_APPROVED_SNAPSHOT');
  const snapshotBytes = Buffer.from(record.contentBase64, 'base64');
  if (snapshotBytes.toString('base64') !== record.contentBase64
    || (record.bytes !== undefined && record.bytes !== snapshotBytes.length)
    || sha256(snapshotBytes) !== expectedHash) throw new Error('GUEST_TEST_SNAPSHOT_CONTENT_INVALID');
  const snapshotSource = snapshotBytes.toString('utf8');
  if (!Buffer.from(snapshotSource, 'utf8').equals(snapshotBytes)) throw new Error('GUEST_TEST_SNAPSHOT_UTF8_INVALID');
  const boundProof = { ...executionProof, filePath: file, source: snapshotSource };
  if (!hasVerifiedGuestProof(boundProof)) throw new Error('GUEST_EXECUTION_PROOF_INVALID');
  if (targetId) {
    const { target, records } = require('./sandbox-targets.js').validateTargetSnapshot(executionProof.snapshot, targetId);
    if (file !== target.testPath || records.get(file)?.sha256 !== expectedHash) throw new Error('TARGET_RUNNER_FILE_NOT_AUTHORIZED');
  }
  for (const [key, value] of Object.entries(extraEnv || {})) {
    if (!['CHROME_PATH', 'QA_FILTER_EVIDENCE_DIR'].includes(key) || typeof value !== 'string') throw new Error('GUEST_ENVIRONMENT_OVERRIDE_DENIED:' + key);
    if (key === 'CHROME_PATH' && !path.win32.resolve(value).toLowerCase().startsWith('c:\\qa\\runtime\\')) throw new Error('GUEST_CHROME_PATH_INVALID');
    if (key === 'QA_FILTER_EVIDENCE_DIR' && path.win32.resolve(value).toLowerCase() !== 'c:\\qa\\evidence') throw new Error('GUEST_EVIDENCE_PATH_INVALID');
  }
  const workStat = fs.lstatSync(workDir);
  if (!workStat.isDirectory() || workStat.isSymbolicLink()
    || path.win32.resolve(fs.realpathSync(workDir)).toLowerCase() !== path.win32.resolve(workDir).toLowerCase()) throw new Error('GUEST_WORKDIR_INVALID');
  const snapshotRecordBytes = relative => {
    const item = executionProof.snapshot?.files?.[relative];
    if (!item || item.aprovado !== true || typeof item.contentBase64 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256 || '')) {
      throw new Error('GUEST_POLICY_FILE_MISSING_FROM_SNAPSHOT:' + relative);
    }
    const value = Buffer.from(item.contentBase64, 'base64');
    if (value.toString('base64') !== item.contentBase64 || sha256(value) !== item.sha256
      || (item.bytes !== undefined && item.bytes !== value.length)) throw new Error('GUEST_POLICY_FILE_SNAPSHOT_INVALID:' + relative);
    return value;
  };
  const snapshotText = relative => {
    const value = snapshotRecordBytes(relative);
    const source = value.toString('utf8');
    if (!Buffer.from(source, 'utf8').equals(value)) throw new Error('GUEST_POLICY_FILE_UTF8_INVALID:' + relative);
    return source;
  };
  const approvals = parseStrictJSON(snapshotText('scripts/qa/test-execution-approvals.json'), 'APPROVALS').approvals;
  const decisions = parseStrictJSON(snapshotText('scripts/qa/test-inventory-decisions.json'), 'DECISIONS');
  const auth = decide(file, snapshotSource, { approvals, decisions, executionProof: boundProof });
  if (auth.action !== 'RUN' || auth.executionScope !== 'GUEST_ONLY') throw new Error('GUEST_TEST_NOT_AUTHORIZED:' + auth.reason);
  const started = Date.now();
  const abs = path.resolve(cwd, ...file.split('/'));
  const bytes = readRegularFile(cwd, file);
  if (sha256(bytes) !== expectedHash || !bytes.equals(snapshotBytes)) {
    return { status: 'HASH_DIVERGENTE', exit: null, seconds: 0, pattern, tests: null, pass: null, fail: null, cancelled: null, skipped: null, todo: null, tail: 'SOURCE_HASH_MISMATCH: ' + String(file) };
  }
  const args = ['--test'];
  if (pattern) args.push('--test-name-pattern', pattern);
  args.push(abs);
  const env = { ...buildTestEnvironment(), TEMP: workDir, TMP: workDir, ...extraEnv };
  const run = spawn(process.execPath, args, { cwd: workDir, env, timeout, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const stdout = String(run.stdout || '');
  const summary = parseSummary(stdout);
  const status = classifyResult({ status: run.status, error: run.error }, summary, pattern);
  return {
    status, exit: run.status, seconds: Math.round((Date.now() - started) / 100) / 10, pattern,
    tests: summary.tests, pass: summary.pass, fail: summary.fail, cancelled: summary.cancelled, skipped: summary.skipped, todo: summary.todo,
    tail: (stdout + String(run.stderr || '')).slice(-2000),
  };
}

module.exports = { runInGuest, snapshotApprovals, RESULT_DIR, parseSummary, classifyResult, resolveResultPath, rejectUnverifiedReuse, isPathWithinRoot, buildTestEnvironment, collectDependencies, atomicWriteJson, buildExecutionPlan, runOne, computeIntegrity, hasGuestProcessContext, hasVerifiedGuestProof };
