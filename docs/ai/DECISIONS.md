# Decisões Arquiteturais Permanentes

Este documento registra decisões arquiteturais que foram validadas pelo projeto e devem ser preservadas.

## M523 — Direção visual light-first

- **Data**: 2026-10-19
- **Decisão**: Adotar o Conceito C do protótipo M522: tema claro padrão e tema escuro opcional. A mudança cobre navegação, papéis de cor, tipografia e hierarquia do Dashboard; aparência do protótipo não autoriza importar lógica ou dados.
- **Motivo**: escolha explícita do proprietário para reduzir ruído e melhorar legibilidade sem alterar contratos do produto.
- **Consequências**: atualizar `VISUAL_CANON.md` e `VISUAL_CANON_V2.md`; manter rotas, cálculos, autenticação, persistência financeira e semântica existentes.
- **Status**: Aprovada para implementação incremental na M523.

## V197 — Boot, memória e roteamento

- **Data**: 2026-09-18
- **Decisão**: Superpowers é a primeira Skill obrigatória quando disponível;
  o inventário físico é descoberto e as Skills especializadas seguem o mínimo
  conjunto relevante via `docs/SKILLS_ROUTING.md` e
  `docs/ai/SKILL_ROUTER.md`.
- **Motivo**: reduzir prompts sem sobrepor segurança financeira, persistência,
  Git ou gates humanos.
- **Status**: Ativo e vinculante.

- **Data**: 2026-09-18
- **Decisão**: `PROJECT_MEMORY.md` guarda fatos duráveis; `NEXT_STEP.md` guarda
  estado transitório; `DECISIONS.md` guarda decisões não redescobertas.
- **Motivo**: permitir novas sessões sem histórico de chat.
- **Status**: Ativo e vinculante.

## Decision 009
**Titulo**: Isolamento de trabalho paralelo

**Decisao**: Features criticas ou agentes simultaneos usam branch, worktree ou clone isolado. Cada agente confirma repositorio, branch, HEAD, status e `origin/main` antes de editar. Working tree suja de outra feature exige parada.

**Status**: Ativo e vinculante

## Decision 010
**Titulo**: Semantica de testMode

**Decisao**: `testMode` usa fixture em memoria. `save()` nao representa persistencia real e `reload` reinicializa o estado; smokes devem validar estado, UI e calculos na sessao sem exigir persistencia apos reload.

**Status**: Ativo e vinculante

## Decision 011
**Titulo**: EPERM de build:modern no sandbox

**Decisao**: EPERM ao manipular `modern/dist` somente no sandbox e bloqueio ambiental provisoriamente. Validar em PowerShell normal; nao alterar ACL, usar `takeown` ou desabilitar protecoes.

**Status**: Ativo e vinculante

## Decision 012
**Titulo**: Coerencia contabil de RF

**Decisao**: Reducao de principal nunca pode ser lucro. Apos resgate, principal e bases oficiais de valor atual permanecem coerentes. Edicao preserva o tipo oficial quando o modal nao permite editar tipo.

**Status**: Ativo e vinculante

## Decision 001
**Título**: Uso obrigatório do finance-core para cálculos financeiros

**Contexto**: O projeto contém funções estabelecidas em `finance-core.js` que implementam regras financeiras corretas e testadas. Criar funções paralelas ou duplicar lógica financeira introduz risco de inconsistência e manutenção.

**Decisão**: Sempre reutilizar as funções oficiais de `finance-core.js` para qualquer cálculo financeiro. Nunca criar funções paralelas ou duplicar lógica existente.

**Motivo**: Preservar a corretidão financeira comprovada pelos testes, evitar divergências entre cálculos e manter uma única fonte de verdade para regras de negócio.

**Consequências**:
- Todos os cálculos de valor aplicado, valor corrente, juros e rentabilidade devem usar `finance-core.js`
- Qualquer alteração em regras financeiras deve ser feita exclusivamente em `finance-core.js`
- Testes financeiros existentes continuam válidos
- Redução de surface de bugs financeiros

