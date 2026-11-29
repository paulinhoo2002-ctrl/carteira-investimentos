SUPERPOWERS + PONYTAIL FULL + CAVEMAN

# SM189 — Matriz estrutural do pacote Hermes

```text
STATUS=INSPECAO_ESTRUTURAL_SOMENTE_LEITURA
PACKAGE_IMPORT=BLOCKED_INVALID_JSON_AND_SOURCE_SCHEMA_MISMATCH
FINANCIAL_CERTIFICATION=NO_GO
```

Esta matriz registra apenas nomes de campos e limites de contrato. Não contém
valores financeiros, identificadores de ativos, nomes de arquivos-fonte, hash do
artefato ou dados exportados. O pacote original não foi alterado nem copiado.

## Compatibilidade observada

| Estrutura do pacote Hermes | Domínio candidate 1.1.0 | Resultado | Limite e tratamento exigido |
| --- | --- | --- | --- |
| `ativos` | `currentPositions` | Parcial | Os registros têm rótulo de instituição, ticker, tipo, quantidade, preço de mercado, valor e status. Não contêm `avg_price`, `target_price` nem `priceCeiling`; identidade/proveniência por registro não seguem o envelope candidate. Não preencher campos ausentes. |
| `movimentos` | `transactionHistory` | Incompatível | São resumos agregados por ticker, com campos derivados e datas-limite; não são lançamentos individuais com operação, data, preço, quantidade e identidade de origem. Não sintetizar compras/vendas nem preço médio. |
| `dividendos.detalhados` | `incomeHistory` | Parcial | Há registros detalhados com data, produto/ticker, instituição, quantidade, preço e valor. Não há identidade estável de evento nem semântica suficiente para concluir estado recebido/esperado. Preservar proveniência e UNKNOWN/revisão. |
| `dividendos.matriz_mensal` e agregados | Sem importação como eventos | Incompatível | São resumos derivados que se sobrepõem aos detalhes. Importá-los junto com eventos detalhados causaria dupla contagem. |
| `renda_fixa` | Posição atual, potencialmente em `currentPositions` | Parcial | Registros contêm instrumento, instituição, status, vencimento e valores aplicado/bruto/líquido. Não são histórico de eventos RF nem demonstram autoridade manual ou cobertura completa. Não promovê-los a eventos. |
| `carteira_consolidada` e `reconciliacao` | Nenhum domínio de evento | Incompatível | Totais e divergências são resultados de reconciliação, não posições nem movimentos fonte. Não ajustar totais nem usar subtotal coincidente como prova. |
| `status` e `classificacao` na fonte | `reconciliationState` por registro | Não mapeado | Preservar o texto original. Não converter automaticamente para `PENDING`/`RESOLVED` sem tabela de estados e semântica aprovada pelo Hermes. |
| `manifesto_fontes` | Proveniência | Parcial | Contém metadados de fontes. Nomes privados e hashes de documentos-fonte não devem ser copiados para fixture, Git ou relatório compartilhável. |
| Metas, configurações, performance, arquivo histórico, custódia, eventos corporativos, overrides e lineage | Domínios correspondentes do candidate | Ausentes no pacote inspecionado | Ausência neste artefato não prova domínio vazio. Marcar cobertura UNKNOWN; obter essas fontes separadamente antes de reconstrução completa. |
| `versao`, `data_geracao`, `data_referencia` | `source` | Incompatível em 1.1.0 | O candidate 1.1.0 exige proveniência de backup V249/legado. O pacote Hermes é outro formato; não declarar falsamente que é backup V249. Definir variante de origem versionada antes de exportar candidate. |

## Bloqueios de entrada

1. `import_package.json` contém o token não padrão `NaN`. Parser JSON estrito
   rejeita o arquivo; logo, não é possível validar seu envelope pelo schema nem
   gerar candidate JSON válido. Não converter `NaN` para zero, null, string ou
   campo omitido sem regra e evidência de Hermes.
2. Mesmo sob leitura permissiva somente para inspecionar chaves e tipos, o pacote
   não é candidate 1.1.0 e não contém campos suficientes para recuperar o ledger
   transacional, preço médio comprovado, coberturas ausentes ou estados de
   provento. Esse parse permissivo não certifica nem autoriza transformação.
