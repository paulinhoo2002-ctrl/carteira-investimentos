'use strict';
// SM189.79A.3 (Supermissão 34): artefatos derivados verificados (modern/dist) a partir de um HEAD exato.
// Não é uma exceção para arquivos ignorados pelo Git: o artefato só é aceito se a sua origem for reconstruída
// deste HEAD, com fontes de blob conferidos, e se os bytes baterem com o manifesto derivado.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const HEAD_RE = /^[a-f0-9]{40}$/;
const SHA_RE = /^[a-f0-9]{64}$/;

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

// Lista arquivos regulares (posix, relativos) sob dir. Symlink ou junção é recusado.
function listFiles(dir) {
  const out = [];
  const walk = (abs, rel) => {
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      const childAbs = path.join(abs, entry.name);
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      const st = fs.lstatSync(childAbs);
      if (st.isSymbolicLink()) throw new Error('DERIVADO_SYMLINK_RECUSADO: ' + childRel);
      if (st.isDirectory()) walk(childAbs, childRel);
      else if (st.isFile()) out.push(childRel);
      else throw new Error('DERIVADO_ENTRADA_INVALIDA: ' + childRel);
    }
  };
  walk(dir, '');
  return out.sort();
}

// Confere um diretório derivado contra o manifesto. Retorna lista de motivos (vazia = íntegro).
function verifyDerivedDir(manifest, dir) {
  const reasons = [];
  if (!manifest || manifest.schema !== 'derived-build-v1') return ['DERIVADO_MANIFESTO_INVALIDO'];
  if (!HEAD_RE.test(manifest.head || '')) reasons.push('DERIVADO_HEAD_INVALIDO');
  const outputs = manifest.outputs || {};
  const expected = Object.keys(outputs).sort();
  if (!expected.length) reasons.push('DERIVADO_SEM_SAIDAS');
  for (const rel of expected) if (!SHA_RE.test(outputs[rel] || '')) reasons.push('DERIVADO_HASH_INVALIDO:' + rel);
  // Saídas são relativas à raiz de reconstrução (modern/dist/...). Só essa subárvore é comparada.
  const distDir = path.join(dir, 'modern', 'dist');
  let present;
  try {
    present = listFiles(distDir).map(rel => 'modern/dist/' + rel);
  } catch (error) {
    return [...reasons, String(error.message || error)];
  }
  const have = new Set(present);
  for (const rel of expected) {
    if (!have.has(rel)) reasons.push('DERIVADO_ARQUIVO_AUSENTE:' + rel);
    else if (sha256(fs.readFileSync(path.join(dir, ...rel.split('/')))) !== outputs[rel]) reasons.push('DERIVADO_HASH_DIVERGENTE:' + rel);
  }
  for (const rel of present) if (!Object.prototype.hasOwnProperty.call(outputs, rel)) reasons.push('DERIVADO_ARQUIVO_INESPERADO:' + rel);
  return reasons;
}

// Reconstrói o artefato a partir do HEAD exato, em área própria (não usa a worktree nem modern/dist preexistente).
// viteBin: caminho absoluto do vite.js do ambiente verificado. workDir: diretório novo (não pode existir).
function buildDerived({ head, repoRoot, workDir, viteBin, configRel = 'modern/vite.config.ts' }) {
  if (!HEAD_RE.test(head || '')) throw new Error('HEAD_INVALIDO_PARA_DERIVADO');
  if (fs.existsSync(workDir)) throw new Error('DERIVADO_WORKDIR_EXISTENTE_PRESERVADO');
  fs.mkdirSync(workDir, { recursive: true });
  // Caminhos relativos ao cwd: evita que o tar do Windows interprete 'C:' como host remoto.
  const tarName = `.derived-${head.slice(0, 12)}-${process.pid}.tar`;
  const tarInRepo = path.join(path.relative(repoRoot, path.dirname(workDir)), tarName);
  execFileSync('git', ['archive', '--format=tar', '-o', tarInRepo, head], { cwd: repoRoot });
  const tarFromWork = path.relative(workDir, path.join(repoRoot, tarInRepo)).split(path.sep).join('/');
  execFileSync('tar', ['-xf', tarFromWork], { cwd: workDir, stdio: 'pipe' });
  fs.rmSync(path.join(repoRoot, tarInRepo), { force: true });
  execFileSync(process.execPath, [viteBin, 'build', '--config', configRel], { cwd: workDir, stdio: 'pipe' });
  const distDir = path.join(workDir, 'modern', 'dist');
  const outputs = {};
  for (const rel of listFiles(distDir)) outputs[`modern/dist/${rel}`] = sha256(fs.readFileSync(path.join(distDir, ...rel.split('/'))));
  const sources = {};
  const tree = execFileSync('git', ['ls-tree', '-r', head, 'modern/'], { cwd: repoRoot, encoding: 'utf8' });
  for (const line of tree.split('\n').filter(Boolean)) {
    const m = /^(\d+) (\w+) ([a-f0-9]{40})\t(.+)$/.exec(line);
    if (m && m[2] === 'blob' && !m[4].startsWith('modern/dist/')) sources[m[4]] = m[3];
  }
  const lock = execFileSync('git', ['show', `${head}:package-lock.json`], { cwd: repoRoot });
  const vitePkg = JSON.parse(fs.readFileSync(path.join(path.dirname(viteBin), '..', 'package.json'), 'utf8'));
  return {
    schema: 'derived-build-v1',
    head,
    configRel,
    lockfileSha256: sha256(lock),
    toolVersions: { node: process.version, vite: vitePkg.version },
    sources,
    outputs,
    reproducibilidade: 'verificada por dupla reconstrução (ver evidência do lançamento)',
  };
}

module.exports = { buildDerived, verifyDerivedDir, listFiles, sha256 };
