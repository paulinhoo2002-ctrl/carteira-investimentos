'use strict';
// Bootstrap executado DENTRO do Windows Sandbox (SM189.79A.3 — Supermissão 19).
// Não usa dependências externas. Verifica bytes antes de qualquer prova e grava todas as evidências
// SOMENTE no diretório de evidências montado (C:\qa\evidence). Cada prova registra PASS, FAIL ou BLOCKED.
//
// Uso (LogonCommand): node.exe C:\qa\snapshot\scripts\qa\sandbox-guest-bootstrap.js --expected-binding <hash>
// Não executa suítes de teste: só comprova o isolamento e o runtime; a suíte roda somente depois de PASS nas provas.

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SNAPSHOT_DIR = 'C:\\qa\\snapshot';
const RUNTIME_DIR = 'C:\\qa\\runtime';
const EVIDENCE_DIR = 'C:\\qa\\evidence';
const HOST_MARKERS = ['C:\\Projetos', 'C:\\Users\\Paulo Sergio'];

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
  mark('main-start', 'pid=' + process.pid + ' node=' + process.version);
  const expected = argValue('--expected-binding');
  const results = [];
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
  const outFile = path.join(EVIDENCE_DIR, `guest-results-${Date.now()}.json`);

  // 1. Integridade do runtime e do snapshot antes de qualquer prova.
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(RUNTIME_DIR, 'runtime-manifest.json'), 'utf8'));
    const bad = Object.entries(manifest.files).filter(([rel, h]) => sha256File(path.join(RUNTIME_DIR, rel)) !== h).map(([rel]) => rel);
    record(results, 'runtime-hash', bad.length ? 'FAIL' : 'PASS', bad.length ? `divergentes: ${bad.join(', ')}` : `${Object.keys(manifest.files).length} arquivos conferidos`);
  } catch (error) { record(results, 'runtime-hash', 'BLOCKED', error.message); }

  try {
    const snap = JSON.parse(fs.readFileSync(path.join(SNAPSHOT_DIR, 'snapshot.json'), 'utf8'));
    const bad = Object.entries(snap.files || {}).filter(([rel, rec]) => {
      const bytes = Buffer.from(rec.contentBase64, 'base64');
      const onDisk = path.join(SNAPSHOT_DIR, ...rel.split('/'));
      return crypto.createHash('sha256').update(bytes).digest('hex') !== rec.sha256 || !fs.existsSync(onDisk) || sha256File(onDisk) !== rec.sha256;
    }).map(([rel]) => rel);
    record(results, 'snapshot-bytes', bad.length ? 'FAIL' : 'PASS', bad.length ? `divergentes: ${bad.join(', ')}` : `integridade ${snap.integridade}`);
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

  mark('done');
  const payload = { generatedAt: new Date().toISOString(), expectedBinding: expected, results };
  payload.integrity = crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 1));
  return payload;
}

if (require.main === module) {
  main().then(p => {
    const failed = p.results.filter(r => r.status === 'FAIL' || r.status === 'BLOCKED');
    process.exitCode = failed.length ? 1 : 0;
  }).catch(error => {
    fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
    fs.writeFileSync(path.join(EVIDENCE_DIR, `guest-fatal-${Date.now()}.txt`), String(error && error.stack || error));
    process.exitCode = 2;
  });
}

module.exports = { externalConnect, loopbackOk };
