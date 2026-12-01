# SM189 — Contrato documental para reconstrução e homologação de base

SUPERPOWERS + PONYTAIL FULL + CAVEMAN

```text
STATUS=VERSIONED_PREVIEW_AND_PROJECTION_IMPLEMENTED_APPLICATION_BLOCKED
PROJECT=CARTEIRA_INVESTIMENTOS
PRODUCTION_REPLACEMENT=NOT_AUTHORIZED
REAL_DATA_IMPORT=NOT_AUTHORIZED
```

Este documento define um formato candidato para preparação e homologação de
reconstrução em isolamento. O app valida e projeta candidatos para preview
tipado e somente leitura; isso não altera formato persistido, não autoriza
aplicação e não certifica dados reais, restauração, rollback ou substituição de
produção. O schema candidato é
[`schemas/sm189-reconstruction-candidate-v1.schema.json`](schemas/sm189-reconstruction-candidate-v1.schema.json);
a fixture estritamente sintética é
[`fixtures/sm189-reconstruction-candidate-v1.synthetic.json`](fixtures/sm189-reconstruction-candidate-v1.synthetic.json).

## Fontes factuais e fronteiras

O estado legado é serializado por `persistence-core.js` em duas chaves: o estado
`civ5` e a configuração `civ5_cfg`. `buildStoredState()` inclui carteiras,
posição atual (`assets`), lançamentos (`aportes`), proventos, eventos RF,
preferências e `goals`; normaliza metas e projeta campos de UI conhecidos. A
projeção não é inventário de todo dado em runtime.

O backup portátil V249 é um envelope distinto:

```json
{
  "manifest": { "backupFormat": "carteira-investimentos-backup", "backupVersion": "1.2" },
  "payload": { "state": {}, "config": {}, "metadata": {} }
}
```

V249 requer `wallets`, `assets`, `aportes`, `proventos`, `rfEvents`, `goals` e
`performance`; `config` é objeto obrigatório. `performance` exige
`schemaVersion: 1`, `valuationSnapshots.snapshots` e
`externalCashFlows.flows`. O manifesto declara também `portfolio`, `assets`,
`transactions`, `income`, `fixedIncome`, `goals`, `settings` e `performance`.
O checksum V249 cobre `payload`; datas financeiras reconhecidas podem ser
normalizadas durante verificação. V249 reconhece algumas extensões opcionais,
mas a presença delas em uma versão concreta deve ser inspecionada no artefato
autorizado, sem inferência por este documento.

O schema candidato não se apresenta como schema legado nem como V249. A versão
1.1.0 exige identidade institucional tipada em cada movimentação; 1.0.0 continua
aceita para compatibilidade e não deve inferir instituição quando esse contexto
estiver ausente. Ele
separa snapshot atual, ledger transacional, proventos, eventos de renda fixa,
históricos, custódia, eventos corporativos, auditoria de importação, metas,
configurações e performance. Cada domínio fica presente mesmo quando sua
cobertura é desconhecida. Ausência de dados de origem não pode ser representada
como domínio completo vazio.

## Mapeamento semântico proposto