3. O schema 1.1.0 validado aqui não representa com verdade a origem Hermes. A
   compatibilidade requer variante explícita de origem; nenhuma variante será
   inventada durante adaptação.

## Próxima entrada necessária para o adaptador

- Hermes deve reexportar JSON estrito, representar cada campo ausente/unknown
  segundo a semântica da fonte e fornecer lançamentos individuais com IDs de
  origem quando disponíveis.
- Hermes deve declarar versão e tipo do pacote, cobertura por domínio, unidade e
  proveniência dos valores derivados, renda fixa e proventos. Sem isso, preservar
  UNKNOWN e bloquear aplicação.
- Antes do mapper, versionar a origem Hermes no schema candidate sem alterar a
  interpretação de V249/legado; depois validar o mapper em fixture sintética
  equivalente e integrar idempotência, backup, restore e rollback na cadeia
  oficial aprovada.

Nenhum adaptador de dados reais, importação, backup, restauração ou rollback foi
executado nesta inspeção. As divergências financeiras continuam abertas e
produção permanece NO-GO.

## Addendum V5.3 — validação estrutural local somente leitura (2026-11-29)

V5.3 substitui V5.1/V5.2 como artefato Hermes mais recente observado, mas não
substitui a matriz histórica acima. A verificação local do envelope no contrato
candidate 1.1.0 encontrou `schemaValid=false`, `semanticValid=false` e
`digestMatches=false`; nenhum adaptador foi aplicado.

| Área | Evidência agregada | Resultado |
| --- | --- | --- |
| Domínios | O pacote contém registros em `currentPositions`, `transactionHistory`, `incomeHistory`, `fixedIncomeEvents`, `custodyHistory` e `corporateEvents`; zero em `historicalArchive`, `importAudit`, `manualFixedIncomeArchive`, `manualOverrides` e `assetLineage`. | Parcial; ausência não prova cobertura zero |
| Envelope | `datasetStatus` usa valor fora do enum; `source` não corresponde ao formato/versão de backup definido; `integrity.scope` diverge do contrato. | Incompatível com 1.1.0 |
| Semântica de unidade | 2.816 unidades de `fieldSemantics[*].unit` em `transactionHistory` e 35 em `currentPositions` fora do enum do schema. | Incompatível |
| Transferências | 1.297 registros têm `transferLink.pairRecordId` fora do tipo esperado e `transferLink.role` fora do enum. Validação semântica registrou 1.297 `Invalid transfer link`. | Incompatível; sem reconciliar custódia como movimento |
| Configurações | `settings.value` não contém dois campos obrigatórios do schema candidate atual. | Incompatível |
| Validação semântica | 1.300 erros e 10.414 pendências no validador local. Incluem metadados de origem/integridade e links de transferência inválidos. | NO-GO |
| Digest | SHA-256 do arquivo e digest de conteúdo estão registrados no relatório local privado. O digest calculado pela canonização `SM189-CANONICAL-JSON-V1` implementada no app não confere com o declarado por V5.3. O relatório Hermes descreve preservação de lexemas numéricos, diferente do contrato local baseado em `JSON.stringify`. | Não compatível até alinhar contrato e vetores |
| Cobertura | Os relatórios V5.3 discordam dos próprios `transactionHistory`, `incomeHistory` e `custodyHistory`; totalizam 9.905 categorias frente a 9.850 registros fonte. | Não conciliado |

Os contadores de linhas acima não são valores financeiros. A leitura não exibiu
valores, nomes/tickers, IDs de origem ou conteúdo do pacote. Não copiar o pacote,
matriz-fonte ou dados pessoais para Git, fixtures, snapshots ou anexos.

Próximo gate: Hermes precisa publicar relatório e matriz regenerados a partir do
mesmo SHA, distinguindo partição exclusiva dos registros fonte de contagens por
domínio, explicando os 55 registros excedentes e alinhando a canonização com a
versão candidate aprovada. Até lá, manter V5.3 bloqueado para integração.
