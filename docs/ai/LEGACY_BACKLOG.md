# Backlog vigente da Carteira LEGACY

Este é o backlog operacional único após a release de 17/10/2026. Estado de produção e critérios de certificação ficam em [`PROJECT_STATE.md`](PROJECT_STATE.md) e [`LEGACY_SYSTEM_STATUS.md`](LEGACY_SYSTEM_STATUS.md).

## Bloqueadores de release

`RELEASE_BLOCKERS=NONE_KNOWN`

## P0 — incidentes críticos

Nenhum incidente crítico conhecido na certificação da release. Incidente reproduzível de segurança, disponibilidade ou corrupção de dados entra nesta prioridade imediatamente.

## P1 — certificação de dados fiscais

- Obter posição oficial de abertura fiscal em 31/12/2025, com quantidade e custo por ativo.
- Obter memória documentada de prejuízos anteriores por categoria fiscal e competência.
- Obter informes e comprovantes de IRRF, custos incidentais e taxas com data e escopo.
- Completar documentos fiscais por custódia e classificação de eventos corporativos.
- Revisar as regras legais de 2026 pendentes por fonte oficial e revisão independente.

Documento que orienta a coleta: [`IR2026_DOCUMENT_REQUEST.md`](IR2026_DOCUMENT_REQUEST.md). Sem evidência suficiente, manter `TAX_PAYABLE_STATUS=NOT_CALCULATED`.

## P2 — Package2 V3 hospedado

- Provar a identidade do proprietário por fluxo autorizado, sem registrar UID pessoal na documentação pública.
- Fazer leitura exata do documento de destino e guardar evidência privada, fora do Git.
- Revisar diff de campo antes de qualquer promoção.
- Obter autorização específica para uma atualização limitada ao campo V3, com concorrência, backup e rollback verificados.

`PACKAGE2_V3_HOSTED_PROMOTED=NO`. Nenhuma etapa de escrita está autorizada por este backlog.

## P3 — reconciliação global

- Confirmar identidade e data do outro custodiante por fonte primária.
- Resolver sobreposição entre posições e movimentações de custódias distintas.
- Comparar valores com a mesma data e base de valuation.
- Preservar posição global como não certificada até a cobertura ser demonstrada.

## P4 — interpretação fiscal e jurídica

- Resolver a classificação e o tratamento de LIG por fonte primária.
- Certificar a interpretação fiscal de BDR quando aplicável.
- Diferenciar amortização, devolução de principal e rendimento por produto.
- Não alterar regras de cálculo até que evidência e revisão sustentem a decisão.

## P5 — privacidade técnica preexistente

- Classificar referências legadas em `firestore.rules` e documentação herdada sem reproduzir valores, contas, contatos ou caminhos privados.
- Avaliar a exposição do histórico remoto pré-sanitização da PR #500. A cleanroom #501 impediu que esse histórico entrasse em `main`; não reescrever o histórico remoto sem autorização específica.
- Manter sanitização diferencial em futuras PRs e evitar publicar artefatos financeiros privados.

## P6 — recuperação administrativa

- Confirmar MFA, métodos de recuperação e responsável de contingência no painel dos provedores.
- Manter `ADMIN_RECOVERY_RISK=OPEN` até essa verificação independente.
- Não adicionar usuários nem alterar regras de acesso como parte deste backlog.

## P7 — UX opcional

Somente melhorias com problema reproduzível, benefício claro e escopo separado. Feature freeze segue ativo até revisão do backlog.

Itens de acabamento registrados em SM189.79A.3 S36 (origem: revisão do proprietário e capturas `sm36-a5e800f`; não implementados):

- **P7-METAS-B1** — Metas: reduzir informações repetidas (ex.: "Sem meta" em vários cartões do mesmo objetivo). Prioridade P3.
- **P7-METAS-B2** — Metas: melhorar a ação de configuração de meta (rótulo mais claro). P3.
- **P7-METAS-B3** — Metas: padronizar acordeões conforme Relatórios. P3.
- **P7-METAS-B4** — Metas: melhorar aproveitamento vertical em mobile (cartão "Indicadores complementares" ocupa linha inteira). P3.
- **P7-METAS-B5** — Metas: simplificar explicações técnicas repetidas (ex.: "Cobertura confirmada: 0/12 meses · média indisponível"). P3.
- **P7-COPY-SEED** [CONCLUIDO: texto de usuario, ver commit de acabamentos P7] — Substituir o texto "Sem seed pré-cadastrado para este título." por linguagem de usuário. Localizar o texto exato no código antes de alterar. P3.
- **P7-TIPO-MAIS-MODOS** [CONCLUIDO: tamanho uniforme, medido 390 e 1366] — Padronizar a tipografia do botão "Mais modos" em Dividendos mobile ("Mais" e "modos" em tamanhos diferentes; regras `.div-dividend-moreviews-summary` e `.div-dividend-moreviews-meta`). P3.
- **P7-RENT-MOBILE-VAZIO** [CONCLUIDO a1016da: grade de Resultado por venda sem coluna vazia; cartao 437->344 px em 390, 1366 inalterado] — Rentabilidade mobile: coluna "Resultado não realizado" com espaço vazio grande no layout de duas colunas. P3.
- **P7-QM-TIPO-DUPLICADO** — Formulário rápido de novo lançamento (mobile): o tipo "Compra" aparece no cabeçalho e de novo no seletor de tipos. Avaliar uma única fonte de tipo. P3. Observado em captura 05 (sm36-a5e800f).
- **P7-QM-DATA-SOB-ATIVO** [CONCLUIDO: data movida para Dados da operacao; gravacao verificada] — Formulário rápido: o campo Data fica sob o rótulo de seção "ATIVO", embora seja campo da operação. Reagrupar rótulos de seção. P3.
- **P7-QM-RODAPE-FIXO** — Formulário rápido (mobile, posição inicial): a barra de ações fixa cobre a parte inferior do campo Quantidade; o campo segue acessível por rolagem. Verificar alcance por rolagem antes de alterar. P3.
- **P7-RF-BRUTO-DECISAO** — Renda Fixa, nova aplicação: sem "Valor bruto" o lançamento vai só para o histórico e o título NÃO aparece como posição (toast: "posição e custo médio preservados porque a cobertura não foi comprovada"), embora o campo esteja marcado como opcional. Decisão do proprietário: tornar o bruto obrigatório, explicitar a regra no formulário, ou aceitar o comportamento. Não alterar regra financeira sem revisão independente. Comprovado em fluxo-G (HOST, variantes A–D).
- **DECISAO-RF-VALOR-ATUAL (fechada, proprietario)** — Renda Fixa: valor bruto OU liquido valido permite criar posicao, conforme o motor (createManualRfOpeningPosition). Bruto nao e obrigatorio. Sem nenhum valor atual, o registro exige confirmacao explicita de \"somente historico\" e a posicao nao e criada. Distincao entre bruto e liquido preservada. Nao reabrir sem nova evidencia.

Preservar sem alteração: Relatórios (nota 8,5/10 do proprietário) — estrutura, indicadores em duas colunas, filtro de período, exportação no topo e seções recolhidas.