| Domínio candidato | Fonte legada/V249 reconhecida | Tratamento exigido |
|---|---|---|
| `portfolio` | `state.wallets`, `state.activeWalletId` | Preservar identidades de carteiras e vínculo ativo. Referência desconhecida não é corrigida por aproximação. |
| `currentPositions` | `state.assets` | Snapshot atual, preservado separadamente. Importar histórico não soma nem substitui quantidade, preço médio, cotação ou resultado. Preservar labels de instituição/corretora no registro de origem. |
| `transactionHistory` | `state.aportes` / manifesto V249 `transactions` | Ledger de compras, vendas e outros movimentos tal como fornecidos; eventos pendentes ou ambíguos continuam em revisão. Preservar `institution` e `broker` originais mesmo quando ausentes. |
| `incomeHistory` | `state.proventos` / manifesto `income` | Preservar evento, valor, estado e proveniência. Esperado, declarado ou desconhecido não vira recebido. |
| `fixedIncomeEvents` | `state.rfEvents` / manifesto `fixedIncome` | Preservar eventos e autoridade manual. Não recalcular nem substituir posições de RF por eventos importados. |
| `goals` | `state.goals` | Preservar metas completas sem normalizar ausência para meta zero. Manter também preferências financeiras relacionadas em settings quando existirem. |
| `settings` | campos persistidos de `state` e objeto `config` | Guardar separadamente `persistedState` e `config`; conservar campos não reconhecidos no envelope de extensões. |
| `performance` | `state.performance` | Preservar snapshots e fluxos externos pelo schema V249 conhecido; não reconstruir valores ausentes. |
| `historicalArchive` | extensão opcional `state.historical` | Arquivo separado da posição atual e do ledger canônico. Fonte/cobertura não demonstrada fica UNKNOWN. |
| `custodyHistory` | sem coleção canônica comprovada no estado atual consultado | Reservado no candidato. Só importar quando houver fonte e contrato compatíveis; vazio UNKNOWN não significa custódia sem movimentos. |
| `corporateEvents` | extensão V249 reconhecida; contrato atual shadow/read-only | Preservar como arquivo, sem aplicar evento ou alterar posição oficial. |
| `importAudit` | extensão opcional `state.importHistory` | Guardar proveniência e decisões de importação separadamente de evento financeiro. |
| `manualFixedIncomeArchive`, `manualOverrides`, `assetLineage` | extensões opcionais reconhecidas pelo validador V249 | Preservar separadamente se presentes; não assumir que existem em todas as bases. |
| `extensions` | campos de estado/config ainda não mapeados | Manter byte/logicamente intactos no candidate payload até mapeamento explícito. Não descartar por desconhecimento. |

Para `currentPositions`, copiar integralmente os campos financeiros presentes na
origem, incluindo `avg_price`, `target_price` e `priceCeiling` quando existirem.
Ausente, null e zero permanecem distintos. Importação/exportação, backup,
restauração e rollback preservam esses campos e metas/configurações sem
recalculá-los ou substituí-los por default.

Ao restaurar em base populada, metadados manuais de ativo (`target_price`,
`priceCeiling` e overrides) só podem ser associados por identidade estável do
ativo e escopo da carteira comprovados. Ticker, nome, posição de array ou
similaridade não bastam. Correspondência ausente ou ambígua bloqueia o registro
para revisão, sem transferir configuração entre ativos. Se o candidate não traz
metas, preferências ou configurações completas, conservar os valores atuais e
mostrar a diferença; não substituir ausência/UNKNOWN/PARTIAL por defaults. Uma
divergência explícita entre valores atuais e candidate requer decisão humana no
preview da homologação.

## Instituição, conta e transferência de custódia

O formato legado já carrega labels string `institution` e/ou `broker` em
movimentações; ativos e renda fixa também podem carregar `institution`,
`broker`, `brokerage` ou `custodian`. Preservar cada campo e seu valor original
em `data`. Não renomear `broker` para `institution`, nem substituir labels por
IDs normalizados. Movimentação histórica sem instituição continua válida como
histórico preservado, mas a instituição fica UNKNOWN.

No envelope candidate, cada registro de `transactionHistory` exige
`institutionContext.stableInstitutionIdentity`. O contexto é metadata separada
do objeto fonte; para compras e vendas, essa identidade permite agrupar por
instituição sem transformar custódia em chave de posição. Registros legados sem
instituição continuam compatíveis: o adaptador preserva o registro original e
emite identidade `UNKNOWN` para revisão, sem escolher instituição por label,
ticker, conta ou heurística. Os demais domínios só carregam o contexto quando
aplicável.

- `sourceLabels` guarda os labels originais de `institution`, `broker`,
  `brokerage` e `custodian` quando existirem. Campo omitido permanece ausente;
  `null` continua null.
- `stableInstitutionIdentity` é uma identidade estável explicitamente
  comprovada, não um nome limpo ou ticker. `normalizedInstitutionKey` é uma
  chave separada de agrupamento, preenchida só com regra aprovada e consistente.
- Em compra/venda, a seleção deve gravar a identidade institucional por
  movimentação no envelope candidate e manter intactos `data.institution` e
  `data.broker` originais. Para origem antiga sem esses campos, preservar
  ausência/null e marcar a identidade como UNKNOWN. Um seletor pode expor
  identidade conhecida e agrupamento de apresentação, mas não alterar o ledger,
  preço médio, quantidade, resultado ou contrato fiscal.
