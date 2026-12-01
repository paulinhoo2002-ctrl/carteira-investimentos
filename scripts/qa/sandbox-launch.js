'use strict';
// Lançador do executor isolado (SM189.79A.3 — Supermissão 19).
// Antes de abrir o Sandbox, valida o pin, runtime, snapshot e alvos aprovados.
// Após o guest terminar, o host valida recibo, prova e resultados antes de reportar PASS.
// O pin é somente leitura; a gravação depende de comando separado com confirmação explícita.
//
// Uso:
//   node scripts/qa/sandbox-launch.js --check  <snapshotDir> <runtimeDir> <snapshotJson> <manifest> <evidenceWriteDir> [--pin <arquivo>]
//   node scripts/qa/sandbox-launch.js --launch ...mesmos argumentos...   (gera e abre o WindowsSandbox)

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { computeBinding, verifyPin, readPin, DEFAULT_PIN_PATH, sha256 } = require('./sandbox-pin.js');
const { verifyRuntime } = require('./sandbox-runtime.js');
const { snapshotIntegrity } = require('./snapshot-sanitizer.js');
const { verifyGuestRunEvidence } = require('./verify-execution-receipt.js');
const { PROTECTED_TEST_PATHS } = require('./sandbox-targets.js');
const { readRegularFile: readSecureFile } = require('./secure-file.js');

const ROOT = path.resolve(__dirname, '..', '..');
const { buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, normalizeWindowsPath, canonicalHostPath, hostPathsOverlap, GUEST } = require('./sandbox-launch-core.js');

// Verifica tudo antes de qualquer abertura. Retorna { ok, reasons, binding }.
function preflight({ snapshotDir, runtimeDir, snapshotJson, manifest, evidenceWriteDir, pinPath = DEFAULT_PIN_PATH }) {
  const reasons = [];
  const snap = JSON.parse(fs.readFileSync(snapshotJson, 'utf8'));
  if (snap.integridade !== snapshotIntegrity(snap)) reasons.push('SNAPSHOT_INTEGRITY_INVALID');
  if (snap.executavel !== true) reasons.push('SNAPSHOT_NAO_EXECUTAVEL');
  if (snap.erros && snap.erros.length) reasons.push('SNAPSHOT_COM_ERROS');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const branch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (snap.head !== head) reasons.push('SNAPSHOT_HEAD_DIVERGENTE_DO_HEAD_ATUAL');
  if (snap.branch !== branch) reasons.push('SNAPSHOT_BRANCH_DIVERGENTE');
  const snapshotFiles = new Set(Object.keys(snap.files || {}));
  const snapshotDependencies = new Set(Object.values(snap.dependencies || {}).flatMap(items => Array.isArray(items) ? items.map(item => item?.path) : []));
  for (const testPath of PROTECTED_TEST_PATHS) {
    if (!snapshotFiles.has(testPath) || snap.files[testPath]?.aprovado !== true) reasons.push(`PROTECTED_TEST_NOT_APPROVED_IN_SNAPSHOT:${testPath}`);
  }
  if (!snapshotDependencies.has('scripts/qa/sandbox-targets.js') && !snapshotFiles.has('scripts/qa/sandbox-targets.js')) {
    reasons.push('PROTECTED_TARGET_MANIFEST_MISSING_FROM_SNAPSHOT');
  }
  const runtimeManifest = path.join(runtimeDir, 'runtime-manifest.json');
  reasons.push(...verifyRuntime(runtimeDir).map(r => `RUNTIME:${r}`));
  // Bytes do snapshot materializado batem com o JSON validado.
  for (const [rel, rec] of Object.entries(snap.files || {})) {
    const abs = path.join(snapshotDir, ...rel.split('/'));
    if (!fs.existsSync(abs) || sha256(fs.readFileSync(abs)) !== rec.sha256) reasons.push(`SNAPSHOT_ARQUIVO_DIVERGENTE:${rel}`);
  }
  const copyAbs = path.join(snapshotDir, 'snapshot.json');
  if (!fs.existsSync(copyAbs) || sha256(fs.readFileSync(copyAbs)) !== sha256(fs.readFileSync(snapshotJson))) reasons.push('SNAPSHOT_JSON_NAO_CONFERE_NA_PASTA_MONTADA');
  try {
    assertApprovedEvidenceMount({ root: ROOT, evidenceHost: evidenceWriteDir, snapshotIntegrity: snap.integridade });
  } catch (error) {
    reasons.push(error.message || 'EVIDENCE_DESTINATION_INVALID');
  }
  const current = computeBinding({ root: ROOT, manifestPath: manifest, head, branch, snapshotIntegrity: snap.integridade, runtimeManifestPath: runtimeManifest });
  const pin = readPin(pinPath);
  reasons.push(...verifyPin(pin, current));
  return { ok: reasons.length === 0, reasons, binding: current.binding, head, branch };
}

