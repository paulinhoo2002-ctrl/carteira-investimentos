'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
// Política de escrita do golden financeiro (SM189.79A.3 — proteção contra regeneração acidental).
// Padrão: somente leitura (dry-run). Escrita exige a opção explícita --write.
// Quando o conteúdo gerado difere do arquivo existente e a escrita não foi solicitada, a operação é recusada
// com código de saída distinto, para que um comando acidental seja detectado e não altere o golden.

function hasFlag(args, name) {
  return Array.isArray(args) && args.includes(name);
}

const GOLDEN_RELATIVE_PATH = 'tests/fixtures/fase1a-golden.json';

function validateGoldenDestination({ requestedPath, repoRoot }) {
  if (requestedPath !== GOLDEN_RELATIVE_PATH || typeof repoRoot !== 'string' || !repoRoot) return false;
  try {
    const realRoot = fs.realpathSync(repoRoot);
    const destination = path.resolve(realRoot, GOLDEN_RELATIVE_PATH);
    let current = realRoot;
    const segments = GOLDEN_RELATIVE_PATH.split('/');
    for (const segment of segments.slice(0, -1)) {
      current = path.join(current, segment);
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
    }
    const parent = fs.realpathSync(path.dirname(destination));
    if (parent !== current) return false;
    try {
      const targetStat = fs.lstatSync(destination);
      if (targetStat.isSymbolicLink() || !targetStat.isFile()) return false;
      if (fs.realpathSync(destination) !== destination) return false;
    } catch (error) {
      if (error.code !== 'ENOENT') return false;
    }
    return true;
  } catch {
    return false;
  }
}

function writeGoldenAtomically({ requestedPath, repoRoot, content }) {
  if (typeof content !== 'string' || content.length === 0) throw new Error('GOLDEN_CONTENT_DENIED.');
  if (!validateGoldenDestination({ requestedPath, repoRoot })) throw new Error('GOLDEN_DESTINATION_DENIED.');
  const destination = path.resolve(fs.realpathSync(repoRoot), GOLDEN_RELATIVE_PATH);
  const parent = path.dirname(destination);
  const temporary = path.join(parent, `.fase1a-golden-${process.pid}-${crypto.randomBytes(8).toString('hex')}.tmp`);
  let descriptor;
  try {
    descriptor = fs.openSync(temporary, 'wx', 0o600);
    fs.writeFileSync(descriptor, content, 'utf8');
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;
    if (!validateGoldenDestination({ requestedPath, repoRoot })) throw new Error('GOLDEN_DESTINATION_CHANGED_BEFORE_WRITE.');
    fs.renameSync(temporary, destination);
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
    try { fs.unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

// existingText: conteúdo atual do arquivo (string) ou null se não existir.
// newText: conteúdo gerado (string). Comparação por conteúdo exato (o gerador é determinístico).
function planGoldenWrite({ args = [], existingText = null, newText }) {
  if (typeof newText !== 'string' || newText.length === 0) {
    return { action: 'refuse', reason: 'conteúdo gerado vazio: escrita recusada', exitCode: 3 };
  }
  const unchanged = existingText !== null && existingText === newText;
  if (hasFlag(args, '--write')) {
    if (unchanged) return { action: 'unchanged', reason: 'conteúdo idêntico: nada a gravar', exitCode: 0 };
    return { action: 'write', reason: 'escrita solicitada explicitamente (--write)', exitCode: 0 };
  }
  if (unchanged) return { action: 'dry-run', reason: 'somente leitura: conteúdo idêntico ao golden atual', exitCode: 0 };
  if (existingText === null) {
    return { action: 'dry-run', reason: 'somente leitura: golden ausente; use --write para criar', exitCode: 0 };
  }
  return { action: 'dry-run', reason: 'somente leitura: conteúdo DIFERE do golden atual; nada foi gravado (use --write apenas com aprovação específica)', exitCode: 2 };
}

module.exports = { planGoldenWrite, validateGoldenDestination, writeGoldenAtomically };
