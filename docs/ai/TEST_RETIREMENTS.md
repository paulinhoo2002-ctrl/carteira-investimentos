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
