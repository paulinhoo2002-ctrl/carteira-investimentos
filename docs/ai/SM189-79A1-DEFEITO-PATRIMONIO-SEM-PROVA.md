# SM189.79A.1 — Defeito independente: patrimônio usa preço sem procedência

Status: CONFIRMADO E DOCUMENTADO. Não corrigido nesta missão (contrato: não alterar patrimônio, cobertura geral ou outros indicadores sem autorização específica).

## Evidência

Sonda somente leitura `cx-probe.js` (logs em `C:/Projetos/_mission-logs/sm189-79a/cx-probe.json`), fixture rica, estado `noquotes` (`S.quotes = {}`):

| Árvore | `cx().tC` (patrimônio atual) | `cx().tI` |
|---|---|---|
| 45ad4dd (baseline) | 82.557 | 77.982 |
| worktree (rodada 2) | 82.557 | 77.982 |

Na mesma tela, o chip "Resultado não realizado" mostra `Indisponível` (procedência ausente). O patrimônio de R$ 82.557,00 inclui as mesmas posições sem prova de preço. Os valores das posições (`current_price`) não têm `quoteSource` nem `quoteStatus` na fixture; `S.quotes` está vazio.

## Campos

- ROOT_CAUSE: `assetMarketValueKnown` (index.html, bloco SM189.77I/K, próximo de `cx()`) considera a posição avaliada quando `qty > 0` e `current_price > 0`. Não verifica procedência de mercado, embora o comentário SM189.77K declare essa intenção. `cx()` soma `assetCurrentValue(a)` para `evaluatedAssets`, então o patrimônio aceita preço armazenado sem origem.
- FINANCIAL_IMPACT: patrimônio atual exibido (R$ 82.557,00 na fixture rica sem cotações) inclui posições sem cotação comprovada. Pelo contrato UNKNOWN != ZERO, o patrimônio deveria ser parcial/indisponível nesse estado. A diferença observada é o próprio patrimônio, não só o resultado. Não quantificada para dados reais.
- AFFECTED_ROUTES: consumidores de `cx()`, incluindo Dashboard (card "Valor das posições"), Rentabilidade (chip "Patrimônio atual") e Relatórios. Medido apenas em Rentabilidade e na chamada de `cx()`. Dashboard e Relatórios não foram medidos nesta rodada.
- SEVERITY: ALTA. Apresenta patrimônio financeiro com base não comprovada, em contradição com o chip de resultado da mesma tela.
- PROPOSED_FIX: aplicar a mesma predicate de procedência do não realizado (`v252HasMarketQuoteProvenance`) em `assetMarketValueKnown`, com autorização específica do owner. Isso altera patrimônio, cobertura e os cartões do Dashboard, e exige atualização de golden com registro BEFORE/AFTER. Fica como item de decisão.

## Relação com a rodada 2

O resultado não realizado usa uma base própria de procedência (`v252CanonicalModel().unrealized`). Patrimônio, cobertura geral, retornos e demais indicadores continuam no cálculo anterior, para cumprir o isolamento autorizado. Por isso a inconsistência patrimônio × não realizado permanece visível no estado `noquotes` e está registrada aqui.