- `accountIdentity` e `custodyIdentity` são separadas da instituição; não
  inferir conta pelo nome de corretora/custodiante.
- `displayGroup` existe só para agrupamento de apresentação e nunca define identidade,
  autoridade, dedupe ou escopo de conta.
- Sem evidência, omitir o metadata ou marcar identidade/agrupamento UNKNOWN com
  valor null. O runtime atual não interpreta IDs de instituição normalizados,
  IDs de conta/custódia ou grupo de exibição; são extensões futuras do
  candidate, não campos legados nem mudanças já implementadas. Na versão atual
  inspecionada não há campos persistidos canônicos `institutionId`,
  `institutionNormalized`, `accountId` ou ID de custódia.

Transferência entre corretoras é representada na `custodyHistory` como par de
eventos ligados: `SOURCE_OUT` na instituição de origem e `DESTINATION_IN` na
instituição de destino, com mesmo `transferId`, ativo, quantidade/data de
custódia e referências recíprocas `pairRecordId`. Para consolidar o par,
`sourceInstitutionId` e `destinationInstitutionId` devem ser identidades
estáveis conhecidas; se qualquer lado for desconhecido, codificar a referência
como identidade `UNKNOWN` e manter o evento em revisão, sem atribuição automática.
A forma textual permanece aceita para compatibilidade com candidatos anteriores.
A validação semântica precisa conferir papéis opostos e referências recíprocas.
Os IDs dos endpoints de origem e destino permanecem iguais nas duas pernas;
`institutionContext.stableInstitutionIdentity` deve corresponder ao endpoint
de origem em `SOURCE_OUT` e ao endpoint de destino em `DESTINATION_IN`. Ativo,
quantidade e data de custódia também devem coincidir. Essa direção por papel é a
inversão entre as pernas; os campos `sourceInstitutionId` e
`destinationInstitutionId` não são trocados dentro do par. O schema estrutural
sozinho não prova essa associação.

A dupla documenta mudança de custodiante, não duas operações financeiras; não
entra como compra/venda, fluxo externo, provento ou resultado. Transferências
não duplicam posições na consolidação global, não alteram quantidade consolidada,
preço médio, custo/base fiscal ou resultado fiscal e não criam lote nem evento
de realização. Compras e vendas continuam eventos do ledger normal, mesmo
quando cada lançamento identifica instituições distintas. A instituição é
proveniência/contexto de custódia, não chave que cria posição financeira
separada. Perna ausente, quantidade conflitante, instituição UNKNOWN ou
associação ambígua mantém o par em revisão. Isso apenas especifica semântica de
intercâmbio e reutiliza o ledger/engine oficial; não cria novo ledger ou motor.

Esse mapeamento é uma ponte proposta de envelope, não confirmação de que cada
campo está presente na base atual ou na extração Hermes. O arquivo-fonte deve
ser verificado individualmente. A fixture demonstra apenas forma e semântica
com valores inventados.

## Ausência, tipos, unidades e identidade

- `COMPLETE` significa cobertura verificada para o domínio; lista vazia então
  representa zero registros observados. `PARTIAL` significa evidência limitada;
  `UNKNOWN` significa que não se sabe se há registros; `NOT_APPLICABLE` exige
  evidência de que o domínio não se aplica. A lista estrutural `records: []` com
  cobertura UNKNOWN/PARTIAL não é prova de zero.
- Campo omitido significa ausente na origem; `null` é um valor nulo explícito;
  `0` e `false` são valores explícitos. Não preencher, normalizar ou converter
  um pelo outro. Valores não finitos não são JSON válido e devem bloquear o
  export até tratamento baseado na fonte.
- `data` conserva o objeto de origem sem renomear ou recalcular campos.
  `fieldSemantics` é anotação separada: `KNOWN` só pode ser usada com evidência;
  `UNKNOWN` não declara unidade; `MISSING` descreve campo ausente. `observedType`
  registra o tipo JSON encontrado, não o tipo esperado pelo motor. Um validador
  semântico futuro deve conferir o JSON Pointer: `KNOWN`/`UNKNOWN` exige que o
  caminho exista e o tipo coincida; `MISSING` exige caminho ausente e
  `observedType=ABSENT`. JSON Schema valida estrutura; não prova essa igualdade.
