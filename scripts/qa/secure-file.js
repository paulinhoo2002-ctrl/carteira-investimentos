'use strict';

const fs = require('node:fs');
const path = require('node:path');

function resolveRegularFile(root, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0') || relativePath.includes('\\') || path.posix.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath)) {
    throw new Error('CAMINHO_RELATIVO_INVALIDO');
  }
  const segments = relativePath.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || segment.includes(':'))) {
    throw new Error('CAMINHO_RELATIVO_INVALIDO');
  }

  const realRoot = fs.realpathSync(root);
  let current = realRoot;
  for (let index = 0; index < segments.length; index += 1) {
    current = path.join(current, segments[index]);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) throw new Error('LINK_NAO_PERMITIDO');
    if (index < segments.length - 1 && !stat.isDirectory()) throw new Error('CAMINHO_INTERMEDIARIO_INVALIDO');
    if (index === segments.length - 1 && !stat.isFile()) throw new Error('ARQUIVO_REGULAR_OBRIGATORIO');
    const real = fs.realpathSync(current);
    const realRelative = path.relative(realRoot, real);
    if (!realRelative || realRelative === '..' || realRelative.startsWith(`..${path.sep}`) || path.isAbsolute(realRelative)) {
      throw new Error('CAMINHO_FORA_DA_RAIZ');
    }
  }
  return { root: realRoot, absolute: current };
}

function readRegularFile(root, relativePath) {
  const { root: realRoot, absolute } = resolveRegularFile(root, relativePath);
  const before = fs.lstatSync(absolute);
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(absolute, flags);
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || (before.ino && opened.ino && (before.ino !== opened.ino || before.dev !== opened.dev))) {
      throw new Error('ARQUIVO_ALTERADO_DURANTE_ABERTURA');
    }
    const bytes = fs.readFileSync(fd);
    const after = fs.lstatSync(absolute);
    const real = fs.realpathSync(absolute);
    const rel = path.relative(realRoot, real);
    if (after.isSymbolicLink() || (after.ino && opened.ino && (after.ino !== opened.ino || after.dev !== opened.dev)) || !rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      throw new Error('ARQUIVO_ALTERADO_DURANTE_LEITURA');
    }
    return bytes;
  } finally {
    fs.closeSync(fd);
  }
}

module.exports = { resolveRegularFile, readRegularFile };