**Status**: Ativo e vinculante

## Decision 002
**Título**: Persistência centralizada via persistence-core

**Contexto**: O projeto possui `persistence-core.js` que gerencia o armazenamento de estado de forma segura e testada. Acesso direto a localStorage ou outros mecanismos de storage contorna proteções e pode causar inconsistência.

**Decisão**: Todas as operações de leitura e escrita de estado devem passar pelas funções oficiais de `persistence-core.js`. Nunca escrever diretamente em storage se existir fluxo oficial.

**Motivo**: Garantir que o estado seja gerenciado de forma consistente, com tratamento adequado de erros, versionamento e backup.

**Consequências**:
- Funções como `buildStoredState`, `serializeStoredState`, `parseStoredState` devem ser usadas
- Operações de backup e restauração usam as APIs oficiais
- Evita problemas de serialização e conflitos de estado
- Mantém a integridade do sistema de persistência comprovada pelos testes

**Status**: Ativo e vinculante

## Decision 003
**Título**: Estado global S como base da renderização no legado

**Contexto**: O frontend legado usa um estado global `S` (ou equivalente) que representa o estado completo da aplicação. Renderizar baseado nesse estado garante consistência entre dados e UI.

**Decisão**: A renderização da interface do usuário legado deve ser baseada no estado global `S` (ou seu equivalente via persistence), nunca em estado local ou duplicado.

**Motivo**: Prevenir inconsistências entre o estado exibido e o estado real da aplicação, especialmente após operações assíncronas ou atualizações parciais.

**Consequências**:
- Componentes que dependem de dados devem ler de `S` ou funções que acessam `persistence-core`
- Atualizações de estado devem passar pelos fluxos oficiais que atualizam `S`
- Evita condições de corrida e estados intermediários incorretos

**Status**: Ativo e vinculante

## Decision 004
**Título**: Movimentações de RF devem reutilizar saveRfMovimentacao

**Contexto**: A função `saveRfMovimentacao` contém a lógica completa e testada para salvar movimentações de renda fixa, incluindo validações, atualização de estado e efeitos colaterais necessários.

**Decisão**: Para qualquer operação que resulte em uma movimentação de renda fixa (aporte, resgate, taxa, etc.), deve-se usar exclusivamente a função `saveRfMovimentacao`.

**Motivo**: Esta função incorpora décadas de aprendizado sobre edge cases de RF, incluindo tratamento de juros, datas, valores líquidos/brutos e integração com o sistema de proventos.

**Consequências**:
- Nenhuma nova função de salvamento de RF deve ser criada
- Alterações em regras de movimentação de RF devem ser feitas em `saveRfMovimentacao`
- Garante que todas as movimentações sigam o mesmo caminho validado
- Mantém a atomicidade e consistência das operações de RF

**Status**: Ativo e vinculante

## Decision 005
**Título**: O modern/ não substitui automaticamente o legado

**Contexto**: O projeto possui um frontend moderno em desenvolvimento paralelo ao legado. No entanto, o moderno ainda não atingiu paridade funcional completa.

**Decisão**: O frontend moderno (`modern/`) não deve ser considerado substituto automático do legado (`index.html`) até que haja autorização explícita e comprovação de paridade funcional.

**Motivo**: Prevenir perda de funcionalidade, garantir que usuários não sejam expostos a recursos incompletos e manter um caminho claro de migração quando autorizado.

**Consequências**:
- Nenhum código deve assumir que o moderno está ativo ou completo
- Referências ao moderno devem ser protegidas por flags ou detecção de disponibilidade
- O legado permanece como fonte primária de verdade até autorização para mudança
- Qualquier trabalho no moderno deve seguir regras específicas de branch e fase

**Status**: Ativo e vinculante

## Decision 006
**Título**: UI deve preservar estado visual em refresh

