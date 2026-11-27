'use strict';
// Lançador do executor isolado (SM189.79A.3 — Supermissão 19).
// Antes de gerar o .wsb ou abrir o Sandbox, verifica: pin externo (bytes do manifesto, HEAD, política, bootstrap,
// runtime, snapshot), runtime dedicado íntegro e snapshot materializado. Qualquer divergência interrompe o lançamento.
// Não executa suítes de teste. Não altera o pin (somente leitura).
//
// Uso:
//   node scripts/qa/sandbox-launch.js --check  <snapshotDir> <runtimeDir> <snapshotJson> <manifest> <evidenceWriteDir> [--pin <arquivo>]
//   node scripts/qa/sandbox-launch.js --write  ...mesmos argumentos...   (gera o .wsb e informa o caminho)
//   node scripts/qa/sandbox-launch.js --launch ...mesmos argumentos...   (gera e abre o WindowsSandbox)

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { computeBinding, verifyPin, readPin, DEFAULT_PIN_PATH, sha256 } = require('./sandbox-pin.js');
const { verifyRuntime } = require('./sandbox-runtime.js');

const ROOT = path.resolve(__dirname, '..', '..');
const { buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, normalizeWindowsPath, canonicalHostPath, hostPathsOverlap, GUEST } = require('./sandbox-launch-core.js');

// Verifica tudo antes de qualquer abertura. Retorna { ok, reasons, binding }.
function preflight({ snapshotDir, runtimeDir, snapshotJson, manifest, evidenceWriteDir, pinPath = DEFAULT_PIN_PATH }) {
  const reasons = [];
  const snap = JSON.parse(fs.readFileSync(snapshotJson, 'utf8'));
  if (snap.executavel !== true) reasons.push('SNAPSHOT_NAO_EXECUTAVEL');
  if (snap.erros && snap.erros.length) reasons.push('SNAPSHOT_COM_ERROS');
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const branch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (snap.head !== head) reasons.push('SNAPSHOT_HEAD_DIVERGENTE_DO_HEAD_ATUAL');
  if (snap.branch !== branch) reasons.push('SNAPSHOT_BRANCH_DIVERGENTE');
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
  const pinIndex = rest.indexOf('--pin');
  const pinPath = pinIndex >= 0 ? rest[pinIndex + 1] : DEFAULT_PIN_PATH;
  if (!mode || !snapshotDir || !runtimeDir || !snapshotJson || !manifest || !evidenceWriteDir) {
    throw new Error('USO: --check|--write|--launch <snapshotDir> <runtimeDir> <snapshotJson> <manifest> <evidenceWriteDir>');
  }
  const res = preflight({ snapshotDir, runtimeDir, snapshotJson, manifest, evidenceWriteDir, pinPath });
  if (!res.ok) {
    console.log(JSON.stringify({ ok: false, reasons: res.reasons, binding: res.binding, head: res.head }, null, 1));
    process.exitCode = 1;
    return;
  }
  // Caminhos ABSOLUTOS: a sessão do Windows Sandbox não herda o diretório do worktree.
  if (!['--check', '--write', '--launch'].includes(mode)) throw new Error('MODO_INVALIDO');
  const wsbPath = path.resolve(path.dirname(evidenceWriteDir), `executor-${path.basename(snapshotDir)}-${res.binding.slice(0, 12)}.wsb`);
  const resolvedEvidenceHost = path.resolve(evidenceWriteDir);
  const proofHost = path.resolve(path.dirname(resolvedEvidenceHost), path.basename(resolvedEvidenceHost) + '-proof-' + res.binding.slice(0, 12));
  assertDisjointMounts({
    snapshot: path.resolve(snapshotDir), runtime: path.resolve(runtimeDir), evidence: resolvedEvidenceHost, proof: proofHost,
  }, { allowMissing: ['proof'] });
  console.log(JSON.stringify({ ok: true, reasons: [], binding: res.binding, head: res.head }, null, 1));
  if (mode === '--check') return;
  if (fs.existsSync(wsbPath)) throw new Error('WSB_EXISTENTE_PRESERVADO');
  const wsbText = buildWsb({ snapshotHost: path.resolve(snapshotDir), runtimeHost: path.resolve(runtimeDir), evidenceHost: resolvedEvidenceHost, proofHost, binding: res.binding });
  if (!fs.existsSync(proofHost)) fs.mkdirSync(proofHost);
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
    const deadline = Date.now() + timeoutSec * 1000;
    while (!fs.existsSync(marker) && Date.now() < deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
    const diag = hostDiagnostics();
    if (fs.existsSync(marker)) console.log('heartbeat: boot-marker presente');
    else console.log('heartbeat: AUSENTE apos', timeoutSec, 's', JSON.stringify(diag));
    fs.writeFileSync(path.join(runDir, 'heartbeat.json'), JSON.stringify({ bootMarker: fs.existsSync(marker), timeoutSec, diag, checkedAt: new Date().toISOString() }, null, 1) + '\n');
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

module.exports = { preflight, buildWsb, assertDisjointMounts, assertApprovedEvidenceMount, normalizeWindowsPath, canonicalHostPath, hostPathsOverlap, GUEST };
