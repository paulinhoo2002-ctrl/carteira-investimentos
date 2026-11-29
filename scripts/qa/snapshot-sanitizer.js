#!/usr/bin/env node
// Build an immutable, hash-pinned snapshot for execution in Windows Sandbox.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { isBuiltin } = require('node:module');
const { readRegularFile } = require('./secure-file.js');
const { approvalSha256 } = require('./test-execution-policy.js');

const ROOT = path.resolve(__dirname, '..', '..');
const HASH = /^[a-f0-9]{64}$/i;
const HEAD = /^[a-f0-9]{40}$/i;
const snapshotProofs = new WeakMap();

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function gitBlobHash(bytes) {
  const header = Buffer.from(`blob ${bytes.length}\0`, 'utf8');
  return crypto.createHash('sha1').update(header).update(bytes).digest('hex');
}

function normalizeCrLf(bytes) {
  if (bytes.includes(0)) return null;
  const normalized = Buffer.allocUnsafe(bytes.length);
  let offset = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    if (bytes[index] === 0x0d) {
      if (bytes[index + 1] !== 0x0a) return null;
      continue;
    }
    normalized[offset++] = bytes[index];
  }
  return normalized.subarray(0, offset);
}

function matchesHeadBlob(bytes, expected) {
  if (gitBlobHash(bytes) === expected.oid) return true;
  if (expected.indexEol !== 'lf' || expected.worktreeEol !== 'crlf') return false;
  const normalized = normalizeCrLf(bytes);
  return normalized !== null && gitBlobHash(normalized) === expected.oid;
}

function readHeadTree(root, head) {
  if (!HEAD.test(head || '')) throw new Error('HEAD_INVALIDO');
  const raw = execFileSync('git', ['ls-tree', '-r', '-z', '--full-tree', head], {
    cwd: root,
    encoding: null,
    maxBuffer: 64 * 1024 * 1024,
  });
  const tree = new Map();
  for (const entry of raw.toString('utf8').split('\0')) {
    if (!entry) continue;
    const tab = entry.indexOf('\t');
    if (tab < 1) throw new Error('ARVORE_GIT_INVALIDA');
    const [mode, type, oid] = entry.slice(0, tab).split(' ');
    const rel = entry.slice(tab + 1);
    if (!rel || !/^[a-f0-9]{40}$/i.test(oid || '') || tree.has(rel)) throw new Error('ARVORE_GIT_INVALIDA');
    tree.set(rel, { mode, type, oid: oid.toLowerCase() });
  }
  const eolRaw = execFileSync('git', ['ls-files', '--eol', '-z'], {
    cwd: root,
    encoding: null,
    maxBuffer: 64 * 1024 * 1024,
  });
  for (const entry of eolRaw.toString('utf8').split('\0')) {
    if (!entry) continue;
    const tab = entry.indexOf('\t');
    if (tab < 1) throw new Error('METADADO_EOL_GIT_INVALIDO');
    const [indexState, worktreeState] = entry.slice(0, tab).trim().split(/\s+/);
    const rel = entry.slice(tab + 1);
    const record = tree.get(rel);
    if (record) {
      record.indexEol = (indexState || '').slice(2);
      record.worktreeEol = (worktreeState || '').slice(2);
    }
  }
  return tree;
}

function readGitIdentity(root) {
  return {
    head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
    branch: execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim(),
  };
}

function relPosix(abs, root = ROOT) {
  return path.relative(root, abs).split(path.sep).join('/');
}