- `reconciliationState` opcional registra `PENDING` com motivo, `RESOLVED` ou
  `UNKNOWN` por registro. Ausência do campo em candidato legado não significa
  resolvido; estado pendente mantém registro em revisão e não autoriza aplicação.
- Não existe schema completo autoritativo de todos os registros financeiros
  nesta proposta. Não inferir tipo de ativo, status de provento, unidade ou
  moeda só pelo nome do campo. `BRL`, `BRL_PER_UNIT`, `SHARE`, `PERCENT`, datas
  e demais unidades só podem ser declaradas quando sustentadas pelo contrato
  oficial da fonte. Preservar o número/string original; nenhuma conversão para
  centavos, arredondamento, taxa de câmbio ou recomputação ocorre no adaptador.
- Para campos financeiros com formato BRL brasileiro (`R$`, vírgula decimal),
  parsing exige regra da fonte e validação explícita; nunca remover pontuação
  heurística. A fixture usa somente números JSON sintéticos e não define uma
  nova regra de parsing monetário.
- Identidade conhecida exige namespace (`scheme`) e valor original estável.
  Chave idempotente deve incluir domínio, escopo da carteira/owner quando
  comprovado, namespace da fonte e identidade. Mesmo ID com payload igual é
  repetição exata; mesmo ID com conteúdo diferente é conflito e bloqueia
  confirmação. Sem identidade comprovada, registrar `UNKNOWN`, manter a linha
  para revisão e não aplicar/deduplicar automaticamente. Não gerar IDs
  financeiros por ticker, data, nome ou semelhança aproximada.
- Identidade de instituição, conta e custódia segue a mesma regra: IDs não
  podem ser gerados a partir de label normalizado. Uma label pode ajudar a
  revisar alias, mas a normalização sozinha não prova que dois nomes representam
  a mesma instituição.
- `sourceRecordId` e hash do artefato preservam trilha de origem. Caminhos
  pessoais, nomes de arquivo privados, conta/custodiante e identificadores de
  proprietário não entram em fixture nem em documentação compartilhável.

## Exportação e checksum do candidato

1. Entrada reconhecida passa pelo verificador V249: formato, versão, SHA-256,
   schema/domínios, tipos estruturais, datas, IDs duplicados e referências.
2. O adaptador futuro copia o V249 verificado para o envelope candidato, sem
   modificar a origem. Cada transformação precisa de regra versionada e
   contagem antes/depois por domínio.
3. O checksum proposto `SM189-CANONICAL-JSON-V1` é SHA-256 de UTF-8 do JSON
   canônico do objeto `{ "source": ..., "content": ... }`: chaves de objeto
   recursivamente ordenadas pelo `Array.prototype.sort()` do JavaScript; arrays
   preservam ordem; sem espaços fora de strings; escapes e números seguem
   `JSON.stringify`. O bloco `integrity` fica fora do hash. A conversão
   numérica é a de `JSON.parse` para IEEE-754 binary64 seguida da representação
   ECMAScript de `JSON.stringify`; portanto digest não é prova de exatidão
   monetária. Valores financeiros exatos continuam sujeitos ao contrato
   decimal/escala da fonte. Chaves são escritas diretamente na ordem lexical
   UTF-16 de `Object.keys().sort()`, sem recriar um objeto ordenado (o que
   reordenaria chaves que parecem índices). Strings usam os escapes de
   `JSON.stringify`, preservando Unicode sem normalização e escapando lone
   surrogates. Entrada de arquivo exige UTF-8 válido e rejeita BOM, chaves
   duplicadas (inclusive aliases escapados) e números não finitos.
   A referência Python stdlib e os vetores com golden hashes ficam em
   `scripts/reconstruction/canonical_digest.py` e
   `docs/ai/fixtures/sm189-canonical-digest-v1.synthetic.json`. O verificador
   `node scripts/reconstruction/verify-canonical-digest-parity.js` compara
   Python e o canonicalizador oficial do app, inclui 2.048 padrões IEEE-754
   determinísticos e rejeições de JSON inválido. Isso prova apenas a
   implementação local testada; a revisão V5.1 cujo digest cobre somente
   `content` permanece incompatível e precisa ser reemitida pelo Hermes com
   `{source, content}`. Variação de runtime entre Node/browser e o Node 22 do
   workflow ainda requer vetores executados nessa cadeia oficial.
