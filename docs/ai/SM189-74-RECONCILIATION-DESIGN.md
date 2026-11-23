# SM189.74 — Desenho de conciliação Lançamentos × Posição

Status: DESENHO. Nenhuma regra de persistência foi alterada. Mudanças de schema exigem autorização específica do owner.

## 1. Estado atual (verificado no código de `index.html`)

| Pergunta | Resposta verificada |
|---|---|
| Como uma posição é criada? | Por `syncAssetsFromAportes` (agrupa `S.aportes` por ticker) ou por cadastro manual/importação gravando `S.assets` diretamente. |
| Como um lançamento é registrado? | `saveQuickMovement` faz `S.aportes.unshift(reg)` e chama `syncAssetsFromAportes(false,false)` antes de persistir. |
| Há identificador de incorporação? | Não. Só `id` do lançamento e `id` da posição. Nada registra quais lançamentos já estão dentro de uma posição. |
| Posições importadas × calculadas? | Não há campo de origem canônico. Existem `source`, `fixed_source`, `avg_manual`, `quoteSource`, sem distinção de cobertura. |
| Compra, venda e ajuste? | `syncAssetsFromAportes` recalcula a posição inteira a partir de todos os lançamentos, em ordem de data, só quando há cobertura. Ajuste manual é tipo `outro`, neutro. |
| Após salvar e recarregar? | `S.aportes` e `S.assets` são persistidos separadamente. Recarregar não reaplica nada, mas também não sabe se a posição já inclui um lançamento. |
| Evita reaplicar após sincronizar? | Hoje, a proteção é a regra de cobertura: como ela nunca é satisfeita em produção, nenhuma compra é aplicada. |

## 2. Causa raiz

`syncAssetsFromAportes` só incorpora um lançamento à posição quando `hasCompleteCoverage(ticker)` é verdadeiro. Essa função exige `coverageByTicker[ticker]` com histórico `COMPLETE`. Nenhum chamador de produção fornece essa evidência (o padrão é `{}`). Resultado: para todo ticker com lançamentos, a posição anterior é preservada e a compra nova só existe no histórico. Ticker novo não cria posição.

A regra foi introduzida em `20401de`, cujo título fala em bloquear venda sem histórico comprovado. A condição, porém, também bloqueia compras.

## 3. Por que não basta "aplicar as compras"

Aplicar todos os lançamentos sobre a posição antiga é proibido pelo owner. Sem um marcador de incorporação, não há como saber se a posição de 21 ações de SUZB3 já contém a compra de 05/08. Se contém, aplicá-la de novo duplica. Se não contém, deixar de aplicá-la perde compra. Igualdade de quantidade não prova nada, porque a quantidade pode coincidir por acaso.

## 4. Estratégia de reconciliação (desenhada)

Cada posição passa a ter uma **base de conciliação** (`baseline`), que é a prova de quais lançamentos já estão dentro dela:

```
baseline = {
  asOfDate,                       // data-base: a posição representa a carteira até essa data
  quantity, totalCost,            // quantidade e custo na data-base (valores informados e comprovados)
  incorporatedMovementIds: [...], // ids dos lançamentos já contidos na base
  provenance: 'USER_CONFIRMED' | 'IMPORT_SNAPSHOT' | 'OPENING_POSITION_DOCUMENT',
  confirmedAt
}
```

Regras:
1. Lançamento com `id` em `incorporatedMovementIds` é **CONCILIADO**. Não é aplicado de novo. Garante idempotência.
2. Lançamento com data posterior a `asOfDate` e fora da lista é **PENDENTE**. Só entra na posição se houver base comprovada.
3. Sem `baseline`, nenhum lançamento é aplicado sobre posição existente. A posição é preservada e o estado é `PENDING_RECONCILIATION`.
4. Ativo novo (sem posição anterior) pode nascer dos lançamentos confirmados apenas se `historyStart` for comprovado (ex.: primeira operação do ativo na carteira). Caso contrário, `INCOMPLETE_HISTORY`.
5. Venda que excede a quantidade conhecida gera `INCOMPLETE_HISTORY`. Não gera posição negativa.
6. Custo e quantidade calculados com decimal: quantidade com 6 casas, valores monetários em centavos inteiros.

Estados visíveis: `CONSISTENT`, `PENDING_RECONCILIATION`, `INCOMPLETE_HISTORY`, `DIVERGENT`, `UNKNOWN`.

## 5. Proposta de schema (requer autorização)

Não implementado. Mudança em persistência:
- Campo `baseline` em cada posição de `S.assets` (novo, opcional; ausência = sem prova).
- Campo `reconciliationStatus` já existe em `S.aportes` (`PENDING_RECONCILIATION`). Não muda.
- Migração: nenhuma. Posições existentes ficam sem `baseline`, portanto `PENDING_RECONCILIATION`, sem alteração de quantidade.

## 6. Caso SUZB3 sob esta estratégia

- Hoje: posição 21 (custo 899,85), sem `baseline`. Lançamentos 05/08 (21) e 14/08 (15) não estão provados como incorporados.
- Estado correto sem prova: `PENDING_RECONCILIATION`. Posição preservada em 21.
- Se o owner **confirmar** que a base de 21 inclui a compra de 05/08 (`incorporatedMovementIds=[05/08]`), a compra de 14/08 fica pendente e, após confirmação, a posição passa a 36 ações, custo R$ 1.534,80, preço médio R$ 42,63 (aritmética em centavos).
- Esse resultado só é aplicado após a confirmação explícita. Não é inferido.

## 7. Matriz de invariantes

| Invariante | Verificação |
|---|---|
| Compra conciliada não é aplicada de novo | teste `purchase already incorporated` |
| Sincronizar duas vezes não duplica | teste `repeated sync` |
| Sem prova, posição existente é preservada | teste `manual position without baseline` |
| Ativo novo sem histórico comprovado não vira posição completa | teste `new asset unknown history` |
| Venda não gera quantidade negativa | teste `sell exceeds known history` |
| Ausência de dado não vira zero | teste `unknown is not zero` |
| Valores monetários em centavos | teste `money rounding` |
| Entradas não são alteradas pela avaliação | teste `pure evaluation` |

## 8. Fora do escopo desta etapa

- Escrita de `baseline`, migração e alteração de `syncAssetsFromAportes` em produção.
- Qualquer mudança de fórmula de custo ou resultado existente.
- Reprocessamento automático de posições.
- Reforma visual de Ativos e Lançamentos (Unidade C).