function isWithinRoot(abs, root = ROOT) {
  const rel = path.relative(root, abs);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function tokenizeModuleSource(source) {
  const tokens = [];
  let index = 0;
  const isIdentifierStart = char => /[A-Za-z_$\u0080-\uFFFF]/.test(char || '');
  const isIdentifierPart = char => /[A-Za-z0-9_$\u0080-\uFFFF]/.test(char || '');
  const isDecimalDigit = char => char >= '0' && char <= '9';
  const controlConditions = new Set(['if', 'while', 'for', 'with', 'switch', 'catch']);
  const closesControlCondition = list => {
    if (list[list.length - 1]?.value !== ')') return false;
    let depth = 0;
    for (let cursor = list.length - 1; cursor >= 0; cursor -= 1) {
      if (list[cursor].value === ')') depth += 1;
      else if (list[cursor].value === '(') {
        depth -= 1;
        if (depth === 0) return controlConditions.has(list[cursor - 1]?.value);
      }
    }
    return false;
  };
  const matchingParenBeforeBlock = list => {
    if (list[list.length - 1]?.value !== ')') return -1;
    let depth = 0;
    for (let cursor = list.length - 1; cursor >= 0; cursor -= 1) {
      if (list[cursor].value === ')') depth += 1;
      else if (list[cursor].value === '(') {
        depth -= 1;
        if (depth === 0) return cursor;
      }
    }
    return -1;
  };
  const startsFunctionDeclaration = list => {
    const openParen = matchingParenBeforeBlock(list);
    if (openParen < 0) return false;
    for (let cursor = openParen - 1; cursor >= 0; cursor -= 1) {
      const value = list[cursor].value;
      if (value === 'function') {
        let beforeFunction = list[cursor - 1]?.value;
        if (beforeFunction === 'async') beforeFunction = list[cursor - 2]?.value;
        const beforeToken = list[cursor - 1]?.value === 'async' ? list[cursor - 2] : list[cursor - 1];
        if (beforeToken?.type === 'punct' && !['{', '}', ';'].includes(beforeToken.value)) return false;
        return !['=', 'return', 'yield', 'await', 'void', 'typeof', 'delete', 'new', 'instanceof', 'in', 'of', '(', '[', ':', ',', '?'].includes(beforeFunction);
      }
      if ([';', '{', '}', '=', '=>', 'return', 'yield', 'await'].includes(value)) return false;
    }
    return false;
  };
  const startsClassDeclaration = list => {
    for (let cursor = list.length - 1; cursor >= 0; cursor -= 1) {
      const value = list[cursor].value;
      if (value === 'class') {
        const beforeToken = list[cursor - 1];
        if (beforeToken?.type === 'punct' && !['{', '}', ';'].includes(beforeToken.value)) return false;
        return !['=', 'return', 'yield', 'await', 'void', 'typeof', 'delete', 'new', 'instanceof', 'in', 'of', 'throw', '(', '[', ':', ',', '?'].includes(list[cursor - 1]?.value);
      }
      if ([';', '{', '}', '=>', 'return', 'yield', 'await'].includes(value)) return false;
    }
    return false;
  };
  const canStartRegex = list => {
    const previous = list[list.length - 1];
    return !previous
      || closesControlCondition(list)
      || (previous.value === '}' && previous.blockClose === true)
      || (previous.type === 'punct' && ![')', ']', '}', '++', '--'].includes(previous.value))
      || (previous.type === 'identifier' && ['return', 'throw', 'case', 'delete', 'void', 'typeof', 'instanceof', 'in', 'of', 'yield', 'await', 'else', 'do'].includes(previous.value));
  };
  const startsBlock = list => closesControlCondition(list)
    || ['else', 'try', 'finally', 'do'].includes(list[list.length - 1]?.value)
    || startsFunctionDeclaration(list)
    || startsClassDeclaration(list)
    || list[list.length - 1]?.value === ';'
    || list[list.length - 1]?.blockOpen === true
    || list.length === 0;
  const braceRoles = [];

  function skipRegex() {
    index += 1;
    let inClass = false;
    let closed = false;
    while (index < source.length) {
      const char = source[index++];
      if (char === '\\') { index += 1; continue; }
      if (char === '[') inClass = true;
      else if (char === ']') inClass = false;
      else if (char === '/' && !inClass) { closed = true; break; }
      else if (char === '\n' || char === '\r') throw new Error('REGEX_JS_INVALIDA');
    }
    if (!closed) throw new Error('REGEX_JS_NAO_TERMINADA');
    while (isIdentifierPart(source[index])) index += 1;
    tokens.push({ type: 'regex', value: '<regex>' });
  }

  function skipTemplate() {
    tokens.push({ type: 'template', value: '<template>' });
    index += 1;
    while (index < source.length) {
      const char = source[index++];
      if (char === '\\') {
        if (source[index] === '\r' && source[index + 1] === '\n') index += 2;
        else index += 1;
      } else if (char === '`') return;
      else if (char === '$' && source[index] === '{') {
        index += 1;
        parseCode(true);
      }
    }
    throw new Error('TEMPLATE_JS_NAO_TERMINADO');
  }

  function parseCode(stopAtTemplateBrace = false) {
    let braceDepth = 0;
    while (index < source.length) {
      const char = source[index];
      if ((index === 0 || (index === 1 && source.charCodeAt(0) === 0xfeff)) && source.startsWith('#!', index)) {
        while (index < source.length && source[index] !== '\n' && source[index] !== '\r') index += 1;
        continue;
      }
      if (/\s/.test(char)) { index += 1; continue; }
      if (stopAtTemplateBrace && char === '}' && braceDepth === 0) { index += 1; return; }
      if (char === '/' && source[index + 1] === '/') {
        index += 2;
        while (index < source.length && source[index] !== '\n' && source[index] !== '\r') index += 1;
        continue;
      }
      if (char === '/' && source[index + 1] === '*') {
        const end = source.indexOf('*/', index + 2);
        if (end < 0) throw new Error('COMMENT_JS_NAO_TERMINADO');
        index = end + 2;
        continue;
      }
      if (char === '\'' || char === '"') {
        const quote = char;
        const start = ++index;
        let escaped = false;
        while (index < source.length && source[index] !== quote) {
          if (source[index] === '\n' || source[index] === '\r') throw new Error('STRING_JS_INVALIDA');
          if (source[index] === '\\') {
            escaped = true;
            index += 1;
            if (source[index] === '\r' && source[index + 1] === '\n') index += 2;
            else index += 1;
          } else index += 1;
        }
        if (source[index] !== quote) throw new Error('STRING_JS_NAO_TERMINADA');
        tokens.push({ type: 'string', value: source.slice(start, index), escaped });
        index += 1;
        continue;
      }
      if (char === '`') { skipTemplate(); continue; }
      if (isDecimalDigit(char) || (char === '.' && isDecimalDigit(source[index + 1]))) {
        const start = index;
        const decimalDigits = '\\d(?:_?\\d)*';
        const decimalInteger = '(?:0|[1-9](?:_?\\d)*)';
        const legacyOctalInteger = '0[0-7]+(?![0-9])';
        const legacyNonOctalDecimal = '0(?:[0-9]*[89][0-9]*)(?:\\.(?:\\d(?:_?\\d)*)?)?(?:[eE][+-]?' + decimalDigits + ')?';
        const numberLiteral = new RegExp(`^(?:0[xX][\\da-fA-F](?:_?[\\da-fA-F])*n?|0[bB][01](?:_?[01])*n?|0[oO][0-7](?:_?[0-7])*n?|${legacyOctalInteger}|${legacyNonOctalDecimal}|${decimalInteger}n|(?:${decimalInteger}(?:\\.(?:${decimalDigits})?)?|\\.${decimalDigits})(?:[eE][+-]?${decimalDigits})?)`).exec(source.slice(index));
        if (!numberLiteral) throw new Error('NUMERO_JS_INVALIDO');
        const numericText = numberLiteral[0];
        index += numberLiteral[0].length;
        if (isIdentifierPart(source[index])
          || (source[index] === '.' && (/^0[0-7]+$/.test(numericText) || (isDecimalDigit(source[index + 1]) && (/n$/.test(numericText) || /^0[xXbBoO]/.test(numericText)))))) {
          throw new Error('NUMERO_JS_INVALIDO');
        }
        let nextTokenIndex = index;
        while (/\s/.test(source[nextTokenIndex] || '')) nextTokenIndex += 1;
        if (source[nextTokenIndex] === '.' && isDecimalDigit(source[nextTokenIndex + 1])) throw new Error('NUMERO_JS_INVALIDO');
        tokens.push({ type: 'number', value: source.slice(start, index) });
        continue;
      }
      if (char === '/' && tokens[tokens.length - 1]?.value === '}' && tokens[tokens.length - 1]?.blockClose !== true) {
        throw new Error('BARRA_AMBIGUA_APOS_CHAVE_JS');
      }
      if (char === '/' && canStartRegex(tokens)) { skipRegex(); continue; }
      if (char === '\\') throw new Error('IDENTIFICADOR_JS_ESCAPADO_NAO_SUPORTADO');
      if (isIdentifierStart(char)) {
        const start = index++;
        while (isIdentifierPart(source[index])) index += 1;
        tokens.push({ type: 'identifier', value: source.slice(start, index) });
        continue;
      }
      let blockOpen = false;
      let blockClose = false;
      if (char === '{') {
        braceDepth += 1;
        blockOpen = startsBlock(tokens);
        braceRoles.push(blockOpen);
      } else if (char === '}' && braceDepth > 0) {
        braceDepth -= 1;
        blockClose = braceRoles.pop() === true;
      }
      const punct = source.slice(index, index + 2);
      if (punct === '?.' || punct === '=>') {
        tokens.push({ type: 'punct', value: punct });
        index += 2;
      } else {
        tokens.push({ type: 'punct', value: char, ...(blockOpen ? { blockOpen: true } : {}), ...(blockClose ? { blockClose: true } : {}) });
        index += 1;
      }
    }
    if (stopAtTemplateBrace) throw new Error('TEMPLATE_EXPRESSION_NAO_TERMINADA');
  }

  parseCode();
  return tokens;
}

const DANGEROUS_NAMES = new Set(['require', 'eval', 'Function', 'createRequire', '_load', '_compile', 'runInThisContext', 'runInNewContext', 'runInContext', 'compileFunction', 'Script', 'constructor', 'mainModule']);
const EXPRESSION_KEYWORDS = new Set(['return', 'typeof', 'void', 'delete', 'throw', 'case', 'in', 'of', 'instanceof', 'new', 'yield', 'await', 'else', 'do']);

// Colchete de acesso (obj[...], obj?.[...], f()[...], a[b][...]) em oposição a array literal.
function isMemberBracketPrevious(previous) {
  if (!previous) return false;
  if (previous.type === 'identifier') return !EXPRESSION_KEYWORDS.has(previous.value);
  if (previous.type === 'string' || previous.type === 'template') return true;
  return [')', ']', '?.'].includes(previous.value);
}

function scanModuleSpecifiers(source) {
  const tokens = tokenizeModuleSource(source);
  const specifiers = [];
  const unresolved = [];
  const bracketStack = [];
  const isMemberBracket = cursor => isMemberBracketPrevious(tokens[cursor - 1]);
  const addLiteral = token => {
    if (!token || token.type !== 'string') return false;
    if (token.escaped) unresolved.push('IMPORT_LITERAL_ESCAPADO_NAO_RESOLVIDO');
    else specifiers.push(token.value);
    return true;
  };
  const findDeclarationSpecifier = start => {
    for (let cursor = start + 1; cursor < tokens.length; cursor += 1) {
      const token = tokens[cursor];
      if (token.value === ';' || (cursor > start + 1 && ['import', 'export'].includes(token.value))) return;
      if (token.value === 'from' && tokens[cursor + 1]?.type === 'string') {
        addLiteral(tokens[cursor + 1]);
        return;
      }
    }
  };

  for (let cursor = 0; cursor < tokens.length; cursor += 1) {
    const token = tokens[cursor];
    const previous = tokens[cursor - 1];
    const next = tokens[cursor + 1];
    if (token.type === 'identifier' && ['eval', 'Function', 'createRequire', '_load', '_compile', 'runInThisContext', 'runInNewContext', 'runInContext', 'compileFunction', 'Script', 'Reflect'].includes(token.value)) {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'identifier' && ['module', 'global', 'globalThis'].includes(token.value) && next?.value === '[') {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'identifier' && token.value === 'process' && next?.value === '.'
      && tokens[cursor + 2]?.value === 'mainModule' && tokens[cursor + 3]?.value === '[') {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'string' && token.value === 'mainModule' && previous?.value === '[' && tokens[cursor - 2]?.value === 'process') {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'punct' && token.value === '[') bracketStack.push(isMemberBracket(cursor));
    else if (token.type === 'punct' && token.value === ']') bracketStack.pop();
    if (token.type === 'identifier' && token.value === 'process' && next?.value === '[') {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    // Chave dinâmica: string perigosa dentro de colchete de acesso (obj[...]), em qualquer posição da chave.
    // Array literal como ['require', 'eval'] fora de acesso não é código dinâmico.
    if (token.type === 'string' && DANGEROUS_NAMES.has(token.value) && bracketStack.some(Boolean)) {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'string' && DANGEROUS_NAMES.has(token.value) && previous?.value === '[' && bracketStack.some(Boolean)) {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type === 'identifier' && token.value === 'constructor'
      && (previous?.value === '.' || previous?.value === '?.' || next?.value === '(' || (next?.value === '.' && tokens[cursor + 2]?.value === 'constructor'))) {
      unresolved.push('CODIGO_DINAMICO_NAO_RESOLVIDO');
      continue;
    }
    if (token.type !== 'identifier') continue;
    if (token.value === 'require') {
      if (next?.value === '(') {
        const argument = tokens[cursor + 2];
        if (argument?.type === 'string' && tokens[cursor + 3]?.value === ')') addLiteral(argument);
        else unresolved.push('IMPORT_DINAMICO_NAO_RESOLVIDO');
      } else if (!(next?.value === '.' && tokens[cursor + 2]?.value === 'main')) {
        unresolved.push('IMPORT_DINAMICO_NAO_RESOLVIDO');
      }
    } else if (token.value === 'import') {
      if (previous && ['.', '?.'].includes(previous.value)) continue;
      if (next?.value === '.') continue;
      if (next?.value === '(') {
        const argument = tokens[cursor + 2];
        if (argument?.type === 'string' && tokens[cursor + 3]?.value === ')') addLiteral(argument);
        else unresolved.push('IMPORT_DINAMICO_NAO_RESOLVIDO');
      } else if (next?.type === 'string') addLiteral(next);
      else findDeclarationSpecifier(cursor);
    } else if (token.value === 'export') findDeclarationSpecifier(cursor);
  }
  return { specifiers: [...new Set(specifiers)], unresolved: [...new Set(unresolved)] };
}

function loadApprovals(approvalsPath = path.join(ROOT, 'scripts/qa/test-execution-approvals.json'), root = ROOT) {
  const realRoot = fs.realpathSync(root);
  const abs = path.resolve(approvalsPath);
  const relative = path.relative(realRoot, abs);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('APROVACOES_FORA_DA_RAIZ');
  const parsed = JSON.parse(readRegularFile(realRoot, relative.split(path.sep).join('/')).toString('utf8'));
  if (!parsed || typeof parsed.approvals !== 'object' || Array.isArray(parsed.approvals)) {
    throw new Error('APROVACOES_INVALIDAS');
  }
  return parsed.approvals;
}

function approvalFor(approvals, rel, bytes, errors, unapproved) {
  const entry = approvals[rel];
  const currentHash = sha256(bytes);
  const source = bytes.toString('utf8');
  if (!Buffer.from(source, 'utf8').equals(bytes)) {
    errors.push({ path: rel, reason: 'FONTE_UTF8_INVALIDA' });
    unapproved.push({ path: rel, reason: 'FONTE_UTF8_INVALIDA' });
    return { hash: currentHash, approved: false };
  }
  const currentApprovalHash = approvalSha256(source);
  if (!entry || !HASH.test(entry.SHA256 || '')) {
    errors.push({ path: rel, reason: 'APROVACAO_AUSENTE_OU_INVALIDA' });
    unapproved.push({ path: rel, reason: 'APROVACAO_AUSENTE_OU_INVALIDA' });
    return { hash: currentHash, approved: false };
  }
  if (entry.SHA256.toLowerCase() !== currentApprovalHash) {
    errors.push({ path: rel, reason: 'HASH_DIVERGENTE' });
    unapproved.push({ path: rel, reason: 'HASH_DIVERGENTE' });
    return { hash: currentHash, approved: false };
  }
  return { hash: currentHash, approved: true };
}

function manifestApprovalFor(entry, rel, bytes, approvals, errors, unapproved) {
  if (rel.startsWith('tests/')) {
    const approval = approvalFor(approvals, rel, bytes, errors, unapproved);
    if (entry.SHA256 !== undefined && (!HASH.test(entry.SHA256 || '') || entry.SHA256.toLowerCase() !== approval.hash)) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      return { hash: approval.hash, approved: false };
    }
    return approval;
  }
  if (entry.SHA256 !== undefined) {
    const currentHash = sha256(bytes);
    if (!HASH.test(entry.SHA256 || '')) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_INVALIDO' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_INVALIDO' });
      return { hash: currentHash, approved: false };
    }
    if (entry.SHA256.toLowerCase() !== currentHash) {
      errors.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_DIVERGENTE' });
      return { hash: currentHash, approved: false };
    }
    return { hash: currentHash, approved: true };
  }
  const currentHash = sha256(bytes);
  errors.push({ path: rel, reason: 'HASH_MANIFESTO_AUSENTE' });
  unapproved.push({ path: rel, reason: 'HASH_MANIFESTO_AUSENTE' });
  return { hash: currentHash, approved: false };
}