4. A exportação candidate não inclui tokens, credenciais, cookies, sessões ou
   outros segredos. `sourceArtifactSha256` deve apontar para os bytes da fonte
   sem copiar o nome/caminho privado. Se o hash não foi calculado, permanece
   `null`; nunca preencher com hash inventado.
5. CSV/PDF não substituem o JSON técnico. A saída candidate não é backup real
   até passar por verificação e recuperação independentes no fluxo autorizado.

## Importação, idempotência, rollback e homologação

### Projeção candidate v1.0.0

`reconstruction-candidate-projection.js` separa o snapshot de posições, os
movimentos de compra/venda, proventos, eventos RF, custódia, eventos
corporativos, arquivo histórico, metas, configurações, performance e extensões.
Cada linha mantém referência JSON Pointer para o registro original, identidade
e proveniência; os payloads financeiros originais permanecem no envelope já
validado e não são copiados em uma segunda árvore de 19,5 MB.

Schema v1.x não define uma data canônica para o snapshot de posições. Portanto,
nenhuma posição é convertida em `runtimeAsset` atual: fica PENDING com
`CURRENT_POSITION_SNAPSHOT_DATE_UNAVAILABLE`, mesmo se ticker, carteira,
identidade declarada e semânticas estiverem presentes. A comparação com o
runtime permanece bloqueada até um contrato versionado trazer escopo temporal
comprovável. `target_price` e `priceCeiling` permanecem valores candidatos para
revisão, nunca configurações confirmadas/aplicadas. Ausência de cotação nunca
usa preço médio como substituto. Labels de instituição/corretora são
preservados textualmente, sem promovê-los a identidade.

Compra/venda só recebe rótulo de movimento candidate-only quando operação,
quantidade, preço, data, identidade própria do movimento, identidade separada do
ativo e contexto de instituição estão presentes com semântica compatível.
Ticker isolado não satisfaz identidade do ativo. Outras operações
ficam pendentes. Cada evento permanece individual; domínios sem projeção tipada
são marcados `UNSUPPORTED` e continuam referenciados no envelope original, sem
descarte. A projeção não soma movimento, posição, liquidação, transferência,
provento ou renda fixa. O
contrato candidate v1.x ainda não fornece data canônica de snapshot para
comparar posição atual com a base ativa, então a comparação global permanece
BLOCKED_MISSING_SNAPSHOT_SCOPE. A saída declara `applicable=false`,
`writeEnabled=false` e `aggregationEnabled=false` em todos os casos.

Os 17 casos sintéticos de reclassificação Hermes estão preservados em
[`fixtures/sm189-hermes-reclassification-cases.synthetic.json`](fixtures/sm189-hermes-reclassification-cases.synthetic.json).
Eles não são ainda entradas da projeção canônica: o envelope v1.x não contém o
contrato da classificação bruta Hermes nem a ligação comprovada entre linha de
origem, eventos correlacionados e domínio de destino. Até esse adaptador ter
proveniência e vínculos explícitos, movimentos inferidos, liquidações ambíguas,
eventos corporativos, derivativos e renda fixa não ganham efeito financeiro.
As pernas C04 e C17 permanecem fora do ledger; empréstimo de ações não cria
quantidade/patrimônio adicional. C11 mantém identidade de título provisória,
sem promovê-la a identidade estável. C16 mantém as duas linhas distintas, sem
dedupe por igualdade. Esta preservação da fixture não certifica que os 17 casos
já foram executados pelo mapper Hermes ou pelo motor financeiro.

Este preview tipado não é projeção homologada para escrita. Mudanças no schema,
contrato de dados ou persistência permanecem gates separados.

