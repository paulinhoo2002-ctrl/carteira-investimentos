'use strict';
// Política de escrita do golden financeiro (SM189.79A.3 — proteção contra regeneração acidental).
// Padrão: somente leitura (dry-run). Escrita exige a opção explícita --write.
// Quando o conteúdo gerado difere do arquivo existente e a escrita não foi solicitada, a operação é recusada
// com código de saída distinto, para que um comando acidental seja detectado e não altere o golden.

function hasFlag(args, name) {
  return Array.isArray(args) && args.includes(name);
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

module.exports = { planGoldenWrite };
