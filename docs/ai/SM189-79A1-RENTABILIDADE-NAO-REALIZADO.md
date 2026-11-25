# SM189.79A.1 — Diferença de R$ 4.575,00 em Rentabilidade (fixture noquotes)

Status: DEFEITO FINANCEIRO DE APRESENTAÇÃO CONFIRMADO, NÃO CORRIGIDO. Exige autorização específica do owner para alterar a semântica.

## Evidência reproduzível

Sonda somente leitura, servidor local, fixture sintética `applyRichFixture` com `S.quotes = {}`, tela `rentabilidade`, viewport 1366. Resultados (ocorrências do valor R$ 4.575,00 no DOM):

| Checkpoint | Ocorrências | Onde |
|---|---|---|
| 28d43c7 | 1 | Cartão "Inteligência de patrimônio" (série de valor "+ R$ 4.575,00") |
| 45ad4dd | 2 | + `dd` "Resultado não realizado — Somente posições com cotação conhecida" |
| HEAD | 2 | igual a 45ad4dd |

Chip "Resultado não realizado" no topo da mesma tela: **correção desta leitura** — com `S.quotes = {}` ele exibe `+ R$ 4.575,00`. A primeira sonda não capturou o texto porque o chip estava fragmentado; a afirmação original de que ele era indisponível estava errada.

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

## Tentativa de correção nesta rodada (revertida, não entregue)

Evidência do que foi medido (sonda somente leitura em 45ad4dd e HEAD):

- **rich** (cotações presentes): o valor R$ 4.575,00 permanece, com nota "Todas as posições com cotação válida". Coerente com o chip.
- **noquotes**: a versão corrigida mostra Indisponível com "Cobertura incompleta", e o chip concorda. Era o comportamento pretendido.
- **partial** (fixture V17): a versão corrigida mostrou **R$ 4.815,00 como conhecido** com a nota "Todas as posições com cotação válida". O baseline mostra Indisponível com "6 posições sem cotação válida". Regressão financeira: valor conhecido novo, com rótulo falso.

Achados que explicam o problema:

- `v252PerformanceIntelligence()` devolve o HTML da seção, não o modelo. Foi preciso extrair `v252CanonicalModel(engine)` para obter o modelo canônico.
- A regra de origem de preço (`MARKET_QUOTE_SOURCES`, linha ~33511) não é aplicada no modelo canônico. Aplicá-la em `knownAssetValues` altera patrimônio, valores atuais e retornos em todos os estados, o que está fora do escopo autorizado.
- A origem `brapi` é gravada pelo próprio app em `quoteSource` e não consta em `MARKET_QUOTE_SOURCES`. Aplicar a regra sem ela descartaria preços reais de produção.
- O chip e o detalhe, que deveriam usar o mesmo modelo, divergiram no cenário `partial`. A causa ainda não foi isolada. Antes de qualquer nova tentativa, é preciso explicar por que o chip não mostra o mesmo valor que o detalhe nesse estado.

Estado: nada desta tentativa foi commitado. O `HEAD` (`7e596d3`) mantém o comportamento original. O defeito continua aberto e documentado.

Próximo passo proposto: isolar, no estado `partial`, por que o chip e o detalhe calculam valores diferentes a partir do mesmo `v252CanonicalModel`; depois restringir a origem de preço ao resultado não realizado, sem tocar patrimônio, valores atuais ou retornos.
