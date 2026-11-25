# SM189.79A.1 — Diferença de R$ 4.575,00 em Rentabilidade (fixture noquotes)

Status: DEFEITO FINANCEIRO DE APRESENTAÇÃO CONFIRMADO, NÃO CORRIGIDO. Exige autorização específica do owner para alterar a semântica.

## Evidência reproduzível

Sonda somente leitura, servidor local, fixture sintética `applyRichFixture` com `S.quotes = {}`, tela `rentabilidade`, viewport 1366. Resultados (ocorrências do valor R$ 4.575,00 no DOM):

| Checkpoint | Ocorrências | Onde |
|---|---|---|
| 28d43c7 | 1 | Cartão "Inteligência de patrimônio" (série de valor "+ R$ 4.575,00") |
| 45ad4dd | 2 | + `dd` "Resultado não realizado — Somente posições com cotação conhecida" |
| HEAD | 2 | igual a 45ad4dd |

Chip "Resultado não realizado" no topo da mesma tela, nos três checkpoints: exibe indisponível (`—`) com `S.quotes = {}`.

Sonda: `C:/Projetos/_mission-logs/sm189-79a/rent-probe.js` (resultado em `rent-probe.json`).

## Primeiro commit responsável

`3b00ccb` (fix(fase-sm189-77): persistência recuperável, sincronização separada e IRPF informativo) introduziu a seção "Resultado por venda" (`rentRealizedSectionHtml`) com a linha `Resultado não realizado` e o valor calculado a partir de `asset.current_price`.

## Origem do valor e causa

- `rentRealizedSectionHtml` (index.html, HEAD ~linha 39426) calcula `unrealized = Σ qty·(current_price − avg_price)` por posição, usando **`a.current_price` do ativo, não a disponibilidade de cotação em `S.quotes`**.
- A fixture `noquotes` zera `S.quotes` mas mantém `current_price` nos ativos. Por isso o cálculo produz R$ 4.575,00.
- A nota exibida diz "Somente posições com cotação conhecida", o que não é verdade nesse estado: a cotação é desconhecida em `S.quotes`.
- O chip da mesma tela usa `model.portfolio.unrealizedResult`, que nesse estado é indisponível. Duas fontes para a mesma grandeza, com respostas contraditórias.

## Classificação

- Não é duplicação visual: o valor aparece uma única vez na seção de resultado por venda.
- Não é valor aprovado no checkpoint 28d43c7: a linha não existia.
- É inconsistência de fonte e de rótulo: o valor exibido não é comprovadamente correto quando a cotação não está disponível. Severidade ALTA (apresentação de resultado financeiro).
- Não há evidência de alteração de fórmula de rentabilidade; a diferença está na escolha da fonte e no rótulo.

## Proposta de correção (não aplicada)

1. Fazer `rentRealizedSectionHtml` usar a mesma fonte do chip (`model.portfolio.unrealizedResult`), exibindo indisponível quando faltar cotação.
2. Ajustar a nota para refletir a disponibilidade real, sem afirmar "cotação conhecida" sem prova.
3. Atualizar o golden de `noquotes` somente após aprovação específica do owner.

Não alterar golden nem fórmula sem essa autorização.