**Contexto**: Operações de atualização de dados (como refresh de cotação) não devem causar perda de estado da interface, como abas abertas, posições de scroll ou seleções de usuário.

**Decisão**: Qualquer operação que atualize dados deve preservar o estado visual da interface existente, restaurando abas, scroll e foco após a atualização.

**Motivo**: Melhorar a experiência do usuário evitando comportamentos disruptivos durante operações normais como atualização de preços.

**Consequências**:
- Funções de refresh devem salvar e restaurar estado de UI
- Componentes devem ser resumíveis após atualização de dados
- Testes de UI devem verificar preservação de estado
- Evita frustração do usuário durante operações frequentes

**Status**: Ativo e vinculante

## Decision 007
**Título**: Skills ficam em .agents/skills

**Contexto**: O projeto usa um sistema de skills para encapsular conhecimento e procedimentos de IA. Essas skills precisam estar em localização padronizada para serem descobertas e usadas.

**Decisão**: Todas as skills locais do projeto devem ficar no diretório `.agents/skills/` na raiz do repositório.

**Motivo**: Padronização facilita descoberta, versionamento e uso consistente por diferentes agentes e ferramentas.

**Consequências**:
- Ferramentas de IA podem procurar skills em `.agents/skills/`
- Novas skills devem ser criadas nesse diretório
- Documentação referencia esse local padrão
- Facilita compartilhamento e reutilização entre sessões

**Status**: Ativo e vinculante

## Decision 008
**Título**: docs/ai é a memória persistente do projeto para IA

**Contexto**: O projeto precisa de um local centralizado para documentação permanente que oriente o trabalho de agentes de IA, separada da documentação funcional do produto.

**Decisão**: Todo conhecimento permanente destinado a orientar agentes de IA (regras, decisões, histórico, workflow) deve ficar em `docs/ai/`.

**Motivo**: Separação clara entre documentação do produto (para usuários) e documentação do processo (para desenvolvedores/IA), facilitando manutenção e foco.

**Consequências**:
- `docs/ai/` contém apenas materiais de orientação de IA
- Nenhum código de produção ou documentação de usuário vai para `docs/ai/`
- Agentes de IA devem consultar `docs/ai/` como primeira fonte de orientação
- Facilita auditar e atualizar o conhecimento de IA separadamente do produto

**Status**: Ativo e vinculante

## Decision 009 — Posição encerrada preserva o ledger

**Data**: 2026-10-22
**Contexto**: A hipótese de que ativos e histórico precisariam de exclusão definitiva como ação comum bloqueava a revisão do ciclo de vida.

**Decisão**: Exclusão definitiva do ativo e de seu histórico não é requisito do fluxo comum. Uma venda integral encerra a posição atual; os registros originais de compra e venda permanecem no ledger. A recompra do mesmo ticker reabre a posição a partir dos novos eventos. Lançamentos incorretos devem ser corrigidos pelos fluxos de edição/correção existentes, com confirmação e validação, em vez de apagar a entidade do ativo.

**Evidência e limite**: Teste E2E sintético M579.1 comprova compra, venda total, ausência da posição encerrada nas visões atuais, preservação dos eventos, rejeição de venda acima do saldo e recompra com nova base. Isso não certifica carteiras reais nem todos os tipos de evento ou o fluxo de edição; esses continuam cobertos por seus testes e contratos específicos.

**Consequências**:
- Excluir definitivamente ativo/histórico não é blocker de publicação por si só.
- Posição atual é derivada dos eventos; não remover o histórico quando a quantidade chega a zero.
- Correções devem preservar identidade, validação e confirmação dos fluxos existentes.

**Status**: Ativo e vinculante

---

## M1959 — Reconciliação HEAD + Retomada Visual + DR Plan (2026-10-27)

