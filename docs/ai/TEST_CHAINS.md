# Cadeias de teste (SM189.79A.1)

Fonte de contagens e classificação: `docs/ai/TEST_INVENTORY.json` e `.md`, gerados por `scripts/qa/test-inventory.js`.

## Gate oficial: `npm test`

- Finalidade: gate principal. Contém todos os arquivos da categoria A (189 entradas, incluindo `dividends-visual-refinement.test.js`, script gerado executado diretamente).
- Pré-requisitos: Node, dependências instaladas, Chrome/Edge para os testes de navegador.
- Execução: sequencial para navegador (`--test-concurrency=1`).
- Não alterado nesta rodada.

## Cadeia complementar: `npm run test:complementar`

- Comando: `node scripts/qa/run-complementary.js`.
- Finalidade: testes ativos aprovados fora de `npm test` (categoria B, 241 arquivos), listados em `scripts/qa/complementary-chain.json`.
- Pré-requisitos: os mesmos de `npm test`. Não usa rede externa nem credenciais; navegador apenas contra servidor local.
- Execução: um arquivo por vez, sequencial. Falha se qualquer arquivo não passar.
- Não repete arquivos da cadeia oficial.
- Tempo: alto (dezenas de minutos). Executar como etapa separada do gate local completo.
- Critério: todos os arquivos listados passam. Falhas ativas (categoria F) não entram nesta cadeia para manter a execução verde.

## Fora de cadeia: categorias não executadas

- C (7 arquivos): dependem do emulador Firebase, não instalado. Exigem `firebase-tools` e autorização para instalar. Não executados localmente. Motivo por arquivo em `test-inventory-decisions.json`.
- E (63): helpers, fixtures e sondas manuais (`_probe-*`, `qa-probes`). Não são gates.
- F (45): falhas ativas, agrupadas em `docs/ai/TEST_FAILURE_ANALYSIS.json`. Permanecem ativas e não são transferidas para cadeia opcional.
- D: nenhum arquivo. Classificar como histórico exige equivalência comprovada e nenhuma foi registrada.

## Números de referência

- Total de arquivos: 545 = 485 de teste + 60 auxiliares.
- Testes fora da cadeia oficial: 297 = 241 (B) + 7 (C) + 45 (F) + 4 (E).
- `UNCLASSIFIED_FILES=0`.
