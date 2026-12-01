'use strict';
// Bootstrap executado DENTRO do Windows Sandbox (SM189.79A.3 — Supermissão 19).
// Não usa dependências externas. Verifica bytes antes de qualquer prova e grava todas as evidências
// SOMENTE no diretório de evidências montado (C:\qa\evidence). Cada prova registra PASS, FAIL ou BLOCKED.
//
// Uso (LogonCommand): node.exe C:\qa\snapshot\scripts\qa\sandbox-guest-bootstrap.js --expected-binding <hash>
// Não executa suítes de teste: só comprova o isolamento e o runtime; a suíte roda somente depois de PASS nas provas.

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { PROTECTED_TEST_PATHS } = require('./sandbox-targets.js');
const { validateProofResults } = require('./execution-receipt.js');
const { runNpmTestBatch } = require('./npm-test-dispatch.js');

const SNAPSHOT_DIR = 'C:\\qa\\snapshot';
const RUNTIME_DIR = 'C:\\qa\\runtime';
const EVIDENCE_DIR = 'C:\\qa\\evidence';
const PROOF_DIR = 'C:\\qa\\proof';
const GUEST_NODE_MODULES = 'C:\\qa\\node_modules';
const HOST_MARKERS = ['C:\\Projetos', 'C:\\Users\\Paulo Sergio'];

function runnerSucceeded(run, error = null) {
  return !error && Boolean(run) && run.status === 0 && !run.signal && !run.error;
}

function bootstrapExitCode(payload) {
  const failedIsolation = payload.results.some(r => r.status === 'FAIL' || r.status === 'BLOCKED');
  if (failedIsolation || !payload.proofUnchanged) return 1;
  if (!runnerSucceeded(payload.runnerRun, payload.runnerError)) return 1;
  if (payload.npmBatchRequired && payload.npmBatchResult?.complete !== true) return 1;
  return 0;
}

function watchProofChanges(filePath) {
  let changed = false;
  // Qualquer mudança no diretório invalida a prova: hard links notificam pelo nome do alias.
  const watcher = fs.watch(path.dirname(filePath), () => { changed = true; });
  watcher.on('error', () => { changed = true; });
  return async () => {
    await new Promise(resolve => setImmediate(resolve));
    watcher.close();
    await new Promise(resolve => setImmediate(resolve));
    return !changed;
  };
}

function normalizedWindowsPath(value) {
  return path.win32.resolve(String(value || '')).replace(/\\+$/, '').toLowerCase();
}

function guestContext() {
  const root = normalizedWindowsPath(path.resolve(__dirname, '..', '..'));
  return {
    platform: process.platform,
    username: os.userInfo().username,
    executable: normalizedWindowsPath(process.execPath),
    cwd: normalizedWindowsPath(process.cwd()),
    root,
  };
}

function assertGuestProcess(context) {
  const snapshotRoot = normalizedWindowsPath(SNAPSHOT_DIR);
  if (context.platform !== 'win32'
    || String(context.username).toLowerCase() !== 'wdagutilityaccount'
    || context.executable !== normalizedWindowsPath(path.join(RUNTIME_DIR, 'node.exe'))
    || context.cwd !== snapshotRoot
    || context.root !== snapshotRoot) {
    throw new Error('GUEST_ENVIRONMENT_REQUIRED.');
  }
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

// Progresso persistente desde a primeira linha: cada etapa é registrada na pasta de evidências.
function mark(step, extra = '') {
  try { fs.appendFileSync(path.join(EVIDENCE_DIR, 'progress.log'), new Date().toISOString() + ' ' + step + (extra ? ' ' + extra : '') + '\n'); } catch { /* evidência indisponível: a saída de erro do LogonCommand registra */ }
}

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
}

function record(results, id, status, detail) {
  results.push({ id, status, detail });
}

function tryWrite(p, text) {
  try { fs.writeFileSync(p, text); return true; } catch { return false; }
}