**Decisão**: Adotar `cf8fa490a1c4383d5779df32ee8d77a5fc9cc6fb` (feat/financial-evolution-premium) como baseline para revisão M1959, após verificação de ancestralidade (`ANCESTRY_VERIFIED=YES`) e preservação das melhorias M1955/M1958. Não fazer reset, cherry-pick, rebase ou merge — continuar no HEAD atual.

**Motivo**: HEAD atual contém todas as melhorias visuais de Ativos (tabela premium responsiva, cards mobile expandíveis) e Dividendos (KPIs canônicos, disclosure projeção, histórico recolhido) com semântica verde/vermelho validada, filtros UX com foco preservado, e ações readonly em preview sintético. `verify:release` PASS completo.

**Consequências**:
- `index.m1959-before.html` preservado como baseline ANTES (untracked, 2.5MB)
- Galeria visual em `.qa-state/visual-gallery.html` (8 capturas)
- Preview sintético read-only em `http://127.0.0.1:8080/index.html?testMode=1&testReadOnly=1`
- DR Plan criado em `docs/DISASTER_RECOVERY_PLAN.md`
- Merge para `main` só após certificação DR completa (backup real + `REAL_RECOVERY_CERTIFIED=YES`)

**Status**: Ativo — aguarda certificação DR do proprietário

## Memória técnica permanente e equipamentos de referência

- Data: 2026-11-27. Decisão: a memória técnica do projeto fica no repositório. O mapa canônico `docs/ai/CANONICAL_MAP.md` aponta os documentos existentes, sem duplicá-los. Os perfis Samsung Galaxy S25 e Dell Latitude 5450 são referências de emulação, não homologação física (ver `VISUAL_UX_RESPONSIVE_CONTRACT.md`).

## SM189 — preço médio manual e simplicidade diária (2026-11-29)

- **Decisão**: Preservar preço médio automático e permitir base manual ou importada de fonte confiável. Alteração manual exige confirmação e guarda proveniência, data de referência, quantidade, custo total e histórico. A base manual vale a partir da referência; movimentações posteriores seguem o motor financeiro existente. Voltar ao automático somente quando histórico suficiente for reconciliado.
- **Invariantes**: Não criar compras fictícias, duplicar movimentos anteriores, ou alterar quantidade, cotação, patrimônio de mercado ou proventos ao editar somente a base de custo. Não sobrescrever ajuste manual por sincronização/importação sem confirmação. Preço médio manual não comprova custo fiscal ou resultado histórico. Ausência de histórico de custo, por si só, não invalida posição atual comprovada; quantidade atual com divergência inexplicada ou identidade insegura continua bloqueada.
- **UX**: SIMPLICITY_FIRST. Usar Investidor10 como referência de facilidade e organização, sem copiar layout; preservar identidade e melhorias visuais aprovadas. Manter telas diárias objetivas e responsivas; detalhes de proveniência/auditoria sob demanda.
- **Implementação**: Reutilizar FinanceCore e PersistenceCore existentes. Qualquer extensão de schema/persistência requer mudança compatível, backup, migração e rollback seguros. Contrato detalhado em `PRODUCT_CONTRACTS.md`.
- **Status**: Diretriz permanente do proprietário; implementação completa ainda não comprovada.

### SM189 — cobertura parcial e resultado pós-referência (2026-11-29)

- **Regra**: a data de referência de uma base `PARTIAL` não avança ao incorporar novos eventos. IDs incorporados controlam o replay, inclusive para operações da mesma data; evento anterior à referência sem prova continua bloqueado. Isso não converte cobertura parcial em completa.
- **Resultado realizado**: uma base manual válida pode sustentar um subtotal pós-referência quando todos os movimentos desse intervalo foram revisados. Resultado pré-referência e histórico completo continuam desconhecidos, e a interface não os rotula como total histórico.
- **Ciclo de posição**: após venda total, preço médio atual é ausente. Uma recompra começa custo novo; a referência antiga permanece auditável, sem marcar a nova posição como `avg_manual`.
- **Status**: correção implementada localmente para homologação; execução funcional aguarda A02/A03.
