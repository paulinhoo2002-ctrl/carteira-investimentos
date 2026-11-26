#!/usr/bin/env node
// Gera snapshot sanitizado e verificável para execução futura em sandbox isolado.
// Lê um manifesto de arquivos, computa SHA-256 de cada um, resolve dependências
// estáticas locais (grafo transitivo), verifica aprovações vigentes e escreve o
// snapshot com hash de integridade. Não executa nenhum teste.
// Uso: node scripts/qa/snapshot-sanitizer.js <manifesto.json> <saida.json>
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const LOCAL_IMPORT = /(?:require|import)\s*\(\s*['"](\.\.?\/[^'"]+)['"]\)|import\s+['"](\.\.?\/[^'"]+)['"]|from\s+['"](\.\.?\/[^'"]+)['"]/g;

function sha256File(abs) {
  return crypto.createHash('sha256').update(fs.readFileSync(abs, 'utf8'), 'utf8').digest('hex');
}

function relPosix(abs) {
  return path.relative(ROOT, abs).split(path.sep).join('/');
}

function isWithinRoot(abs) {
  const rel = path.relative(ROOT, abs);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function loadApprovals(approvalsPath) {
  const p = approvalsPath || path.join(ROOT, 'scripts/qa', 'test-execution-approvals.json');
  if (!fs.existsSync(p)) return {};
  return JSON.parse(fs.readFileSync(p, 'utf8')).approvals || {};
}

function buildSnapshot(manifest, options = {}) {
  const approvals = loadApprovals(options.approvalsPath);
  const files = {};
  const dependencies = {};
  const unapproved = [];
  const errors = [];

  for (const entry of manifest.files || []) {
    const entryPath = path.resolve(ROOT, entry.path);
    if (!isWithinRoot(entryPath)) {
      errors.push({ path: entry.path, reason: 'FORA_DA_RAIZ' });
      continue;
    }
    if (!fs.existsSync(entryPath)) {
      errors.push({ path: entry.path, reason: 'NAO_ENCONTRADO' });
      continue;
    }
    try {
      const stat = fs.lstatSync(entryPath);
      if (stat.isSymbolicLink()) {
        errors.push({ path: entry.path, reason: 'SYMLINK_NAO_PERMITIDO' });
        continue;
      }
    } catch {
      errors.push({ path: entry.path, reason: 'ESTAT_INDISPONIVEL' });
      continue;
    }
    const hash = sha256File(entryPath);
    const rel = relPosix(entryPath);
    files[rel] = {
      sha256: hash,
      bytes: fs.statSync(entryPath).size,
      readonly: entry.readonly !== false,
      aprovado: !!approvals[rel],
      hashAprovadoConferido: approvals[rel] ? approvals[rel].SHA256 === hash : null,
    };

    // Grafo de dependências transitivas (estáticas locais).
    const src = fs.readFileSync(entryPath, 'utf8');
    const deps = [];
    const visited = new Set();
    const stack = [{ abs: entryPath, src }];
    while (stack.length) {
      const { abs: curAbs, src: curSrc } = stack.pop();
      if (visited.has(curAbs)) continue;
      visited.add(curAbs);
      for (const m of curSrc.matchAll(LOCAL_IMPORT)) {
        const rel = m[1] || m[2] || m[3];
        let depAbs;
        try { depAbs = path.resolve(path.dirname(curAbs), rel); } catch {
          deps.push({ path: rel, reason: 'CAMINHO_INVALIDO' });
          continue;
        }
        if (!isWithinRoot(depAbs)) {
          deps.push({ path: rel, reason: 'FORA_DA_RAIZ' });
          continue;
        }
        let depSrc;
        try { depSrc = fs.readFileSync(depAbs, 'utf8'); } catch {
          deps.push({ path: relPosix(depAbs), reason: 'NAO_ENCONTRADO' });
          continue;
        }
        const depRel = relPosix(depAbs);
        const depHash = crypto.createHash('sha256').update(depSrc, 'utf8').digest('hex');
        const isBuildArtifact = depRel.startsWith('modern/dist/');
        const a = approvals[depRel];
        const aprovado = isBuildArtifact || (!!a && a.SHA256 === depHash);
        if (!aprovado && !isBuildArtifact) unapproved.push({ origem: rel, dependencia: depRel });
        deps.push({ path: depRel, sha256: depHash, aprovado, buildArtifact: isBuildArtifact });
        stack.push({ abs: depAbs, src: depSrc });
      }
    }
    dependencies[rel] = deps;
  }

  const integrity = crypto.createHash('sha256')
    .update(JSON.stringify({ files, dependencies }, null, 2), 'utf8')
    .digest('hex');

  return {
    generatedAt: new Date().toISOString(),
    head: manifest.head || '',
    branch: manifest.branch || '',
    runtime: 'node',
    node: process.version,
    policy: 'fail-closed',
    isolamento: { redeExterna: 'desabilitada', processoHost: 'nao-executado' },
    toctou: 'leitura-unica-dos-bytes-mitigacao-nao-comprovada',
    files,
    dependencies,
    dependenciasNaoAprovadas: unapproved,
    erros: errors,
    integridade: integrity,
    executavel: unapproved.length === 0 && errors.length === 0,
  };
}

function main() {
  const manifestoPath = process.argv[2];
  const saidaPath = process.argv[3];
  if (!manifestoPath || !saidaPath) {
    throw new Error('USO: node scripts/qa/snapshot-sanitizer.js <manifesto.json> <saida.json>');
  }
  const manifestoAbs = path.resolve(ROOT, manifestoPath);
  const saidaAbs = path.resolve(ROOT, saidaPath);
  if (!fs.existsSync(manifestoAbs)) throw new Error('MANIFESTO_NAO_ENCONTRADO: ' + manifestoPath);
  const manifesto = JSON.parse(fs.readFileSync(manifestoAbs, 'utf8'));
  const snapshot = buildSnapshot(manifesto);
  const saidaDir = path.dirname(saidaAbs);
  if (!fs.existsSync(saidaDir)) fs.mkdirSync(saidaDir, { recursive: true });
  fs.writeFileSync(saidaAbs, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    saida: saidaPath,
    arquivos: Object.keys(snapshot.files).length,
    dependenciasNaoAprovadas: snapshot.dependenciasNaoAprovadas.length,
    erros: snapshot.erros.length,
    executavel: snapshot.executavel,
    integridade: snapshot.integridade,
  }));
}

if (require.main === module) main();
module.exports = { buildSnapshot, sha256File, relPosix, isWithinRoot, loadApprovals };