- A importação permanece **dry-run**: validar envelope, checksum, schema,
  contagens, cobertura, identidades, conflitos e diferença por domínio antes de
  qualquer escrita. `UNKNOWN`, `PARTIAL`, domínio ausente, identidade ambígua ou
  divergência de esquema bloqueiam confirmação automática.
- O alvo do primeiro adaptador é uma store isolada, com fixture sintética. O
  comportamento proposto é substituição integral (`REPLACE`) do snapshot
  candidato, não merge por registro. O preview precisa declarar essa semântica.
  Store não vazia exige snapshot integral do preestado e confirmação humana
  específica da operação de homologação; não pode prosseguir por inferência ou
  pela ausência de conflito no diff.
- Antes da primeira escrita, capturar e verificar snapshot integral do alvo,
  incluindo estado, config, metas, preferências, domínios opcionais e extensões.
  Escrever estado/config como uma transação indivisível via fronteira de
  persistência oficial. Falha em qualquer escrita ou verificação pós-escrita
  restaura exatamente o snapshot anterior. Se rollback falhar, marcar
  `RECOVERY_INCOMPLETE`, bloquear novas mutações e exigir recuperação manual;
  nenhuma segunda tentativa automática.
- Repetir a mesma importação validada não pode duplicar linhas nem alterar
  totais. Identidade igual e payload igual = `UNCHANGED`; identidade igual e
  payload diferente = `CONFLICT`; identidade desconhecida = `REVIEW_REQUIRED`.
  Repetição da fonte com nome alterado continua idempotente quando o hash e/ou
  as identidades verificadas comprovam o mesmo conteúdo.
- Dois registros com IDs de origem comprovados e payloads idênticos continuam
  dois eventos legítimos. Sem ID estável, similaridade exata não autoriza
  deduplicação; classificar como `REVIEW_REQUIRED`.
- Dois registros com IDs de origem comprovados e payloads idênticos continuam
  dois eventos legítimos. Sem ID estável, similaridade exata não autoriza
  deduplicação; classificar como `REVIEW_REQUIRED`.
- Posição corrente e histórico são comparados, não somados entre si. Histórico
  só pode mudar posição após reconciliação independente com prova de cobertura,
  base e confirmação explícita. O importador não calcula preço médio, lucro,
  rentabilidade nem eventuais quantidades derivadas; o motor financeiro oficial
  continua obrigatório e sua correção/certificação é gate separado.
- Renda fixa manual, metas, configurações, histórico de proventos e performance
  permanecem preservados. Snapshot atual de posição não é reconstruído do
  histórico durante restore.
- Homologação da substituição exige, no mesmo SHA: contrato aprovado, fixture
  completa e sintética; testes de preview e compatibilidade V249; roundtrip
  integral; reimportação idempotente; conflitos e UNKNOWN; falha após cada etapa
  de escrita em alvo populado; rollback exato; settings/metas/extensions
  preservados; sem dupla contagem; integridade de preço médio/resultados
  calculados somente pelo motor oficial; recibos e cadeia oficial isolada.
  Esta proposta documental não declara nenhum desses gates PASS.

`applyToIsolatedStore` V249 atualmente substitui `state` e `config` da store
isolada e mantém snapshot lógico para falhas injetadas. Isso não implementa o
protocolo candidato acima e não prova rollback transacional real em base não
vazia. `applyBackupData` legado e restore portátil V249 são fluxos distintos.

## Handoff Hermes / Claude

Contrato, schema e fixture a usar como pacote de trabalho:

- Este contrato: `docs/ai/SM189-RECONSTRUCTION-IMPORT-EXPORT-CONTRACT.md`
- Schema: `docs/ai/schemas/sm189-reconstruction-candidate-v1.schema.json`
- Fixture: `docs/ai/fixtures/sm189-reconstruction-candidate-v1.synthetic.json`
- Inspeção estrutural Hermes: `docs/ai/SM189-HERMES-PACKAGE-COMPATIBILITY.md`