function main() {
  const [mode, snapshotDir, runtimeDir, snapshotJson, manifest, evidenceWriteDir, ...rest] = process.argv.slice(2);
  if (mode === '--write') throw new Error('MANUAL_WSB_EXECUTION_DISABLED_USE_LAUNCH');
  if (!['--check', '--launch'].includes(mode)) throw new Error('MODO_INVALIDO');
  const pinIndex = rest.indexOf('--pin');
  const pinPath = pinIndex >= 0 ? rest[pinIndex + 1] : DEFAULT_PIN_PATH;
  if (!mode || !snapshotDir || !runtimeDir || !snapshotJson || !manifest || !evidenceWriteDir) {
    throw new Error('USO: --check|--launch <snapshotDir> <runtimeDir> <snapshotJson> <manifest> <evidenceWriteDir>');
  }
  const res = preflight({ snapshotDir, runtimeDir, snapshotJson, manifest, evidenceWriteDir, pinPath });
  if (!res.ok) {
    console.log(JSON.stringify({ ok: false, reasons: res.reasons, binding: res.binding, head: res.head }, null, 1));
    process.exitCode = 1;
    return;
  }
  // Caminhos ABSOLUTOS: a sessão do Windows Sandbox não herda o diretório do worktree.
  const wsbPath = path.resolve(path.dirname(evidenceWriteDir), `executor-${path.basename(snapshotDir)}-${res.binding.slice(0, 12)}.wsb`);
  const resolvedEvidenceHost = path.resolve(evidenceWriteDir);
  const proofHost = path.resolve(path.dirname(resolvedEvidenceHost), path.basename(resolvedEvidenceHost) + '-proof-' + res.binding.slice(0, 12));
  assertDisjointMounts({
    snapshot: path.resolve(snapshotDir), runtime: path.resolve(runtimeDir), evidence: resolvedEvidenceHost, proof: proofHost,
  }, { allowMissing: ['proof'] });
  if (mode !== '--check' && fs.existsSync(proofHost)) throw new Error('PROOF_DIRECTORY_EXISTS_PRESERVED');
  if (mode === '--launch' && fs.readdirSync(resolvedEvidenceHost).length) throw new Error('EVIDENCE_DIRECTORY_NOT_EMPTY_PRESERVED');
  console.log(JSON.stringify({ ok: true, reasons: [], binding: res.binding, head: res.head }, null, 1));
  if (mode === '--check') return;
  if (fs.existsSync(wsbPath)) throw new Error('WSB_EXISTENTE_PRESERVADO');
  const wsbText = buildWsb({ snapshotHost: path.resolve(snapshotDir), runtimeHost: path.resolve(runtimeDir), evidenceHost: resolvedEvidenceHost, proofHost, binding: res.binding });
  fs.mkdirSync(proofHost);
  fs.writeFileSync(wsbPath, wsbText, { flag: 'wx' });
  const runDir = path.resolve(ROOT, '.qa-state', 'sandbox-executor', 'runs', res.binding.slice(0, 12));
  fs.mkdirSync(runDir, { recursive: true });
  const record = {
    head: res.head, branch: res.branch, binding: res.binding, wsbPath, wsbSha256: sha256(Buffer.from(wsbText, 'utf8')),
    snapshotDir: path.resolve(snapshotDir), runtimeDir: path.resolve(runtimeDir), evidenceWriteDir: resolvedEvidenceHost, proofHost,
    launchedAt: new Date().toISOString(), pinPath,
  };
  fs.writeFileSync(path.join(runDir, 'record.json'), JSON.stringify(record, null, 1) + '\n', { flag: 'wx' });
  console.log('wsb:', wsbPath, 'run:', runDir);
  if (mode === '--launch') {
    const child = spawn('WindowsSandbox.exe', [wsbPath], { detached: true, stdio: 'ignore' });
    child.unref();
    console.log('sandbox: abertura solicitada');
    // Aguarda o marcador de boot (heartbeat) com prazo explícito; sem ele, registra diagnóstico do host.
    const timeoutSec = Number((rest[rest.indexOf('--timeout') + 1]) || 180);
    const marker = path.join(evidenceWriteDir, 'boot-marker.txt');
    if (!Number.isInteger(timeoutSec) || timeoutSec < 1 || timeoutSec > 600) throw new Error('BOOT_TIMEOUT_INVALID');
    const bootDeadline = Date.now() + timeoutSec * 1000;
    while (!fs.existsSync(marker) && Date.now() < bootDeadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    const diag = hostDiagnostics();
    const bootMarker = fs.existsSync(marker);
    let completionMarker = false;
    let receiptVerification = { ok: false, reasons: ['BOOT_MARKER_MISSING'], passed: 0 };
    let completionTimeoutSec = Number((rest[rest.indexOf('--completion-timeout') + 1]) || 3900);
    if (!Number.isInteger(completionTimeoutSec) || completionTimeoutSec < 1 || completionTimeoutSec > 3900) throw new Error('COMPLETION_TIMEOUT_INVALID');
    if (bootMarker) {
      console.log('heartbeat: boot-marker presente');
      const completionPath = path.join(resolvedEvidenceHost, 'bootstrap-exit.txt');
      const completionDeadline = Date.now() + completionTimeoutSec * 1000;
      while (!fs.existsSync(completionPath) && Date.now() < completionDeadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
      completionMarker = fs.existsSync(completionPath);
      if (completionMarker) {
        receiptVerification = verifyCompletedRun({
          snapshotDir: path.resolve(snapshotDir),
          runtimeManifestPath: path.join(path.resolve(runtimeDir), 'runtime-manifest.json'),
          snapshotJson: path.resolve(snapshotJson),
          manifestPath: path.resolve(manifest),
          evidenceDir: resolvedEvidenceHost,
          proofDir: proofHost,
          pinPath: path.resolve(pinPath),
        });
        fs.writeFileSync(path.join(runDir, 'receipt-verification.json'), JSON.stringify(receiptVerification, null, 1) + '\n', { flag: 'wx' });
        console.log('host receipt:', JSON.stringify(receiptVerification));
        if (!receiptVerification.ok) process.exitCode = 1;
      } else {
        receiptVerification = { ok: false, reasons: ['GUEST_COMPLETION_MARKER_MISSING'], passed: 0 };
        console.error('host receipt: NOT VERIFIED; guest did not finish before timeout');
        process.exitCode = 2;
      }
    } else {
      console.error('heartbeat: AUSENTE apos', timeoutSec, 's', JSON.stringify(diag));
      process.exitCode = 2;
    }
    fs.writeFileSync(path.join(runDir, 'heartbeat.json'), JSON.stringify({ bootMarker, timeoutSec, completionMarker, completionTimeoutSec, receiptVerification, diag, checkedAt: new Date().toISOString() }, null, 1) + '\n', { flag: 'wx' });
  }
}

function readEvidenceMarker(directory, name) {
  return readSecureFile(path.resolve(directory), name).toString('utf8').trim();
}

function verifyCompletedRun(options) {
  try {
    const bootstrapExit = readEvidenceMarker(options.evidenceDir, 'bootstrap-exit.txt');
    return verifyGuestRunEvidence({ ...options, bootstrapExit });
  } catch (error) {
    return { ok: false, reasons: [String(error.message || error)], passed: 0 };
  }
}

// Diagnóstico somente leitura do host: processos do Sandbox presentes e pastas de evidência.
function hostDiagnostics() {
  try {
    const out = execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process | Where-Object { $_.ProcessName -match 'WindowsSandbox|vmmemWindowsSandbox' } | ForEach-Object { $_.ProcessName + ':' + $_.Id }"], { encoding: 'utf8' });
    return { sandboxProcesses: out.trim().split(/\r?\n/).filter(Boolean) };
  } catch (error) { return { error: String(error.message).slice(0, 200) }; }
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message || error); process.exitCode = 2; }
}

module.exports = { preflight, buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, normalizeWindowsPath, canonicalHostPath, hostPathsOverlap, readEvidenceMarker, verifyCompletedRun, PROTECTED_TEST_PATHS, GUEST };
