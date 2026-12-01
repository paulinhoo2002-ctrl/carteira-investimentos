# SM189.74 — Desenho de conciliação Lançamentos × Posição

Status: desenho original preservado; implementação P0 em validação local. Nenhuma migração de dados foi executada. O campo opcional `historyProof` é compatível com bases antigas; não o sintetizar para posições importadas ou ambíguas.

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
  asOfDate,                       // limite da referência; eventos sem ID antes/na data exigem conciliação
  quantity, totalCost,            // saldo atual após os IDs incorporados, sem declarar histórico completo
  incorporatedMovementIds: [...], // ids dos lançamentos já contidos na base
  provenance: 'USER_CONFIRMED' | 'IMPORT_SNAPSHOT' | 'OPENING_POSITION_DOCUMENT',
  confirmedAt
}
```

Regras:
1. Lançamento com `id` em `incorporatedMovementIds` é **CONCILIADO**. Não é aplicado de novo. Garante idempotência.
2. Lançamento com data posterior a `asOfDate` e fora da lista é **PENDENTE**. Só entra na posição se houver base comprovada. Em base `PARTIAL`, `asOfDate` permanece o limite original; `incorporatedMovementIds` também identifica movimentos aceitos no mesmo dia e impede replay duplicado.
3. Sem `baseline`, nenhum lançamento é aplicado sobre posição existente. A posição é preservada e o estado é `PENDING_RECONCILIATION`.
4. Ativo novo (sem posição anterior) pode nascer dos lançamentos confirmados apenas se `historyStart` for comprovado (ex.: primeira operação do ativo na carteira). Caso contrário, `INCOMPLETE_HISTORY`.
5. Venda que excede a quantidade conhecida gera `INCOMPLETE_HISTORY`. Não gera posição negativa.
6. Custo e quantidade calculados com decimal: quantidade com 6 casas, valores monetários em centavos inteiros.

Uma base parcial derivada de abertura no aplicativo não é um snapshot de fim do dia. A quantidade e o custo podem refletir movimentos posteriores à data-limite desde que seus IDs estejam incorporados. Não avançar `asOfDate` ao confirmar movimentos parciais: isso classificaria outro evento do mesmo dia como anterior à base. Cobertura permanece `PARTIAL`; somente prova integral revisada pode torná-la `COMPLETE`.

Uma referência manual válida permite calcular o resultado de vendas posteriores à referência, desde que todos os movimentos posteriores estejam revisados e reproduzíveis. Esse valor deve ser apresentado como subtotal pós-referência; o resultado anterior e o histórico total permanecem desconhecidos até certificação independente.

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

## 9. P0 — prova de conteúdo e reavaliação de histórico completo

`incorporatedMovementIds` sozinho não prova que uma operação continua existindo
com os mesmos valores. Bases antigas que guardam somente IDs passam a ser
`INCOMPLETE_HISTORY` quando não há movimentação pendente; não são exibidas como
conciliadas. Se um ID incorporado sumir, o estado também é incompleto.

Uma base `COMPLETE` pode conter `historyProof` com os campos financeiros e de
identidade de cada evento incorporado. O parser exige correspondência entre
ticker, carteira, cobertura completa e conjunto de IDs. O motor reexecuta a
sequência cronológica pelo custo médio já existente e compara quantidade e
custo da base. Eventos adicionados, editados, excluídos ou duplicados de forma
conflitante não alteram a posição automaticamente.

Para histórico completo criado a partir dos lançamentos, o usuário confirma
explicitamente que a lista exibida representa todo o histórico. Na conciliação
de posição existente, confirmação da correspondência entre valores e seleção
não basta: há uma confirmação separada de completude. Só quando todos os
eventos conhecidos estão incorporados e a reprodução coincide com a posição a
prova completa pode ser gravada. Com prova válida, compra nova pode recalcular
a posição no mesmo salvamento; edição e exclusão explícitas recalculam a mesma
sequência. Falha de prova mantém a posição anterior e exige revisão.

Histórico completo rejeita qualquer ID repetido, mesmo com payload idêntico;
repetições com conteúdo ou estado pendente divergentes retornam conflito. A
deduplicação antiga por ID permanece somente no caminho sem prova completa e
não certifica cobertura. Isso evita que uma cópia pendente seja escondida por
outra cópia do mesmo lançamento.

Renda fixa permanece fora do recálculo genérico de ações. Venda pendente exige
revisão explícita; após resolução, sua operação entra na prova completa. Editar
uma venda volta a exigir resolução, sem aplicar a venda silenciosamente.
Vendas novas confirmadas e edições de operações já incorporadas usam caminhos
distintos de recálculo, ambos reproduzindo a sequência cronológica inteira.

O custo continua calculado em centavos pelo motor existente e o preço médio
interno mantém precisão integral. Preço-teto e demais metadados sem efeito no
evento financeiro não alteram a prova. Cenário sintético permanente: SUZB3,
21 × R$ 42,85 + 15 × R$ 42,33 = 36 ações e custo R$ 1.534,80; com cotação
sintética R$ 53,44, valor R$ 1.923,84, resultado não realizado R$ 389,04 e
rentabilidade 25,35%. Testes funcionais desta implementação ainda dependem do
runner isolado aprovado; `NOT_TESTED` não equivale a `PASS`.

## 10. P0 SUZB3 — contratos adicionais e estado da validação

A diferença entre Lançamentos e Ativos ocorre quando o histórico da posição não
tem cobertura completa comprovada: a compra nova permanece no ledger e a
posição anterior é preservada, sem ser marcada como consistente por mera
igualdade de IDs. O cenário 21 + 15 só pode resultar em 36 quando o replay do
histórico completo coincide com quantidade e custo ou quando a conciliação
explícita confirma a seleção e a completude. Posição sem prova ou com histórico
ambíguo permanece pendente/incompleta; não é corrigida manualmente para
esconder a diferença.

O replay de criação de posição aceita compras e vendas resolvidas, em ordem
cronológica, pelo mesmo motor de custo médio. Venda pendente, duplicidade,
conteúdo alterado sob ID existente, identidade de carteira ambígua ou venda
acima do saldo continuam bloqueando a prova. Posição zerada após venda total
mantém o histórico, mas não vira nova posição ativa.

Ao editar um lançamento pela interface, os campos não editáveis do evento,
como carteira, origem e taxas conhecidas, são preservados. Alteração de
quantidade ou preço invalida `totalValue` e `value` importados, que descrevem
os valores anteriores; sem novo total explícito, as telas derivam o valor dos
campos atualizados. Edição sem mudança de quantidade/preço preserva os totais
importados. Uma venda editada volta a `PENDING_RECONCILIATION` e exige nova
confirmação; taxa conhecida continua no evento e no resultado líquido.
Uma edição de ticker que moveria uma movimentação já incorporada é recusada
antes de alterar ledger ou posição. O fluxo ainda não prepara e confirma
atomicamente duas posições; o operador deve cancelar e conciliar origem e
destino separadamente. Movimentação não incorporada segue pendente e nunca
autoriza atualização silenciosa da posição destino.

Regressões obrigatórias: duas compras SUZB3 por interface e reload; edição e
exclusão de compra incorporada; troca de ticker recusada sem mutação; replay de
posição importada com venda parcial; edição de venda seguida de nova
confirmação; exclusão da venda; venda parcial e total; venda acima do saldo;
duplicidades idênticas/conflitantes; mesmo ID com payload alterado; taxa conhecida preservada após editar venda;
agregados de compra recalculados após editar quantidade; operação
retroativa; falha de salvamento com restauração do estado; invariância entre
telas. Todas devem usar fixture sintética e runner oficial isolado.

Certificação deve ser registrada com SHA do HEAD testado; build estático e
checagens de sintaxe podem passar sem certificar comportamento. Homologação
financeira, E2E, isolamento e gates integrados só contam após evidência do Sandbox
vinculada ao mesmo HEAD.

## 11. P0 SUZB3 — presença numérica e status da posição

Campos financeiros numéricos aceitam `number` finito e string numérica não vazia
por compatibilidade com dados legados/importados. `null`, `undefined`, `NaN`,
infinito, string vazia e espaços são desconhecidos; nunca são convertidos em
zero. Zero informado continua explícito e pode divergir de um histórico positivo.
Quantidade ausente em um objeto de posição não prova quantidade zero: a avaliação
retorna incompleta. Quantidade numérica em string permanece aceita.

Para custo de uma posição com histórico completo, o motor usa `avg_exact` válido
e positivo; se estiver ausente ou inválido, usa `avg_price` válido e positivo.
Se nenhum preço médio puder ser comprovado, o resultado é incompleto. Zero
explícito não é ausência: `avg_exact=0` pode usar `avg_price` positivo disponível;
sem fallback positivo, custo zero em posição positiva é divergente. As fórmulas e
o arredondamento financeiro existentes não mudam.

`reconcileTicker` verifica se o histórico comprovado reproduz sua própria base.
`evaluateTicker` compara o histórico com a posição que a interface efetivamente
tem disponível. Com histórico completo e ativo ausente, uma posição positiva não
é apresentada como presente ou consistente; um objeto de ativo carregado sem
quantidade também não é tratado como zero. Esses estados distintos devem ser
preservados pelos consumidores e testes.

A correção local foi aplicada após aprovação independente do artefato SUZB3
`eecdeae7e7b83032ed0634aadb9bca21237fb7b67e3a7b2096b5822c6ae0df84` e do patch
de projeção de status `b48206e7d973f77a7792b12716ea8078a5f59df417df16b39b228ba4ce805d91`.
Isso aprova os artefatos específicos, mas não certifica as novas regressões
permanentes, a interface, persistência, reload ou Sandbox; esses gates continuam
pendentes até execução isolada no mesmo HEAD.
