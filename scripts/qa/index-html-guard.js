'use strict';
// Validador estrutural de index.html (SM189.79A.3). Puro: não lê nem escreve arquivos.
// Detecta fragmento, truncamento, vazio e documento sem o shell da aplicação.
// Limite: não intercepta escritas externas; é verificação antes de commit/teste e defesa adicional.

const MIN_BYTES = 1000000; // documento atual ~2,9 MB; um fragmento de tela de Dividendos é uma pequena fração disso.

function validateIndexHtml(text) {
  const problems = [];
  if (typeof text !== 'string') return ['conteúdo ausente ou não textual'];
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes === 0 || text.trim().length === 0) problems.push('conteúdo vazio');
  else if (bytes < MIN_BYTES) problems.push(`documento pequeno demais (${bytes} bytes < ${MIN_BYTES}): possível fragmento ou truncamento`);
  if (!/^﻿?\s*<!DOCTYPE html>/i.test(text)) problems.push('DOCTYPE ausente no início do documento');
  for (const tag of ['html', 'head', 'body']) {
    if (!new RegExp(`<${tag}\\b`, 'i').test(text)) problems.push(`marcador <${tag}> ausente`);
  }
  const goCount = (text.match(/function\s+go\s*\(/g) || []).length;
  if (goCount !== 1) problems.push(`função go() deve aparecer exatamente uma vez (encontradas: ${goCount})`);
  if (!/<\/html>\s*$/i.test(text)) problems.push('documento não termina em </html> (truncamento provável)');
  return problems;
}

module.exports = { validateIndexHtml, MIN_BYTES };
