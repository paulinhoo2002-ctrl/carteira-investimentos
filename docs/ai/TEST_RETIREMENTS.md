# Testes aposentados

Registro de testes removidos do repositório. Teste aposentado NÃO conta como aprovado.

## tests/replace-dividends-integrity.test.js

- Motivo: o teste executa `replace_dividends.py` na raiz do repositório, arquivo que não existe no working tree, em nenhum commit do histórico (`git log --all -- '*replace_dividends*'` vazio), em nenhum worktree/caminho local pesquisado. Falhava com ENOENT antes de qualquer asserção de contrato.
- Evidência de referência: `docs/ai/PROJECT_MEMORY.md` (entrada de 27/08/2026) descreve o script como existente e protetor contra fragmentos; o script não está versionado. Divergência documental registrada aqui.
- Contratos que o teste pretendia proteger:
  1. Aceitar entrada HTML completa.
  2. Recusar entrada fragmentada sem sobrescrever o alvo.
  3. Substituição atômica validada.
- Cobertura equivalente ativa:
  - Parcial: `tests/index-integrity.test.js` verifica os marcadores estruturais de `index.html` (DOCTYPE, html, head, body, `function go(`, `</html>`). Não cobre o comportamento de recusa de entrada fragmentada.
  - Ausente: recusa de fragmento e substituição atômica. Não há teste substituto possível sem o script; criar um script fictício foi vetado.
- Lacuna aberta (P1): proteção contra sobrescrita fragmentada de `index.html` não está implementada nem testada no repositório. Decisão do owner: restaurar a ferramenta (com origem comprovada) ou retirar a menção em `PROJECT_MEMORY.md`.
- Commit responsável: o commit que contém esta remoção (ver `git log -- docs/ai/TEST_RETIREMENTS.md`).
- Inventário: a remoção do arquivo elimina o item na próxima geração de `scripts/qa/test-inventory.js`; regeneração com resultados pendente para o gate.

## Verificação posterior (SM189.79A.3 noturna)

- Evidência técnica: `C:\Projetos\_mission-logs\sm189-79a3\classification\prova-replace-dividends-inexistente.md` — nenhum arquivo rastreado, zero commits em `git log --all` para o caminho, nenhum arquivo no disco (profundidade 4 em C:\Projetos), nenhum script ativo que substitua `index.html` por fragmento (o único escritor de `index.html` é `scripts/qa/fase1a-golden.js`, que grava uma cópia do `git show` de baseline em árvore temporária).
- Conclusão: o mecanismo de recusa de fragmento NÃO existe no repositório. O contrato aplicável não tem implementação; não há mecanismo ativo ao qual um teste substituto possa se aplicar. Não foi criado script fictício.
- Substituto ativo mais próximo: `tests/index-integrity.test.js` (marcadores estruturais do `index.html` versionado).
- Lacuna P1 aberta, decisão do owner: restaurar a ferramenta com origem comprovada, ou remover a menção de `docs/ai/PROJECT_MEMORY.md` (entrada de 27/08/2026), que descreve o script como existente.

## Reconciliação SM189.79A.3 — 2026-11-26

A reconciliação externa `C:\Projetos\_mission-logs\sm189-79a3\classificacao\reconciliacao-fcb99fd.json` registra `tests/replace-dividends-integrity.test.js` em `retired`, separado dos 53 itens resolvidos. A aposentadoria não conta como PASS. Os contratos ausentes continuam sem substituto executável comprovado.