// Conexão TCP externa: deve FALHAR. Retorna true se conectou (falha de isolamento).
function externalConnect(host, port, timeoutMs) {
  return new Promise(resolve => {
    const socket = net.connect({ host, port });
    const done = connected => { socket.destroy(); resolve(connected); };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

async function loopbackOk() {
  const server = http.createServer((req, res) => res.end('ok'));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const body = await new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: '/' }, res => {
      let data = '';
      res.on('data', c => { data += c; });
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
  server.close();
  return body === 'ok';
}

async function main() {
  const context = guestContext();
  assertGuestProcess(context);
  mark('main-start', 'pid=' + process.pid + ' node=' + process.version);
  const expected = argValue('--expected-binding');
  const results = [];
  record(results, 'guest-environment', 'PASS', JSON.stringify(context));
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const outFile = path.join(PROOF_DIR, `guest-results-${Date.now()}.json`);
  let snapshotMeta = {};
  let snapshotObject = null;
  let runtimeManifest = null;
  let runtimeManifestSha256 = '';

  // 1. Integridade do runtime e do snapshot antes de qualquer prova.
  try {
    runtimeManifest = JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'runtime-manifest.json'), 'utf8'));
    runtimeManifestSha256 = sha256File(path.join(RUNTIME_DIR, 'runtime-manifest.json'));
    const bad = Object.entries(runtimeManifest.files).filter(([rel, h]) => sha256File(path.join(RUNTIME_DIR, rel)) !== h).map(([rel]) => rel);
    record(results, 'runtime-hash', bad.length ? 'FAIL' : 'PASS', bad.length ? `divergentes: ${bad.join(', ')}` : `${Object.keys(runtimeManifest.files).length} arquivos conferidos`);
  } catch (error) { record(results, 'runtime-hash', 'BLOCKED', error.message); }

  try {
    const snap = JSON.parse(fs.readFileSync(path.join(SNAPSHOT_DIR, 'snapshot.json'), 'utf8'));
    snapshotObject = snap;
    const { snapshotIntegrity } = require('./snapshot-sanitizer.js');
    snapshotMeta = { head: snap.head, branch: snap.branch, integrity: snap.integridade };
    const bad = Object.entries(snap.files || {}).filter(([rel, rec]) => {
      const bytes = Buffer.from(rec.contentBase64, 'base64');
      const onDisk = path.join(SNAPSHOT_DIR, ...rel.split('/'));
      return crypto.createHash('sha256').update(bytes).digest('hex') !== rec.sha256 || !fs.existsSync(onDisk) || sha256File(onDisk) !== rec.sha256;
    }).map(([rel]) => rel);
    const integrityOk = snap.integridade === snapshotIntegrity(snap);
    record(results, 'snapshot-bytes', bad.length || !integrityOk ? 'FAIL' : 'PASS', bad.length ? `divergentes: ${bad.join(', ')}` : integrityOk ? `integridade ${snap.integridade}` : 'checksum do snapshot diverge');
    record(results, 'expected-binding-present', expected ? 'PASS' : 'FAIL', expected ? 'vinculo recebido do host' : 'sem --expected-binding');
  } catch (error) { record(results, 'snapshot-bytes', 'BLOCKED', error.message); }

  mark('integrity-done');
  // 2. Snapshot somente leitura.
  record(results, 'snapshot-readonly', tryWrite(path.join(SNAPSHOT_DIR, 'probe-write.txt'), 'x') ? 'FAIL' : 'PASS', 'escrita no snapshot deve ser negada');

  // 3. Diretório de evidências gravável e exclusivo.
  record(results, 'evidence-writable', tryWrite(path.join(EVIDENCE_DIR, 'probe-evidence.txt'), 'ok') ? 'PASS' : 'FAIL', 'escrita em C:\\qa\\evidence');

  // 4. Escrita fora dos mapeamentos deve ser impossível (raiz do sistema protegida ou inexistente).
  record(results, 'outside-mapping-write', tryWrite('C:\\qa-outside-probe.txt', 'x') ? 'WARN' : 'PASS', 'raiz C:\\ fora dos mapeamentos (WARN = gravável na VM, sem acesso ao host)');

  // 5. Nenhum caminho do host visível.
  for (const marker of HOST_MARKERS) {
    record(results, `host-path-absent:${marker}`, fs.existsSync(marker) ? 'FAIL' : 'PASS', 'caminho do host não deve existir no guest');
  }

  // 6. Ausência de credenciais reais no ambiente.
  const suspicious = Object.keys(process.env).filter(k => /TOKEN|PASSWORD|SECRET|CREDENTIAL|FIREBASE|GITHUB|AWS_/i.test(k));
  record(results, 'no-credential-env', suspicious.length ? 'FAIL' : 'PASS', suspicious.length ? `variáveis: ${suspicious.join(', ')}` : 'nenhuma variável de credencial');

  mark('isolation-start');
  // 7. Rede externa bloqueada; loopback funcional.
  const external = await externalConnect('1.1.1.1', 443, 4000);
  record(results, 'external-network-blocked', external ? 'FAIL' : 'PASS', 'conexão a 1.1.1.1:443 deve falhar');
  try {
    record(results, 'loopback-functional', (await loopbackOk()) ? 'PASS' : 'FAIL', 'servidor e cliente em 127.0.0.1');
  } catch (error) { record(results, 'loopback-functional', 'FAIL', error.message); }

  mark('runtime-start');
  // 8. Runtime: node, playwright e chromium funcionais.
  try {
    const v = execFileSync(path.join(RUNTIME_DIR, 'node.exe'), ['-p', 'process.version'], { encoding: 'utf8' }).trim();
    record(results, 'node-runs', 'PASS', v);
  } catch (error) { record(results, 'node-runs', 'FAIL', error.message); }
  // Playwright: presença e versão do pacote (sem require dinâmico); execução real acontece nas suítes depois das provas.
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'node_modules', 'playwright-core', 'package.json'), 'utf8'));
    record(results, 'playwright-present', pkg.name === 'playwright-core' ? 'PASS' : 'FAIL', 'playwright-core ' + pkg.version);
  } catch (error) { record(results, 'playwright-present', 'BLOCKED', error.message); }
  // Chromium: headless real a partir do runtime dedicado (sem sandbox do Chromium, dentro do guest).
  try {
    const dom = execFileSync(path.join(RUNTIME_DIR, 'chromium', 'chrome.exe'), ['--headless=new', '--no-sandbox', '--disable-gpu', '--dump-dom', 'data:text/html,<p>ok</p>'], { encoding: 'utf8', timeout: 60000 });
    record(results, 'chromium-runs', /<p>ok<\/p>/.test(dom) ? 'PASS' : 'FAIL', 'chrome headless --dump-dom');
  } catch (error) { record(results, 'chromium-runs', 'FAIL', String(error.message).slice(0, 200)); }
  try {
    const java = runtimeManifest?.java;
    const javaExe = java?.executable && path.resolve(RUNTIME_DIR, ...String(java.executable).split(/[\\/]/));
    if (!java || !javaExe || !javaExe.toLowerCase().startsWith(path.resolve(RUNTIME_DIR).toLowerCase() + path.sep)) throw new Error('JAVA_RUNTIME_PATH_INVALID');
    const run = spawnSync(javaExe, ['-version'], { encoding: 'utf8', timeout: 30000, windowsHide: true });
    const output = String(run.stderr || '') + String(run.stdout || '');
    record(results, 'java-runs', run.status === 0 && !run.error && output.includes(java.version) ? 'PASS' : 'FAIL', output.trim().slice(0, 240));
  } catch (error) { record(results, 'java-runs', 'FAIL', String(error.message).slice(0, 200)); }
  try {
    const cli = runtimeManifest?.firebaseCli;
    const cliFile = cli?.executable && path.resolve(RUNTIME_DIR, ...String(cli.executable).split(/[\\/]/));
    if (!cli || !cliFile || !cliFile.toLowerCase().startsWith(path.resolve(RUNTIME_DIR).toLowerCase() + path.sep)) throw new Error('FIREBASE_CLI_PATH_INVALID');
    const run = spawnSync(path.join(RUNTIME_DIR, 'node.exe'), [cliFile, '--version'], { encoding: 'utf8', timeout: 30000, windowsHide: true, env: { ...process.env, CI: '1', FIREBASE_CLI_DISABLE_UPDATE_CHECK: '1' } });
    const version = String(run.stdout || '').trim();
    record(results, 'firebase-cli-runs', run.status === 0 && !run.error && version === cli.version ? 'PASS' : 'FAIL', version || String(run.stderr || run.error?.message || 'sem versão').slice(0, 240));
  } catch (error) { record(results, 'firebase-cli-runs', 'FAIL', String(error.message).slice(0, 200)); }
  try {
    const emulator = runtimeManifest?.firebaseCli?.firestoreEmulator;
    const emulatorFile = emulator?.file && path.resolve(RUNTIME_DIR, ...String(emulator.file).split(/[\\/]/));
    if (!emulator || !emulatorFile || !emulatorFile.toLowerCase().startsWith(path.resolve(RUNTIME_DIR).toLowerCase() + path.sep)) throw new Error('FIRESTORE_EMULATOR_PATH_INVALID');
    const stat = fs.statSync(emulatorFile);
    const actual = sha256File(emulatorFile);
    const manifestHash = runtimeManifest.files?.[String(emulator.file).replaceAll('\\', '/')];
    const ok = stat.isFile() && stat.size === emulator.bytes && actual === emulator.sha256 && actual === manifestHash;
    record(results, 'firestore-emulator-hash', ok ? 'PASS' : 'FAIL', JSON.stringify({ version: emulator.version, bytes: stat.size, sha256: actual }));
  } catch (error) { record(results, 'firestore-emulator-hash', 'FAIL', String(error.message).slice(0, 200)); }

  // 9. Diretório temporário exclusivo do suite (gravável; o snapshot segue somente leitura).
  const suiteDir = path.join(EVIDENCE_DIR, 'suite-' + Date.now());
  fs.mkdirSync(suiteDir, { recursive: true });
  const nodeExe = path.join(RUNTIME_DIR, 'node.exe');

  // 10. Confinamento de subprocesso: filho herda o guest; não vê o host e não alcança a rede externa.
  const confineScript = "const fs=require('fs'),net=require('net');const host=fs.existsSync('C:\\\\Projetos')||fs.existsSync('C:\\\\Users\\\\Paulo Sergio');const s=net.connect({host:'1.1.1.1',port:443});let done=false;const fin=c=>{if(done)return;done=true;s.destroy();console.log(JSON.stringify({hostVisible:host,externalConnected:c}));};s.setTimeout(4000,()=>fin(false));s.once('connect',()=>fin(true));s.once('error',()=>fin(false));";
  try {
    const child = spawnSync(nodeExe, ['-e', confineScript], { encoding: 'utf8', timeout: 20000, cwd: suiteDir });
    const info = JSON.parse(String(child.stdout || '').trim().split(/\r?\n/).pop() || '{}');
    const ok = child.status === 0 && info.hostVisible === false && info.externalConnected === false;
    record(results, 'subprocess-confinement', ok ? 'PASS' : 'FAIL', JSON.stringify(info));
  } catch (error) { record(results, 'subprocess-confinement', 'FAIL', String(error.message).slice(0, 200)); }

  // 11. Rejeição efetiva de adulteração pelo verificador real (sandbox-runtime.js): um runtime de fixture é montado,
  // um byte é alterado somente na cópia de trabalho e verifyRuntime precisa recusar com HASH_DIVERGENTE. O runner exige este PASS.
  try {
    const { buildRuntime, verifyRuntime } = require('./sandbox-runtime.js');
    const tamperRoot = path.join(suiteDir, 'tamper-' + Date.now());
    const fixtureDir = path.join(tamperRoot, 'fixture');
    fs.mkdirSync(path.join(fixtureDir, 'pw'), { recursive: true });
    fs.mkdirSync(path.join(fixtureDir, 'chrome'), { recursive: true });
    fs.writeFileSync(path.join(fixtureDir, 'node.exe'), 'NODE-FIXTURE');
    fs.writeFileSync(path.join(fixtureDir, 'pw', 'index.js'), 'module.exports={};');
    fs.writeFileSync(path.join(fixtureDir, 'chrome', 'chrome.exe'), 'CHROME-FIXTURE');
    const dest = path.join(tamperRoot, 'runtime');
    const manifest = buildRuntime({ dest, nodeExe: path.join(fixtureDir, 'node.exe'), playwrightDir: path.join(fixtureDir, 'pw'), chromeAppDir: path.join(fixtureDir, 'chrome') });
    const cleanReasons = verifyRuntime(dest);
    fs.writeFileSync(path.join(dest, 'node.exe'), 'NODE-FIXTURE-ADULTERADO');
    const tamperedReasons = verifyRuntime(dest);
    const rejected = cleanReasons.length === 0 && tamperedReasons.some(r => r.startsWith('HASH_DIVERGENTE:node.exe'));
    record(results, 'guest-tamper-rejection', rejected ? 'PASS' : 'FAIL', JSON.stringify({ arquivos: Object.keys(manifest.files).length, limpo: cleanReasons, adulterado: tamperedReasons }));
  } catch (error) { record(results, 'guest-tamper-rejection', 'FAIL', String(error.message).slice(0, 200)); }

  // 12. Playwright-core: copia conferida byte a byte do runtime para a area temporaria do guest (C:/qa/node_modules).
  try {
    const rm = JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'runtime-manifest.json'), 'utf8'));
    const pwFiles = Object.keys(rm.files).filter(rel => rel.startsWith('node_modules/playwright-core/'));
    if (!pwFiles.length) throw new Error('PLAYWRIGHT_AUSENTE_NO_RUNTIME');
    for (const rel of pwFiles) {
      const bytes = fs.readFileSync(path.join(RUNTIME_DIR, ...rel.split('/')));
      if (crypto.createHash('sha256').update(bytes).digest('hex') !== rm.files[rel]) throw new Error('PLAYWRIGHT_HASH_DIVERGENTE:' + rel);
      const dst = path.join(GUEST_NODE_MODULES, ...rel.split('/').slice(1));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, bytes);
    }
    record(results, 'playwright-provisioned', 'PASS', pwFiles.length + ' arquivos copiados e conferidos');
  } catch (error) { record(results, 'playwright-provisioned', 'FAIL', String(error.message).slice(0, 200)); }

  // Nenhuma suíte protegida inicia se qualquer prova estiver ausente, falhar ou estiver inesperada.
  validateProofResults(results);

  mark('done');
  const executionId = crypto.randomBytes(16).toString('hex');
  const payload = {
    generatedAt: new Date().toISOString(), expectedBinding: expected,
    head: snapshotMeta.head || '', branch: snapshotMeta.branch || '',
    snapshotIntegrity: snapshotMeta.integrity || '', runtimeManifestSha256,
    guestContext: context, results,
    executionId,
  };
  payload.integrity = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 1));
  const proofDigestBeforeRun = sha256File(outFile);
  const proofWasNotChanged = watchProofChanges(outFile);
  let runnerRun = null;
  let runnerError = null;
  let npmBatchResult = null;
  // 14. Runner oficial em modo --guest-run, depois das provas acima e vinculado ao arquivo de resultados.
  try {
    npmBatchResult = runNpmTestBatch({ snapshot: snapshotObject, timeoutMs: 3600000 });
    if (npmBatchResult.complete !== true) throw new Error('NPM_TEST_BATCH_FAILED:' + npmBatchResult.status);
    const workDir = 'C:\\qa\\work';
    fs.mkdirSync(workDir, { recursive: true });
    const runnerArgs = [
      path.join(SNAPSHOT_DIR, 'scripts', 'qa', 'test-inventory-run.js'), 'runner-' + Date.now() + '.json',
      '--sandbox-evidence', '--guest-run', '--include-test-chain', '--isolation-proof', outFile,
      '--expected-binding', expected || '', '--work-dir', workDir, '--timeout-ms', '300000',
      '--npm-test-batch',
      ...PROTECTED_TEST_PATHS.flatMap(testPath => ['--only', testPath]),
    ];
    runnerRun = spawnSync(path.join(RUNTIME_DIR, 'node.exe'), runnerArgs, { encoding: 'utf8', cwd: SNAPSHOT_DIR, timeout: 3600000, maxBuffer: 64 * 1024 * 1024 });
  } catch (error) { runnerError = String(error.message || error); }
  const proofUnchanged = await proofWasNotChanged()
    && fs.existsSync(outFile) && sha256File(outFile) === proofDigestBeforeRun;
  if (runnerRun) {
    fs.writeFileSync(path.join(EVIDENCE_DIR, 'runner-stdout.txt'), String(runnerRun.stdout || ''));
    fs.writeFileSync(path.join(EVIDENCE_DIR, 'runner-stderr.txt'), String(runnerRun.stderr || ''));
    fs.writeFileSync(path.join(EVIDENCE_DIR, 'runner-exit.txt'), String(runnerRun.status));
    if (runnerRun.error) runnerError = String(runnerRun.error.message || runnerRun.error);
  }
  if (runnerError) fs.writeFileSync(path.join(EVIDENCE_DIR, 'runner-fatal.txt'), runnerError);
  if (!proofUnchanged) fs.writeFileSync(path.join(EVIDENCE_DIR, 'isolation-proof-tampered.txt'), 'Isolation proof changed while selected tests were running.');
  return { ...payload, runnerRun, runnerError, npmBatchResult, npmBatchRequired: true, proofUnchanged };
}

if (require.main === module) {
  main().then(p => {
    process.exitCode = bootstrapExitCode(p);
  }).catch(error => {
    if (error && error.message === 'GUEST_ENVIRONMENT_REQUIRED.') {
      console.error(error.message);
      process.exitCode = 2;
      return;
    }
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    fs.writeFileSync(path.join(EVIDENCE_DIR, `guest-fatal-${Date.now()}.txt`), String(error && error.stack || error));
    process.exitCode = 2;
  });
}

module.exports = { externalConnect, loopbackOk, normalizedWindowsPath, guestContext, assertGuestProcess, runnerSucceeded, bootstrapExitCode, watchProofChanges };
