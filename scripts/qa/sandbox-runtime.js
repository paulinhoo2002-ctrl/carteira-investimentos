'use strict';
// Runtime dedicado para o executor isolado (SM189.79A.3 — Supermissão 19).
// Copia SOMENTE: node.exe, o pacote playwright-core já instalado no worktree e a pasta de aplicação do Chromium
// já instalado localmente. Não instala, não baixa, não segue links simbólicos e grava um manifesto com o hash de
// cada arquivo copiado. O diretório resultante é montado no Sandbox em modo somente leitura.

const fs = require('node:fs');
const path = require('node:path');
const { sha256 } = require('./sandbox-pin.js');

function walkFiles(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`LINK_SIMBOLICO_RECUSADO: ${abs}`);
    if (entry.isDirectory()) walkFiles(abs, base, out);
    else if (entry.isFile()) out.push(path.relative(base, abs).split(path.sep).join('/'));
    else throw new Error(`ENTRADA_ESPECIAL_RECUSADA: ${abs}`);
  }
  return out;
}

function copyTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const rel of walkFiles(src)) {
    const from = path.join(src, rel);
    const to = path.join(dst, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
}

// Monta o runtime em um diretório NOVO (recusa existente). Retorna o manifesto gravado.
function buildRuntime({ dest, nodeExe, playwrightDir, chromeAppDir, npmDir = null, npmCmdPath = null, projectNodeModulesDir = null, projectPackageJsonPath = null, projectPackageLockPath = null }) {
  if (Boolean(npmDir) !== Boolean(projectNodeModulesDir)) throw new Error('NPM_BATCH_RUNTIME_SOURCES_INCOMPLETE');
  if (npmDir && (!npmCmdPath || !projectPackageJsonPath || !projectPackageLockPath)) throw new Error('NPM_BATCH_RUNTIME_MANIFEST_SOURCES_REQUIRED');
  if (fs.existsSync(dest)) throw new Error('RUNTIME_DESTINO_EXISTENTE_PRESERVADO');
  for (const [label, p] of [['node', nodeExe], ['playwright', playwrightDir], ['chromium', chromeAppDir]]) {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) throw new Error(`ORIGEM_SIMBOLICA_RECUSADA: ${label}`);
  }
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(nodeExe, path.join(dest, 'node.exe'));
  copyTree(playwrightDir, path.join(dest, 'node_modules', 'playwright-core'));
  copyTree(chromeAppDir, path.join(dest, 'chromium'));
  if (npmDir) {
    const npmCli = path.join(npmDir, 'bin', 'npm-cli.js');
    if (!fs.existsSync(npmCli) || !fs.statSync(npmCli).isFile()) throw new Error('NPM_CLI_INVALID');
    const npmCmd = npmCmdPath;
    if (!fs.existsSync(npmCmd) || !fs.statSync(npmCmd).isFile()) throw new Error('NPM_CMD_INVALID');
    fs.copyFileSync(npmCmd, path.join(dest, 'npm.cmd'));
    copyTree(npmDir, path.join(dest, 'node_modules', 'npm'));
    copyTree(projectNodeModulesDir, path.join(dest, 'project-node-modules'));
  }
  const files = {};
  for (const rel of walkFiles(dest)) {
    if (rel === 'runtime-manifest.json') continue;
    files[rel] = sha256(fs.readFileSync(path.join(dest, rel)));
  }
  const manifest = {
    kind: 'sandbox-runtime',
    node: { source: nodeExe, version: process.version },
    npmBatch: npmDir ? {
      npmCmd: 'npm.cmd',
      npmCli: 'node_modules/npm/bin/npm-cli.js',
      projectNodeModules: 'project-node-modules',
      npmVersion: JSON.parse(fs.readFileSync(path.join(npmDir, 'package.json'), 'utf8')).version,
      packageJsonSha256: sha256(fs.readFileSync(projectPackageJsonPath)),
      packageLockSha256: sha256(fs.readFileSync(projectPackageLockPath)),
    } : null,
    files,
  };
  fs.writeFileSync(path.join(dest, 'runtime-manifest.json'), JSON.stringify(manifest, null, 1) + '\n', { flag: 'wx' });
  return manifest;
}

// Verificação em qualquer ponto: todos os arquivos batem com o manifesto e não há arquivos extras.
function verifyRuntime(dir) {
  const manifestPath = path.join(dir, 'runtime-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const reasons = [];
  const present = walkFiles(dir).filter(rel => rel !== 'runtime-manifest.json');
  for (const rel of present) if (!(rel in manifest.files)) reasons.push(`ARQUIVO_EXTRA:${rel}`);
  for (const [rel, expected] of Object.entries(manifest.files)) {
    if (!present.includes(rel)) { reasons.push(`ARQUIVO_AUSENTE:${rel}`); continue; }
    if (sha256(fs.readFileSync(path.join(dir, rel))) !== expected) reasons.push(`HASH_DIVERGENTE:${rel}`);
  }
  return reasons;
}

function hasNpmBatchRuntime(dir) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'runtime-manifest.json'), 'utf8'));
    return Boolean(manifest.npmBatch
      && manifest.npmBatch.npmCmd === 'npm.cmd'
      && manifest.npmBatch.npmCli === 'node_modules/npm/bin/npm-cli.js'
      && manifest.npmBatch.projectNodeModules === 'project-node-modules'
      && /^[a-f0-9]{64}$/.test(manifest.npmBatch.packageJsonSha256 || '')
      && /^[a-f0-9]{64}$/.test(manifest.npmBatch.packageLockSha256 || '')
      && fs.statSync(path.join(dir, manifest.npmBatch.npmCli)).isFile()
      && fs.statSync(path.join(dir, manifest.npmBatch.npmCmd)).isFile()
      && fs.statSync(path.join(dir, manifest.npmBatch.projectNodeModules)).isDirectory()
      && verifyRuntime(dir).length === 0);
  } catch {
    return false;
  }
}

module.exports = { buildRuntime, verifyRuntime, hasNpmBatchRuntime, walkFiles };
