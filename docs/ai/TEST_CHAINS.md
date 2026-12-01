# Cadeias de teste (SM189.79A.1)

Fonte de contagens e classificação: `docs/ai/TEST_INVENTORY.json` e `.md`, gerados por `scripts/qa/test-inventory.js`.

## Gate oficial: `npm test`

- Finalidade: gate principal. No plano atual, contém 190 arquivos únicos, incluindo `dividends-visual-refinement.test.js`, script gerado com asserts executados diretamente.
- Pré-requisitos: Node, dependências instaladas, Chrome/Edge para os testes de navegador.
- Execução: sequencial para navegador (`--test-concurrency=1`).
- Não alterado nesta rodada.

## Cadeia complementar: `npm run test:complementar`

- Comando: `node scripts/qa/run-complementary.js`.
- Finalidade: fila complementar listada em `scripts/qa/complementary-chain.json` (243 arquivos no estado atual). Esses arquivos não são disparados pelo plano atual de `npm test`.
- Pré-requisitos: os mesmos de `npm test`. Não usa rede externa nem credenciais; navegador apenas contra servidor local.
- Execução: um arquivo por vez, sequencial. Falha se qualquer arquivo não passar.
- Não repete arquivos da cadeia oficial.
- Tempo: alto (dezenas de minutos). Executar como etapa separada do gate local completo.
- Critério: todos os arquivos listados passam. Falhas ativas (categoria F) não entram nesta cadeia para manter a execução verde.

## Escopos e estado verificado em 2026-11-29

- `npm test`: 31 invocações e 190 arquivos únicos. O plano e o inventário atual têm correspondência 190/190, sem duplicidade nem omissão.
- O inventário amplo anterior registra 48 scripts e 268 arquivos. Esse escopo é independente e não pode ser reduzido aos 31/190 do `npm test`.
- A cadeia complementar atual contém 243 arquivos e não sobrepõe os 190 do plano `npm test`.
- Há 21 scripts `test:*` fora de `npm test`, além do dispatcher complementar; quatro usam Firebase Emulator: `test:auth-emulator`, `test:auth-access-emulator`, `test:sm189-37-qa-rules` e `test:m594-real-rules-emulator`. `test:import-xlsx` também permanece separado.
- O inventário regenerado não recebeu arquivo de resultados nesta etapa. Seus 318 itens `G` significam não classificados/sem resultado atual, não PASS nem suítes executadas. Nenhum teste protegido foi executado no host.
- A divergência anterior era somente de classificação: o arquivo gerado `dividends-visual-refinement.test.js` é executado pelo `npm test`, contém asserts e runner próprios, mas não usa `node:test`. A fonte do inventário agora exige decisão `generated-chain`, alcance pela cadeia e sinais do runner/asserts para classificá-lo como teste.

## Fora de cadeia: categorias não executadas

- Os arquivos de emulador, falhas, helpers, sondas e demais suites fora do plano precisam seguir suas filas e gates próprios. A classificação atual sem resultados está em `docs/ai/TEST_INVENTORY.json`; não inferir PASS de ausência de falha registrada.

## Números de referência

- Inventário atual: 583 caminhos = 520 testes + 63 auxiliares.
- Plano oficial `npm test`: 190 arquivos; cadeia complementar: 243 arquivos; scripts auxiliares `test:*`: 21 além da cadeia complementar.
- Os totais antigos de 545/485/60 e categorias B/C/F/E pertencem a outro snapshot e não certificam esta worktree.