Hermes deve entregar extração/conciliação compatível com o envelope candidate
versionado. O pacote atual não é importável como v1.1.0; consultar a matriz e
resolver JSON estrito, proveniência e granularidade antes do mapper. Então,
preencher contexto por movimentação, preservar `institution`/`broker` de origem
e documentar evidência de cada stable institution ID, normalized key,
conta/custódia e par de transferência. Candidatos v1.0.0 continuam legíveis;
importação deles não atribui instituição ausente. Sem
evidência, UNKNOWN; não preencher campos ausentes por correspondência de nome.
Claude pode usar o envelope para preparar a interface, mantendo labels
originais, stable IDs, normalized key e display group separados. Não interpretar
esses IDs como campos do runtime atual nem habilitar importação/restore real.
Ambos devem tratar transferência como o par da custody history acima, sem
representá-la como compra, venda ou fluxo de caixa.

## Decisões que dependem de evidência ou do proprietário

1. Schema completo dos registros reais de posição, compras/vendas, proventos,
   eventos RF, snapshots e configurações; incluindo tipos e aliases usados no
   app carregado nesta base candidata.
2. Regras documentadas de identidade por fonte/custodiante e resolução de
   registros sem ID, IDs reutilizados, mudança de carteira e eventos
   corporativos. Até prova, UNKNOWN/review.
3. Datas de corte, cobertura histórica e prova dos eventos já incorporados em
   posições. Não inferir cobertura de quantidades coincidentes.
4. Significado e unidades de cada campo financeiro extraído pelo Hermes,
   inclusive preço médio bruto/líquido, taxas, valores de RF, proventos e
   resultados. Não derivar da forma/tipo de tela.
5. Presença e significado de `custodyHistory`, extensões, `manualFixedIncome`,
   `manualOverrides`, `assetLineage` e outros campos; o código atual reconhece
   alguns opcionalmente, mas não define conteúdo completo para todos.
6. Identidade de proprietário/tenant da base candidata e compatibilidade do
   destino. O schema não inclui ownerId ou credenciais; esses dados devem ser
   confirmados por fluxo seguro separado.
7. Se substituição real será autorizada e qual procedimento independente de
   backup/restore atenderá ao destino. Até então: sem escrita financeira real,
   Firebase real, produção, deploy, push ou merge.

Se uma posição trouxer `baseline`/`reconciliationBaseline` ou `historyProof`,
preservar o objeto de origem exatamente. Ausência não autoriza síntese, e o
envelope candidate não valida nem certifica a prova financeira; esse gate
continua no motor de reconciliação e exige revisão própria.

## Situação de verificação

O schema candidato 2020-12 é compilado por Ajv 8.20.0 e `ajv-formats` 3.0.1
em `scripts/reconstruction/build-candidate-validator.js`. O bundle standalone
versionado `reconstruction-candidate-schema.js` permite a mesma validação no
navegador sem carregar Ajv no runtime. `npm run build` confere a atualidade do
bundle; build não substitui testes funcionais. A compilação usa
`strict: true` e mantém `validateSchema`; `strictTypes` e `strictRequired` são
desativados porque os condicionais válidos deste schema aplicam keywords a
objetos. Conversão de tipos, defaults e remoção de campos permanecem desligados.

A Central agora aceita envelope versionado para preview estrutural, semântico e
de checksum SHA-256, e lista cobertura/contagens dos domínios. A leitura é
protegida contra resultado assíncrono obsoleto após cancelamento ou nova
seleção. O preview candidate não compara valores, não possui botão de
confirmação e não grava: o schema ainda não define projeção canônica para os
ativos legados. O fluxo legado de ativos mantém seu comportamento anterior.

`scripts/reconstruction/synthetic-candidate-adapter.js` continua sendo harness
de preview/apply/rollback exclusivamente em memória. Não implementa
persistência, transação, backup real ou substituição de base. A aplicação sobre
store sintética populada pede confirmação explícita no harness e mantém snapshot
em memória; rollback que falha marca `RECOVERY_INCOMPLETE` e impede novo apply
naquele processo. Isso não é confirmação humana de escrita real nem prova de
recuperação transacional.

Verificação desta etapa: `npm run build` e `node --check` nos arquivos JavaScript
alterados passaram. Os testes funcionais novos de envelope ainda não foram
executados, pois a cadeia A02 falha fechada sem executor Sandbox em lote,
snapshot/pin/runtime atuais e aprovações individuais. Nenhum teste protegido,
importação real, restore real ou homologação de produção foi executado ou
autorizado.