function buildSnapshot(manifest, options = {}) {
  const root = path.resolve(options.root || ROOT);
  const realRoot = fs.realpathSync(root);
  const gitBacked = fs.existsSync(path.join(realRoot, '.git'));
  let headTree = options.headTree;
  let liveIdentity = null;
  if (gitBacked) {
    liveIdentity = readGitIdentity(realRoot);
    headTree = readHeadTree(realRoot, liveIdentity.head);
  }
  const approvals = loadApprovals(options.approvalsPath || path.join(root, 'scripts/qa/test-execution-approvals.json'), realRoot);
  const files = Object.create(null);
  const dependencies = Object.create(null);
  const unapproved = [];
  const dynamicApprovals = [];
  const errors = [];
  const processed = new Set();
  const queue = [];
  const entries = Array.isArray(manifest?.files) ? manifest.files : [];

  if (gitBacked) {
    if (liveIdentity.head !== options.actualHead) errors.push({ path: '<manifest>', reason: 'HEAD_REAL_DIVERGENTE' });
    if (liveIdentity.branch !== options.actualBranch) errors.push({ path: '<manifest>', reason: 'BRANCH_REAL_DIVERGENTE' });
  }

  if (!HEAD.test(manifest?.head || '')) errors.push({ path: '<manifest>', reason: 'HEAD_INVALIDO' });
  if (!HEAD.test(options.actualHead || '')) errors.push({ path: '<manifest>', reason: 'HEAD_REAL_AUSENTE_OU_INVALIDO' });
  else if (manifest.head !== options.actualHead) errors.push({ path: '<manifest>', reason: 'HEAD_DIVERGENTE' });
  if (typeof manifest?.branch !== 'string' || !manifest.branch.trim()) errors.push({ path: '<manifest>', reason: 'BRANCH_AUSENTE' });
  if (typeof options.actualBranch !== 'string' || !options.actualBranch.trim()) errors.push({ path: '<manifest>', reason: 'BRANCH_REAL_AUSENTE' });
  else if (manifest.branch !== options.actualBranch) errors.push({ path: '<manifest>', reason: 'BRANCH_DIVERGENTE' });
  if (!(headTree instanceof Map)) errors.push({ path: '<manifest>', reason: 'ARVORE_HEAD_AUSENTE' });
  if (!entries.length) errors.push({ path: '<manifest>', reason: 'MANIFESTO_VAZIO' });

  const seen = new Set();
  for (const entry of entries) {
    if (!entry || typeof entry.path !== 'string' || !entry.path.trim() || entry.path.includes('\\') || entry.path.includes('\0') || path.posix.isAbsolute(entry.path) || path.win32.isAbsolute(entry.path) || entry.path.split('/').some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
      errors.push({ path: entry?.path || '', reason: 'CAMINHO_INVALIDO' });
      continue;
    }
    if (entry.readonly !== true) errors.push({ path: entry.path, reason: 'ARQUIVO_DEVE_SER_SOMENTE_LEITURA' });
    if (entry.kind !== undefined && entry.kind !== 'browser-asset' && entry.kind !== 'derived-artifact') errors.push({ path: entry.path, reason: 'KIND_DESCONHECIDO' });
    if (entry.kind === 'browser-asset' && /^(tests|scripts)\//.test(entry.path)) errors.push({ path: entry.path, reason: 'BROWSER_ASSET_EM_CAMINHO_NODE' });
    if (entry.kind === 'derived-artifact') {
      const derivedOutputs = options.derived && options.derived.outputs;
      if (!derivedOutputs || !Object.prototype.hasOwnProperty.call(derivedOutputs, entry.path)) errors.push({ path: entry.path, reason: 'DERIVADO_NAO_DECLARADO' });
      else if (entry.SHA256 !== undefined && String(entry.SHA256).toLowerCase() !== derivedOutputs[entry.path]) errors.push({ path: entry.path, reason: 'DERIVADO_HASH_MANIFESTO_DIVERGENTE' });
      if (!entry.path.startsWith('modern/dist/')) errors.push({ path: entry.path, reason: 'DERIVADO_FORA_DE_MODERN_DIST' });
    }
    const abs = path.resolve(root, entry.path);
    if (!isWithinRoot(abs, root)) {
      errors.push({ path: entry.path, reason: 'FORA_DA_RAIZ' });
      continue;
    }
    const rel = relPosix(abs, root);
    const duplicateKey = process.platform === 'win32' ? rel.toLowerCase() : rel;
    if (seen.has(duplicateKey)) {
      errors.push({ path: rel, reason: 'CAMINHO_DUPLICADO' });
      continue;
    }
    seen.add(duplicateKey);
    queue.push({ abs, rel, rootFile: true, origin: '<manifest>', manifestEntry: entry, derivedArtifact: entry.kind === 'derived-artifact' });
  }

  while (queue.length) {
    const item = queue.shift();
    if (processed.has(item.abs)) continue;
    processed.add(item.abs);
    let bytes;
    try {
      bytes = item.derivedArtifact ? readRegularFile(options.derivedRoot, item.rel) : readRegularFile(realRoot, item.rel);
    } catch (error) {
      errors.push({ path: item.rel, reason: error.code === 'ENOENT' ? 'NAO_ENCONTRADO' : (error.message || 'LEITURA_NEGADA') });
      if (!item.rootFile) dependencies[item.origin].push({ path: item.rel, reason: error.message || 'LEITURA_NEGADA' });
      continue;
    }

    let approval;
    let headMatches = true;
    if (item.derivedArtifact) {
      const derivedHash = sha256(bytes);
      const declared = options.derived && options.derived.outputs ? options.derived.outputs[item.rel] : undefined;
      approval = { hash: derivedHash, approved: declared === derivedHash };
      if (!approval.approved) {
        errors.push({ path: item.rel, reason: 'DERIVADO_HASH_DIVERGENTE' });
        unapproved.push({ path: item.rel, reason: 'DERIVADO_HASH_DIVERGENTE' });
      }
      headMatches = approval.approved;
    } else {
      approval = item.rootFile
        ? manifestApprovalFor(item.manifestEntry, item.rel, bytes, approvals, errors, unapproved)
        : approvalFor(approvals, item.rel, bytes, errors, unapproved);
    }
    const expected = item.derivedArtifact ? null : (headTree instanceof Map ? headTree.get(item.rel) : null);
    if (item.derivedArtifact) {
      // verificado acima contra o manifesto derivado; não existe blob no HEAD para arquivo ignorado
    } else if (!expected || expected.type !== 'blob' || !['100644', '100755'].includes(expected.mode)) {
      const reason = 'ARQUIVO_AUSENTE_NA_ARVORE_HEAD';
      errors.push({ path: item.rel, reason });
      unapproved.push({ path: item.rel, reason });
      headMatches = false;
    } else {
      if (!matchesHeadBlob(bytes, expected)) {
        const reason = 'BLOB_DIVERGENTE_DA_ARVORE_HEAD';
        errors.push({ path: item.rel, reason });
        unapproved.push({ path: item.rel, reason });
        headMatches = false;
      }
    }
    const record = {
      sha256: approval.hash,
      bytes: bytes.length,
      readonly: true,
      aprovado: approval.approved && headMatches,
      hashAprovadoConferido: approval.approved && headMatches,
      contentBase64: bytes.toString('base64'),
    };
    if (item.rootFile) files[item.rel] = record;
    else dependencies[item.origin].push({ path: item.rel, ...record });

    // Ativo de navegador (kind: browser-asset): servido ao Chromium do guest, nunca executado pelo Node.
    // Recebe verificação de bytes, hash aprovado e blob do HEAD; não passa pela análise de módulos Node.
    if (item.rootFile && (item.manifestEntry.kind === 'browser-asset' || item.derivedArtifact)) continue;

    const source = bytes.toString('utf8');
    if (!Buffer.from(source, 'utf8').equals(bytes)) {
      errors.push({ path: item.rel, reason: 'FONTE_UTF8_INVALIDA' });
      continue;
    }
    let imports;
    try {
      imports = scanModuleSpecifiers(source);
    } catch {
      errors.push({ path: item.rel, reason: 'ANALISE_DE_FONTE_FALHOU' });
      continue;
    }
    // Exceção estreita e vinculada ao hash: somente arquivo com aprovação individual vigente pode declarar
    // motivos dinâmicos (DYNAMIC_REASONS_APPROVED) e dependências externas fixadas (PINNED_DEPENDENCIES).
    const approvedEntry = approval.approved ? (approvals[item.rel] || {}) : {};
    const approvedDynamic = Array.isArray(approvedEntry.DYNAMIC_REASONS_APPROVED) ? approvedEntry.DYNAMIC_REASONS_APPROVED : [];
    const pinned = approvedEntry.PINNED_DEPENDENCIES && typeof approvedEntry.PINNED_DEPENDENCIES === 'object' ? approvedEntry.PINNED_DEPENDENCIES : {};
    for (const reason of imports.unresolved) {
      if (approvedDynamic.includes(reason)) {
        dynamicApprovals.push({ path: item.rel, reason });
        continue;
      }
      const finding = { path: item.rel, reason };
      errors.push(finding);
      if (!item.rootFile) dependencies[item.origin].push(finding);
    }
    const localSpecs = new Set();
    for (const specifier of imports.specifiers) {
      if (specifier.startsWith('./') || specifier.startsWith('../')) localSpecs.add(specifier);
      else if (Object.prototype.hasOwnProperty.call(pinned, specifier)) dynamicApprovals.push({ path: item.rel, dependency: specifier, pinnedVersion: pinned[specifier].version || null });
      else if (!isBuiltin(specifier)) {
        const finding = { path: item.rel, dependency: specifier, reason: 'DEPENDENCIA_EXTERNA_NAO_PINADA' };
        errors.push(finding);
        if (!item.rootFile) dependencies[item.origin].push(finding);
      }
    }

    dependencies[item.rel] = dependencies[item.rel] || [];
    for (const specifier of localSpecs) {
      // Resolução no estilo Node: caminho exato, depois extensões .js/.cjs/.mjs e index.js (somente arquivo regular).
      const base = path.resolve(path.dirname(item.abs), specifier);
      const depAbs = [base, base + '.js', base + '.cjs', base + '.mjs', path.join(base, 'index.js')]
        .find(candidate => { try { return fs.statSync(candidate).isFile(); } catch { return false; } }) || base;
      if (!isWithinRoot(depAbs, realRoot)) {
        const finding = { path: specifier, reason: 'DEPENDENCIA_FORA_DA_RAIZ' };
        dependencies[item.rel].push(finding);
        errors.push({ path: item.rel, ...finding });
        continue;
      }
      const depRel = relPosix(depAbs, realRoot);
      dependencies[item.rel].push({ path: depRel, pending: true });
      queue.push({ abs: depAbs, rel: depRel, rootFile: false, origin: item.rel });
    }
  }

  for (const list of Object.values(dependencies)) {
    for (const dep of list) {
      if (dep.pending) {
        const payload = files[dep.path] || Object.values(dependencies).flat().find(x => x.path === dep.path && x.contentBase64);
        const record = payload || {};
        Object.assign(dep, record);
        delete dep.pending;
        if (!record.contentBase64) {
          dep.reason = 'DEPENDENCIA_NAO_RESOLVIDA';
          errors.push({ path: dep.path, reason: dep.reason });
        }
      }
    }
  }

  // Artefato derivado: o build deve ser do mesmo HEAD, as fontes devem ser os blobs do HEAD e nenhuma saída pode ficar de fora.
  if (options.derived) {
    const derived = options.derived;
    if (derived.head !== manifest?.head) errors.push({ path: '<derivado>', reason: 'DERIVADO_HEAD_DIVERGENTE' });
    for (const [src, oid] of Object.entries(derived.sources || {})) {
      const treeEntry = headTree instanceof Map ? headTree.get(src) : null;
      if (!treeEntry || treeEntry.oid !== oid) errors.push({ path: src, reason: 'DERIVADO_FONTE_DIVERGENTE_DO_HEAD' });
    }
    const included = new Set(entries.filter(e => e && e.kind === 'derived-artifact').map(e => e.path));
    for (const out of Object.keys(derived.outputs || {})) {
      if (!included.has(out)) errors.push({ path: out, reason: 'DERIVADO_SAIDA_NAO_INCLUIDA' });
    }
  }

  const executable = entries.length > 0 && HEAD.test(manifest?.head || '') && errors.length === 0 && unapproved.length === 0;
  const snapshot = {
    generatedAt: options.generatedAt || new Date().toISOString(),
    head: manifest?.head || '',
    branch: manifest?.branch || '',
    runtime: 'node',
    node: options.nodeVersion || process.version,
    policy: 'fail-closed',
    isolamento: { redeExterna: 'somente-configuracao-wsb', processoHost: 'nao-executado' },
    toctou: 'hash-dos-bytes-copiados; leitura-segura-com-validacao-de-caminho',
    executavel: executable,
    files,
    dependencies,
    dependenciasNaoAprovadas: unapproved,
    aprovacoesDinamicas: dynamicApprovals,
    erros: errors,
  };
  const result = { ...snapshot, integridade: snapshotIntegrity(snapshot) };
  const sourceHashes = new Map();
  const remember = (rel, record) => {
    if (record?.contentBase64) sourceHashes.set(rel, record.sha256);
  };
  for (const [rel, record] of Object.entries(files)) remember(rel, record);
  for (const list of Object.values(dependencies)) for (const record of list) if (record.contentBase64) remember(record.path, record);
  freezeSnapshot(result);
  snapshotProofs.set(result, {
    integrity: result.integridade,
    root: realRoot,
    head: options.actualHead || '',
    branch: options.actualBranch || '',
    gitBacked,
    sourceHashes,
    derivedRoot: options.derivedRoot ? fs.realpathSync(options.derivedRoot) : null,
    derivedPaths: new Set(Object.keys((options.derived && options.derived.outputs) || {})),
    headTree: new Map([...(headTree instanceof Map ? headTree : new Map())]
      .map(([rel, entry]) => [rel, { ...entry }])),
  });
  return result;
}

function snapshotIntegrity(snapshot) {
  // Checksum de consistencia, nao assinatura. A confianca do executor vem do blob do HEAD e da aprovacao individual do teste.
  return sha256(Buffer.from(JSON.stringify({
    generatedAt: snapshot.generatedAt,
    head: snapshot.head || '',
    branch: snapshot.branch || '',
    runtime: snapshot.runtime,
    node: snapshot.node,
    policy: snapshot.policy,
    isolamento: snapshot.isolamento,
    toctou: snapshot.toctou,
    executavel: snapshot.executavel,
    files: snapshot.files,
    dependencies: snapshot.dependencies,
    dependenciasNaoAprovadas: snapshot.dependenciasNaoAprovadas,
    erros: snapshot.erros,
  }), 'utf8'));
}

function freezeSnapshot(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freezeSnapshot(child);
  return Object.freeze(value);
}

function assertSafeDirectory(dir, root, { allowNonEmpty = false } = {}) {
  const realRoot = fs.realpathSync(root);
  const abs = path.resolve(dir);
  if (!isWithinRoot(abs, realRoot)) throw new Error('DESTINO_FORA_DA_RAIZ');
  let current = realRoot;
  for (const segment of path.relative(realRoot, abs).split(path.sep)) {
    current = path.join(current, segment);
    if (fs.existsSync(current)) {
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('DIRETORIO_DESTINO_INVALIDO');
      const real = fs.realpathSync(current);
      if (!isWithinRoot(real, realRoot)) throw new Error('DIRETORIO_DESTINO_FORA_DA_RAIZ');
    } else {
      fs.mkdirSync(current);
    }
  }
  if (!allowNonEmpty && fs.readdirSync(abs).length) throw new Error('DIRETORIO_DESTINO_NAO_VAZIO');
  return abs;
}

function materializeSnapshot(snapshot, targetDir, root = ROOT) {
  if (!snapshot || snapshot.policy !== 'fail-closed' || !HEAD.test(snapshot.head || '') || typeof snapshot.branch !== 'string' || !snapshot.branch.trim() || snapshot.executavel !== true || !Array.isArray(snapshot.erros) || snapshot.erros.length || !Array.isArray(snapshot.dependenciasNaoAprovadas) || snapshot.dependenciasNaoAprovadas.length) {
    throw new Error('SNAPSHOT_NAO_EXECUTAVEL');
  }
  if (!HASH.test(snapshot.integridade || '') || snapshotIntegrity(snapshot) !== snapshot.integridade) throw new Error('INTEGRIDADE_DO_SNAPSHOT_INVALIDA');
  const proof = snapshotProofs.get(snapshot);
  if (!proof || proof.integrity !== snapshot.integridade || fs.realpathSync(root) !== proof.root
    || proof.head !== snapshot.head || proof.branch !== snapshot.branch) throw new Error('SNAPSHOT_PROVENIENCIA_INVALIDA');
  if (proof.gitBacked) {
    const liveIdentity = readGitIdentity(proof.root);
    if (liveIdentity.head !== proof.head || liveIdentity.branch !== proof.branch) throw new Error('SNAPSHOT_GIT_DIVERGENTE');
  }
  const entries = [];
  for (const [rel, record] of Object.entries(snapshot.files)) entries.push([rel, record]);
  for (const list of Object.values(snapshot.dependencies)) {
    for (const record of list) if (record.contentBase64) entries.push([record.path, record]);
  }
  const unique = new Map();
  for (const [rel, record] of entries) {
    const existing = unique.get(rel);
    if (existing && (existing.sha256 !== record.sha256 || existing.contentBase64 !== record.contentBase64)) throw new Error('SNAPSHOT_PATH_CONFLICT');
    unique.set(rel, record);
  }
  if (unique.size !== proof.sourceHashes.size) throw new Error('SNAPSHOT_PROVENIENCIA_INVALIDA');
  for (const [rel, record] of unique) {
    const expectedHash = proof.sourceHashes.get(rel);
    if (!expectedHash || expectedHash !== record.sha256) throw new Error('SNAPSHOT_PROVENIENCIA_INVALIDA');
    // Artefato derivado: a fonte é a raiz de reconstrução verificada, comparada por hash (não há blob no HEAD).
    const isDerivedRecord = proof.derivedPaths && proof.derivedPaths.has(rel);
    let source;
    try {
      source = readRegularFile(isDerivedRecord ? proof.derivedRoot : proof.root, rel);
    } catch {
      throw new Error(isDerivedRecord ? 'DERIVADO_FONTE_AUSENTE' : 'SNAPSHOT_FONTE_DIVERGENTE');
    }
    if (isDerivedRecord) {
      if (sha256(source) !== expectedHash) throw new Error('DERIVADO_FONTE_DIVERGENTE');
    } else {
      const expectedBlob = proof.headTree.get(rel);
      if (sha256(source) !== expectedHash || !expectedBlob || !matchesHeadBlob(source, expectedBlob)) throw new Error('SNAPSHOT_FONTE_DIVERGENTE');
    }
  }
  if (unique.has('snapshot.json') || unique.has('.qa-snapshot.json')) throw new Error('SNAPSHOT_METADATA_PATH_CONFLICT');
  const target = assertSafeDirectory(targetDir, path.resolve(root));
  assertSafeDirectory(target, root);
  for (const [rel, record] of unique) {
    const bytes = Buffer.from(record.contentBase64, 'base64');
    if (bytes.length !== record.bytes || sha256(bytes) !== record.sha256) throw new Error('HASH_DE_SNAPSHOT_INVALIDO');
    const dest = path.resolve(target, rel);
    if (!isWithinRoot(dest, target)) throw new Error('DESTINO_DE_ARQUIVO_FORA_DO_SNAPSHOT');
    const parent = path.dirname(dest);
    const relativeParent = path.relative(target, parent);
    let current = target;
    if (relativeParent) {
      for (const segment of relativeParent.split(path.sep)) {
        current = path.join(current, segment);
        if (fs.existsSync(current)) {
          const stat = fs.lstatSync(current);
          if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('DIRETORIO_INTERNO_INVALIDO');
        } else {
          fs.mkdirSync(current);
        }
      }
    }
    fs.writeFileSync(dest, bytes, { flag: 'wx' });
  }
  const snapshotPath = path.join(target, 'snapshot.json');
  const snapshotBytes = Buffer.from(JSON.stringify(snapshot, null, 2) + '\n', 'utf8');
  const snapshotFd = fs.openSync(snapshotPath, 'wx', 0o600);
  try { fs.writeFileSync(snapshotFd, snapshotBytes); fs.fsyncSync(snapshotFd); } finally { fs.closeSync(snapshotFd); }
  const manifestPath = path.join(target, '.qa-snapshot.json');
  fs.writeFileSync(manifestPath, JSON.stringify({ head: snapshot.head, branch: snapshot.branch, integridade: snapshot.integridade }, null, 2) + '\n', { flag: 'wx' });
  return target;
}

function main() {
  const [manifestoPath, saidaDir] = process.argv.slice(2);
  if (!manifestoPath || !saidaDir || process.argv.length !== 4) {
    throw new Error('USO: node scripts/qa/snapshot-sanitizer.js <manifesto.json> <pasta-evidence>');
  }
  const manifestAbs = path.resolve(ROOT, manifestoPath);
  const evidenceDir = path.resolve(ROOT, saidaDir);
  const expectedEvidenceDir = path.resolve(ROOT, '.qa-state/sandbox-executor/evidence');
  if (manifestAbs !== path.resolve(ROOT, '.qa-state/sandbox-executor/manifesto-entrada.json')) throw new Error('MANIFESTO_FORA_DO_DESTINO_APROVADO');
  if (evidenceDir !== expectedEvidenceDir) throw new Error('SAIDA_FORA_DO_DESTINO_APROVADO');

  const manifestBytes = readRegularFile(ROOT, path.relative(ROOT, manifestAbs).split(path.sep).join('/'));
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  const actualHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const actualBranch = execFileSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const headTree = readHeadTree(ROOT, actualHead);
  // Artefatos derivados (modern/dist): só entram com manifesto derivado do mesmo HEAD e bytes íntegros na raiz de reconstrução.
  const derivedManifestPath = path.join(ROOT, '.qa-state/sandbox-executor/derived-manifest.json');
  let derived = null;
  let derivedRoot = null;
  if (fs.existsSync(derivedManifestPath)) {
    const { verifyDerivedDir } = require('./derived-build.js');
    derived = JSON.parse(fs.readFileSync(derivedManifestPath, 'utf8'));
    derivedRoot = path.join(ROOT, '.qa-state/derived-build', actualHead.slice(0, 12));
    const derivedReasons = verifyDerivedDir(derived, derivedRoot);
    if (derivedReasons.length) throw new Error('DERIVADO_INVALIDO: ' + derivedReasons.join(', '));
  }
  const snapshot = buildSnapshot(manifest, { actualHead, actualBranch, headTree, nodeVersion: process.version, derived, derivedRoot });
  console.log(JSON.stringify({ pastaSaida: saidaDir, arquivos: Object.keys(snapshot.files).length, dependenciasNaoAprovadas: snapshot.dependenciasNaoAprovadas.length, erros: snapshot.erros.length, executavel: snapshot.executavel, integridade: snapshot.integridade }));
  if (!snapshot.executavel) {
    process.exitCode = 1;
    return;
  }
  const outputAbs = path.join(evidenceDir, `snapshot-${snapshot.integridade.slice(0, 12)}.json`);
  if (fs.existsSync(outputAbs)) throw new Error('SAIDA_EXISTENTE_PRESERVADA');

  const snapshotDir = path.join(ROOT, '.qa-state/sandbox-executor', `snapshot-${snapshot.integridade.slice(0, 12)}`);
  const resultDir = path.join(ROOT, '.qa-state/sandbox-executor', `evidence-write-${snapshot.integridade.slice(0, 12)}`);
  assertSafeDirectory(evidenceDir, ROOT, { allowNonEmpty: true });
  if (fs.existsSync(snapshotDir)) throw new Error('SNAPSHOT_EXISTENTE_PRESERVADO');
  if (fs.existsSync(resultDir)) throw new Error('PASTA_DE_EVIDENCIAS_EXISTENTE_PRESERVADA');
  const tempDir = path.join(ROOT, '.qa-state/sandbox-executor', `.snapshot-tmp-${process.pid}-${crypto.randomBytes(8).toString('hex')}`);
  materializeSnapshot(snapshot, tempDir, ROOT);
  fs.renameSync(tempDir, snapshotDir);
  assertSafeDirectory(resultDir, ROOT);
  const tempSuffix = `.tmp-${process.pid}-${crypto.randomBytes(8).toString('hex')}`;
  const tempOutput = outputAbs + tempSuffix;
  const outputTempFd = fs.openSync(tempOutput, 'wx', 0o600);
  try { fs.writeFileSync(outputTempFd, JSON.stringify(snapshot, null, 2) + '\n', 'utf8'); fs.fsyncSync(outputTempFd); } finally { fs.closeSync(outputTempFd); }
  fs.linkSync(tempOutput, outputAbs);
  fs.unlinkSync(tempOutput);
}

if (require.main === module) {
  try { main(); } catch (error) { console.error(error.message || error); process.exitCode = 1; }
}

module.exports = { buildSnapshot, snapshotIntegrity, sha256, gitBlobHash, matchesHeadBlob, readHeadTree, relPosix, isWithinRoot, loadApprovals, materializeSnapshot };
