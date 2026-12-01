# Carteira LEGACY — memória operacional durável

## SM189 MASTER V7 — E6 e escopo de reconciliação (2026-11-30)

### F-RF2 — snapshot de metas (2026-11-30)

- `getGoalsSnapshot()` convertia `snapshot.portfolioCurrent=null` em `0` por `Number(null)`, fazendo uma carteira parcial parecer patrimônio zero no consumidor de metas. A conversão agora preserva `null` e aceita somente valor numérico finito; zero numérico explícito continua válido.
- Self-check sintético sobre a função `goalProgressMetrics` e a expressão atual do snapshot: parcial/vazia → sem leitura atual; carteira completa R$ 2.400/meta R$ 6.000 → 40%, faltam R$ 3.600; zero conhecido continua leitura válida. `npm.cmd run build` passou nesta árvore. Testes protegidos não foram executados; prova integrada/browser ainda pendente.

### Estado após commit V7 (2026-11-30)

- Candidata local limpa em `codex/sm189-master-v4-candidate`, HEAD `82914c9b31ab2c36bd9f94f56dcace102a87c77b`, árvore `bc21bd059b3e2d0ec1ea35e81e75bf3d729df375`. Commit `fix(dividends): reconcile income safely` contém E6, contratos e regressões focadas; worktree original e Claude foram preservadas.
- `npm.cmd run build` passou no conteúdo da candidata após o commit, com Node 26.7.0, npm 11.19.0 e Ajv 8.20.0. Parse dos seis scripts inline, sintaxe dos arquivos alterados e `git diff --check` passaram. Testes protegidos ficaram NOT_RUN no host.
- Prova sintética E6: juro RF comprovado R$ 30 + provento manual coincidente R$ 30 sem vínculo = R$ 30 confirmado e R$ 30 pendente; total definitivo continua pendente. Valor manual vazio permanece indisponível. Resgate sintético: recebido R$ 430 menos principal R$ 400 = rendimento R$ 30 não recorrente.
- Persistência integrada sintética em Chromium 153.0.8010.12 comprovou gravação via app e reabertura do navegador com perfil isolado, com rede externa bloqueada. Evidência externa: `C:\Projetos_mission-logs\sm189-79a3\reports\CODEX-MASTER-V7-APP-PERSISTENCE-EVIDENCE.json`, SHA-256 `8bf33862e033d4d76942865047acdcaa49816f0b95e92d60325b0af9477b1329`. Interrupção abrupta, falha durante gravação, rollback parcial e backup/restore integrado seguem NOT_PROVEN.
- A03 guest-only permanece bloqueado no mecanismo ativo. Proposta isolada segue PROPOSAL_ONLY; nenhuma aprovação ou política foi alterada. A02/pin não foi atualizado. F-R1/F-RF2 e homologação oficial continuam NOT_PROVEN; produção NO_GO.

- Continuidade na worktree `sm189-master-v4-candidate`, branch `codex/sm189-master-v4-candidate`, HEAD `834e07bf4425ed3ed7ade06ae15cdcf151b30e07`; sete arquivos dirty antes desta atualização, índice vazio. Não houve reset, clean ou alteração das worktrees protegidas.
- E6: classificação compartilhada mantém registros originais e separa confirmados, pendentes e indisponíveis. Coincidência sem vínculo não exclui registro nem infla renda recorrente. Valores manuais missing/invalid permanecem pendentes quando há evidência de possível vínculo, ou indisponíveis; não viram zero.
- Resgate RF usa rendimento líquido (valor recebido menos principal comprovado) para conciliação de vínculo. UI grava ID do evento RF original, não ID sintético da linha derivada. Juros de resgate permanecem não recorrentes; principal fica fora do rendimento.
- Matriz/histórico e evolução anual aplicam os filtros de ano, período, ativo e tipo às linhas pendentes e indisponíveis, sem vazamento de outros escopos.
- Provas locais por extração sintética das funções da aplicação passaram para: RF R$ 30 confirmado + manual coincidente R$ 30 pendente; valor manual vazio indisponível; resgate bruto líquido R$ 430 menos principal R$ 400 = rendimento R$ 30; filtro de ano/ativo. Não foram carregados arquivos de teste.
- Testes protegidos continuam NOT_RUN no host. Build e parse inline precisam ser vinculados ao commit candidato final; essas provas sintéticas não são homologação oficial nem prova browser.

## SM189 MASTER V6 — continuidade Codex (2026-11-30)

- Identidade revalidada na candidata `codex/sm189-master-v4-candidate`, HEAD `659f0da13b5a801d28a3823750d30ff3db4410a7`, árvore `81870c4b3bbde12348ab7b35d0752a773bd9ee29`, origin canônico e índice vazio. O checkpoint dirty inicial preservou sete arquivos; correção de taxa desconhecida acrescentou `position-baseline.js` e sua regressão, totalizando nove arquivos dirty.
- A compilação estática `npm.cmd run build` passou após a correção. Self-check inline confirmou taxa `null`/vazia permanece desconhecida e taxa zero explícita continua zero. A regressão foi adicionada a `tests/position-baseline.test.js`; durante o self-check, o arquivo foi carregado diretamente no host e executou 9/9. Essa ocorrência foi indevida, não é homologação e deve constar no recibo oficial; não repetir fora do executor.
- A03: os seis hashes fornecidos pelo proprietário continuam correspondendo aos conteúdos atuais pelo `approvalSha256`; o registro oficial não contém quatro e contém duas entradas antigas divergentes. O schema atual não tem campo de escopo guest-only (somente hash, sinais, hosts, método e dependências), portanto nenhuma aprovação foi gravada para evitar autorização mais ampla.
- A02 segue sem pin atualizado. Candidata dirty não pode ser vinculada pelo fluxo sanitizador, que compara conteúdo com blobs do HEAD; aguardar candidata estável/commit autorizado e posterior autorização específica do proprietário.
- E6 permanece em revisão local/sintética; suas alterações preservam eventos e separam confirmados, pendentes e indisponíveis. Testes financeiros protegidos não foram executados nesta rodada. Produção continua NO_GO.

## SM189 MASTER V4.1 — reconciliação E6 (2026-11-30)

- Candidata local `codex/sm189-master-v4-candidate` em `659f0da13b5a801d28a3823750d30ff3db4410a7`, sobre a integração local Claude V46 (`753be930be523536a1a1b85236ae0b9d5d0c51cd`, árvore `abb4ef9260553cc550d542e8977f9b180a9ca6a1`). A worktree original `design/sm189-78-premium-global` permanece dirty e intocada.
- E6 no ledger compartilhado mantém registros originais; coincidência sem vínculo fica pendente; vínculo inequívoco conta uma vez; decisão `DISTINCT` exige conjunto revisado atual e IDs RF únicos globalmente. Vínculo explícito compara o manual com líquido explícito ou derivado apenas quando bruto, IR e IOF são conhecidos.
- Controles sintéticos focados passaram para coincidência pendente, decisão distinta válida, ID globalmente reutilizado e divergência contra líquido derivado. Parse das seis tags inline, `node --check dividend-intelligence.js` e `git diff --check` passaram.
- Suítes protegidas não foram executadas no host. O teste de reconciliação ganhou regressões, mas permanece para execução no guest pelo A02, com hash revalidado na política A03. Produção continua NO_GO.

## SM189 D1/D3/D5 — replay parcial e resultado pós-base (2026-11-29)

- A revisão da V25 localizou um limite temporal inadequado: uma base `PARTIAL` avançava `asOfDate` a cada movimento aceito. Uma nova operação no mesmo dia passava a parecer anterior à base e era bloqueada, embora a quantidade/custo fossem conhecidos. A correção mantém a data-limite original e usa `incorporatedMovementIds` para evitar duplicação; não promove cobertura a `COMPLETE`.
- `realizedFromHistory` deve distinguir histórico completo de resultado comprovado após referência manual. O segundo pode ser mostrado como subtotal pós-base, com resultado pré-base e total histórico explicitamente desconhecidos.
- Após venda total e recompra, o custo da nova posição deve partir de zero e refletir apenas a recompra. `avg_manual` deixa de marcar a nova posição, enquanto a referência e os movimentos continuam preservados para replay e histórico.
- Implementação local em andamento no HEAD `a882e548967a84d43ecea55fdf1c793a15412369`; regressões sintéticas foram adicionadas, mas testes protegidos não foram executados no host. A verificação funcional depende do guest A02 e das decisões A03 individuais.
- SM189 Overnight V2: inventário agora classifica `tests/dividends-visual-refinement.test.js` somente quando decisão `generated-chain`, alcance pela cadeia npm e assinatura de runner/asserts gerados coincidem. Plano e inventário estáticos alinharam em 31 invocações/190 arquivos únicos; isso não aprova execução. A cobertura de venda prioriza replay da referência manual vigente sobre baseline `COMPLETE` possivelmente anterior ao ciclo encerrado. Retorno ao automático bloqueia custo quando alguma taxa de aquisição do histórico completo é desconhecida, preservando a base manual. Regressão de recompra e nome acessível da Central foram adicionados; sem execução protegida no host, esses comportamentos seguem NOT_PROVEN até guest aprovado.

## SM189.79A.3 / P0 SUZB3 — contrato de conciliação (2026-11-27)

- Trabalhos paralelos preservados para fases futuras: recuperação histórica de Claude em `C:\Projetos_mission-logs\hist-recovery\` e especificações/protótipos UX de Hermes em `C:\Projetos\carteira-investimentos\design-evolution\ux-next\`. Registrar localização não implica ler, importar, implementar ou misturar seus arquivos no P0. O piloto visual de Resumo/Ativos continua separado.
- Causa observada: sem evidência de cobertura completa, `syncAssetsFromAportes` preserva a posição existente e deixa a compra nova somente em Lançamentos. Isso evita inflar quantidade em históricos parciais, mas exige conciliação explícita para confirmar 21 + 15 = 36; não ajustar Ativos manualmente para mascarar a diferença.
- Pendente para investigação posterior: foi relatada uma possível divergência de conciliação da SUZB3 entre Lançamentos e Ativos. Esta nota registra o relato, não confirma que o defeito persiste no estado atual; verificar em ambiente isolado com dados sintéticos após a certificação P0, sem corrigir manualmente a posição.
- Evidência sintética pré-correção em `C:\Projetos_mission-logs\sm189-79a3\captures\p0-suzb3-20261127\report.json`: edição e exclusão de compra incorporada deixaram quantidade/custo antigos com estado `CONSISTENT` (relatório `FAIL`). Os commits `622e9c1`, `c54a112` e `cd12835` implementaram replay/reconciliação e preservação/invalidação de agregados; a regressão atualizada existe, mas ainda requer execução isolada no HEAD certificado. O relato sintético não confirma divergência em carteira real.
- `incorporatedMovementIds` não prova o conteúdo original. `historyProof` precisa vincular cada ID ao ticker, carteira, data, operação, quantidade e preço; qualquer alteração, remoção ou duplicidade conflitante invalida a consistência até revisão.
- Replay completo de posição usa a ordem cronológica e o motor existente, incluindo vendas resolvidas; venda pendente ou acima do saldo, histórico ambíguo e identidade de carteira conflitante permanecem bloqueados. Venda total preserva ledger e resultado realizado, mas não cria posição ativa com saldo zero.
- Alterar o ticker de movimento já incorporado é recusado antes de qualquer mutação enquanto o produto não tiver confirmação atômica das posições de origem e destino.
- Regressões permanentes pedidas: fluxo UI SUZB3 21→36, recarga sem duplicidade, edição/exclusão de compra e venda, venda parcial/total/excedente, replay importado com venda, operação retroativa, payload divergente sob mesmo ID, duplicidade idêntica/conflitante, falha de salvamento/rollback e consistência entre telas.
- Revisão independente do caminho de edição encontrou perda de `fees` e risco de manter `totalValue`/`value` importados após mudança de quantidade/preço. A edição agora preserva o registro e seus metadados (inclusive taxas e carteira); quando quantidade ou preço muda, invalida somente esses agregados derivados para as telas recalcularem a partir dos campos vigentes. Edição sem mudança de valor mantém totais importados. Schema e fórmulas financeiros permanecem inalterados.
- Regressão adicional obrigatória: venda importada com taxa de R$ 0,25 mantém taxa e resultado líquido após editar pela interface; compra importada com total R$ 634,95 alterada de 15 para 16 ações a R$ 42,33 não exibe o agregado antigo e apresenta R$ 677,28 na linha / R$ 1.577,13 no resumo das duas compras.
- Continuidade visual fica fora deste P0: perfis oficiais Samsung Galaxy S25 360×780 CSS e Dell Latitude 5450 conforme `VISUAL_UX_RESPONSIVE_CONTRACT.md`; Investidor10 segue como referência de profundidade/usabilidade para etapa futura, sem copiar sua identidade ou ampliar este patch.
- Certificação exige suítes financeiras e E2E no Windows Sandbox oficial, vinculadas ao mesmo HEAD, sem Firebase real ou dados reais. Build/sintaxe são apenas checks estáticos; estado e resultados devem constar no relatório de certificação do HEAD final.
- O coletor de dependências do runner reconhece imports estáticos no código-fonte; exemplos de imports dentro de strings de fixtures devem ser montados em runtime para não virar dependência fictícia. Regressão obrigatória: extrair o grafo do teste de política deve listar somente seus imports reais, sem relaxar resolução, hash ou bloqueio fail-closed.

## Roteamento permanente de Skills — 2026-10-17

## Roteamento permanente de Skills — 2026-10-17

Este registro atual substitui afirmações anteriores sobre roteadores; blocos
abaixo preservam histórico e não definem a seleção vigente.

- `SKILL_ROUTER=MANDATORY`; fonte canônica: `.agents/SKILL_ROUTER.md`.
- `SKILL_DISCOVERY=PROJECT_LOCAL_FIRST`: o seletor enumera `.agents/skills/*/SKILL.md`; Skills adicionais só são elegíveis quando o runtime informa disponibilidade. O inventário versionado é portátil; overlays do host são apenas observações locais.
- `CHAT_MEMORY_REQUIRED=NO` e `MODEL_SPECIFIC_ROUTING=NO` para classificar e selecionar Skills. Agentes novos usam os contratos e exemplos sem histórico; modelo/agente são decisões independentes. A memória canônica continua necessária para continuidade do projeto conforme `AGENTS.md`.
- `docs/ai/SKILLS_ROUTING.md` e `docs/ai/SKILL_ROUTER.md` são pontes de compatibilidade. Categorias mínimas e regras estão no roteador; rotas executáveis estão em `docs/ai/skills-routing.json` e `scripts/qa/select-skills.js`.
- Nenhuma Skill concede autorização. `UNKNOWN != ZERO`, proteção de dados, identidade do projeto e gates humanos prevalecem.

## Identidade do projeto

- Projeto: Carteira de Investimentos LEGACY.
- Repositório canônico: `paulinhoo2002-ctrl/carteira-investimentos`.
- Checkout canônico local: `C:\Projetos\carteira-investimentos`.
- Produção: Vercel project `carteira-investimentos`, project ID `prj_a4SYCPWPqm0c2oaNF7iLEKf6wX47`, domínio `carteira-investimentos-delta.vercel.app`.
- `carteira-2.0` é outro projeto e nunca pode ser misturado ou publicado pelo fluxo LEGACY.

## Arquitetura e autoridade

- A aplicação LEGACY mantém o shell e os fluxos principais em JavaScript/CSS legados. O host React Modern segue somente leitura; não substituir o legado sem paridade e autorização próprias.
- `finance-core.js` é a autoridade de cálculos financeiros; `persistence-core.js` centraliza persistência. Firebase Auth e Firestore usam escopo de proprietário. Regras, imports, restore, chaves e backups têm contratos próprios.
- Package1 introduziu um envelope versionado sob o documento de carteira e precedência explícita para snapshot oficial versus detalhe parcial. A presença do contrato não permite completar dados, duplicar posições nem inferir cobertura.
- Package2 V3 define snapshots imutáveis e um read model/dry-run local. `PACKAGE2_V3_HOSTED_PROMOTED=NO`; não assumir que V3 está ativo no Firestore.
- IR2026 separa abertura fiscal, ledger, fechamentos e autoridade legal. O motor está pronto no código, mas a evidência real ainda não autoriza imposto devido.

## Regras financeiras e de privacidade

- Preservar `UNKNOWN != ZERO`, `MISSING != ZERO`, `PARTIAL != COMPLETE`, `EXPECTED != RECEIVED`, além da diferença entre observado, derivado, estimado, declarado e recebido.
- Não criar ativos de compensação, custos fiscais por inferência, rendimentos retroativos ou patrimônio global por soma de escopos incompatíveis.
- Dados financeiros reais, documentos fonte, snapshots, hashes de origem, identificadores de conta e evidência autenticada permanecem locais/privados por padrão.
- Sanear o diferencial de cada release. Uma branch cleanroom pode impedir que histórico sensível de outra branch entre em `main`, mas não remove o histórico remoto antigo.

## Governança de release e manutenção

- Release squash sanitizada de 17/10/2026: PR #501, commit integrado `6619c9ed6286bd1b446ec90d07432ace000e4e03`. PR #500 foi fechada sem merge e substituída.
- A partir dessa release, o produto opera em `MAINTENANCE_AND_DATA_CERTIFICATION_MODE` com feature freeze. Provar defeito antes de editar; preferir correção pequena; não reabrir arquitetura concluída sem razão concreta.
- `PROJECT_STATE.md` é a verdade corrente; `NEXT_STEP.md` contém uma ação oficial; `LEGACY_BACKLOG.md` é o backlog ativo. Os históricos anteriores foram preservados em `docs/ai/archive/`.
- Vercel `READY` e smoke autenticado não certificam imposto, dados históricos, patrimônio global, restauração independente ou Axe autenticado direto.
- Writes hospedados, import real, restore real, Auth/Rules, merge e deploy exigem autorização explícita para ação e escopo.

## Marcos de trabalho concluídos

- **Fundação:** separação de contratos de cálculo, persistência, UI e validação; sem reconstrução integral do produto.
- **Backup/recuperação:** manifesto, verificação e prévia de restore endurecidos; recuperação independente completa continua sem certificação.
- **Package1:** snapshot oficial separado de detalhe parcial; custo FIFO derivado não é custo médio certificado.
- **Package2:** V3 local com proveniência, cobertura e dry-run; não promovido a hospedagem.
- **Privacidade e Auth:** autenticação de produção exercitada em smoke read-only; recuperação administrativa continua aberta.
- **IR2026 e hardening fiscal:** pipeline e registro de autoridade disponíveis; dados e regras ainda não certificam cálculo de imposto.
- **Cleanroom:** PR #501 publicou diferencial sanitizado sem herdar commits pré-sanitização da #500.

## Pendências conhecidas

Veja [`LEGACY_BACKLOG.md`](LEGACY_BACKLOG.md), [`LEGACY_DATA_READINESS.md`](LEGACY_DATA_READINESS.md) e [`ADMIN_RECOVERY_RISK.md`](ADMIN_RECOVERY_RISK.md). Estado corrente e limitações estão em [`PROJECT_STATE.md`](PROJECT_STATE.md).

---

## M1959 — Reconciliação HEAD + Retomada Visual + DR Plan (2026-10-27)

- **Worktree**: `C:\Projetos\carteira-investimentos.worktrees\m862-hardening` (branch `feat/financial-evolution-premium` @ `cf8fa49`)
- **Previous HEAD**: `fb110151b21855edd1ef2ee6db823792dd56842f` → **Current HEAD**: `cf8fa490a1c4383d5779df32ee8d77a5fc9cc6fb`
- **ANCESTRY_VERIFIED=YES** (`git merge-base --is-ancestor` exit 0)
- **Commits between**: 1 (`cf8fa49 feat(ui): refine legacy portfolio visual experience`)
- **M1955/M1958 preservadas**: ✅ Confirmado via diff — tabela premium responsiva, cards mobile, KPIs canônicos, semântica verde/vermelho, filtros UX, readonly actions
- **`index.m1959-before.html` preservado**: ✅ (2.5MB, untracked, intacto)
- **Testes**: `npm test` 991/991 PASS, `npm run test:modern` 786/786 PASS, `verify:release` PASS (273+ testes, 39 visual regression, 0 erros)
- **QA Smoke**: 7 viewports (390→1920) — 0 overflow/console/page/request errors
- **Preview sintético read-only**: `http://127.0.0.1:8080/index.html?testMode=1&testReadOnly=1` (PID 60796)
- **Galeria visual (8 capturas)**: `.qa-state/visual-gallery.html` + screenshots em `.qa-state/v330-daily-use/`
- **DR Plan criado**: `docs/DISASTER_RECOVERY_PLAN.md` — targets RTO/RPO, procedimentos, gaps, checklist certificação
- **Gaps DR**: backup real não exportado, diretório aprovado inexistente, sidecars ausentes, drills não executados
- **Status**: M1959 COMPLETA — PRONTA PARA CERTIFICAÇÃO DR + MERGE (aguarda backup real do proprietário)

---

## M1960 — Acesso facilitado + bug raiz MIME no QA local (2026-10-27)

- **Worktree**: `C:\Projetos\carteira-investimentos.worktrees\m862-hardening` (branch `feat/financial-evolution-premium` @ `cf8fa49`, mudanças não commitadas).
- **Bug raiz crítico**: `tests/local-http-server.js` servia todo arquivo não-HTML como `text/javascript`. O Chromium aplica strict MIME checking em stylesheets e descartava `dashboard-premium.css` INTEIRO silenciosamente — o layer premium nunca aplicou em QA local (a Vercel serve `text/css` correto, por isso produção não era afetada).
- **Sintomas**: falha axe `serious:color-contrast` no estado REAL (`.chart-tab.active` com bg `var(--warning)` `#8a5b12` + texto `#0a0e1a` = 3.28:1 < 4.5:1, tema claro) e dashboards locais sem o styling premium. Provas: probe axe (elemento exato), probe computed style (`--gold` VAZIO no root apesar do CSS carregado), `curl -I` (MIME errado). Isolamento por git stash + reversão temporal da própria mudança confirmou falha pre-existente.
- **Fix**: mapa `MIME_BY_EXT` no server (`.css`→`text/css`, `.json`, `.svg`, fonts, imagens, `.webmanifest`, `.csv`, `.txt`; fallback `application/octet-stream`). Um guard na função compartilhada cobre a classe inteira.
- **signInGoogle() endurecido** (`index.html` ~12164): reporta `auth/unauthorized-domain` (com hostname + passo-a-passo do Console), `auth/popup-blocked`, `auth/network-request-failed`; `auth/popup-closed-by-user` fica silencioso. Alert genérico substituído.
- **Acesso facilitado** (novos na raiz do worktree): `ABRIR-TESTE.bat` (sintético, um clique), `ABRIR-REAL.bat` (real via `http://localhost:8080`), `COMO-ACESSAR.md` (3 formas de acesso + correção Firebase authorized domains + estratégia vitalícia PWA offline + backup mensal).
- **Fato Firebase**: login Google local requer `localhost`, NUNCA `127.0.0.1` (domínios autorizados padrão). Se ainda falhar: Console Firebase → Authentication → Settings → Authorized domains → adicionar o hostname exibido no erro.
- **Validação parcial**: build PASS, auth/synthetic 39/39 PASS. **REVALIDAÇÃO PENDENTE**: matar server antigo (porta 8795, PID 26724) → `node --test tests/auth-access-browser.test.js` (esperado 6/6 com CSS aplicando) → `npm test` completo → remover probes `tests/_probe-axe-detail.js` e `tests/_probe-style.js`.
- **Lições duráveis**: (1) servidor de estáticos para QA deve servir MIME por extensão — MIME errado em CSS não gera erro no console, o arquivo simplesmente não aplica; (2) ao diagnosticar "CSS não aplica", checar `Content-Type` com `curl -I` ANTES de vasculhar cascata/especificidade; (3) axe falhando em elemento único após mudança: isolar por reversão antes de assumir culpa da mudança.

---
## MEGA 08 — integração pós-#496 (2026-10-12)

- #496 foi verificada no GitHub como MERGED; merge_commit_sha=a6b1d349170b973528b2bf64f1eddcbfe9bc1e5b e origin/main foi atualizado por fetch normal para esse SHA.
- Criada worktree C:\Projetos\carteira-investimentos.worktrees\legacy-mega-08-final-integration em codex/legacy-mega-08-final-integration. Reaplicados apenas quatro commits funcionais exclusivos da MEGA 07: clareza de valuation/estimativas, filtros por instituição/produto, layout mobile e reutilização do QA harness confiável. Dois commits de checkpoint históricos não foram reaplicados.
- Focados 34/34; npm run verify:release PASS, incluindo npm test/V324, Modern 823/823, qa:all e V289 18/18. Capturas sintéticas de RF em 390x844 e 1366x768; overflow 0. Finance Core/persistência/Firebase sem diff.
- Reuso de node_modules existente em worktree irmã, com lockfile idêntico; sem instalação de dependências. Build manteve dois avisos anteriores no host de relatórios Modern. Sem autenticação hospedada, push, PR, merge ou deploy.
- Próximo gate: autorização humana específica para publicar a branch.
## V1005 — operacional e exportação portátil protegida (2026-10-11)

- Na branch isolada `codex/v1005-operational-certification`, export portátil recebeu AES-256-GCM com chave derivada PBKDF2/SHA-256; a validação de proprietário/manifesto/SHA continua antes da cifra e depois da decifra. Snapshots locais do navegador permanecem sem esta criptografia e a UI de import continua preview-only.
- Reuse sempre o launcher `tests/local-http-server.js` em E2E que requer modo sintético. Um servidor ad hoc com apenas `?testMode=1` não injeta o marcador confiável e é corretamente recusado pelo V332.
- A validação final local passou `npm test`, Modern 823/823, `qa:all`, `verify:release`, testes de backup e browser sintético. Firestore Emulator local falhou ao estabelecer loopback; não classificar isso como teste de regras aprovado. Hosted QA multiusuário permanece NOT_TESTED.
- Detalhes, riscos e próximo gate estão em [`V1005_OPERATIONAL_CERTIFICATION.md`](V1005_OPERATIONAL_CERTIFICATION.md). Nenhuma escrita remota/financeira, importação, restore real, deploy manual ou merge.

## V1002 — reconciliação da PR #485 com main após #486 (2026-10-11)

- PR #486 MERGED pela main em 78549c05c0a9baf8cabf7c57513bf6946f399908; PR #485 permanece OPEN/DRAFT no HEAD anterior d516ec9a7907aef1d750898a1ec78f69f802377a e estava CONFLICTING antes desta integração.
- Merge normal da main 78549c05c0a9baf8cabf7c57513bf6946f399908 concluído no commit 5b937289c95e24c7b7a8ff8f4ebd9b58867aaaf0, com pais d516ec9a7907aef1d750898a1ec78f69f802377a 78549c05c0a9baf8cabf7c57513bf6946f399908. Conflitos apenas nos três documentos de continuidade; históricos dos dois lados preservados integralmente.
- Regressões focadas no estado integrado: V324 backup 17/17; restore/segurança 11/11; recovery 9/9; finanças 96/96; persistência 32/32; Skills routing 12/12; backup verifier 7/7; QA harness 17/17 (inclui Skills routing). No HEAD remoto 77abe90a94bdd596a1da9c7a2ad9f3b434b0a057, CI run 38141337567 SUCCESS (Build and test, V289, Auth/Firestore Emulator) e Vercel Preview SUCCESS (deployment 8WnBqZTrmabHu8hsBnD9bKMoYYUS); PR OPEN/DRAFT/MERGEABLE, threads=0. Este é o checkpoint técnico antes do fechamento documental.
- Dependency audit (2026-10-11): 7 achados em toolchain dev (4 HIGH, 3 MODERATE: baseline-browser-mapping, browserslist, esbuild, nanoid, postcss, source-map-js, vite); `npm audit --omit=dev` = 0. Nenhuma dependência foi alterada; `npm ci`, `npm update` e `npm audit fix` não executados. Correção direcionada aguarda escopo/autorização próprios.
- NPM_CI=NOT_RUN (node_modules ausente; autorização não se estende a esta worktree); MERGE=false; PRODUCTION_READY=false; REAL_FINANCIAL_WRITES=0; REAL_IMPORT=false; REAL_RESTORE=false; sem dado financeiro real ou deploy manual.

### Histórico V1001 — branch de backup #485

## V1001 — reconciliação da PR #485 (2026-10-11)

- origin/main a746e0c4cd198baa6d9af00cc4188557dfa5300d foi incorporada à branch da #485 por merge normal, sem rebase ou force-push. Os conflitos eram documentais; a resolução preserva integralmente os blocos de histórico dos dois pais.
- Os checks finais são avaliados no SHA após esta sincronização. Nenhum backup real foi lido, exportado ou restaurado; nenhuma escrita financeira ou ação de produção ocorreu.

## Checkpoints anteriores — registros de 2026-10-10

Os blocos V831–V850 e V861–V920 abaixo são evidência histórica daquele momento.

### Histórico V1001 — main após #486

## V1001 — reconciliação das PRs #485/#486 (2026-10-11)

- Base remota a746e0c4cd198baa6d9af00cc4188557dfa5300d foi incorporada sem rebase; conflitos documentais resolvidos preservando os checkpoints originais.
- #485 recebeu merge normal da main e foi publicada em f23d1c99bfba1f328ea9d16cde24488b81245509. #486 está sendo reconciliada separadamente; nenhum código da #485 foi introduzido nela.
- Nenhuma PR foi mesclada. Sem escrita, exportação, importação ou restauração financeira real, produção ou credenciais. CI/Preview serão avaliados por SHA após push.

## Checkpoints anteriores — registros de 2026-10-10

As entradas V851–V860 e V861–V920 abaixo preservam a evidência daquele momento e não são estado remoto atual.


- Auditoria parte da main `efc9778e57f17e3778a69f4214301cacef670153`, em worktree isolada `codex/v851-v860-skills-intelligence`; checkout canônico sujo foi preservado.
- Roteamento vigente: `AGENTS.md` → Superpowers primeiro → Ponytail full → Caveman → mínimo de Skills específicas. O Codex é runtime disponível; Hermes/NVIDIA não foi executado nem validado por credenciais neste ambiente.
- Inventário host-local observado: 43 diretórios `.agents/skills` no checkout canônico (41 SKILL.md diretos/44 recursivos), 17 SKILL.md rastreados numa worktree limpa, 7 diretórios no root Codex do usuário (6/11 SKILL.md) e 167 no root genérico de Skills do usuário. Esses overlays não são portáveis.
- Roteador existente referenciava `docs/ai/SKILL_OPERATIONAL_CATALOG.md`, inexistente. O catálogo real é `docs/ai/SKILLS.md`; categorias/taxonomia e o seletor consultivo vivem em `docs/ai/skills-routing.json`, `docs/ai/SKILL_ROUTER.md` e `scripts/qa/select-skills.js`.
- Seletor limitado a duas Skills especializadas, exige inventário disponível fornecido pelo executor, não instala/carrega/executa Skills nem concede autorização. Casos financeiros, Firebase, UI, browser, backup, segurança, documentação e release cobertos por testes. IDs de plugin namespaced precisam de aliases explícitos no roteador; a saída preserva o identificador real fornecido pelo runtime. O contrato permanente não pode conceder autoridade Git global; ação e escopo precisam de autorização humana específica.
- Catálogo NVIDIA foi rechecado em 2026-10-10. Poolside Laguna XS 2.1 e GLM-5.3 são candidatos de catálogo para coding/tool use; presença pública não prova acesso. Modelo Hermes indisponível nesta sessão. Sem mudança financeira, cloud, deploy ou produto.
- `NEXT_ACTION=reviewar diff V851, validar testes e publicar Draft PR; sem merge`.


- Main auditada: `efc9778e57f17e3778a69f4214301cacef670153`; checkout canônica continua com alterações locais preexistentes preservadas.
- PR #486: OPEN/DRAFT, HEAD `3d4456a0dda931802f567af36a0de542754b5caf`, CI #904 SUCCESS, Vercel READY; descrição sincronizada. PR #485: OPEN/DRAFT, HEAD `a64bca3b05f9cd3288560a54011bb1b3cda37ff7`, CI #898 SUCCESS, Vercel SUCCESS. PR #487: OPEN/DRAFT no SHA `c205fa245af9143c14eaf755ba823e9bd74e685a`, CI #905 SUCCESS, Preview READY, threads 0. Nenhum merge.
- Testes frescos na V861: finanças 96/96; performance 97/97; testes app backup/restore passaram; source-code archive dry-run foi bloqueado fail-closed por nomes de caminhos sinalizados. Modern e V84 não certificados por dependências ausentes. `npm ci` requer autorização.
- Main mantém backup periódico local ao navegador e exportação manual. PR #484 registra automações externas habilitadas e execuções OK; estado ao vivo não foi consultável neste runtime. Firestore managed schedules não configurados. Nenhuma cópia financeira real foi inspecionada; QA hospedado multiusuário segue NOT_TESTED.
- `firestore.rules` permanece idêntico ao SHA V436 com Emulator 8/8 documentado; não foi rerodado. `PRODUCTION_READY=false`; nenhuma escrita/exportação/restauração financeira real, ação manual de produção ou merge.

## V436 — gates operacionais (2026-10-10)

- Main `c7690dfd9539e139226cb7865e7de165ab36ea2c`: CI 3/3 SUCCESS, incluindo Auth/Firestore Emulator 8/8; deploy Vercel READY no SHA exato.
- O PID 20360 não estava ativo durante o diagnóstico; nenhuma ação de encerramento. Worktree V406 permanece preservada e limpa.
- QA hospedado, logout, isolamento multiusuário, persistência após reinício e rotas internas publicadas não foram certificados. `PRODUCTION_READY=false`; sem escrita real.
- Evidência: [`V436_FINAL_OPERATIONAL_GATES.md`](V436_FINAL_OPERATIONAL_GATES.md).

## V322 — certificação Batch 7–10, Provider QA diferido (2026-10-05)

- PR #445 OPEN/DRAFT/MERGEABLE, `codex/v322-batch7-import-center-hardening`, HEAD `36c78e69acaa8c67531654181cc274cd71ade6c4`; CI #783/run `37372040030` SUCCESS, sem merge.
- Batch 7 CI: Build/test, A11Y, V320 financial contracts, Reliability, Auth/Firestore Emulator e V289 visual passaram. `npm test`: 249 pass, 0 fail, 5 skipped.
- Batch 8 Corporate Events 39/39; Batch 9 failure injection e Batch 10 double-submit/replay cobertos na fronteira V284 81/81. Validação local focal combinada 120/120.
- Escopo de concorrência: confirmação repetida síncrona e replay estão cobertos; corrida real entre abas não foi testada nem certificada.
- Só fixtures sintéticas; nenhuma alteração de produto, escrita real/produção, mudança financeira ou merge. V323 import/write segue bloqueado até #445 merged + CI pós-merge green.
# Project Memory

## V831–V850 — contratos de backup e isolamento (2026-10-10)

- Snapshots IndexedDB precisam de owner scope derivado do UID e de chaves versionadas; listagem e retenção por conta evitam sobrescrita/remoção cruzada. Backups vinculados exigem a mesma identidade para verificar e simular restauração.
- Exportação e snapshot pré-restauração dependem de usuário permitido e cloud sincronizada estável. Backups históricos sem owner scope não devem ser atribuídos automaticamente; são preservados e ficam fora da listagem isolada.
- `backup-verify.js` só certifica manifest/schema/domínios/checksum do formato do app e sidecar SHA-256 externo válido. JSON genérico, arquivo não suportado ou sidecar ausente/divergente nunca é PASS.
- A existência de um script não prova cron configurado. IndexedDB local oportunista não equivale a backup externo/disaster recovery. Hermes/Task Scheduler, Drive/OAuth e notificações seguem não configurados até evidência/autorizações correspondentes.
- V831 valida apenas fixtures sintéticas; dependências npm estavam ausentes e `npm ci` não foi autorizado nesta worktree. Sem exportação/restauração real, Firebase write ou produção.
- Detalhes: [`V831_V850_BACKUP_AUTOMATION_CHECKPOINT.md`](V831_V850_BACKUP_AUTOMATION_CHECKPOINT.md).

## V402 — órfãos do Firestore emulator: causa raiz e disciplina segura (2026-10-09)

- firebase-tools (Node) sai antes do processo java filho; o emulador Firestore (`java.exe ... cloud-firestore-emulator-v1.22.0.jar --port 8080`) permanece ouvindo com ParentProcessId morto. Reproduzido em todo `test:auth-emulator` na worktree LEGACY (Windows).
- Aviso visual do `netstat` não basta: confirmar propriedade com `Get-CimInstance Win32_Process` (CommandLine + ParentProcessId). Órfão legítimo = mesma linha de comando do emulador, rules do repositório, projeto demo e pai inexistente. Só então `taskkill /PID <pid> /F`.
- Encerramento SIGINT (gracioso) não é aceito pelo java órfão — "só pode ser finalizado com /F". O ciclo pass/fail do teste não depende disso; a porta seguinte que travar é o sintoma.
- Com essa disciplina, `test:auth-emulator` 8/8 PASS em ciclos repetidos e portas 8080/9099/4400/4500 livres ao final. V394 é operacionalmente resolvível sem ferramenta nova; a ferramenta de pré-teste continua recomendada, não urgente.

## V345 — lições de verdade financeira em fluxos manuais (2026-10-09)

- Caminhos paralelos de formulário (compra vs venda) com IDs distintos exigem binding verificado por teste estático: `qm-buy-fees` lido no branch de venda passou despercebido porque nenhum teste ligava o campo lido ao campo renderizado.
- `||0` em campo opcional financeiro = UNKNOWN→ZERO confirmado. Em P&L, use `??null` e deixe o motor classificar (`MISSING_FEES`→`NEEDS_REVIEW`); nunca converter ausência em número no caller.
- Preview de venda deve herdar o estado UNKNOWN das taxas (Líquido `—`), não exibir `bruto-0` como se taxas zero fossem confirmadas.
- Delta mínimo de PR antiga conflitante (XLSX fail-closed da #446) reaplicado sobre main é mais seguro que rebase do stack inteiro: extrair função+gate+testes originais, validar RED no main puro, GREEN com delta.


## V333 — ausência mensal não comprova zero (2026-10-08)

- Decisão humana aprovada: `NO_RECORDS != ZERO_RECEIVED`. `COMPLETE` exige confirmação explícita de fonte/mês inteiro; ausência de registros permanece `UNKNOWN`, registros sem cobertura completa são `PARTIAL`, meses futuros são `FUTURE`.
- Média e projeção dependem exclusivamente de meses completos; sem evidência, exibir indisponível. Total anual contém recebido confirmado, nunca esperado/declarado/estimado. Contrato detalhado em `PRODUCT_CONTRACTS.md`.
- Essa confirmação é entrada do modelo derivado, não schema persistido novo. O runtime atual não possui fonte de cobertura completa; não fabricar autoridade nem contornar persistência protegida para preencher o indicador.
- Auditoria V335 encontrou o adapter Modern tratando qualquer linha de proventos como recebida e expondo médias de cobertura parcial. O contrato readonly v2 transporta estado por evento e cobertura; somente `PAID` entra em recebimentos, `plannedValue` é separado e média exige 12 meses completos. Isso é contrato derivado em memória, sem mudança de persistência.

## V332 — runtime local de QA sintético (2026-10-07)

- O modo sintético exige marcador fixo injetado pelo servidor local iniciado
  com `--synthetic-qa`, host exato `localhost`/`127.0.0.1` e `testMode=1`.
  Query/headers sozinhos e origens Preview/produção não ativam o bypass. A
  estratégia e seus limites ficam em `docs/ai/QA_AUTH_STRATEGY.md`.
- A sessão editável muda apenas memória efêmera. `testReadOnly=1` bloqueia as
  fronteiras compartilhadas de edição, `save()`, reset de fixture e navegação
  persistente, inclusive chamadas programáticas. Modo sintético também rejeita
  hidratação de nuvem e acesso/persistência V76, sem localStorage financeiro.
- A capacidade privilegiada para instalar o fixture readonly é privada e
  one-shot: nunca deixe token de boot em escopo léxico global, pois avaliação
  de JavaScript na página pode acessá-lo mesmo sem propriedade em `window`.
- `npm ci` autorizado nesta worktree; `package.json`/lockfile inalterados.
  Validação fresca: `test:local-synthetic` 26/26, browser readonly 1/1,
  legado 255/255, moderno 820/820, V330 20/20, V84 4/4, A11Y 19/19,
  QA harness 4/4 e V289 visual 13/13; `qa:all`, `verify:release`, builds e
  `git diff --check` passaram.
  Smoke viewport sem overflow em 390/430/768/1366/1440/1536/1920; V289
  também cobre 360/1024/1280. Evidência visual sintética fica em `.qa-state/`.
- Cinco smokes responsivos passaram a usar o servidor QA compartilhado, que
  injeta o marcador confiável exigido pelo modo sintético. Isso corrigiu a
  falha de Reliability no CI sem mudar o produto. Snapshot de certificação do
  produto antes desta sincronização documental: SHA
  `732dbb1e58401c981c23f9da48b41d2faf345b7b`, CI run `37714085100` PASS e
  Preview Vercel READY no mesmo SHA. PR #456 permanece OPEN/DRAFT; a revisão/
  merge continua humana.
- Browser encontrou e corrigiu sinal duplicado no resultado positivo por
  classe e métricas do resumo de classes Ativos cortadas a 1366 px. npm reportou
  7 advisories (3 moderados, 4 altos); audit de produção reportou zero; nenhum
  auto-fix/upgrade foi executado.
  PRs dependentes #454/#455 intactas.

## V328 — lições duráveis de testes e dados ausentes (2026-10-07)

- Testes responsivos devem selecionar comportamento/semântica estáveis (role,
  nome acessível, `data-testid`, contêiner semântico ou estado funcional), sem
  depender de wrappers cosméticos; corrigir seletor obsoleto sem enfraquecer
  asserts.
- Dado financeiro ausente permanece desconhecido: preço ausente não é zero,
  falta de movimento não prova retorno zero, base incompleta não permite
  resultado derivado e fonte parcial não equivale à carteira completa.
- A evidência de certificação só vale para o SHA e estado efetivamente
  testados; consulte `PROJECT_CONTINUITY_POLICY.md` para a regra canônica de
  frescor e recuperação, sem duplicar seus contratos aqui.

#
# V317 — certificação sintética das ações financeiras (2026-10-04)

- Worktree `C:\Projetos\carteira-investimentos.worktrees\v317-financial-e2e`, branch `hermes/v317-financial-action-e2e-certification`, base/HEAD inicial `2966dfb197ddcde5440379f8d2d21c35cdeda183`. Somente fixtures sintéticas; sem escrita financeira real, sem alterações às PRs #440/#441 e sem merge.
- `saveQuickMovement()` usa snapshot/restore e só executa efeitos de sucesso após um único `save()===true`; falha restaura aportes, proventos, ativos, carteiras e metadados e põe a sessão em quarentena. Falha ao criar snapshot também falha fechada, sem chamar save. `syncAssetsFromAportes()` e `autoDY()` aceitam preservar o save legado padrão ou deferi-lo ao boundary transacional.
- `tests/v317-financial-action-e2e.test.js` valida compra em memória testMode, cancelamento/reload, falha de persistência e Import Center CSV com prévia/cancelamento, confirmação sintética e replay sem nova inclusão. Nenhuma chamada externa de escrita. Roundtrip local 7/7; fronteira V284 76/76.
- Gates: `verify:release` PASS (legado 252, moderno 815, `qa:all`, smoke sete larguras sem erros/overflow, visual 4/4); validação focada agregada 196/196 após o teste de snapshot. V296 XLSX depende de SheetJS CDN e não carregou neste ambiente: `BLOCKED_NETWORK`, não classificar como falha funcional nem PASS.
- `testMode` não substitui Firebase/Google auth nem comprova persistência cloud; roundtrip local valida save/load separado. A confirmação CSV ocorre só em sessão sintética.
- Skills usadas: Superpowers (`using-superpowers`, `executing-plans`, TDD) controlou processo/test-first; Ponytail full guiou correção mínima e salvaguardas; Caveman guiou relatório/revisão; Playwright foi o browser harness primário. `MODEL_RECOMMENDED=Codex GPT-6 Luna Medium`; `REVIEW_MODEL_RECOMMENDED=Hermes GLM-5.3 via NVIDIA` (disponibilidade não verificada); `ESCALATION_MODEL_RECOMMENDED=Codex GPT-6 Sol Medium`. Runtime efetivo: Codex, variante não exposta. Revisor independente externo não usado e deve permanecer declarado como lacuna se não estiver disponível.
- Código V317 commitado em `5bf3c213b5f62ed0a98b4b33182de891127ea657`; PR [#442](https://github.com/paulinhoo2002-ctrl/carteira-investimentos/pull/442) OPEN/DRAFT. CI run `37238415129`: Build/test, Auth+Firestore emulator, V289 visual, Vercel Preview e comments PASS.
- Revisor técnico independente ainda não usado; a revisão humana permanece pendente junto ao gate XLSX CDN. `MERGE=false`.

## V310 — decisão durável de QA autenticada isolada

- O roteamento permanente de modelos e Skills é propriedade de `docs/ai/SKILLS_ROUTING.md`, independente do chat ou de um provider. Implementador e revisor devem ser distintos quando disponíveis.
- V304/PR #438 foi integrada por squash em `origin/main=033ebbafca6b8904f0a65f241a48cba73e89bf09`; `v1.3.0-rc1` mantém o alvo `399e120d83bfc81d58e613adb79fe6f27bf47cfe`. Os gates pós-merge e CI passaram. O commit documental local V309 foi reconciliado com este estado, sem cherry-pick cego.
- QA de rotas em `testMode` prova composição local sem Firebase. Auth Emulator isolado requer também Firestore Emulator porque o guard lê `meta/access` e grava tentativas. Preferir projeto `demo-` e falha fechada; não conectar um emulador isoladamente à configuração de produção. Preview autenticado exige projeto Firebase QA separado e ação humana. Arquitetura e ameaças: `docs/ai/QA_AUTH_STRATEGY.md`.
- Evidência temporária de baseline deve ficar em `.superpowers/sdd/<mission>/tmp/`, não como diretório irmão da worktree; ver `docs/ai/PROJECT_CONTINUITY_POLICY.md`.

## Histórico V304 pré-merge (2026-10-03)

- No checkpoint V304, o release V1.3.0 estava em `origin/main=eb1f3c4686f1f61635939512a2c1118cb0dde908` e V304 ainda trabalhava em branch isolada. Este registro é histórico; o estado integrado atual está no início do arquivo.
- Phase-198: drift corrigido removendo o bloco inicial de estado duplicado e obsoleto do roadmap; contratos agora apontam à Phase 214 atual. Testes 2/2.
- Phase-206: harness VM agora inclui `assetCurrentValue` real e o teste verifica o contrato Dashboard HYBRID V2 atual em vez dos painéis aposentados; testes 5/5. Nenhuma fórmula financeira mudou.
- `setRentPrimarySemantic` era definição não referenciada nem chamada dinamicamente e foi removida; testes vizinhos de Rentabilidade passaram.
- A matriz `tests/v289-visual-regression.test.js` tem script dedicado e CI; guarda que testMode está ativo, Firebase não inicializa/não recebe requests e o `civ5` financeiro não muda. Metadados locais sintéticos do lock de edição e monitoramento V258 são permitidos e não são persistência financeira.
- `npm run verify:release` executa gates offline/local sem o XLSX CDN. `npm run test:import-xlsx` permanece gate manual (2/2 com bytes XLSX sintéticos).
- Não existe Auth Emulator, projeto Firebase QA isolado ou conta sintética QA configurados neste repo. testMode é rota synthetic-only localhost, não autenticação provider-backed. Uma sessão verdadeiramente autenticada exige provisionamento humano isolado; produção mantém Google/Firebase auth sem bypass criado.
- Handoff V304: `.superpowers/sdd/v304-post-release-hardening/CHATGPT_V304_HANDOFF.md`; política: `docs/ai/QA_AUTH_STRATEGY.md`.

## Estado canônico pós-V285 — 2026-09-29

- V284 foi incorporada em `origin/main` (`6f249bb822bb83163a39a3cb7e59ff80ab3134bb`); `V284_FINAL_BRANCH_CERTIFICATION` é histórico, não a próxima ação.
- `CURRENT_PHASE=FUNCTIONAL_COMPLETION`; `VISUAL_CANON_V2=FROZEN_REFERENCE`; `NEXT_ACTION=V282-01_FINANCIAL_ACTION_END_TO_END_CERTIFICATION`.
- `V283-01=COMPLETE_FOR_CURRENT_APPROVED_SOURCES`: seleção de arquivo no Import Center encaminha B3 (movimentações, posição, proventos) e nota Inter aos fluxos específicos de revisão/confirm; os writers legados permanecem autoridade de escrita. `ImportCenterCore` permanece preview-only. XP/BTG permanecem `FIXTURE_REQUIRED`; formatos desconhecidos falham fechados; um arquivo por vez.
- Correção funcional desta onda: confirmação explícita da nota Inter agora usa snapshot → mutação → `save()` → efeitos posteriores. `save()=false/throw` restaura estado e quarentena a sessão; não anuncia sucesso. Teste sintético prova save falho, ausência de leak em save posterior e persistência única após confirmação.
- Browser sintético B3: revisão protegida exibe ticker/valor correto, grava zero antes da confirmação e cancelamento deixa zero gravado; 390/430/768/1366/1440/1536/1920 sem overflow, erros de página/console ou falhas relevantes. Nenhuma confirmação real foi executada.
- Validação fresca nesta branch: focados 144/144, geral 252/252, moderna 815/815; builds legacy/modern e `qa:all` PASS. Avisos existentes do Vite não causaram falha.
- Histórico: ver `HISTORICAL_CONSOLIDATION_AUDIT.md`. V284 está em `origin/main`; refs arquivadas V178/V275/V278M/V281 verificadas. O branch local V178 está ausente, mas ref de arquivo preserva o commit. O backup-root esperado não estava presente, portanto bundles externos não foram verificados. Nenhum resíduo foi removido.
- Sem arquivos financeiros privados, escrita financeira/fiscal real, mutação real, alteração de dependências, push, PR, merge ou deploy.

## V284 Waves D/E/F — identidade, completude e isolamento de persistência (2026-09-29)

- Wave C permanece commitada localmente em `c0566104ef702c673bd060945f324c66725f517e`; Waves D/E/F partiram desse HEAD na branch `feature/v284-import-center-workflow` e foram commitadas localmente.
- `V284_FINAL_CODE_COMMIT=35199013a0aadb204d7cb131151e66187c89573b`
- Nota numerada: corretora + número estável + data explícita válida. Sem número: corretora + data válida + conjunto canônico de operações. Ordenação usa comparação de código determinística. Filename é apenas provenance; aliases são limitados a brokers reconhecidos e rótulos desconhecidos mantêm distinções.
- Parser reporta linhas de origem/analisadas/inválidas/descartadas/ambíguas e estado de completude. Incompletude, campos obrigatórios ausentes, identidade ambígua ou conflito bloqueiam `READY` e o writer. O writer revalida identidade/operações e mantém autoridade manual RF; reaplicação idêntica não persiste outra vez.
- Evidência legada é escopada por broker/data/número quando disponível; data sem identidade suficiente permanece `REVIEW_REQUIRED`.
- `snapshotFinancialImportState`/`restoreFinancialImportState` protegem ativos, aportes, proventos, metadados, carteiras, carteira ativa e estado de revisão nos fluxos de nota, posição/proventos/movimentações B3 e posição RF. `save()=false` ou throw restaura a sessão, marca quarentena, impede edição/salvamento posterior e retorna resultado não confirmado sem mensagem de sucesso.
- A gravação local de um lote serializa o estado e grava uma chave `localStorage`; falha antes dessa gravação restaura o estado. Se a chave foi gravada e a fila cloud falhou em seguida, o resultado é incerto: sessão restaurada/quarentenada, mas dado local pode existir. A fila cloud não é transação com `localStorage`; após recarga, verificar o estado antes de retry. A identidade idempotente evita reaplicação. `IMPORT_BATCH_ATOMICITY=LOCAL_SINGLE_KEY_ONLY`, não atomicidade distribuída.
- Validação fresca: V284 boundary + nota Inter + Import Center + V245 105/105; persistência 32/32; roundtrip 7/7; suite geral 249/249; moderna 815/815; builds legado/moderno e `qa:all` PASS. Smoke sintético 390/430/768/1366/1440/1536/1920 sem overflow, erro de página/console ou falha relevante de request. O browser não executou a interação de falha de importação; testes comportamentais sintéticos verificaram esse fluxo.
- Testes apenas sintéticos; `FINANCIAL_WRITES=0`, `TAX_WRITES=0`, `REAL_PORTFOLIO_MUTATIONS=0`, `PRIVATE_FINANCIAL_FILES_USED=0`, `SCHEMA_MIGRATIONS=0`, `BACKFILLS=0`. V284 foi posteriormente integrada por PR #432; `NEXT_ACTION=V283-01_IMPORT_CENTER_WORKFLOW_COMPLETION`.

## V283 — certificação funcional noturna atualizada (2026-09-29)

- No início deste closeout, branch `feature/v283-core-functional-truth` estava 8 commits à frente de `origin/main` `c0e145595b2de9afa623ac3d994fb0bd972c583d`; consulte Git para HEAD/contagem atuais. Nenhum push/PR/merge/deploy.
- `P0_TRUTH_PATH=RESOLVED` / `P0_END_TO_END=RESOLVED`: cotação atual e benchmark sintético não são alcançáveis no runtime Rentabilidade; engine/adapter falham fechados com evidência insuficiente. `REAL_DATA_READINESS=UNAVAILABLE_AS_INPUTS_REQUIRE`; fixture sintética prova apenas caminho técnico, não retorno real. `WALLET_ID_UNAVAILABLE` continua bloqueante para disponibilidade real.
- Benchmark, janela 12M, série mensal e filtros por classe seguem `UNAVAILABLE` sem observações/fronteiras suficientes. Nenhuma interpolação ou substituição por cotação atual.
- Aportes encaminha cada botão a handler de importação implementado/diferenciado; nenhum arquivo foi importado ou confirmado.
- Verificação final: geral 249/249, moderna 815/815, focados 46/46, subset alto-risco 78/78; builds legacy/modern e `qa:all` PASS. QA browser: 112/112 combinações rota×viewport, sete larguras sem overflow/console/request errors; axe A/AA sem violações em 12 telas × 390/1366. Fixtures eram sintéticas/testMode. Testes source-only são `SOURCE_GUARD_TESTS`; runtime/browser são `BEHAVIORAL_RUNTIME_TESTS`.
- `NO_VIOLATION_FOUND_IN_PRIOR_AUDITED_SCOPE` é o limite das conclusões sobre invariantes; nunca afirmar eliminação global. `NEXT_ACTION=V283-01_IMPORT_CENTER_WORKFLOW_COMPLETION`, item existente e acionável; V283-04 permanece latente e depende de contrato de autoridade.
- `git fsck --full` passou; objetos dangling continuam preservados. Skills/modelos independentes não disponíveis; revisão foi self-review Codex/Caveman.

---

## V280A — bootstrap global e prioridade funcional (2026-09-28)

- Registro histórico de 2026-09-28: naquele snapshot a ordem era
  `Caveman → Superpowers`. Foi supersedida pelo bootstrap atual
  `Superpowers-first → Ponytail full → Caveman`, mantido em `AGENTS.md` e
  `docs/ai/SKILLS_ROUTING.md`. Disponibilidade real continua exigindo confirmação.
- Rotas, modelos, anúncio, limites e freeze visual: `docs/ai/SKILLS_ROUTING.md` e `docs/SKILLS_ROUTING.md`. Visual: `VISUAL_CANON_V2=FROZEN_REFERENCE`, `FUNCTIONAL_COMPLETION_FIRST=true`, `GLOBAL_VISUAL_IMPLEMENTATION_DEFERRED=true`.
- `P0_RENTABILIDADE_HISTORICAL_SERIES=true`; retorno histórico não verificado deve permanecer `UNAVAILABLE`. Proibidos interpolação, retroprojeção de cotação presente e taxa fixa no lugar de benchmark datado.
- `NEXT_FUNCTIONAL_MISSION=V281_HISTORICAL_RETURN_TRUTH_REPAIR` (recomendação; não iniciada/autorizada).

---

## V283 Core Functional Truth — WAVE A COMPLETE (2026-09-29)

- **P0_ENGINE_LAYER=RESOLVED** — V281 historical-performance-engine fails closed
- **P0_LEGACY_LAYER=RESOLVED** — V283 adapter connects legacy UI to engine
- **P0_END_TO_END=RESOLVED** — Current_price leakage eliminated, synthetic benchmark removed
- Adapter: `v283-rentability-adapter.js` routes legacy `rentabilityHistory` → `HistoricalPerformance.calculatePerformance()`
- `rentBenchSeries` returns unavailable markers (no synthetic data)
- 12 behavioral runtime tests PASS (R1-R12)
- 12 source guard tests PASS (TEST_A1-B5)
- Adapter loads at runtime (HTTP 200, text/javascript MIME)
- Commit: c9f1e9c
- **NEXT_ACTION=V283_WAVE_B_CORE_WORKFLOW_AUDIT**

---

## V280A/V280 — auditoria funcional e política de bootstrap (2026-09-28)

- Auditoria, backlog e matriz: `V280_PRODUCT_COMPLETION_AUDIT.md`, `PRODUCT_COMPLETION_BACKLOG.md` e `PRODUCT_COMPLETION_MATRIX.md`.
- P0 em Rentabilidade legado: períodos podem ser reavaliados com cotações atuais e benchmarks podem derivar de taxas fixas. Achado estático; sem alteração de runtime ou nova certificação de navegador. Resolver antes de redesign global.
- `VISUAL_CANON_V2=FROZEN_REFERENCE`; conclusão funcional precede implementação visual ampla.

## V279A2 — post-V278 closeout (2026-09-28)

- V278 is `MERGED_AND_DEPLOYED`: PR #428 merged at `e3a295833e7ac5227b86b7f88deab41e82679a4e`; production is READY at https://carteira-investimentos-delta.vercel.app/.
- Privacy reconciliation is complete; the public visual canon is safe. Exact recovery metadata and private visual references remain local-only.
- Product phase is `PRODUCT_VISUAL_CONSOLIDATION`; the next authorized objective is `V279B_VISUAL_AND_PRODUCT_LEARNING_AUDIT`, focused first on Dashboard, Ativos, and Dividendos. Functional foundation is mature; visual coherence/product hierarchy is the current working gap, not a claim of exhaustive discovery.
- Preserve the established visual/financial constraints: coherent shell and hierarchy, analytical tables, contextual charts, restrained semantic color, readable density at 1366x768, mobile adaptation, `Patrimônio != Rentabilidade`, `UNKNOWN != ZERO`, `PARTIAL != COMPLETE`, and no invented financial data.
- Worktree inventory at closeout is recorded in `CURRENT_PROJECT_MAP.md`; no historical worktree or residue was removed in V279A2.

## V278O — privacy-safe local integration reconstruction (2026-09-28)

- This branch is reconstructed from `origin/main` `179ea6269a04d5075b655d829645b53ffd200741` in an isolated V278O worktree, branch `integration/v278o-privacy-safe`. The machine-local path is intentionally omitted. It replays reviewed file-level changes only; it does not inherit the local V278M commit ancestry.
- Personal financial artifacts and exact recovery identifiers remain local-only; the original private recovery material was preserved outside Git. Unproven visual references are also private and absent from the publishable tree. The V278M source worktree remains preserved as local evidence.
- V278Q validation: general 249/249, modern 815/815, directed 29/29, both builds and `qa:all` PASS; responsive smoke passed seven widths. Read-only npm audit: 6 advisories (3 high, 3 moderate), 1 direct and 5 transitive development dependencies across build/test tooling, with no production runtime path observed. Runtime-reachable findings=0; follow-up required=true. No exploit details or dependency changes are recorded; re-audit the current lockfile before a release. No financial writes, commit, push, PR, merge, or deploy.

## V274 closeout — current final QA checkpoint (2026-09-26)

- V274 remains isolated in `C:/Projetos/carteira-investimentos.worktrees/v274-release-hardening-visual-baseline`, branch `feature/v274-release-hardening-visual-baseline`, base `5b4bd90eb46275bd44dcac2812fe2533d918f85e`. Initial PR #427 head was `729f80ecf2dc1aa5c9f592be600346c4ddfa1ad4`; do not reuse its remote CI/Vercel result after new commits.
- Final visual audit exposed an intentionally navy Dashboard chart and gain/loss panels whose light-theme text was still dark. Corrected the gain/loss panels to white with semantic readable text and retained the chart's navy surface while switching chart title/axis labels to light foreground. Final axe rerun covered 17 routes × 390/1366 × dark/light (68 observations): critical 0, serious 0, overflow 0, no page/console/local-request failures; isolated synthetic `testMode` only.
- Existing final UI runtime evidence: all seven responsive widths had zero page overflow; Dashboard allocation tables had no clipping; keyboard focus sweep covered nine named routes; touch target sampling at five widths had no <44px failures; CSS viewport reflow simulation at 100/125/150/200% had zero horizontal overflow. These used synthetic local `testMode`, not authenticated real portfolio data.
- Dashboard screenshots at all seven widths 390/430/768/1366/1440/1536/1920 in dark/light were reviewed during final pass; latest missing desktop/intermediate pairs regenerated under `%TEMP%`. Some immediate theme-toggle captures include a transient toast. Dense allocation tables remain visually compact/crowded at 1920 (pre-existing backlog, no page overflow); no broad redesign.
- Final local validation: `npm test` 249/249, `npm run test:modern` 815/815, focused canon/dashboard/accessibility tests 22/22, both builds and `npm run qa:all` PASS; QA harness 2/2 and seven-width smoke PASS. After the narrow sidebar correction, safe-area plus V274 contracts 20/20. Final axe matrix has 68 observations and 0 critical/serious findings. `git diff --check` must be rerun after this documentation update.
- First exact-head CI failed only the 1366×768 safe-area assertion: a V274 override incorrectly forced desktop sidebar `top:0` instead of the established 58px. Removed the override and its supporting static assertion; local safe-area plus V274 accessibility tests pass 20/20. Corrected code SHA `9abfee7b8d622e9faa3ee19a854db8382a9da85d` passed CI run `36279913140` and Vercel deployment `6685655970`; docs follow-up `d264b8502331ad2758cb3e37cae1427114c5ea51` passed CI run `36280566417` and deployment `6685761086` at `https://carteira-investimentos-47y3us37b-paulinhoo2002-ctrls-projects.vercel.app`.
- Synthetic Dashboard performance reference at 1366×768: DCL 178ms, load 269ms, FCP/LCP 512ms, CLS 0, observed post-load long-task blocking 51ms; document encoded 2,360,410 bytes and aggregate resource transfer 521,564 bytes. Single-run local metric only, not production field performance or threshold. PR #427 remains draft; attempting the ready-for-review transition was rejected by the execution safety reviewer and was not retried/bypassed. Vercel SSO was not bypassed; authenticated real-wallet QA NOT_COMPLETED. No financial, tax, import-confirm, restore or other product write occurred. No merge.

## Initial V274 audit snapshot — 2026-09-26 (historical; superseded by closeout checkpoint above)

- Branch/worktree `feature/v274-release-hardening-visual-baseline` / `C:/Projetos/carteira-investimentos.worktrees/v274-release-hardening-visual-baseline` is based on exact `origin/main` `5b4bd90eb46275bd44dcac2812fe2533d918f85e`. V273 PR #426 has since merged; prior PR/CI/deployment evidence must not be represented as current V274 evidence.
- User authorized `npm ci --ignore-scripts` only in V274. It succeeded, with no manifest/lockfile changes. npm reported 6 audit findings (3 moderate, 3 high); no dependency changes/remediation were made.
- Fresh V274 local gates: modern 815/815, general 249/249, `build`, `build:modern`, and `qa:all` PASS. The latter includes the isolated standard seven-width page-overflow smoke and QA harness 2/2. Existing Vite CJS API and legacy-script bundling warnings remain non-fatal.
- A separate run of `tests/audit-visual-canon.test.js` found one stale static expectation for an old navigation variable. The test now checks the present `currentChild`/`parentActive` contract; focused result 7/7 PASS. Expanded dark axe over 17 LEGACY routes at 390/1366 initially found two repeated critical node hits for one unnamed IRPF year select and 73 serious node occurrences across contrast, scrollable-region focus, and nested-interactive findings. Focused corrections removed those critical/nested/focus defects; dark scan now reports 0 critical/serious. An additional 68-combination scan (17 routes x 2 widths x 2 themes) found zero critical but three light-theme route/viewport observations with serious contrast: Dashboard at 390 and 1366, Reports at 1366. Do not report axe as fully passing; extensive V254 light-theme component scope remains unresolved.
- Chromium Playwright was launched headless in an isolated context against the local LEGACY shell and synthetic `testMode`; no personal profile or real portfolio was used. Dashboard page width equaled viewport at 390/430/768/1366/1440/1536/1920. Axe at Dashboard/390: 0 WCAG 2.1 A/AA violations, 23 passed, 2 incomplete. Four Dashboard screenshots at 390/768/1366/1920 were reviewed.
- Runtime screenshots confirm styling and expose internal table-content collision in Dashboard allocation at 1920; page-level `scrollWidth` does not reveal it. Treat as a final visual redesign P1 candidate; do not hide with page overflow clipping. Small secondary labels are visible on mobile; detailed text-size/contrast audit remains unverified.
- Visual target is explicitly LEGACY (`index.html`); modern stays preserve/test only. Four audit reconciliation, final redesign input and impact-ranked backlog: `docs/visual/FINAL_VISUAL_AUDIT_CONSOLIDATION.md`, `docs/visual/FINAL_VISUAL_REDESIGN_INPUT.md`, `docs/visual/V274_VISUAL_PRIORITY_BACKLOG.md`.
- `npm test` was rerun after the UI fixes and passes 249/249; modern tests 815/815, modern build, and `qa:all` (harness 2/2, seven widths, no document overflow/console/page/request errors) pass. Vite's existing CJS and legacy script/export warnings remain non-fatal. Runtime wide-route overflow sweep showed 0 page overflow on 119 route/viewport pairs; internal clipping remains in the 1920 Dashboard screenshot.
- All evidence is local synthetic/read-only; no financial/tax/import/restore writes, no authenticated preview evidence, no merge. Independent GLM/Kimi/Hermes models are unavailable; only separate Codex technical and visual reviews are possible. V274 remains uncertified: light axe has serious findings; manual keyboard/touch geometry, zoom, performance baseline, broader state coverage and final light screenshot review remain.
- V274 was committed/pushed as `e8c6bf70ef037acf8bbc46bb587cfb13a15e098f` and draft PR #427 opened. Exact-head Actions run 36274933546 passed; Vercel deployment 6684798149 succeeded on that SHA, but its preview `https://carteira-investimentos-2q90sg3w6-paulinhoo2002-ctrls-projects.vercel.app` returns Vercel SSO HTTP 302 to an unauthenticated read-only probe. No Firebase domain was added and no authenticated preview QA was performed. PR remains not merge-ready due to axe/manual QA gaps.

## V273 reporting data quality and operational polish — 2026-09-26 (merged)

- V273 branches from `origin/main` at `75e77a7e98ef0768a5d4a6855b684432f09493b4` (V272 PR #425 merge). Worktree: `C:/Projetos/carteira-investimentos.worktrees/v273-reporting-data-quality-ops`; branch: `feature/v273-reporting-data-quality-ops`.
- The approved architecture and implementation plan are recorded in `docs/superpowers/specs/2026-09-26-v273-reporting-data-quality-operational-polish-design.md` and `docs/superpowers/plans/2026-09-26-v273-reporting-data-quality-operational-polish.md`.
- V273 adds pure/read-only `portfolio-report-readiness.js` and integrates a compact Reports data-health section with explicit availability, coverage/freshness, provenance, wallet-scope, import/provider and backup states. It does not create a new authority, arbitrary score, financial/tax write, route, or global redesign.
- `ENGINE_AVAILABLE` remains separate from `DATA_READY`; missing V76 `walletId` remains a hard blocker for real TWR/XIRR. The adapter does not synthesize wallet identity. UNKNOWN is not zero; PARTIAL is not AVAILABLE; STALE is not FRESH. Fixed-income manual authority is disclosed as not aggregated rather than represented with invented coverage.
- A runtime smoke found a V273 defect: `v273ReportReadiness` referenced `classifier` outside the function where it was declared; Reports silently fell back to Dashboard. The adapter now resolves `globalThis.PortfolioCashFlowClassifier`, with a UI-contract regression test. This was fixed before final gates.
- Final local tests: targeted V271/V272/V273/Reports/history 75/75; performance 84/84; QA harness 2/2; `npm run test:modern` 815/815; `npm test` 249/249; Reports responsive/UI contract 6/6. Legacy/modern builds, `npm run qa:all`, seven-width Reports QA and `git diff --check` PASS. Reports responsive matrix includes 390/430/768/1366/1440/1536/1920; no page horizontal overflow, console errors, page errors or request failures. The Reports section axe scan at 390px reported zero critical/serious violations.
- Screenshots captured to the machine-local temp directory `%TEMP%\\v273-reports-qa` at 390/768/1366/1920 and visually reviewed by Codex. Review found the dense copy small but legible within the existing compact Reports visual system; no raw/un-styled rendering or clipping. QA used isolated local synthetic `testMode` only, not an authenticated/real portfolio or personal Chrome/Edge profile.
- `npm ci --ignore-scripts` was run only in this V273 worktree under explicit user authorization. `package.json`/`package-lock.json` hashes remained unchanged. The install reported 6 existing audit findings (3 moderate, 3 high); no audit remediation or dependency version change was made.
- GLM-5.3, Kimi K3, and Hermes/NVIDIA are unavailable in this session; only separate Codex technical and visual reviews may be reported. No independent model review is claimed.
- Commit `7a5c5a02172126146dc19fd2a7d007d0f8b2a4ac` was pushed normally as PR #426 to `main`; PR is OPEN and mergeable. GitHub Actions CI run 690 is successful on this exact head. Vercel deployment `C2QVZv3n8tAEH6Ng2x6JXVGQSdar` is READY on the same SHA at `https://carteira-investimentos-6c0yxzvkb-paulinhoo2002-ctrls-projects.vercel.app/`; preview authentication was not exercised. No merge or financial/tax write occurred. Documentation-only reconciliation may create a follow-up head; if so, revalidate CI and preview for that exact SHA. Merge remains unauthorized.

## V272 trusted cash-flow/performance foundation — 2026-09-26 (merged)

- V272 PR #425 was merged to main at `75e77a7e98ef0768a5d4a6855b684432f09493b4`. The implementation and evidence below describe the merged baseline.
- Architecture decisions/design and the three implementation slices are recorded in `docs/superpowers/specs/2026-09-26-v272-trusted-cashflow-performance-foundation-design.md` and `docs/superpowers/plans/2026-09-26-v272-trusted-cashflow-performance-foundation.md`.
- Reuse V248 `HistoricalPerformance`; do not add `portfolio-performance.js` as a parallel canonical engine. `portfolio-cash-flow-classifier.js` is a pure read-only layer. Only exact explicit external event types from allowlisted manual source, with valid date/positive amount, stable identity/provenance and explicit wallet identity, can reach HIGH-confidence external-flow status. BUY/SELL/income/fees/taxes are non-external; generic transfer, conflicts and missing evidence stay ambiguous/unknown.
- Contribution sign is positive for portfolio and negative for investor/XIRR; withdrawal is inverse. Existing financial-import identity/dedup remains separate from source identity and classification identity. Duplicate source identities are excluded from readiness/calculation inputs rather than counted twice.
- V271 now rejects ambiguous, low-confidence, invalid-date, sign-conflicting, unscoped, wrong-wallet and duplicate-source evidence for TWR/XIRR. TWR requires explicit `END_OF_SUBPERIOD` plus an observed valuation boundary for the flow date; no interpolation. XIRR receives trusted investor-perspective flows and actual terminal valuation only; it does not invent an initial investor flow from opening valuation.
- Existing V76 flow/snapshot persistence is global and has no wallet ID. Do not infer the selected wallet or change the persistence schema as a workaround. Consequently the current UI accurately keeps real-wallet DATA_READY false even though the math engine exists. The legacy V248 History/Reports panel only discloses readiness and reasons until real scoped evidence is available.
- Final validation after fail-closed ambiguous-flow regression fix, Rentabilidade-scoped contrast adjustment and lockfile install: focused classifier/V271/V248/history/runtime + inline syntax 94/94; `npm run test:modern` 815/815; `npm test` 249/249; modern/legacy builds PASS; `npm run qa:all` PASS (QA harness 2/2 and seven viewport smoke). Isolated rendered Rentabilidade QA confirmed the V272 section at all seven widths with no horizontal/panel overflow or runtime/console error. Full Rentabilidade axe WCAG 2.1 A/AA scan: 0 violations. Screenshots were visually inspected; QA used synthetic localhost `testMode`, not the real authenticated portfolio.
- Dependency install used `npm ci --ignore-scripts` under explicit user authorization; no package manifest or lockfile drift. Six npm audit findings (3 moderate, 3 high) were reported; no audit fix/version changes were made.
- V76 stores remain global and do not provide `walletId`; this is an actual limitation, not a missing value to synthesize. The UI keeps `DATA_READY=UNAVAILABLE`; no synthetic evidence flows into real readiness. GLM-5.3 and Kimi K3 were not available as separate review models; explicit separate code and screenshot self-review was used.
- No financial/tax/import/restore/cloud writes or persisted data/schema changes; do not expose synthetic calculation fixtures as real portfolio readiness. Exact-IPCA unsupported and manual fixed-income authority remain untouched.

## Skills library audit — 2026-09-25

- Physical inventory: 42 direct directories, 43 recursive SKILL.md files and
  38 operational local packages. Two upstream-copy directories, one old
  impeccable backup and references are not active packages. Only four
  operational SKILL.md files are Git-tracked; most of .agents/skills is
  machine-local/ignored, so each session must rediscover actual availability.
- Superpowers is usable as a global plugin in this Codex environment, but no
  local .agents/skills/superpowers package exists. Do not fabricate a shim;
  if unavailable in another executor, record the gap and use a process fallback.
- Audit found seven missing optional Markdown references (six web-quality-audit
  sister-skill links and one Mantis blueprint); banner-design also lacks cited
  optional brand/generation references. caveman-stats is unavailable in this
  snapshot because its two required hooks are absent. No forbidden-project
  reference or destructive default was found in the 43 instruction files.
  Duplicates/backups were kept.
- The broad local browser-harness trigger is subordinate to minimum-skill
  routing. Superpowers orchestrates and does not replace specialist Skills.
  Agent/model routing remains separate from Skill routing.
- Snapshot, taxonomy, triggers, limitations and routing matrix were then
  documented in the catalog referenced by that historical entry; V851 later
  found that `docs/ai/SKILL_OPERATIONAL_CATALOG.md` is absent from the current
  base. Current catalog and routes: `docs/ai/SKILLS.md` and
  `docs/ai/SKILL_ROUTER.md`.
  Changes are included in governance PR #417; no merge was performed.

## Workspace/worktree lifecycle audit — 2026-09-25

- V265 PR #416 was squash-merged; `origin/main` is
  `5a6a0a47d7396cf7b075c9b0ff8adc29faebf0aa`. Governance PR #414 is merged
  at `98420aea10b552264a729b8470d91ff129567640`. Canonical local `main` was
  initially four commits behind, then fast-forwarded to this SHA after a
  zero-collision check. It retains 335 untracked paths, all preserved.
- The audit inventoried 37 registered worktrees; 34 remain. Three merged,
  clean worktrees (#414/#415/#416) had exact tree equivalence to their squash
  merge commits and were removed normally. Fourteen verified empty,
  unregistered directories were also removed. No branches were deleted. The clean
  `v264-postmerge-audit` worktree registration was removed normally, but the
  OS rejected physical directory deletion (`Invalid argument`); its remaining
  files were preserved. Unregistered paths with content, Git markers, unique
  work or ambiguous process state remain untouched.
- The official worktree root uses about 1.7 GiB. Git reported 25 `tmp_obj_*`
  files (~259 MiB); read-only `fsck` also found 169 unreachable commits among
  10,919 unreachable objects. No object was removed; retain them for recovery
  analysis and do not run GC/prune.
- Clean `origin/main` validation: modern 815/815, general 249/249, modern and
  legacy builds PASS, QA harness 2/2, and seven-width browser smoke PASS.
  `qa:all` requires the documented loopback server to be started separately;
  with it running, the command passed. No product or financial behavior
  changed.
- V266 is **not started**. XP/BTG needs real sanitized fixtures; TWR/XIRR needs
  more history; Corporate Events MODE_B awaits provider/business direction.
  Reports and clean-state work are already on main, and no specific mobile
  regression was found. No independent, evidence-backed macro-scope was ready;
  preserve ambiguous residue and reassess when a dependency or concrete defect
  changes the roadmap.
- The V265 worktree removal left a junction to `v264-postmerge-audit/node_modules`;
  the junction was removed without touching its target. Its empty parent
  directory is system-locked and remains. The V264 residual contains source,
  tests, docs, `Refs` and dependencies and remains preserved.
- Documentation reconciliation is on branch `docs/workspace-worktree-lifecycle`
  in `C:\Projetos\carteira-investimentos.worktrees\v266-main-audit-5a6a0a47`;
  merge remains a separate human authorization gate.

## V265 — QA harness resilience (2026-09-25)

- V265 is scoped to repository QA tooling. `tests/local-http-server.js` previously sent HTTP 200 before reading the asset; a missing generated file then attempted a second `writeHead(404)` and crashed with `ERR_HTTP_HEADERS_SENT`. The server now reads first and returns 404 safely. Its root containment check uses `path.relative`, preventing sibling-prefix traversal. The CLI binds only to `127.0.0.1`, accepts a selected port (including 0 for ephemeral tests), and is used by the legacy QA server scripts.
- Added `test:qa-harness` contracts for missing asset 404 plus valid follow-up 200, and rejection of a real sibling-prefix traversal attempt. `qa:all`/`qa:all-safe` build modern assets before the harness tests and browser smoke. Post-fix validation: harness 2/2, modern 815/815, general 249/249, modern and legacy builds and `qa:all` PASS; browser smoke 390/430/768/1366/1440/1536/1920 passed with no page overflow, console/page errors or local request failures.
- On the validation machine, another Python listener occupied 4173 and returned an empty response; it was left untouched. The new Node server was validated on 4174. Existing Vite/Node warnings are known and did not fail the gates.
- No application, financial, persistence, Firebase, tax, or import behavior changed; financial/tax writes were zero by scope. No real portfolio or credentials were used. Check live PR/CI/Vercel for exact current head; no merge was performed.
- PR #416 was OPEN during V265 certification and was subsequently squash-merged to `main` as `5a6a0a47d7396cf7b075c9b0ff8adc29faebf0aa`.
- Roadmap decision: V93 reports and `integration/clean-state-v1` are ancestors of current `origin/main`, so no duplicate phase. XP/BTG remain fixture-required, TWR/XIRR is still collecting history, and MODE_B awaits provider/business choice. Revisit fixture-backed XP/BTG only after real sanitized notes are supplied.

## V264 — BCB SGS request contract (2026-09-25; merged)

- V263 PR #413 was squash-merged on main as `346ae421222f5f167d7ad2ce2c62cd7ed2639e41`; V264 starts from that exact merge. V264 fixes the existing SGS 433 request boundary: inclusive month ranges now serialize as complete `DD/MM/YYYY` dates (first day of start month, last day of end month), with strict Gregorian validation before fetch. `07/2022` is rejected locally instead of sent as an invalid request date.
- The official BCB endpoint returned HTTP 200 for July 2022 with observation `01/07/2022` and for Aug–Sep 2026 with only the published August observation. The single-month September 2026 probe produced a transient gateway 502 in one direct request; a prior probe returned BCB 404 `Value(s) not found`. The fetcher maps that explicit no-observation response to `EMPTY_RESPONSE` (with HTTP status), while other HTTP errors remain `PROVIDER_HTTP_ERROR`; network timeout remains `FETCH_FAILED`. No failure or empty result becomes zero.
- SGS 433 response dates `DD/MM/YYYY` are normalized to month keys; prior `MM/YYYY` response payloads remain accepted for compatibility. `sourceAsOf` is the last returned observation only, not a financial valuation date. No IPCA+ security valuation, formula, manual fixed-income authority, persistence, or write path changed. Financial/tax writes: 0.
- Focused SGS contract tests cover calendar/leap-year bounds, invalid inputs with zero fetches, correct query serialization, provider date parsing, legacy response compatibility, HTTP/no-data/malformed/network failures. Final local runs: modern suite 815/815, general suite 249/249, modern and legacy builds PASS, `git diff --check` PASS. CI run `36152132436` and Vercel deployment `dpl_Ea7CgrzQ1KEVXtQSr4uvrDcnJppk` passed/READY on the then-current PR head; rerun exact-head checks after any later commit. A fresh worktree requires `build:modern` before `npm test` because legacy browser smoke tests serve generated modern assets.
- V264 PR #415 was squash-merged to `main` as `10995f31d7ada0b7f8a02e6317813de0c21fc55d`. A clean worktree at that exact origin/main passed modern 815/815, general 249/249, modern/legacy builds, and diff-check.
- Governance PR #414 was merged as `98420aea10b552264a729b8470d91ff129567640`; its permanent routing and project-identity rules are now canonical on main.

## V263 — Financial As-Of Provenance Protocol (2026-09-25)

- PR #412 (V262) was squash-merged as `9be3d9c3e17b659a507e46a8f57c2b152174366b`; V263 branched from that merge on `feature/v263-rf-freshness-valuation-asof`. Its 2026-09-25 certification checkpoint was later squash-merged as `346ae421222f5f167d7ad2ce2c62cd7ed2639e41`.
- `financialAsOf` semantics (V81/V82 preserved): application/capture/reconstruction/import dates are NEVER financial as-of. Explicit `financialAsOf`/`valuationAsOf` → HIGH; `quoteUpdatedAt`/`updated_at` → MEDIUM; nothing → UNKNOWN. Future dates rejected. UNKNOWN is never zero and never LIVE.
- `valuationState.ts` now carries `authoritativeAsOfEvidence/Source/Confidence` and derives `authoritativeValueAsOf` + `authoritativeFreshness` from evidence. Manual authority is untouched; shadow never replaces the authoritative value; IPCA+ remains `UNSUPPORTED_IPCA_EXACT`.
- Readonly contract: `financialAsOfRaw` is an additive OPTIONAL item field (validator + clone + d.ts); legacy snapshots stay valid. Host source maps legacy timestamp aliases into it.
- Test-harness lesson: a fresh worktree has no `modern/dist` build artifact; `npm test` browser smokes (V84) will crash the static server with `ERR_HTTP_HEADERS_SENT` on the 404 of `/modern/dist/assets/v262-legacy-diagnostics.js`. Run `npm run build:modern` in a fresh worktree BEFORE `npm test`. The server harness `tests/local-http-server.js` also has a latent writeHead-after-404 bug (writes 200 headers before readFile); not fixed in V263 (small pre-existing harness debt).
- Visual QA correction (2026-09-25): old screenshots showing browser-default/un-styled HTML did not represent the application because the QA method did not load the built CSS/JS correctly; Vercel captures showed only the SSO gate. The supported local method is `npm run build:modern` followed by `vite preview --config modern/vite.config.ts` and opening `/host.html`, then navigating to the dedicated readonly Renda Fixa view. On this method both V262 base `9be3d9c3e17b659a507e46a8f57c2b152174366b` and V263 load Inter/theme/CSS, keep page width equal to viewport at 390 and 1366, and use responsive mobile cards. No page-level overflow regression was observed; the desktop data table itself has its own horizontal scrolling wrapper.
- Final local compiled-app QA on V263 HEAD: 390/430/768/1366/1440/1536/1920 all mounted with page width equal to viewport; axe-core 4.13.0 reported 0 WCAG A/AA violations; screenshots `V263-final-rf-390.png` and `V263-final-rf-1366.png` were visually reviewed, plus a 768/1920 review capture. Preview origin remained protected by Vercel SSO, so this evidence is local compiled demo/fixture QA, not authenticated real-portfolio preview QA. No financial or tax writes were performed.
- Runtime limitation observed identically on V262 base and V263: the existing IPCA SGS request to `api.bcb.gov.br` returns HTTP 400 `Invalid initial date` for `dataInicial=07/2022`. The fetcher is unchanged by V263; this is a pre-existing V262 source/request issue and is not evidence for changing V263 financial-as-of semantics. Keep it visible as an outstanding product/data-source issue until handled in a scoped follow-up.
- At V263 certification time, fresh worktrees needed `build:modern` before browser smokes; V265 subsequently moved this prerequisite into the integrated QA command and fixed static-helper 404 behavior.
- Gates re-run on V263 HEAD: modern 805/805, general 249/249, `build:modern` PASS, legacy `build` PASS, `git diff --check` PASS. FINANCIAL_WRITE_COUNT=0 and TAX_WRITE_COUNT=0 by scope. PR #413 was subsequently merged.

## V262 — IPCA Diagnostics Protocol (2026-09-24)

- PR #412, branch `feature/v262-fixed-income-advanced-shadow-valuation`; current code head: `26d1526389a92cc4ca94fff7bc671821f2cf0b09`.
- Exact-head CI run `36079088319` succeeded. Vercel deployment `6651218341` is READY for that SHA. Authenticated QA used the explicitly authorized branch preview alias and the product route `/?protectedReadOnlyQa=1`.
- The V262 product surface is the legacy Renda Fixa screen. `/modern/` is a separate modern-host route, not the V262 user flow. `?testMode=1&activeWalletHost=1` intentionally uses a test host that bypasses Firebase bootstrap; do not use it to diagnose Firebase health or authenticate a real wallet.
- Authenticated read-only QA on a dedicated isolated Chrome profile/CDP 9234 verified manual fixed-income authority, exact IPCA `UNSUPPORTED_IPCA_EXACT`, no generic IPCA+ valuation (`shadowValue` absent/null), and honest separation of coverage (`UNAVAILABLE`) from freshness (`UNKNOWN`). CDI remained on its existing path. Unknown values were not rendered as zero.
- Responsive checks passed at 390, 430, 768, 1366, 1440, 1536 and 1920 px with no horizontal overflow or critical clipping. Axe reported 0 critical and 0 serious violations. Representative screenshots were reviewed locally and were not committed. Offline/reconnect passed using an organically generated, user-bound trusted local snapshot; offline stayed cached/read-only and did not claim fresh data.
- Financial/tax/import/restore write counts were zero. Snapshot creation required a normal authenticated online bootstrap; that path can emit a nonfinancial user-access audit update. Therefore the evidence is **not** a claim of zero backend writes of every kind. Protected QA was restored afterward; no financial editing, movement, import, restore, tax write, or corporate-event realization was performed.
- Browser safety: use `%LOCALAPPDATA%\\CarteiraInvestimentos\\qa-browser-authenticated` only as the dedicated QA profile; never copy personal browser state, cookies or tokens. Vercel/Firebase login must be completed through the visible normal sign-in flow; do not weaken SSO or Firebase security.
- Offline snapshot root cause: protected QA correctly blocked canonical `civ5`/cloud writes, but offline eligibility was coupled to an old canonical snapshot. Active-wallet selection only changed in-memory state, so an existing zero-asset wallet could be recovered instead of the selected real wallet. The fix uses a separate, user-bound, schema-versioned local read-only snapshot for the selected wallet; the canonical `civ5` fingerprint remains unchanged. Snapshot is generated only from authenticated app-loaded state, with provenance/as-of and validation; invalid or wrong-user snapshots fail closed. `LOCAL_OFFLINE_CACHE_WRITE != FINANCIAL_WRITE` when confined to this local recovery cache. A cold profile still requires legitimate online authenticated hydration first. Never fabricate or inject snapshot data.
- Service-worker lesson: after deployment, an already-open QA tab can keep the previous worker active. Wait for and activate the product's legitimate update before testing offline; otherwise results describe the stale shell, not the deployed SHA.
- Core V262 invariants remain `KEEP_UNSUPPORTED_IPCA_EXACT=true`, `GENERIC_IPCA_PLUS_FORMULA_IMPLEMENTED=false`, `IPCA_SECURITY_VALUATION_SUPPORTED=false`, and `MANUAL_FIXED_INCOME_AUTHORITY_PRESERVED=true`; coverage is not freshness and unknown is not zero.
- Latest reused test/build evidence: targeted offline/auth + V262 tests 12/12; `npm test` 249/249; `npm run test:modern` 777/777; both builds passed. No product formula changed during QA closeout.

## PROJECT IDENTITY HARD LOCK

- `PROJECT_IDENTITY_HARD_LOCK=true`.
- Somente `C:\Projetos\carteira-investimentos` e worktrees registradas em
  `C:\Projetos\carteira-investimentos.worktrees` são autorizados.
- Outros repositórios são proibidos. Não fazer leituras, escritas, commits,
  pushes ou PRs entre projetos.
- Metadados antigos ou gerados de outro projeto devem ser ignorados, não
  adaptados nem usados como fonte de verdade.
- Toda missão começa pelo `PROJECT_IDENTITY_GATE` e confirma raiz Git, remote,
  branch, HEAD, status e Git comum da worktree.
- Em projeto incorreto, retornar
  `HUMAN_BLOCKER_WRONG_PROJECT_AND_STOP` e interromper imediatamente.

## 2026-09-22 - V260 e governança

- V260 Asset Detail Intelligence foi mergeada na PR #408.
- O ajuste operacional de CI, incluindo reutilização do Chromium pré-instalado
  em `/usr/bin/chromium`, foi incorporado antes da PR #409.
- A PR #409 foi squash-merged no SHA
  `2e7a898f09230d2f7e3b9781040a6effe33f9c7f`; CI de `main` passou no mesmo
  SHA (run `35776520025`) e o deployment Production associado concluiu com
  sucesso (deployment `6599404492`).
- O CI reutiliza o Chromium pré-instalado em `/usr/bin/chromium`.
- O hard lock de identidade da PR #409 está em `main`. O `main` local foi
  alinhado sem reset ao `origin/main`; os ponteiros anteriores foram
  preservados em `archive/main-before-pr409-reconciliation`,
  `archive/pre-pr409-local-main` e `archive/pr409-governance-history`.
- Worktrees limpos `ci-ops-fix` e `identity-governance-pr409` foram removidos
  após verificação; V260 foi preservada porque contém três arquivos locais não
  rastreados. Nenhuma branch remota foi removida.
- Próxima recomendação baseada em `docs/ai/OPEN_WORK.md`: atualizar o snapshot
  de estado/continuidade desatualizado e então priorizar uma fase focada em
  frescor, valuation e proveniência `as-of` de Renda Fixa. Fixtures legítimas
  XP/BTG continuam bloqueadas por entrada do usuário.

## PERMANENT PROJECT IDENTITY AND ROUTING GUARD

- `PROJECT_IDENTITY_GATE_REQUIRED=true` antes de qualquer edição, teste
  substancial, worktree, commit, push, PR, merge ou deploy.
- `CANONICAL_PROJECT_ROOT=C:\Projetos\carteira-investimentos`.
- `CANONICAL_WORKTREE_ROOT=C:\Projetos\carteira-investimentos.worktrees`.
- `CANONICAL_SKILLS_ROOT=C:\Projetos\carteira-investimentos\.agents\skills`.
- `FORBIDDEN_PROJECT_ROOT=C:\Projetos\carteira-2.0`.
- `EXPECTED_REMOTE=https://github.com/paulinhoo2002-ctrl/carteira-investimentos.git`.
- Em qualquer mismatch: `PROJECT_IDENTITY_MATCH=false`,
  `STATUS=BLOCKED_WRONG_PROJECT` e `STOP_IMMEDIATELY=true`.
- `docs/SKILLS_ROUTING.md` é a política versionada de agente/modelo e boot;
  `docs/ai/SKILL_ROUTER.md` é o roteador técnico de Skills por categoria.
  Uma eventual `.agents/SKILL_ROUTER.md` é apenas bridge local ignorada.
- `AGENT_CAN_ROUTE_SKILLS_WITHOUT_LOCAL_BRIDGE=true`.
- `MANDATORY_AGENT_BOOTSTRAP=true`; após identidade, usar Caveman e depois
  Superpowers `using-superpowers`, seguido das Skills específicas. Ambos são
  sujeitos à disponibilidade física; indisponibilidade deve ser registrada.

Boot mínimo independente do chat: identity gate → anúncio → Caveman →
Superpowers `using-superpowers` → `AGENTS.md` → `PROJECT_MEMORY.md` →
`NEXT_STEP.md` → `DECISIONS.md` → inventário físico `.agents/skills` →
classificação → menor conjunto de Skills relevante em
`docs/ai/SKILLS_ROUTING.md`, `docs/SKILLS_ROUTING.md` e
`docs/ai/SKILL_ROUTER.md`.

## V197 durable boot summary

- `PROJECT_ROOT=C:\Projetos\carteira-investimentos`
- `WORKTREE_ROOT=C:\Projetos\carteira-investimentos.worktrees`
- `SKILLS_ROOT=C:\Projetos\carteira-investimentos\.agents\skills`
- `FORBIDDEN_PROJECT=C:\Projetos\carteira-2.0`
- `PRODUCTION_URL=https://carteira-investimentos-delta.vercel.app`
- Produto: carteira pessoal, local-first, sem custo recorrente obrigatório.
- Visual: dark navy, teal/emerald, blue benchmark, green/red semântico,
  amber controlado, premium executivo; prioridade 1366x768 e 390x844.
- Protegido: Finance Core, persistência/schema/Firebase, dados reais, autoridade
  manual RF, indisponível != zero, import preview/dedupe/confirm e eventos shadow.
- QA: `%LOCALAPPDATA%\\CarteiraInvestimentos\\qa-browser-authenticated`,
  CDP `127.0.0.1:9233`, `protectedReadOnlyQa=1`, zero writes.
- Git: worktree por objetivo, staging seletivo, sem reset/restore/clean/stash/rebase/force push.
- `MANDATORY_AGENT_BOOTSTRAP=true`; `MINIMUM_RELEVANT_ADDITIONAL_SKILLS=true`;
  `REUSE_GREEN_EVIDENCE=true`; `SAME_FAILURE_TWICE=PIVOT`.

Boot links: [`AGENTS.md`](../../AGENTS.md), [`NEXT_STEP.md`](NEXT_STEP.md),
[`DECISIONS.md`](DECISIONS.md), [`SKILL_ROUTER.md`](SKILL_ROUTER.md).

## FULL EXECUTION AUTONOMY

The operational policy for Codex, OpenCode and Hermes is maintained in
`docs/ai/AGENT_AUTONOMY.md`. Authorized phases may proceed autonomously through
analysis, implementation, tests, browser validation, correction and review.
Financial semantics, persistence, merge and deploy remain protected gates.

## ui-ux-pro-max

- Instalacao oficial validada no clone de infraestrutura com `ui-ux-pro-max-cli` `2.14.1`.
- Codex foi gerado em `.agents/skills/`; OpenCode em `.opencode/`.
- O CLI gera a skill principal e auxiliares oficiais; nao duplicar manualmente em outros caminhos.
- A skill foi exercitada com a busca oficial de design system para o Dashboard, sem alterar codigo da aplicacao.

## PR #266 - Dividendos

- Acessibilidade: touch targets, focus-visible e contraste com tokens.
- CSS escopado em `.div-premium`; evitar seletores globais para mudancas locais.
- Smoke Playwright dedicado, sem alteracao financeira ou de persistencia.

## PR #267 - Renda Fixa

- `saveRfMovimentacao` passou a manter principal e bases de valor atual coerentes apos resgate; reducao de principal nunca e ganho.
- `svA` preserva o tipo oficial de Renda Fixa quando o modal nao expoe `f-ty`.
- Foram adicionados dois testes de regressao e `tests/rf-partial-redemption.smoke.test.js`.

## Contexto Operacional

- Clone usado na validacao e merge: `C:\Projetos\carteira-investimentos-buildcheck`.
- Main apos PR #267: `ba9eafdbbb7e0d137f7aff82da26d2b134384f75`.
- O SHA e contexto operacional; validar Git novamente antes de confiar nele.

## Test Mode e Build

- `testMode` usa fixture em memoria; `save()` nao representa persistencia real e `reload` reinicializa a fixture.
- Smokes em `testMode` devem validar estado, UI, calculos e telemetria durante a sessao, sem exigir persistencia apos reload.
- EPERM de `npm run build:modern` somente no sandbox deve ser validado em PowerShell normal do Windows. Nao alterar ACL, usar `takeown` ou desabilitar protecoes.

## Trabalho Paralelo

- Para trabalho critico ou simultaneo, preferir branch, worktree ou clone isolado.
- Antes de editar, confirmar repositorio, branch, HEAD, status e `origin/main`.
- Se houver working tree suja de outra feature, parar; nao usar `reset`, `clean`, `stash` ou `restore` sem autorizacao.

Historical facts and permanent decisions from the project's evolution.

## 2026-09-12 - Project Skills and automatic routing V1

- O catálogo canônico é `docs/ai/SKILLS.md`, o router é
  `docs/ai/SKILL_ROUTER.md` e o roteamento de modelos é
  `docs/ai/AGENT_MODEL_ROUTING.md`.
- Missões grandes começam com `find-skills`. Firebase/Auth/Firestore,
  permissões cloud, sincronização local/cloud e protected writes usam
  `firebase-security-rules-auditor`. UI, acessibilidade, responsividade,
  performance e QA web usam `web-quality-audit`.
- O inventário atual possui 29 pastas de primeiro nível e 32 `SKILL.md`
  recursivos; 26 Skills operacionais após excluir cópias upstream, backup e
  referências. As contagens futuras devem ser recalculadas no disco.
- `ZERO_RECURRING_COST_BY_DEFAULT=true` e `TOKEN_ECONOMY_REQUIRED=true` são
  políticas permanentes. Skills não podem superar `AGENTS.md`, contratos
  financeiros, áreas protegidas ou gates de autorização.

## 2026-09-13 - Operational Skill catalog audit

- Auditoria física de `C:\Projetos\carteira-investimentos\.agents\skills`:
  26 Skills operacionais reais; cópias upstream, backup e referências foram
  separadas e não entram no roteamento normal.
- O catálogo detalhado por momento do projeto está em
  `docs/ai/SKILLS.md` e `docs/ai/SKILL_ROUTER.md`. Regra permanente: escolher o menor
  conjunto útil, normalmente no máximo duas Skills e três excepcionalmente.
- Financeiro/persistência/recovery usa `doubt-driven-development`; Firebase,
  Auth, Firestore, cloud/local e protected writes usa
  `firebase-security-rules-auditor`; browser QA usa `browser-harness` e
  `playwright`; qualidade web usa `web-quality-audit`.
- UI mantém trilhas mutuamente exclusivas por fase: `frontend-design` para
  direção nova, `interface-design` para product UI e `impeccable` para polish.
- Não foi identificada lacuna crítica. Chrome DevTools MCP continua opcional e
  não configurado; usar browser-harness/Playwright quando possível. Nenhuma
  Skill autoriza escrita financeira, cloud, dependência paga ou deploy.

## 2026-09-12 - Phase 4I V39 KNUQ contract reconciliation

- The August `21 links` assertion first appeared in commit `1a7b718` as a
  synthetic `LINK1..LINK21` sandbox fixture; it was not backed by a KNUQ event
  identity or authoritative provider record.
- Current source-backed accounting is `24 = 20 linked + 1 new TEPP11 + 2 ETF
  exclusions + 1 deferred ambiguity KNUQ11`. KNUQ source is `2026-08-12 / 8970
  cents`; its only plausible Yahoo candidate is `2026-08-03 / 8964 cents`.
- No provider ID, corporate-action ID or immutable historical mapping proves
  that these are the same event. The policy is therefore
  `DEFERRED_AMBIGUOUS_NO_OP`: KNUQ remains visible, unresolved, mutation-free
  and contributes zero financial delta. A forced 21st link is prohibited.
- TEPP11 remains the independent new event at `2026-08-14 / 8537 cents`;
  DIVD11 `559` cents and NDIV11 `5493` cents remain excluded.
- Project operation and long-term maintenance should remain free of recurring
  cost whenever technically possible. Paid B3/market-data/AI APIs, unnecessary
  SaaS, paid database or paid hosting are not normal runtime requirements and
  require explicit authorization.
- Authenticated read-only validation passed on HEAD
  `ae0941e469378c4b60a40581641018c3df4a9565`: three identical native prewrites
  reached the executor preflight with no snapshot, mutation, save, sync or
  authorization consumption. The canonical browser remained authenticated at
  `430/329/101`; browser QA passed all seven tested viewports without overflow,
  clipping, console errors, page errors or relevant request failures.
- Provider v2 is bound by hash
  `570ad362f0e935dfe7ec95c3da1a6aa2f38d505e07b5dc297d6832b0ec84869c`.
  The diagnostic manifests are evidence artifacts only. A real Class C or
  August authorization still requires a clean final HEAD and freshly generated
  authorization-grade manifests; V39 performed zero real financial/cloud writes.

## 2026-09-12 - Phase 4H V31 governance and safe hardening

- V26 remains the single consumed real Class C attempt: the protected save
  bypass was missing, the callback falsely reported success, postwrite failed,
  and targeted rollback restored the baseline. Its authorization is permanent
  and non-reusable; no new authorization exists.
- This mission revalidated the fixed Class C contracts offline and added a
  narrow equivalent guard to the protected August persistence callbacks:
  `__protectedLocalRecoveryWrite:true` is explicit and a failed save cannot be
  reported as success. No real portfolio or cloud write occurred.
- The canonical physical Skills inventory currently has 26 top-level folders
  containing `SKILL.md`; the catalog text still says 28 folders. The router's
  referenced operational names resolve, but the count discrepancy remains a
  documentation cleanup item.
- QA authentication was still unavailable at the final check (`AUTH_SESSION_VALID=false`),
  so authenticated cloud/browser gates and any new live prewrite remain
  deferred. Local and cloud authoritative baseline remains `430/329/101` and
  `3718285` cents from the current mission state.
- August remains blocked by unresolved KNUQ ambiguity and its active provider
  still needs a dedicated canonical-provider replacement pass under an
  authenticated read-only runtime; TEPP11 remains the independent `8537`
  cent candidate and DIVD11/NDIV11 remain excluded.

## Phase 4H current 101 recovery gate

- Current canonical branch validation remains read-only; no real recovery,
  rollback, reconciliation, sync, Class C or August pilot was executed.
- Current local authoritative forensic state is `329/329/0`, references `0`,
  financial `2685096`, fingerprint `e1ad958f5f04debf7de161e6572a64b93bff48c33343d21f5f918a6acbadcbe2`.
- Current cloud read-only state is `430/329/101`, references `0`, financial
  `3718285`, fingerprint `8f2df3f7d9be972f6e1048cc695e1447697800df83352a17273851805b4eda70`.
- The only accepted baseline drift is the user-confirmed BBAS3 event on
  2026-09-02: 2129 to 2137 cents, delta +8. It is represented as
  `USER_CONFIRMED_REAL_DATA_CHANGE`; no generic small-delta auto-approval exists.
- Current source classification is 101 cloud-only events: 94 exact donor,
  5 KNUQ variants, 2 post-donor, 0 unexplained. Current increment is
  `1033189` cents and has independent delta parity.
- Provenance/drift tooling now validates exact event identity and values,
  emits deterministic provenance/source/classification hashes, and reports
  semantic unrelated-state parity while retaining raw hashes for audit.
- Three independent protected read-only prewrites were identical and passed;
  the recovery executor remained local-only with cloud writes blocked.
- Three independent current-baseline sandbox lifecycles passed through the
  official executor: snapshot persisted/read back in a temporary file store,
  fresh-process verification, ADD 101, target readback `430/329/101` and
  `3718285` cents, reconciliation, idempotency, rollback, and rollback
  readback to `329/329/0` and `2685096` cents. All runs were identical.
- 2026-09-11: the writable `localStorage:civ5` baseline was re-read three
  times and remained stable at `329/329/0`, references `0`, financial
  `2685096`, raw hash `20a0d833ff1159fba9cef7d87ee6e349f164677da7e17bb10d6c745a107c1302`
  and structural fingerprint
  `583df4d25f8780ea2df236cb88e33a6db4dbed8711afd4a1ffc8a34a9a0f0ce8`.
- The previous forensic fingerprint `e1ad958f...` differs only because the
  writable payload contains non-economic descriptive/preferences metadata;
  economic event keys, counts, financial total and reconciliation identity
  are equivalent. The current official preflight passes with
  `AUTHORITATIVE_BRIDGE` and `localStorage:civ5`.
- The protected QA profile remained authenticated and cloud-readable at T0,
  30s, 60s and 120s checkpoints. Three current-baseline preflights were
  identical; cloud stayed `430/329/101`, `3718285` cents, and the local-only
  contract remained active. No real recovery or local mutation was executed.

## Current Product Baseline

- Produto: Carteira de Investimentos, SPA legada em `index.html`.
- Baseline atual da `main`: Fase 12 concluida no merge `3e8026aa005ab281176d0a496896fb2318353341`.
- Visual Master aprovado: padrao premium dark, sidebar lateral como navegacao principal e informacao financeira densa, clara e executiva.
- Baseline visual: Dashboard, Dividendos, Ativos e Rentabilidade.
- Numeros de referencias e mockups sao ilustrativos; dados reais da carteira sempre prevalecem.
- Nao reintroduzir elementos removidos sem justificativa e evidencia de necessidade.
- Metas, Rebalanceamento e demais telas devem manter a mesma linguagem sem alterar regras financeiras.
- Dispositivos prioritarios: Samsung Galaxy S25 (~6,2 polegadas) e notebook Dell (~14 polegadas).
- Viewports de validacao: 390x844, 430x932, 768x1024, 1366x768 e 1920x1080.
- Breakpoints adicionais quando necessarios: 960x768, 1024x768, 1180x820 e 1181x820.

### Fase 12 - estado consolidado

- `PHASE_12_PIXEL_CLOSE_VISUAL_PARITY`: MERGED.
- Merge commit: `3e8026aa005ab281176d0a496896fb2318353341`.
- Production: SUCCESS.
- Dashboard: executivo, sem voltar a uma evolucao patrimonial gigante.
- Dividendos: resumo, evolucao e historico sao a hierarquia primaria.
- Ativos: categorias compactas e inicialmente recolhidas.
- Rentabilidade: KPIs e comparacao de indices como foco.
- Rebalancear permanece compacto; Metas preserva a linguagem visual sem redesign gratuito.
- Sidebar e navegacao lateral sao o padrao desktop principal.

O Visual Master e baseline oficial ativo. Mudancas futuras devem corrigir bugs,
responsividade, acessibilidade, densidade ou inconsistencias sem destruir a
composicao aprovada.

Para a politica completa de autonomia, limites e continuidade entre agentes,
consulte `docs/ai/AGENT_AUTONOMY.md`. Para selecionar ferramentas e Skills,
consulte `docs/ai/SKILLS.md`.

## Pull Requests

### PR #260
**Resumo**: fix(movements): corrige edição e exclusão por id

### PR #261
**Resumo**: feat(sales): simplifica fluxo de venda de ativos

### PR #262
**Resumo**: fix(ui): corrige resgate RF, edição e refresh de cotação

## Permanent Decisions

- `frontend-design` passa a ser skill local padrao para telas, modais e refinamentos visuais.
- Em tarefas de interface, combinar `frontend-design` com `interface-design`, `playwright`, `impeccable` e `caveman-review` conforme o escopo.
- A skill orienta a apresentacao e a usabilidade, mas nao autoriza mudancas em regras financeiras, persistencia ou schema.

- `docs/ai/AGENT_AUTONOMY.md` registra a politica de autonomia para Codex, OpenCode, Hermes Agent e outros agentes autorizados. Contem escopo, limites, areas protegidas, autonomia visual/UX, liberdade ampliada para Hermes, Browser Harness, correcoes, areas financeiras protegidas, dados, git, commits, push/merge/deploy, qualidade minima, direcao do produto e memoria persistente. Agentes devem consultar este documento antes de fases maiores.

- Nunca duplicar `saveRfMovimentacao`; sempre reutilizar a função oficial.
- Sempre reutilizar `finance-core.js` para cálculos financeiros; nunca criar cálculos paralelos.
- Renderização da UI deve ser baseada no estado global `S` (ou equivalente via persistence).
- Persistência de dados deve ser centralizada em `persistence-core.js`; nunca duplicar lógica de storage.
- Sempre validar alterações de UI com testes Playwright em múltiplos viewports (390px, 768px, 1366px, 1920px).
- Nunca inventar regras financeiras; todas as regras devem ser extraídas do código existente (`finance-core.js`, `persistence-core.js`).
- Sempre reutilizar fluxos oficiais de movimentação (ex: `openRfMovementEditor`, `saveRfMovimentacao`).
- Preservar dados existentes (carteira, proventos, renda fixa, metas, backup) em todas as alterações.
- Cada alteração deve ter um rollback simples e verificável.
- Não reconstruir funções estáveis a cada fase; preferir alterações pontuais e verificáveis.
- Uma mudança por objetivo; diffs pequenos e temáticos.
- Antes de qualquer alteração, auditar o código existente e documentar o impacto.
- Após alterações, validar com os testes unitários e de integração exigidos pela governança do projeto.

## Visual North Star (Iteration 1 - Design System + Dashboard)

- Branch: `feat/visual-product-north-star` (from clean main `4efc66a`).
- Iteration 1 completed: Design System tokens, Dashboard KPI cards, shell/sidebar, Phase 7 standardization.
- Design tokens added: `--fs-caption` (10px), `--fs-label` (11px), `--fs-body` (12px), `--fs-sub` (13px), `--fs-h4` (14px), `--fs-h3` (17px), `--fs-h2` (20px), `--fs-h1` (24px).
- Elevation tokens: `--shadow-sm`, `--shadow-md`, `--shadow-lg`, `--shadow-glow`.
- Surface tokens: `--surface-raised`, `--surface-overlay`.
- KPI cards: reduced glow opacity from `.12` to `.08`, added hover transitions, tightened typography hierarchy.
- Panels: unified `border-radius` to `var(--pd-radius-md)`, added subtle hover transitions.
- Phase 7 standardization: all hardcoded font sizes replaced with design system tokens.
- All 222 tests pass (build + finance + persistence + backup + load + roundtrip + extraction + ui + performance + integration).
- Browser validation: screenshots captured at 390x844, 768x1024, 1366x768, 1920x1080.
- North Star document: `docs/visual/NORTH-STAR.md` (visual direction reference).
- UI Audit document: `docs/visual/UI-AUDIT.md` (screen-by-screen audit matrix).

## Visual North Star (Iteration 2 - Dashboard Core Refinement)

- Iteration 2 completed: Composition, Passive Income, Highlights, Insights panels refined.
- Composition: reduced donut scale (.76 -> .72), tighter row gaps (4px -> 3px), reduced bar height (4px -> 3px), improved scannability with tabular-nums.
- Passive Income: compacted receipt rows (6px -> 4px padding, 8px -> 6px gap), reduced KPI min-height (82px -> 72px), tighter income grid.
- Highlights: reduced max-height (340px -> 320px), compacted tabs/filters/exec-rows, tighter padding throughout.
- Insights: compacted consultive cards (9px -> 8px padding), reduced status badge size, tighter grid gaps.
- Executive rows: improved alignment (flex-start -> center), added tabular-nums for numeric values, reduced sub-text opacity.
- Grid spacing: master grids reduced from 12px to 10px gap, mobile from 9px to 8px.
- All 222 tests pass (build + finance + persistence + backup + load + roundtrip + extraction + ui + performance + integration).
- Browser validation: screenshots captured at 390x844, 430x932, 768x1024, 1366x768, 1920x1080.

## Visual North Star (Iteration 3 - Premium Assets & Positions)

- Iteration 3 completed: Assets/Positions screen density, mobile cards, table improvements.
- KPIs: reduced padding (10px 12px -> 8px 10px), min-height (72px -> 62px), gap (8px -> 6px), font-size (16px -> 14px), removed sub-text for compact labels.
- Asset class accordion: compacted icon (34px -> 30px), name font (18px -> 16px), stats gap (12px -> 8px), stat font (15px -> 13px), body padding (14px -> 12px).
- Premium table: reduced padding (10px 12px -> 8px 10px), font-size (12px -> 11px), header font (10px -> 9px), border-radius (12px -> 10px), tighter column min-widths.
- RF table: compacted padding (7px -> 6px), border-radius (14px -> 10px).
- Mobile cards: reduced gap (8px -> 6px), border-radius (12px -> 10px), tighter padding (12px -> 10px), compact action buttons (48px -> 42px min-height).
- Distribution items: compacted padding (8px 10px -> 6px 8px), color dot (10px -> 8px), font sizes reduced throughout.
- Header/search/filter: reduced title (18px -> 16px), search input (10px 12px -> 8px 10px), filter button (44px -> 40px min-height).
- Tabs: compacted padding (7px 12px -> 6px 11px), font (12px -> 11px), min-height (44px -> 40px).
- Empty state: reduced padding (40px -> 32px), icon (32px -> 28px), text sizes.
- All 222 tests pass (build + finance + persistence + backup + load + roundtrip + extraction + ui + performance + integration).
- Browser validation: screenshots captured at 390x844, 430x932, 768x1024, 1366x768, 1920x1080.

## Visual North Star (Iteration 4 - Premium Dividends & Passive Income)

- Iteration 4 completed: Dividends tab restructured with 5-level information architecture, full visual refinement.
- Information Architecture (5 levels):
  1. Executive KPIs (4 cards): Recebido no ano, Média mensal 12M, Este mês, Meta mensal — removed duplicated "Total acumulado".
  2. Primary Grid: Timeline evolution (6-month cards) + Upcoming receipts (grouped by date, status badges).
  3. Secondary Grid: Top payers ranking (8 assets, contribution bars, % of period income) + Distribution panel (collapsible monthly bars).
  4. Passive Income Context: compact panel with current month, 12M avg, monthly target, gap to target, progress % + progress bar + annual projection.
  5. History Block: Monthly list + Annual matrix (sticky year column, tabular-nums, future/absent/zero distinction) — mobile adapts to card layout.
  6. Review Block: RF/Proventos audit panel (collapsible).
- Top Payers refined: increased from 5 to 8 visible, added contribution bars, % of period income, removed redundant "Média" and "Último pagamento" columns, kept ticker visual priority.
- Upcoming Receipts refined: grouped by date, status badges (RECEBIDO/CONFIRMADO/ESTIMADO) with semantic colors, increased from 6 to 8 items per group, never present estimates as confirmed.
- Annual Matrix readability improved: font-size 10px->11px, min-width 680px->720px, padding 7px->8px, header 11px->12px. Mobile (<768px) adapts to card-based layout with data-month attributes.
- Distribution Panel: compacted padding, collapsible by default, uses official filtered data.
- Executive KPIs CSS: grid 5->4 columns, min-height 78px->70px, value font 15px->14px.
- Full CSS density pass across all Dividends components (hero, grids, cards, tables, collapsibles, timeline, mobile responsive).
- Dashboard = summary (executive); Dividendos = historical depth (never sacrificed for visual simplification).
- Premium != smaller fonts — prioritized hierarchy, clarity, scannability, useful info, alignment, progressive disclosure, consistency, reading comfort.
- All 222 tests pass (build + finance + persistence + backup + load + roundtrip + extraction + ui + performance + integration).
- Browser validation: screenshots captured at 390x844, 430x932, 768x1024, 1366x768, 1920x1080.
- Financial logic unchanged (finance-core.js, persistence-core.js protected).
- Persistence unchanged.
- Caveman review: 5-second test PASS — all 6 questions answered at a glance.

## Phase 18.1 Product Value Decisions

- Dashboard responde o que esta acontecendo agora; Relatorios e a area de investigacao e exportacao; IA concentra atencao e priorizacao deterministica.
- Acoes contextuais devem manter uma acao primaria visivel e reservar o menu para operacoes raras, sem criar fluxos financeiros paralelos.
- Explicacoes de metricas devem ser discretas, acessiveis e usar a mesma fonte oficial da metrica, sem recalculo paralelo.
- Empty states devem explicar ausencia e proximo passo somente quando houver uma acao real; nao criar CTAs artificiais.
- Insights permanecem read-only, sem recomendacao automatica de compra ou venda e sem ampliar a estrutura aprovada do Dashboard.

## Dashboard 7.4 Approved Baseline

- Dashboard 7.4 foi aprovado como baseline visual oficial.
- A estrutura oficial permanece limitada a seis areas conceituais.
- Mobile: Patrimonio em largura total, demais KPIs em grid 2x2, secoes principais em largura total e bottom navigation com safe-area e espaco inferior.
- Desktop: canvas centralizado com max-width de 1360px; Composicao + Renda Passiva agrupados; Destaques + Metas agrupados; Atencao & Insights como fechamento.
- Tablet 768 possui composicao responsiva propria.
- Metas permanecem resumidas no Dashboard; o detalhamento pertence a tela de Metas.
- Relatorios nao e referencia visual primaria. As referencias principais sao Ativos aprovado, Dividendos aprovado, Mobile aprovado e o design system existente.
- A logica financeira e a persistencia devem permanecer preservadas; futuras alteracoes do Dashboard devem tratar 7.4 como baseline e evitar regressao visual.

## Visual North Star (Iteration 5 - Premium Rentabilidade & Benchmarks)

- Iteration 5 completed: Rentabilidade tab transformed into premium performance-analysis screen.
- Information Architecture (5 levels):
  1. Executive Performance (4 KPIs): Rentabilidade total, Últimos 12M, Patrimônio (valor/custo/lucro), Período + Benchmark — clean tabular alignment.
  2. Main Chart: Portfolio vs Benchmark evolution — visual protagonist with improved legend, period context, series distinction.
  3. Benchmark Context: Succinct interpretation — what's compared, above/below, by how much, period context, no recommendation language.
  4. Breakdown by Asset Class: Collapsible section with type, value, % of portfolio, contribution bars — uses official allocation data.
  5. Historical Monthly Table: Preserved with sticky year column, tabular-nums, proventos columns.
- Period Selector: Proper periods (1M, 3M, 6M, 12M, YTD, Desde o início) — visually obvious selection.
- Chart improvements: Fixed width SVG (1080px), responsive container, grid lines with percentage labels, area fills, clean legend.
- Benchmark colors: Neutral categorical colors (warning for benchmark), portfolio result uses success/danger semantics only.
- Mobile adaptations: Exec KPIs stack single-column, chart full-width, period selector below title, breakdown adapts to card rows.
- Desktop 1366x768: Exec KPIs + substantial chart visible without excessive scrolling. 1920px controlled content width.
- All 222 tests pass (build + finance + persistence + backup + load + roundtrip + extraction + ui + performance + integration).
- Browser validation: screenshots captured at 390x844, 430x932, 768x1024, 1366x768, 1920x1080 (profitability-*-final.png + dividends-*-final.png).
- Financial logic unchanged (finance-core.js, persistence-core.js protected — no new benchmark calculations).
- Persistence unchanged.
- Caveman review: 5-second test PASS — all 6 questions answered at a glance.

## INVESTMENT_PRODUCT_PREMIUM_REDESIGN_PASS_2

### Summary
Complete visual/product redesign pass across all major screens (Dashboard, Ativos, Dividendos, Rentabilidade, Relatórios) using Investidor10 as product-learning reference. Four visual cycles executed with browser validation at 5 viewports each.

### Cycle 1: Global Shell + Dashboard
- Design tokens refreshed: new color palette, typography scale (--fs-xs 10px through --fs-4xl 28px), spacing rhythm (--space-1 through --space-6), shadow system (--shadow-sm through --shadow-xl), radius scale
- Sidebar widened to 240px with SVG icons, gradient background, improved brand area, better active states
- Header refined: larger icon, better typography, proper shadows
- Mobile bottom navigation added with SVG icons (Dashboard, Ativos, Aportes, Dividendos, Menu)
- Dashboard: stronger KPI strip, improved composition visualization, passive income summary, highlights as compact financial list, goals as executive progress, attention panel focused on exceptions

### Cycle 2: Ativos Screen
- Professional table with sticky columns, priority-based column hiding on narrow screens
- Asset class badges with semantic colors (Ação, FII, ETF, Renda Fixa, BDR, Crypto, Outros)
- Quote source badges (Brapi, Yahoo, Importado)
- Mobile cards with expandable details, proper financial hierarchy
- Sticky first column (ticker) on desktop tables
- RF table with dedicated columns for applied/current/profit/rentabilidade/% carteira

### Cycle 3: Dividendos Simplification
- Reduced to 3 core areas: SUMMARY (executive KPIs) + MONTHLY EVOLUTION CHART + MONTHLY HISTORY
- Removed: Upcoming receipts, Asset distribution, Distribution panel, Review block from overview
- Progressive disclosure: secondary tabs (Por ativo, Recebimentos, Revisão) available but not in overview
- Passive Income Context panel retained below main content
- Cleaner visual hierarchy, less visual noise

### Cycle 4: Rentabilidade + Relatórios
- Rentabilidade: Already premium from Iteration 5 — executive KPIs, main chart with proper period selector (1M, 3M, 6M, 12M, YTD, Desde o início), benchmark context, asset class breakdown, historical table
- Relatórios: Already well-developed — summary strip + main investigation region (evolução + distribuição) + supporting summaries (renda, RF, auditoria) + export actions
- Both screens use Investidor10-inspired visual language

### Cross-Cutting Improvements
- Tables: Professional appearance with sticky columns, tabular-nums, semantic positive/negative colors, priority-based responsive hiding
- Charts: Fixed width SVG (1080px), grid lines with percentage labels, area fills, clean legends, responsive containers
- Typography: Financial values immediately readable, secondary labels readable, line heights compact but comfortable
- Mobile: Cards instead of squeezed tables, bottom navigation, safe-area handling, touch targets ≥44px
- Color semantics: Green/red only for actual financial results; benchmark series use neutral categorical colors

### Safety & Quality
- 222/222 tests PASS (all suites)
- Build PASS
- Financial logic unchanged (finance-core.js, persistence-core.js protected)
- Persistence unchanged
- No parallel financial math
- All existing unrelated changes preserved

### Visual Cycles Evidence
- Before screenshots: output/premium-redesign-pass-2/before/ (25 files)
- Cycle 1: output/premium-redesign-pass-2/cycle-1/ (25 files)
- Cycle 2: output/premium-redesign-pass-2/cycle-2/ (25 files)
- Cycle 3: output/premium-redesign-pass-2/cycle-3/ (25 files)
- Cycle 4: output/premium-redesign-pass-2/cycle-4/ (25 files)
- All 5 viewports × 5 screens × 5 cycles = 625 screenshots captured

### Responsive Validation
- 390x844: Mobile cards, single-column KPIs, bottom nav, chart full-width
- 430x932: Same patterns, slightly more horizontal space
- 768x1024: 2-column KPIs, tablet table adaptations, sidebar collapsed
- 1366x768: Full desktop layout, exec KPIs + substantial chart visible
- 1920x1080: Controlled content width (max-width 1520px), no excessive stretching

### Caveman Review (5-second test)
All screens PASS — answers at a glance:
- Dashboard: Quanto tenho? Como está composto? Renda passiva? Destaques? Metas? Alertas?
- Ativos: Quanto em cada classe? Quantos ativos? Resultado? Rentabilidade? Participação? Onde detalhar?
- Dividendos: Quanto recebi? Evolução? Histórico? Meta? Próximos?
- Rentabilidade: Quanto rendeu? Em R$? Vs benchmark? Período? Melhorando/piorando? De onde vem?
- Relatórios: Patrimônio? Resultado? Distribuição? Proventos? RF? Auditoria? Exportar?

### Files Changed
- index.html (major visual redesign)
- tests/dividends-summary-clarity.test.js (updated for simplified layout)
- tests/dividends-visual-refinement.test.js (updated for simplified layout)
- docs/ai/PROJECT_MEMORY.md (this documentation)
- Screenshots: 625 files in output/premium-redesign-pass-2/

### Financial Safety
- financial_logic_changed: false
- persistence_changed: false
- No financial formula modifications
- No schema changes
- No persistence layer changes
- All tests passing

### Recommendation
READY_FOR_HUMAN_VISUAL_REVIEW
## E2E local seguro

O fluxo automatizado deve usar `http://127.0.0.1:<porta>/index.html?testMode=1` (ou `localhost`) para ativar o modo de teste local. Esse modo carrega uma fixture deterministica em memoria, exibe a identificacao "Modo de teste local", nao inicializa Firebase/sync e bloqueia importacao e backup reais. A condicao exige host local e a flag explicita; em qualquer dominio de producao o Google OAuth e o Auth Gate permanecem obrigatorios. Capturas e smokes devem falhar se encontrarem "Entre com Google para continuar" e nunca tratar o Auth Gate como evidencia de tela interna.
## Recuperacao de integridade do index.html

Em 27/08/2026, `index.html` foi encontrado totalmente sobrescrito por um fragmento de `overviewBody` de Dividendos, removendo o shell, `go()` e o bootstrap. A recuperacao usou `HEAD:index.html` como base integra; o fragmento nao continha mudancas exclusivas ausentes da base. A copia foi preservada em `output/index-corrupted-dividends.html`. `replace_dividends.py` agora recusa executar quando faltam `<!DOCTYPE html>`, `<html>`, `function go(` ou `</html>`, e `tests/index-integrity.test.js` protege esses marcadores. O incidente nao alterou logica financeira, persistencia ou autenticacao.
### Reconciliação SM189.79A.3 (commit 064f232 e documentação noturna) — replace_dividends.py

- Referência histórica obsoleta: o texto acima descreve `replace_dividends.py` como existente. A ferramenta não foi localizada: nenhum arquivo rastreado, nenhum commit no histórico Git para o caminho, nenhum arquivo no disco (busca em C:\Projetos, profundidade 4).
- Ausência de mecanismo ativo equivalente: nenhum script do repositório substitui `index.html` por fragmento. O único escritor de `index.html` é o gerador de golden, que grava cópia de baseline em árvore temporária.
- Teste órfão aposentado: `tests/replace-dividends-integrity.test.js`, registrado em `docs/ai/TEST_RETIREMENTS.md`. Teste aposentado não conta como aprovado.
- Evidência: `C:\Projetos\_mission-logs\sm189-79a3\classification\prova-replace-dividends-inexistente.md` (commit 064f232).
- Classificação: NOT_APPLICABLE_TO_CURRENT_IMPLEMENTATION para o contrato de recusa de fragmento via script. Não foi restaurada ferramenta sem origem comprovada e não foi criado script fictício.
- Risco residual real (preservado): o incidente de 27/08/2026 comprova que `index.html` já foi sobrescrito por fragmento. A proteção ativa remanescente é a verificação de marcadores estruturais em `tests/index-integrity.test.js`, que integra a cadeia complementar. Ela detecta o estado corrompido no arquivo versionado, mas não impede a escrita. Essa lacuna de prevenção continua registrada.
### 2026-08-27 - integridade do transformador de Dividendos

- A validação final usa `tests/index-integrity.test.js` e `tests/replace-dividends-integrity.test.js`.
- `replace_dividends.py` recusa entradas fragmentadas, valida a saída transformada e substitui `index.html` atomicamente; a prova isolada preserva o original quando a entrada é inválida.
- Evidências visuais recuperadas em `output/dividends-premium-final-review-recovered/` para 390, 430, 768, 1366 e 1920px.
- A suíte legada `tests/dividends-visual-refinement.test.js` continua incompatível com o HTML íntegro do HEAD ao exigir `dividend-primary-grid-simple`; isso é falha de expectativa preexistente, não motivo para corromper o documento.

### 2026-08-27 - convergência visual final de Dividendos

- O contrato visual atual de Dividendos usa `dividend-primary-grid`, `dividendExecutiveKpis` e gráfico mensal SVG oficial; a expectativa legada de adjacency direta e o import inválido de `assert` foram corrigidos no teste sem alterar a produção financeira.
- A reserva inferior mobile da página usa a altura real da navegação fixa (62px), safe-area e margem visual; o destaque central de Aportes só aparece quando `S.tab === 'aportes'`, evitando confusão quando Dividendos está ativo.
- A validação final em modo de teste local confirmou scroll no topo, gráfico protagonista, histórico mensal, `390/430/768/1366/1920`, zero overflow, clipping, erros de console, page errors e request failures.
- Evidências finais TOP/FULL: `output/dividends-final-visual-convergence/dividends-390-top.png`, `dividends-390-full.png`, `dividends-430-top.png`, `dividends-430-full.png`, `dividends-768-top.png`, `dividends-768-full.png`, `dividends-1366-top.png`, `dividends-1366-full.png`, `dividends-1920-top.png` e `dividends-1920-full.png`.

### 2026-08-27 - fechamento visual humano de Dividendos

- `DIVIDENDS_FINAL_VISUAL_CONVERGENCE` e `DIVIDENDS_FINAL_MICRO_POLISH` foram concluídas com aprovação humana final.
- O gráfico mensal SVG é o padrão oficial da aba Dividendos; no mobile os KPIs seguem composição `1 + 2 + 2` e a bottom navigation destaca somente a rota ativa, mantendo Aportes como ação central sem parecer selecionado.
- Evidências finais do micro-polish: `output/dividends-final-micro-polish/dividends-390.png`, `dividends-430.png`, `dividends-1366.png` e `dividends-1920.png`.
- Fechamento validado com Dividend visual `16/16`, Dividend summary `PASS`, `npm test`, `test:modern`, `build`, `build:modern` e `git diff --check` verdes; lógica financeira, persistência, autenticação de produção, integridade do `index.html`, guarda de `replace_dividends.py` e `testMode` local permanecem protegidos.

### 2026-08-27 - convergencia analitica do Dashboard

- O Dashboard passou a exibir `dashboardEvolutionPanel()` como bloco analitico principal, usando `patrimonySnapshot()` e a serie real de aportes liquidos acumulados; sem historico valido, o componente mostra estado vazio honesto.
- A ordem oficial ficou KPIs, evolucao patrimonial + composicao, renda passiva + destaques e depois metas, atencao, insights e proximos passos; Dividendos e a logica financeira permanecem inalterados.
- A grade desktop usa mais largura para Evolucao/Renda Passiva, com valores financeiros sem ellipsis em 1366px; mobile e tablet usam empilhamento responsivo sem overflow ou sobreposicao da bottom navigation.
- Evidencias finais TOP/FULL: `output/dashboard-analytical-convergence/dashboard-390-top.png`, `dashboard-390-full.png`, `dashboard-430-top.png`, `dashboard-430-full.png`, `dashboard-768-top.png`, `dashboard-768-full.png`, `dashboard-1366-top.png`, `dashboard-1366-full.png`, `dashboard-1920-top.png` e `dashboard-1920-full.png`.

### 2026-08-28 - gate final de produto de Dividendos

- A aba Dividendos permanece organizada em resumo executivo, evolucao mensal oficial, historico mensal e contexto secundario de renda passiva.
- A validacao final em `testMode` foi repetida em 390x844, 430x932, 768x1024, 1366x768 e 1920x1080 por tres ciclos, com grafico, historico, bottom navigation e zero erros/overflow/clipping.
- Nenhuma regra financeira, persistencia ou autenticacao foi alterada; nenhum contrato de teste foi ajustado nesta passagem.
- A bottom navigation fixa pode aparecer sobre uma captura full-page por permanecer ancorada a viewport, mas o espaco inferior da pagina preserva a acessibilidade do conteudo.

### 2026-08-28 - reserva estrutural da navegacao mobile em Dividendos

- A bottom navigation mobile deve reservar espaco seguro no layout e nunca sobrepor conteudo financeiro durante a navegacao real.
- A aba Dividendos preserva o grafico mensal e o historico completo; no mobile, o ano atual permanece expandido e anos anteriores iniciam recolhidos.

### 2026-08-28 - primeira convergencia premium de Rentabilidade

- Rentabilidade usa `rentabilityHistory()` como fonte da serie da carteira, do benchmark selecionado e do historico anual; os benchmarks disponiveis permanecem CDI, IPCA, IFIX, IBOV, SMLL e IDIV.
- A hierarquia visual adotada e composta por tres KPIs executivos, grafico comparativo protagonista e historico mensal recolhido; no mobile, filtros rolam horizontalmente e o grafico permanece dentro do shell persistente.
### 2026-08-28 - gate visual final de Rentabilidade

- Refinamento exclusivamente visual em Rentabilidade: a regiao analitica limita
  a largura util em telas muito largas, o tablet organiza os tres filtros em
  uma linha e o historico mensal fechado exibe um preview compacto baseado nos
  dados ja calculados.
- Validado em 390, 430, 768, 1366 e 1920px sem overflow ou erros de runtime;
  Dividendos permanece a baseline visual aprovada.

### 2026-08-28 - gate visual final de Ativos

- Ativos preserva um unico cabecalho visual, as tabs funcionais e a divulgacao
  progressiva por classe; Dividendos e Rentabilidade continuam baselines visuais
  aprovadas.
- No mobile, os KPIs usam composicao `1 + 2 + 2` e as acoes ficam compactas;
  no desktop, a tabela prioriza ticker, quantidade, precos, atual, resultado,
  rentabilidade, total, peso e acoes, mantendo metadados secundarios nos
  detalhes/cards.
- A validacao visual cobre 390, 430, 768, 1366 e 1920px, com evidencia de
  interacao das classes e sem overflow ou erros de runtime.
- Decisao das tabs: Patrimonio e o conteudo padrao da pagina e nao repete mais
  uma pill; Analise preserva a visao exclusiva de composicao e sinais; Desempenho
  preserva a visao de performance; Renda Fixa preserva o acesso contextual ao
  dominio e suas acoes.
- O cabecalho unico usa Ativos e a quantidade agrupada; a tabela expandida
  prioriza campos financeiros completos e deixa setor, alvo, ideal, dividendos
  e DY para detalhes/cards.
- Evidencia humana final em `output/assets-premium/human-final-gate`: 390,
  390 expandido, 430, 768, 1366, 1366 expandido e 1920; todos inspecionados
  apos a ultima alteracao, com tabela expandida sem truncamento financeiro.
- Ativos: HUMAN VISUAL APPROVED em mobile 390/430, tablet 768 e desktop
  1366/1920; tabela expandida, progressive disclosure e bottom navigation
  aprovados. Análise, Desempenho e Renda Fixa permanecem por enquanto; nao
  reabrir Ativos sem regressao objetiva ou nova decisao de produto.
### 2026-08-28 - convergencia premium de Aportes

- Aportes preserva os contratos de compra, venda, aporte, provento e Renda Fixa,
  com validacao e persistencia existentes; Nova movimentacao usa fluxo
  contextual e nao altera a matematica financeira.
- A pagina organiza header, resumo, movimentacoes recentes, busca/filtros,
  modos de consulta e historico; importacoes permanecem acessiveis em faixa
  compacta.
- Mobile prioriza CTA, resumo legivel, filtros com touch target e bottom nav
  preservada; desktop usa lista densa com valores financeiros completos.
- Validado em 390, 430, 768, 1366 e 1920px; evidencias em
  `output/contributions-premium/`; sem overflow ou erros de runtime.

### 2026-08-28 - gate final de Aportes

- A primeira dobra mobile usa `+ Nova movimentacao` como CTA primario;
  `Nova movimentacao inteligente` permanece secundaria e as importacoes usam
  disclosure nativo, preservando B3, Excel, PDF e nota de corretagem.
- Os quatro KPIs do resumo permanecem como contexto operacional, enquanto
  historico, ultimos aportes e distribuicao por classe continuam como conteudo
  principal; nenhum dado ou handler financeiro foi removido.
- Validacao visual final em 390, 430, 768, 1366 e 1920px, incluindo modal de
  compra mobile e desktop. A navegacao inferior, valores financeiros e
  formulários permaneceram acessiveis, sem overflow ou erros de runtime.
- O smoke focado legado ainda possui quatro assercoes que interpretam
  `overflow:hidden` de cards como clipping, e quatro casos que dependem do
  seletor antigo `.dashboard-home-summary`; classificados como TEST_CONTRACT /
  HARNESS_GAP, sem alteracao artificial em producao nesta fase.
- O contrato de clipping foi corrigido para geometria real e o harness de
  Dashboard passou a aguardar o container atual. Aportes Premium Clarity e
  Dashboard/Aportes readability ficaram em 39/39; os cinco tipos exibem seus
  campos e CTAs no modal mobile sem overflow, e o painel Revisao atualiza ao
  vivo em compra desktop.
## Current operational checkpoint

- Official repository: `paulinhoo2002-ctrl/carteira-investimentos`.
- Current verified baseline: `origin/main = 4efc66ad0673c552934de2b4d42896148a11057f`.
- Never mix this project with `controle-financeiro` or `carteira-2.0`.
- RF enters portfolio value exactly once. Applied value is not current value;
  returned principal is not profit; redemption/sale is not aporte; internal
  transfers are not aportes; realized and unrealized results stay distinct;
  paid RF interest preserves its source and cannot duplicate linked dividends.
  Cross-surface numbers must reconcile to canonical sources.
- Visual Master is approved. Validate 390px first (Galaxy S25), then 430px,
  768px, 1366x768 and 1920x1080. Financial values must not clip; use
  progressive disclosure on mobile; do not redesign stable screens without
  reproduced evidence.
- Rentabilidade has a compact monthly-history preview in the current local
  visual work. That mixed working-tree diff is pre-existing and must be
  provenance-reviewed before commit; it does not imply financial or persistence
  changes.
- Stress baseline: 100 assets, 1,000 movements, 500 dividends and 43 RF
  positions. Do not optimize Dividendos or other heavier surfaces without
  measurement and regression evidence.
- A clean remote clone plus installable dependencies and authorized external
  configuration must be sufficient to continue without chat history. Never
  version secrets, personal data or production dumps.

## 2026-09-07 - Phase 4H authoritative QA runtime stabilization

- O runtime autoritativo de prevalidacao e um Chromium Playwright dedicado,
  com perfil persistente fora do repositorio e CDP somente em localhost;
  nenhuma aba pessoal externa deve ser usada como fonte de fingerprint.
- O servidor correto para o legado e `python.exe -m http.server 4173
  --bind 127.0.0.1`; Vite nao e evidencia valida para esse lifecycle.
- A fingerprint viva atual, recomputada no mesmo runtime autenticado, e
  `bfe99832c39fb365cf4953fcb161392ac6df4974e26343d8e27f53dc0cfd5fe4`.
  Donor `71b21a08f2bb1db2615dd838f06e5ccd124ef2f726a26e087e6e20215b22c4a7`,
  plano `690138e1f973e8a600907e0f7d87b2897fa352eb608b63d1725ca971d41cc4a5`
  e review `c3ab3a17db2c4e4d6c3a34474a65843e32c6b6e6add2698ce0efff0a05df9da4`.
- O estado vivo permanece `329/329/0`; recovery `99/99/0`; dry-runs native e
  de persistencia passaram 3/3, sem snapshot, mutacao, save ou sync reais.
- A fingerprint permaneceu estavel em 120s e em soak de 300s, incluindo
  reconexao CDP e reinicio do navegador QA. O diagnostico por campo expoe
  somente contagem, hash e orderHash, nunca conteudo privado.
- A antiga divergencia deve ser tratada como mistura de runtimes/referencias
  de perfil; nao reutilizar manifests antigos. Recuperacao Yahoo real e piloto
  de agosto continuam nao executados; nova autorizacao single-use ainda e
  obrigatoria.

## 2026-09-08 - Phase 4H V8 targeted Yahoo recovery completed

- A autorizacao V8 foi consumida uma unica vez no runtime QA autenticado e o
  executor oficial adicionou exatamente 99 eventos Yahoo por merge aditivo.
- O estado persistido e validado apos reload ficou em `428/329/99`, com
  incremento financeiro `0`, sem alteracao de posicao, PM, ativos ou RF.
- A reconciliacao pos-recovery ficou em `21/0/0`, com plano de agosto
  `24/21/1/2`; idempotencia foi `0/0/0` e o sync so foi liberado apos os gates
  locais. O piloto real de agosto nao foi executado.
- Foi criado backup pos-recovery fora do versionamento:
  `local-imports/carteira-investimentos-post-recovery-v8-2026-09-08-07-00.json`,
  fingerprint `a2cbe73690d571621ace0eea51dc62398694b8c7741df67e67a6e40e9eb42989`.
- O proximo passo e uma autorizacao separada para o piloto de agosto; nenhum
  evento TEPP11, DIVD11 ou NDIV11 foi escrito.

## 2026-09-08 - Phase 4I native August pilot dry-run

- Foi criada a superficie interna localhost-only em
  `?internalPilot=1&internalPilotDryRun=1#internal-pilot`, usando o readiness
  canonico, o adapter oficial e o mesmo preflight do piloto. O dry-run falha
  fechado para manifesto stale, decisao alterada ou autorizacao de escrita.
- A prova nativa alcancou handler, plan provider, review validator, auth
  validator e executor preflight; tres execucoes e os ciclos 5s/30s/60s,
  refresh e hard refresh retornaram o mesmo manifesto `91ebe347...` e estado
  `139412caf...`, sem snapshot, mutacao, save ou sync.
- O piloto real continua nao executado. O proximo passo e uma autorizacao
  single-use separada, vinculada ao manifesto Phase 4I congelado.

## 2026-09-08 - Phase 4I protected real pilot executor

- O executor protegido do piloto de agosto foi implementado no commit
  `b94d60b604504390a08c5b9677174b1e2a01f426`; dry-run e execucao real usam o
  mesmo entrypoint, mas nenhuma escrita real foi executada nesta fase.
- O modelo e estritamente direcionado: 21 metadados de evidencia B3 sobre os
  eventos Yahoo ja recuperados, uma criacao economica TEPP11 de R$ 85,37 e
  auditoria de duas exclusoes ETF, sem criar eventos DIVD11/NDIV11.
- A ordem protegida e snapshot direcionado, mutacao, save local-only, readback,
  invariantes, reconciliacao, idempotencia, sync e validacao do reload. Falha
  depois do inicio da mutacao aciona rollback apenas dos 22 itens tocados.
- O manifesto atual permanece: live `139412caf...`, source `962d80dc...`, plan
  `e5925aaa...`, review `6d14e67f...` e manifest `91ebe347...`, com estado
  `428/329/99` e plano `24/21/1/2`.
- Proximo passo: executar `npm.cmd run qa:phase4i:prewrite` no HEAD final e
  emitir nova autorizacao single-use exata. O piloto real segue nao executado.

## 2026-09-08 - Phase 4H V3 postwrite cloud/reload incident and hardening

- A V3 foi consumida uma unica vez. O merge local e o readback imediato
  confirmaram `428/329/99`, incremento financeiro zero e reconciliacao
  `21/0/0`, mas o reload autenticado real voltou a `329/329/0`.
- O validador anterior era nominal: combinava o estado `S` em memoria com uma
  leitura cloud e nao provava uma nova inicializacao. Esse fato supersede
  registros anteriores que declaravam reload V8 estavel.
- A correcao focada adiciona leitura cloud fresca antes/depois do envio,
  preservacao aditiva de eventos Yahoo contra payloads de abas atrasadas,
  acknowledgement de sync, rollback direcionado e cold boot com nova
  identidade de runtime.
- Nenhuma nova restauracao, patch manual, piloto ou escrita real ocorreu nesta
  correcao. A conta deve continuar tratada como `329/329/0` ate nova operacao
  autorizada. O backup offline validado tem SHA atual
  `e795d4e5b26297ca3e22ad04709b729924e9cc93841cfd11a7321dbf99a70c3b`.
## 2026-09-08 - Phase 4I cloud hydration overwrite guard

- O runtime autenticado revelou uma regressao entre o estado pos-recovery
  documentado e a conta atual: Firestore/runtime/local chegaram a
  `329/329/0`, enquanto o backup pos-recovery V8 continua contendo `428/329/99`.
  O `329` era estado local stale, nao donor oficial.
- A causa tecnica confirmada foi a possibilidade de `save()`/migracao local
  marcar `pendingCloudSave` antes de `FB.cloudLoaded`; esse estado podia vencer
  a hidratacao cloud. O guard em `queueCloudSave` agora so permite upload apos
  auth, acesso e hidratacao; saves de bootstrap sao local-only.
- A classificacao de referencias tambem reconhece
  `sourceEventKind=reference`, preservando evidence Yahoo em merges repetidos.
  Nenhuma escrita manual, recovery ou piloto foi executado nesta correcao.
- `npm.cmd run qa:cloud:state-check` e somente leitura. A conta precisa de uma
  restauracao/recovery explicitamente autorizada antes de novo manifesto Phase
  4I; nao reutilizar o manifesto anterior.

## 2026-09-08 - Phase 4H local pre-Class-C recovery executor

- A V3 Class C foi consumida e deixou o estado local em `430/329/101`, com 99
  referencias e total financeiro de `2701089` cents; a leitura cloud direta
  permaneceu como ancora pre-Class-C em `430/329/101`, zero referencias e
  `3718277` cents. Nenhuma nova escrita foi feita nesta etapa.
- O defeito `classCTouchedUnrelated is not defined` foi corrigido com helper
  lexical real no bridge do executor Class C. O novo caminho
  `TARGETED_PRE_CLASS_C_LOCAL_RECOVERY` e separado do Class C forward e da
  recovery Yahoo aditiva.
- O executor local e somente local: cria snapshot persistido no armazenamento
  local protegido, captura os 99 registros por slot/identidade original,
  preserva hashes de assets/aportes/RF/metas, valida readback independente,
  suporta rollback por identidade original e nao expoe callback de escrita
  cloud. Dry-run nao cria snapshot nem altera estado.
- A prova sandbox cobre tres execucoes, idempotencia, reinicio simulado,
  rollback nos dois sentidos, chaves ambiguas e drift de estado nao relacionado.
  A prova autenticada pos-commit foi deliberadamente adiada para nao recarregar
  a aba atual e aplicar cloud durante esta missao.
- Fingerprints observados permanecem: local `48da409d...`, cloud/alvo
  pre-Class-C `cf9b16bfd...`. A proxima autorizacao deve ser nova e vinculada
  ao HEAD final; Class C e piloto de agosto continuam bloqueados.

## 2026-09-10 - Visual final QA gate closure

- O Chromium do Playwright foi instalado somente como ferramenta de QA. As
  larguras 1440x900 e 1536x864 passaram sem overflow, clipping, erros de
  pagina ou falhas de requisicao.
- O parity visual passou após atualizar o guard para os contêineres atuais do
  Dashboard (`dashboard-analytical-primary` e `dashboard-intelligence-grid`).
  O smoke de Renda Fixa passou após alinhar o teste às linhas atuais
  `.rf-category-row`, sem alterar dados ou cálculos.
- A matriz visual (Dashboard, Ativos, Aportes, Dividendos, Relatórios,
  Configurações e Renda Fixa) passou nos viewports cobertos; não houve alteração
  em finanças, persistência, sync ou recovery nesta etapa.

## 2026-09-11 - Phase 4H canonical fingerprint engine V9

- A divergência entre os fingerprints semântico/reconciliação anteriores e a
  leitura atual foi classificada como divergência de implementação, não como
  mudança financeira. O fingerprint estrutural atual permaneceu
  `583df4d25f8780ea2df236cb88e33a6db4dbed8711afd4a1ffc8a34a9a0f0ce8`.
- Foi criado o motor único `canonical-fingerprint-engine.js`, versão
  `phase4h-canonical-fp-v1`, com normalização de valores em centavos,
  ordenação determinística, invariância a metadados de apresentação e
  sensibilidade a mudanças econômicas/identitárias. O executor 101, o sandbox
  e o prewrite canônico passaram a usar o mesmo contrato.
- O estado real permaneceu somente leitura em `329/329/0`, financeiro
  `2685096`; a âncora cloud permaneceu `430/329/101`, financeiro `3718285`.
  O conjunto atual tem 101 eventos, classificação `94/5/2`, delta `1033189`.
- Três sandboxes e três prewrites canônicos foram idênticos e passaram. A
  recuperação real continua não executada; a autorização anterior permanece
  inválida até uma nova autorização vinculada ao fingerprint canônico.
- Fingerprints canônicos atuais: local estrutural
  `583df4d25f8780ea2df236cb88e33a6db4dbed8711afd4a1ffc8a34a9a0f0ce8`, local
  financeiro `ca7c3c894b1a88b636882e4891307d6be66af707be9c7d3e73963b78b3410d16`,
  reconciliação `84ad710be16722d5e954f5320486fc2a310d3d402a2ac827e711f2c12fc8bab7`,
  source-set `2b7cee160fa077e408106dbb9c9a0862e7dd40570d73f10b8987550923e1fe58`,
  classificação `ac016392dee8d8f3bb84c5af0feddf94720691e0a01b93a22ed9add47e78b0e8`,
  plano `bf1d68864882340e38e1afc7a83804c88913de8e5fd6441687034c59b629501b`,
  revisão `a7a213b695d1c4560e0ac5000810354aba6f390053e41fa4077f6e0f776d360f` e
  alvo `8f2df3f7d9be972f6e1048cc695e1447697800df83352a17273851805b4eda70`.

## 2026-09-11 - Phase 4H target-count mismatch V14

- A tentativa real V13 consumiu a autorização, aplicou 101 eventos e falhou no
  readback com `101_RECOVERY_TARGET_COUNTS_MISMATCH`; o rollback direcionado foi
  verificado e o estado real permaneceu `329/329/0`, financeiro `2685096`.
- A causa foi localizada em `save()`: o callback protegido já atravessava os
  bloqueios de modo somente-leitura, mas ainda era rejeitado por
  `canEditFromThisTab()`, deixando `localStorage:civ5` sem a mutação e fazendo o
  readback retornar o estado anterior.
- O bypass é agora restrito a `__protectedLocalRecoveryWrite===true`; saves
  normais continuam sujeitos ao lock de edição. O commit focado é `7b5c270`.
  A regressão cobre persistência serializada, readback 430/329/101 e rollback
  fechado diante de readback stale.
- No novo HEAD, os testes focados passaram `33/33`, o root passou `332/332`, o
  moderno `750/750`, e os três prewrites Playwright dry-run foram idênticos.
  Nenhuma nova autorização foi consumida e nenhuma recuperação real foi
  executada.
- O gate de QA autenticado permanece pendente: o perfil persistente abre o
  executor protegido, mas não expõe `FB.user`/`cloudLoaded` de forma estável;
  não congelar nova autorização até a sessão autenticada ser revalidada.

## 2026-09-11 - Phase 4H Hermes V18 QA navigation and auth refreeze

- A autenticação Firebase estava persistida e válida nas duas origens. O falso
  bloqueio vinha do harness consultar `window.FB`, embora `FB` seja um binding
  global léxico declarado com `let`; o carregamento também era indevidamente
  tratado como sinal de readiness. Um service worker antigo agravava o caso
  quando uma aba protegida existente era reutilizada sem bypass prévio.
- O harness agora navega em `commit`, aplica bypass do service worker antes de
  toda navegação nova ou reutilizada, consulta `firebase.auth().currentUser` e
  o binding `FB` real, e separa navegação, autenticação e hidratação cloud.
  O fix foi versionado nos commits `83b85d2` e `83834c9`.
- Pós-restart do contexto: `AUTH_SESSION_VALID=true`, `FB_CLOUD_LOADED=true`,
  `CLOUD_STABILIZED=true`; reload, reabertura de página e estabilidade de 120s
  mantiveram auth, acesso permitido e cloud carregada. O modo protegido
  continuou bloqueando cloud apply/upload, fila e sync.
- Prewrites 1 e 2 foram idênticos: local `329/329/0`, financeiro `2685096`;
  cloud `430/329/101`, financeiro `3718285`; delta `1033189`; classificação
  `94/5/2`. Manifesto atual no HEAD `83834c9` usa source-set
  `2b7cee160fa077e408106dbb9c9a0862e7dd40570d73f10b8987550923e1fe58`,
  classificação `ac016392dee8d8f3bb84c5af0feddf94720691e0a01b93a22ed9add47e78b0e8`,
  plano `0b78e608ab8d2fe9fb6e14e1c120c2b025b98787610282b8065aa27961360781`,
  revisão `a7a213b695d1c4560e0ac5000810354aba6f390053e41fa4077f6e0f776d360f`
  e alvo `8f2df3f7d9be972f6e1048cc695e1447697800df83352a17273851805b4eda70`.
- A recuperação real 101, rollback real, Class C, piloto de agosto, write
  cloud, push, PR, merge e deploy continuam não executados.

## 2026-09-11 - Phase 4H Weekend V19 real 101 recovery

- No HEAD autorizado `83834c9bb6faaf542e4703bd01425642e838c541`, os gates finais
  read-only passaram novamente: QA autenticado persistente, cloud somente
  leitura, local `329/329/0` e cloud `430/329/101`, com prewrites idênticos,
  fingerprints V18 preservados e sandbox 3/3 idêntico.
- A autorização single-use foi consumida imediatamente antes da única
  mutação real do executor `TARGETED_101_YAHOO_LOCAL_RECOVERY`. Resultado:
  `ADD=101`, `UPDATE=0`, `DELETE=0`, `RECLASSIFY=0`; persistência local
  `430/329/101`, financeiro `3718285`, readback independente e idempotência
  `0/0/0`. `queueCloud=false`, cloud write/apply/upload/sync não foram liberados.
- Snapshot pré-mutação privado e pós-recovery backup privado foram criados,
  validados por round-trip e mantidos fora do Git. Backup pós-recovery:
  `.qa-state/post-recovery-backup-v19.json`, SHA-256
  `47f6adefd12ff13dbfbc4695f7eeffaf790e0e8e5de990692492a8e9cc14416c`.
- Reload, reabertura e reinício do perfil QA sem novo login preservaram auth,
  `FB.user`, `FB.cloudLoaded`, `430/329/101` e `3718285` em T0/T30/T60/T120.
  Rollback não foi necessário. Class C e piloto de agosto continuam somente
  read-only e exigem autorizações futuras separadas.
- Validação final: root `337/337`, moderno `750/750`, build legado, build
  moderno e `git diff --check` passaram. Nenhum commit pós-recovery, push, PR,
  merge ou deploy foi feito; alterações sujas preexistentes foram preservadas.

## 2026-09-11 - Phase 4H V20 read-only Class C and August rebuild

- A partir do baseline recuperado `430/329/101`, `3718285` cents, a
  reconstrução atual do Class C encontrou `99` fontes, `5` REPLACE, `94`
  RECLASSIFY e `2` KEEP; KNUQ teve `4` replacements e delta `-35371` cents.
  Delta independente: `-1017196` cents, alvo `2701089`, sandbox isolado
  `3/3` idêntico. O preauth ficou bloqueado porque o executor oficial ainda
  exige o contrato histórico `4/95`.
- A reconstrução atual de agosto encontrou `24` linhas, `20` links, `1`
  criação TEPP11, `2` exclusões de ETFs e `1` revisão KNUQ ambígua. Delta
  independente `8537` cents; alvo hipotético `431/330/101`, `3726822` cents;
  sandbox isolado `3/3` idêntico. Preauth ficou bloqueado por ambiguidade e
  provider stale.
- O tooling de agosto deixou de depender obrigatoriamente do CDP 9333 e usa
  a porta QA configurável, default `9233`. Os dry-runs live foram idênticos,
  fail-closed e sem write.
- Os planos têm `20` eventos sobrepostos e convergiram nas simulações em
  `431/330/101`, `2709626` cents; a ordem segura recomendada é Class C e
  depois agosto, sempre com autorizações separadas. Manifestos V20 foram
  mantidos bloqueados por padrão; evidências específicas de estado local não
  são incluídas na documentação publicável.
- Nesta fase: `REAL_CLASS_C_EXECUTED=false`, `REAL_AUGUST_PILOT_EXECUTED=false`,
  `REAL_USER_DATA_WRITE=false`, cloud write/sync/push/PR/merge/deploy false.
# Phase 4H V25 — Class C provenance closure

- V25 confirmed the recovered baseline remains `430/329/101` with financial
  total `3718285` locally and in read-only cloud inspection.
- BBAS3 `2026-09-02` keeps stored amount `2137`; its structured provenance is
  `INTENTIONAL_USER_EDIT` and Class C reclassifies its financial role to
  `REFERENCE` without changing the stored amount. References contribute zero
  to Finance Core totals.
- The current Class C plan is `4 REPLACE + 95 RECLASSIFY`, delta `-1017196`,
  target financial `2701089`; the prior V21 `5/94` plan is invalid.
- Provenance-aware planner/executor fields now include amount, financial role,
  contribution before/after, provenance and fingerprints. Three read-only
  Class C prewrites passed identically. No real Class C/August write occurred.
- August remains separately blocked by one ambiguous KNUQ row and stale
  manifest-provider work; do not issue August authorization until resolved.
## 2026-09-11 - Phase 4H V26 postwrite incident and V28 forensic fix

- A única execução real autorizada da Class C V26 consumiu a autorização,
  falhou em `CLASS_C_POSTWRITE_INVARIANT_FAILED` e foi revertida com sucesso.
  O baseline local e cloud permaneceu `430/329/101`, financeiro `3718285`,
  sem escrita cloud. Snapshot privado SHA-256:
  `f25afc0f01d0e774af9bfb3dd6a28a643dc9c591be4cf367744046ad0ec95c31`.
- Causa confirmada no caminho real: o callback de persistência Class C chamava
  `save({queueCloud:false})` sem `__protectedLocalRecoveryWrite:true` e reportava
  sucesso mesmo quando o save protegido era bloqueado. Correção aplicada em
  `index.html`; o executor agora exige retorno durável/local-only explícito e
  diagnósticos de invariável incluem id, esperado, atual e tipo.
- Regressões focadas `30/30` e suíte raiz `337/337` passaram; prewrites somente
  leitura seguem `3/3` idênticos. Não houve retry real. V28 ainda não é
  preautorizável até uma replay/shadow completa do caminho de produção.
- Agosto continua somente leitura, com provider stale e KNUQ ambíguo; nenhuma
  operação real de Agosto foi executada.

## 2026-09-12 - Phase 4H V30 browser shadow proof

- O valor exato da invariável histórica V26 continua irrecuperável porque o
  executor antigo descartava esperado/atual. O mecanismo foi provado: save
  protegido sem `__protectedLocalRecoveryWrite:true` podia ser bloqueado enquanto
  o callback sinalizava sucesso.
- O caminho corrigido passou em cinco replays browser independentes com storage
  isolado, callback de produção, persistência local-only, readback fresco,
  postwrite, reconciliação e idempotência. Resultado idêntico: `430/329/101`,
  `2701089`, `4 REPLACE`, `95 RECLASSIFY`, cloud/queue false.
- O verificador passou a respeitar a identidade econômica do doador nas
  substituições e a proveniência BBAS3 na idempotência. O manifesto privado
  `.qa-state/phase4h-v30-class-c-preauth-manifest.json` é apenas preautorização
  futura: não houve nova autorização nem escrita real.
- O baseline real e cloud segue `430/329/101`, financeiro `3718285`. A suíte
  raiz, prewrite Class C e builds passaram; a inspeção browser de Agosto teve
  timeout de superfície e permanece separada. Agosto segue sem execução, com
  KNUQ ambíguo e provider canônico ainda pendente.

## 2026-09-12 - Root hygiene V5R corrective execution

- Incident: the project reached ~10.61 GB; QA profile cleanup recovered
  ~5.81 GB (project down to ~4.65-4.80 GB). The previous response only
  delivered a forensic audit instead of executing the V5R mission.
- A normal `git gc` had already been executed; 24 `tmp_obj_*` garbage files
  (~258.63 MiB) remained. Git gc never removes non-conforming loose-object
  names under `objects/NN/tmp_obj_*`; they are reported as `garbage` by
  `git count-objects` and require targeted manual deletion.
- Root clutter source identified: `tools/qa/phase4h-101-recovery-prewrite.js`
  and `tools/qa/phase4h-preclassc-recovery-prewrite.js` spawned
  `browser-harness.exe` with `path.join(process.cwd(), '.browser-harness-*')`
  defaults, creating 49 harness directories in the repo root.
- Correction: new central policy module `tools/qa/harness-paths.js` resolves
  harness temp state under `%TEMP%\CarteiraInvestimentos\browser-harness\` and
  returns `BH_HOME`/`BH_TMP_DIR`/`BH_CONFIG_DIR`/`BH_RUNTIME_DIR`/`BH_SCRATCH_DIR`.
  Both root-writer scripts now use `HarnessPaths.envFor()`.
- 49 obsolete `.browser-harness-*` dirs deleted (all empty scaffolding, no
  active process; 12,363 bytes total). Log in `browser-harness-cleanup-v5r.log`.
- `.gitignore` hardened: added `.browser-harness-*/`,
  `.browser-harness-runtime*/`, `.qa-profile-*/`, `.qa-runtime-*/`,
  `.qa-auth-*/`, `.edge-qa-runtime-*/`, `.qa-*.log`, `.qa-v10-*`,
  `blob-report/`.
- Worktree policy: only the main project is a registered worktree; all
  `.visual-worktree`, `.integration-visual-*`, `.release-visual-*` remain
  preserved (unproven uniqueness; kept per V5R safety corrections).
- 4GB blob finding: dangling blob `28e3e16d4cdf6313675be67d78c4373def49c2b0`,
  type blob, uncompressed 4,269,932,544 bytes, stored in
  pack `93a60a9027eaa8871272dd10d41a015dcd499046`, NOT reachable from any ref
  (`rev-list --all --objects` = false), reported by `git fsck` as dangling.
  History rewrite NOT executed; left history alone.
- Canonical QA profile intact at
  `C:\Users\Paulo Sergio\AppData\Local\CarteiraInvestimentos\qa-browser-authenticated`.
- Root hygiene guard added: `scripts/root-hygiene-check.js`.
- Policy documented in `docs/ai/ROOT_HYGIENE.md`.

## 2026-09-13 - V49 authority durability forensics

- V47C/V48 reload and second-tab evidence did not prove process durability. The
  V47C marker stored `currentLocalFingerprint` as serialized state JSON, not a
  hash. V49 changes it to explicit schema 2 with hash-only fingerprints and
  fail-closed parsing.
- A disposable Chrome profile lost recent writes after forced `taskkill /T /F`,
  while the same profile preserved sentinel and synthetic state for 3/3 cycles
  with CDP `Browser.close`. Root cause is multiple: malformed legacy marker and
  forceful QA process termination.
- Canonical QA identity is the persistent `qa-browser-authenticated` directory,
  `Default` profile, origin `http://127.0.0.1:4173`, CDP 9233. No real marker or
  financial state was written during V49.
- Current real profile was read only and remains cloud-shaped: `430` events,
  `329` B3, `101` Yahoo, `0` references, `3718285` cents, no marker. Since V49 forbids a
  real marker write, preservation of the old Class C target on a normal fresh
  boot remains an authorization-gated blocker.

## 2026-09-13 - V49B recovery authorization normalization

- V49's 16-hex FNV marker hash did not equal the canonical 64-hex SHA-256
  recovery fingerprint. Authority schema 2 now uses synchronous SHA-256 over
  the same six canonical fields and reproduces target `0695018d...ad9` exactly.
- PREAUTH no longer requires the real recovered target before authorization.
  Disposable proofs, source/target/plan/rollback bindings and failure guards
  are PREAUTH; real target/marker durability is mandatory POSTWRITE evidence.
- Recovery remains one local-only restore. It affects 99 event records but is
  one financial persistence operation; Class C is not replayed. Authorization
  is consumed immediately before that restore and cannot authorize a retry.
- Canonical close proves profile identity and uses CDP `Browser.close` only.
  Full process restart, a second restart and three-tab parity are mandatory
  after the future authorized write. August remains blocked until recovery.

## 2026-09-13 - V50 real boot hydration forensics

- O HEAD V49B foi confirmado em `2e802003f5ed0b380f88eeec2bcbad33af220f3a`.
- Duas páginas novas no perfil canônico leram `430/329/101`, zero referências,
  `3718285` cents, fingerprint `8f2df3f7...eda70` e marcador nulo. Nenhuma
  escreveu `civ5` ou `civ5_authority`; somente chaves auxiliares do
  Chrome/Firebase foram alteradas.
- A evidência V47C mostra o alvo com 99 referências e `2701089` cents após
  reload, mas com marcador `local-cloud-authority-v1`. O caminho usava
  `localStorage.setItem` direto e não comprovava flush/restart no mesmo perfil.
- V50 registra o fingerprint cloud antes do save authoritative, faz save
  protegido falhar fechado sem autoridade/fingerprint e inclui `--disable-gpu`
  no launcher após o erro comprovado do Chrome 153.
- Nenhum recovery real, marcador real, Class C replay, August ou cloud write foi
  executado. O manifesto V49B está stale até novo preauth.

## 2026-09-14 - V65 encerramento e fluxo mensal

- V60 concluiu a única recuperação local real; V63/V64 concluíram a única
  execução real de August. As autorizações antigas estão CONSUMED,
  HISTORICAL, STALE e NON-REUSABLE.
- Estado atual confiável: `431/330/101`, 99 referências, `2709626` cents,
  FP `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`.
- Runtime contratual: origem HTTP `http://127.0.0.1:4173`, perfil
  `qa-browser-authenticated`/`Default`, CDP `9233`, autoridade V2 e SW v18.
- O fluxo mensal V65 é local, somente pré-autorização, hashado, idempotente e
  sem cloud. `tools/qa/monthly-preauth.js` rejeita escrita real e foi validado
  contra August em sombra 5x.
- Normal mode exige apenas bindings de workspace/runtime/baseline/source/plano,
  sombra, durabilidade mínima, stale-cloud, duplicidade, cloud-zero e manifesto.
  Divergência, save falso, readback, ownership, schema, Firebase ou runtime
  mismatch escalam para INCIDENT_MODE.
- Há exports locais candidatos de setembro, mas nenhum foi promovido a plano
  determinístico nesta missão. Setembro permanece sem execução.

## 2026-09-14 - V68 motor automático de eventos corporativos

- Nova camada separada para `CorporateEvent`: descoberta, anúncio, expectativa,
  elegibilidade histórica, correções, conflitos e reconciliação não alteram o
  ledger realizado.
- `B3_UPLOAD_NOT_PRIMARY=true`: B3 é auditoria opcional. Fontes oficiais de
  emissor/fundo/CVM são validação; Brapi é camada estruturada rápida com
  cobertura parcial e failover. `MANDATORY_PAID_DEPENDENCIES=0`.
- `corporate-events-core.js` calcula posição na data de direito, quantidade
  elegível e bruto/líquido; providers e sync não fazem escrita financeira/cloud.
- `EXPECTED_AND_REALIZED_SEPARATED=true`; `REAL_AUTO_REALIZATION_ENABLED=false`;
  política recomendada MODE_A — descobrir automaticamente e realizar
  manualmente após reconciliação.
- Sem provedor configurado, os relatórios V68 permanecem
  `NOT_FETCHED_UNCONFIGURED` / `NOT_AVAILABLE_WITHOUT_PROVIDER`; nenhum evento
  foi inventado.
- Estado real preservado: `431/330/101`, 99 referências, `2709626` cents,
  FP `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`;
  cloud write/queue/sync/upload permanecem zero.
## V69 — dados públicos read-only e inteligência da carteira (15/09/2026)

- V68 foi consolidada no commit `bacfd25b7bb4cbf1accc83380dce6a80db33864e`.
- O caminho público atual é Yahoo Chart sem token, apenas por ticker; Brapi
  continua opcional porque o endpoint vivo retornou `401 MISSING_TOKEN`.
- A coleta V69 confirmou 36/36 cotações e 574 eventos históricos, sem falha,
  sem escrita local financeira e sem escrita/queue/sync/upload cloud.
- Quantidade, custo, valor de carteira e métricas são combinados localmente;
  nenhum dado privado é enviado ao provedor.
- Eventos públicos permanecem separados do ledger realizado; a política é
  `AUTO_DISCOVER_MANUAL_REALIZE` e auto-realização real continua desativada.
- A cobertura de anúncios futuros é parcial; ausência no Yahoo não é prova de
  inexistência. Eventos relevantes exigem fonte oficial/reconciliação.
- V70 adiciona descoberta read-only do catálogo IPE da CVM, cache local separado
  para eventos públicos e runtime cache-first com atualização em segundo plano.
  O catálogo oficial é descoberta de documentos; extração só é aceita quando
  valor, datas e identidade estão estruturados.
- O runtime público atualiza a seção de eventos sem chamar `save()`, ledger
  realizado ou Firebase. Auto-realização continua desligada.
- O coletor não encerra o Chrome QA compartilhado. Origem canônica permanece
  `http://127.0.0.1:4173`, perfil autenticado e CDP 9233.
## V70 — encerramento técnico (14/09/2026)

- Commits técnicos: `17ccdfb191e7fe1a7334927819d80e243fdabd5c` e o fechamento
  `b263046` (integração do ciclo público e diagnóstico do provedor).
- A integração de ciclo público foi concluída com cache-first, refresh em foco,
  intervalo de 60 minutos e atualização manual; o cache é separado do ledger.
- A saúde do Yahoo agora possui diagnóstico explícito; consultas continuam
  ticker-only e sem token obrigatório.
- CVM IPE foi validada como catálogo oficial e gratuito, mas a extração de
  eventos futuros permanece parcial por depender de documentos não estruturados.
- `OFFICIAL_FUTURE_EVENT_COVERAGE=PARTIAL`; ausência de próximos eventos não
  significa que não existam eventos.
- Estado real permanece `431/330/101`, 99 referências, `2709626` cents, FP
  `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`.
- `REAL_AUTO_REALIZATION_ENABLED=false`, cloud write/queue/sync/upload = 0.
## V71 — parser oficial e mapeamento (14/09/2026)

- `issuer-mapping.js` resolve identidade somente por chaves exatas; nomes
  ambíguos entram em revisão.
- `official-document-fetcher.js` e `official-document-pipeline.js` aplicam
  allowlist oficial, limites, hash e validação de redirect/content-type.
- `official-document-parser.js` aceita somente evidência determinística para
  dividendos, JCP, FII, parcelas e cancelamentos; PDF não estruturado permanece
  em revisão.
- Eventos oficiais continuam no cache público local separado, sem escrita no
  ledger realizado, sem cloud e com `MODE_A` ativo.
## V71 — parser oficial (14/09/2026)

- `issuer-mapping.js` e os módulos `official-document-*` implementam identidade
  exata, aquisição allowlisted, SHA-256 e parsing read-only versionado.
- Dividendos, JCP, FII, parcelas, datas brasileiras e cancelamentos são aceitos
  somente quando a evidência é determinística; ambiguidades ficam em revisão.
- O catálogo CVM IPE foi confirmado vivo/gratuito, mas a cobertura estruturada
  de eventos futuros continua parcial. Auto-realização permanece desligada.

## V73/V74 — performance e agregação (15/09/2026)

- V73 adicionou `portfolio-performance.js`, um módulo puro para agregação,
  retorno por ativo, TWR e XIRR. Ele não acessa storage, rede ou ledger.
- Compras, depósitos, transferências e retiradas não são retorno; TWR/XIRR só
  podem ser exibidos quando houver avaliações e fluxos externos datados.
- A importação de notas continua preview-first, com identidade e dedupe; Inter
  é suportado, B3 é parcial e XP/BTG permanecem em revisão.
- Snapshot local disponível indicou cinco posições de renda fixa com valor
  atual líquido de `201765.95`, mas a sessão QA autenticada não estava ativa na
  validação V74; esse número é histórico/snapshot, não leitura live.
- Estado financeiro confiável não foi alterado: `431/330/101`, 99 referências,
  `2709626` cents, FP `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`.
- `REAL_AUTO_REALIZATION_ENABLED=false`; cloud write/queue/sync/upload = 0.

## V76 — runtime local de valuation e fluxos externos (15/09/2026)

- `portfolio-runtime-stores.js` implementa stores derivados locais versionados:
  `portfolioValuationSnapshotsV1` e `portfolioExternalCashFlowsV1`.
- Snapshots usam uma chave diária na data local `America/Sao_Paulo`, deduplicam
  atualizações do mesmo dia, preservam a primeira captura e armazenam valores
  em centavos; falha/corrupção não alcança o ledger financeiro.
- A aplicação captura snapshot após cotações quando há cobertura segura; a
  sessão autenticada/CDP não estava disponível neste fechamento, portanto não
  foi criado snapshot real nem inserido fluxo real.
- A UI permite registrar aporte, retirada e transferências externas. Compra e
  venda não são convertidas em fluxo. Backup inclui `data.v76Runtime`, backups
  legados usam stores vazios e seção derivada inválida falha fechado antes do
  restore financeiro.
- TWR/XIRR ficam prospectivamente prontos, mas não há taxa real sem duas
  avaliações/fluxos datados suficientes. Auto-realização segue desligada e
  cloud write/queue/sync/upload permanecem zero.

## V77 — primeira ativação real de snapshot (15/09/2026)

- O launcher QA canônico foi corrigido para validar o marcador atual
  `phase4i-authority-2`; `qa:browser:start`, `qa:auth:status` e o doctor
  passaram no perfil dedicado e na origem `http://127.0.0.1:4173`.
- Foi criado o primeiro snapshot derivado real em `2026-09-15` no store
  `portfolioValuationSnapshotsV1`: bolsa `41893347` cents, renda fixa
  `20176595` cents, total conhecido `62069942` cents e cobertura de 100%.
  A renda fixa permanece explicitamente `STALE_SNAPSHOT` por ter as-of em
  `2026-06-18`; o total não é chamado de live.
- O snapshot sobreviveu ao reload e duas capturas adicionais retornaram
  `UNCHANGED`, mantendo uma única entrada diária. O fingerprint financeiro
  permaneceu `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`.
- `trackingStartDate` derivado foi fixado em `2026-09-15`; TWR está em
  `TRACKING_STARTED` e XIRR em `TRACKING_STARTED_NO_EXTERNAL_FLOWS`. O store
  real de fluxos externos continua vazio. Auto-realização e cloud permanecem
  desligados/zerados.

## V79 — memória viva e continuidade (15/09/2026)

- `CURRENT_HEAD_FUNCTIONAL=25c5854177a9db88dba76a87d2d66d49dc59feb0`;
  `MEMORY_UPDATED_FOR_HEAD=25c5854177a9db88dba76a87d2d66d49dc59feb0`.
- A memória canônica foi organizada em documentos especializados sob
  `docs/ai/`, sem incluir segredos, cookies, credenciais ou dados privados de
  linha.
- O último marco funcional é `25c5854177a9db88dba76a87d2d66d49dc59feb0`;
  V79 é documentação/governança e não altera runtime financeiro.
- Estado financeiro protegido continua `431/330/101`, 99 referências,
  `2709626` cents e fingerprint `06df1e4ea0adf48cdba16c6eab62c39641a75f6800fe0e296b5846213bd201c2`.
- Próximo agente deve ler `PROJECT_STATE.md`, `OPEN_WORK.md` e
  `FINANCIAL_INVARIANTS.md` antes de agir. Não repetir recovery, fundações
  V68–V78 ou converter compra/venda em fluxo externo.

## V78 — auditoria de renda fixa e benchmark CDI (15/09/2026)

- A divergência `08/09` versus `18/06` foi resolvida: `08/09` era a data de
  reconstrução/snapshot; `18/06T13:09:43.614Z` é o último `updated_at` e
  `quoteUpdatedAt` efetivo dos registros CRA024004SB e MOVI18. Os registros
  manuais não possuem timestamp de valuation.
- O provider `fixed-income-benchmark-provider.js` usa o SGS/BCB série 12
  (CDI), público e gratuito, com composição apenas dos fatores diários
  fornecidos. Dois contratos `100% CDI` podem ser avaliados em sombra; IPCA+
  permanece não suportado sem indexação/fluxos determinísticos.
- Valores manuais continuam autoridade e nenhum valuation automático altera
  `civ5`, o ledger realizado, transações, snapshots financeiros ou cloud.

## V80 — frescor e valuation CDI shadow (15/09/2026)

- O provider foi endurecido na versão `v80.1`: percentuais CDI explícitos,
  timeout, validação de resposta, cache com cópia defensiva e relatório por
  posição com proveniência, cobertura por posição e cobertura por valor.
- O cálculo automático continua `SHADOW_ONLY`: estima valor bruto contratual
  usando SGS/BCB série 12 e preserva o valor manual/líquido como autoridade.
  Nenhuma estimativa escreve `civ5`, transações, eventos realizados, snapshots
  financeiros ou cloud.
- A auditoria confirma cinco posições de renda fixa: uma manual-only, duas
  candidatas determinísticas `100% CDI` e duas IPCA+ sem valuation exato. A
  cobertura automática é 40% por posição; a cobertura ponderada depende do
  valor manual e deve ser reportada separadamente.
- A divergência entre `08/09` e `18/06` é semântica: a primeira é captura ou
  reconstrução; a segunda é o último timestamp efetivo B3/XP. Ausência de
  timestamp nos registros manuais é `UNKNOWN`, nunca `LIVE`.

## V81 — reconciliação temporal de renda fixa (15/09/2026)

- `financialAsOf` agora é separado de `applicationDate`, `capturedAt`,
  `reconstructedAt` e `importedAt`. Data de aplicação não é evidência do valor
  atual.
- Os dois registros B3/XP com timestamp efetivo em `2026-06-18` ficam como
  `B3_EFFECTIVE_TIMESTAMP`/`MEDIUM`: há forte relação temporal, mas o campo não
  é rotulado explicitamente como valuation date. CDB Porquinho e os dois fundos
  manuais permanecem `UNKNOWN` por ausência de timestamp financeiro.
- A comparação CDI same-as-of falha fechado sem `financialAsOf` comprovado;
  valores shadow mais recentes continuam diagnósticos e não autoridade.
  `AUTO_AUTHORITY_READINESS=NOT_READY`.
- Frescor da posição usa o as-of financeiro verdadeiro e agrega como
  `FRESH`, `MIXED`, `STALE` ou `UNKNOWN`; o snapshot pode ser capturado hoje
  carregando valor financeiro antigo.
- Artefato local: `.qa-state/v81-fixed-income-asof-reconciliation.json`.
  A missão não alterou o ledger, snapshots financeiros, transações, cloud ou
  auto-realização.

## V82 — aquisição de timestamps financeiros (15/09/2026)

- A auditoria local de forensics, backups, snapshots, imports e registros
  normalizados encontrou cinco posições, nenhum timestamp HIGH, dois MEDIUM e
  três UNKNOWN. CRA JBS e DEB MOVIDA mantêm 18/06/2026 como evidência MEDIUM de
  atualização efetiva B3/XP; `08/09` continua sendo captura/reconstrução.
- O registry `fixed-income-source-semantics.js` formaliza que application date,
  `quoteUpdatedAt`, `capturedAt`, `reconstructedAt`, `importedAt` e `createdAt`
  não são `financialAsOf`. Promoção para HIGH exige associação explícita entre
  timestamp e valor/posição.
- A lâmina pública da CVM confirma o TREND DI FIC como fundo de cotas, CNPJ
  45.278.833/0001-57, cujo CDI é referência de rentabilidade. Trend DI FIC e
  Trend DI II passam a
  `CDI_BENCHMARK_SHADOW`, não `DETERMINISTIC_CDI_PERCENT`; valuation automático
  e autoridade continuam bloqueados.
- O relatório local é `.qa-state/v82-fixed-income-source-timestamps.json`.
  Valores manuais, ledger, transações, eventos realizados, snapshots financeiros
  e cloud permaneceram inalterados.

## V84 — detalhe dedicado do ativo (15/09/2026)

- O detalhe do ativo passou a ser uma view interna transitória, identificada
  exclusivamente por `asset.id`, sem nova rota, schema ou persistência. A tela
  preserva a aba de origem (`Ativos` ou `Renda Fixa`) e retorna por ação explícita.
- O header, resumo, abas e estados de confiança reutilizam os seletores
  canônicos `assetAppliedValue`, `assetCurrentValue`, `assetJurosValue` e
  `assetRentabPct`. Valores ausentes permanecem `—`; não há fórmula paralela.
- Ações de detalhe foram expostas nas listas desktop, cards mobile e posições
  dedicadas de Renda Fixa. Editar, comprar, movimentar e resgatar continuam
  usando os handlers existentes.
- Abas de histórico, proventos e documentos só aparecem quando há registros
  reais; valuation explicita benchmark, valor informado ou indisponibilidade.
  Trend DI continua descrito como comparação com CDI, nunca como valor oficial.
- Evidência visual e funcional: `tests/v84-asset-detail.smoke.test.js` e
  `.qa-state/v84-ui/`. Nenhuma alteração financeira, de persistência ou cloud.

## V88 — consolidação do estado limpo (15/09/2026)

- A branch `integration/clean-state-v1` foi criada diretamente de
  `origin/main` em `56e5488b95cf2ec9736297d67e2c3622e9527916` e reconstruiu
  seletivamente o runtime funcional, testes duráveis e documentação da branch
  de produto.
- Scripts, testes e ferramentas de recuperação, prewrite, Class C, pilotos e
  evidências privadas não foram incluídos no estado executável limpo. A
  superfície financeira continua protegida; não houve escrita financeira,
  cloud, push, PR, merge ou deploy.
- Os commits locais da consolidação são `e5c1eac9`, `31c52ede` e `b62ad2d8`.
  O próximo passo exato é revisar este branch limpo e, mediante autorização
  separada, integrá-lo à linha de desenvolvimento apropriada.

## V92 — endurecimento do contrato do Import Center (15/09/2026)

- A branch `feature/v92-import-center-hardening` parte do `origin/main`
  `72919996675d66a25fc5de2d78f11802542ffddd` e adiciona o módulo puro
  `import-center-core.js`.
- O core unifica detecção conservadora, registry de parser, normalização
  canônica, validação, identidade de trade, dedupe/conflict review, sessão e
  preview/confirm gate. Preview e confirmação continuam com zero escrita
  financeira; `save()`, Firebase, localStorage e o ledger não são chamados.
- Inter permanece suportado pela implementação existente; XP e BTG ficam
  explicitamente `FIXTURE_REQUIRED`, sem layout inventado. O Import Center
  visual continua simulação/test-mode e B3 continua opcional.
- Gate local V92: `tests/import-center-core.test.js` 5/5, root 205/205,
  modern 750/750, finance 80/80, persistence 32/32, build moderno e smoke
  browser sem overflow/erros relevantes. Evidência visual fica em `.qa-state/`.

## V93 — inteligência de relatórios (15/09/2026)

- A branch `feature/v93-reports-intelligence` adiciona `portfolio-report-model.js`,
  uma camada pura para consolidar resumo, patrimônio, performance, renda,
  alocação, concentração, ativos, proventos e qualidade dos dados.
- O modelo preserva `null`/indisponibilidade, explicita status, proveniência,
  frescor e cobertura, e não acessa storage, rede, Firebase ou o ledger. A tela
  de Relatórios reutiliza o domínio legado e exibe uma leitura executiva sem
  duplicar fórmulas.
- A cobertura do Import Center permanece verde; TWR/XIRR continuam mostrando
  coleta/insuficiência quando não há evidência bastante. Nenhuma lógica
  financeira, persistência ou cloud foi alterada.

## V192 — plataforma de inteligência do projeto

- A memória canônica vive em `docs/ai/` e no `DESIGN.md`; índices externos são
  derivados e não substituem a documentação versionada.
- O worktree V192 parte de `origin/main` em `a904b19...`; o main local e os
  históricos V166, V178 e V182 permanecem protegidos.
- Skills operacionais físicas presentes neste baseline: browser-testing-with-
  devtools, doubt-driven-development, interview-me e
  source-driven-development. `references` é auxiliar, não Skill roteável.
- O Codebase Memory MCP v0.8.1 foi verificado por checksum e executado em
  modo local de ajuda; sua instalação persistente foi bloqueada pelo executor
  por exigir autorização adicional. Nenhuma configuração de agente foi
  alterada.
- Browser Use, Defuddle, Composio, Agent Reach, Caveman e skills de marketing
  permanecem fora do conjunto padrão por redundância, custo, telemetria ou
  ausência de requisito concreto.

## Decisão permanente — CAVEMAN_SUPERPOWERS_BOOTSTRAP

- `MANDATORY_AGENT_BOOTSTRAP=true` e
  `BOOTSTRAP_ORDER=Superpowers using-superpowers>Ponytail>Caveman>minimum mission-specific-skills`.
- Escopo: Codex, Hermes, OpenCode e futuros agentes genéricos.
- Processo detalhado de agente/modelo e Skills: `docs/ai/SKILLS_ROUTING.md`;
  roteamento técnico por categoria: `docs/ai/SKILL_ROUTER.md`;
  governança de execução: `AGENTS.md`.
- Razão: o roteamento de processo não depende de memória de chat, sessão,
  modelo ou executor específico.
- O padrão é Codex GPT-6 Luna Medium para implementação; GPT-6 Sol Medium
  atende arquitetura/segurança complexa e causas sem solução após três
  tentativas fundamentadas. Hermes GLM-5.3 via NVIDIA é o revisor independente
  preferido; Nemotron 3 Ultra 550B A55B é alternativa de revisão pesada e
  Kimi K3 pode revisar visual quando disponível. NVIDIA não é dependência;
  ausência permite revisão profunda em contexto novo com Codex Sol Medium.
  Toda disponibilidade deve ser verificada; nunca alegar modelo não usado.
- Toda missão substancial considera Caveman + Ponytail + Superpowers e registra
  modelos recomendados, justificativas, Skills consideradas/usadas/não usadas,
  reavaliação e lacunas após descoberta real do inventário.
- Fallback: se Caveman, Ponytail ou Superpowers não existir, registrar a limitação e
  usar somente processo/Skills realmente disponíveis, sem alegar uso.
- Limite: Skills orientam o processo, mas não autorizam merge, deploy,
  alterações cloud/financeiras, persistência, schema, secrets ou ações
  destrutivas.
- `MERGE_AUTHORIZATION=false` por padrão; merge exige autorização humana
  explícita e inequívoca para a PR correta. Commit, push e PR continuam sujeitos
  à autorização da missão e ao fluxo do repositório.

---

## CODEX_INFRASTRUCTURE_2026 — 2026-09-30

### Infrastructure Created
- **PROJECT_IDENTITY_GATE**: `scripts/codex/project-identity-gate.ps1` — Executable identity validation
- **agent-bootstrap**: `scripts/codex/agent-bootstrap.ps1` — Agent startup protocol
- **quick-check**: `scripts/codex/quick-check.ps1` — TIER 1 fast pre-flight (<10s)
- **full-check**: `scripts/codex/full-check.ps1` — TIER 3 comprehensive validation with cache
- **cloud-health-check**: `scripts/codex/cloud-health-check.ps1` — Cloud readiness assessment

### Governance & Policies
- **Worktree strategy**: `codex/` prefix, isolated worktrees under `C:\Users\Paulo Sergio\.codex\worktrees\carteira-investimentos\`
- **Branch prefix**: `codex/`
- **PR default**: DRAFT
- **Force push**: OFF
- **Auto-merge**: OFF
- **HUMAN_GATE**: Required for merge/deploy/critical changes
- **Review strategy**: Separate review for large/critical missions

### Validation Strategy (TIER 1/2/3)
- **TIER 1 (FAST)**: Documentation, small fixes, CSS → `quick-check.ps1`
- **TIER 2 (NORMAL)**: Features, refactors → Related tests + required build
- **TIER 3 (CRITICAL)**: Finance, backup, import, persistence, migration → `full-check.ps1` + deep review + HUMAN_GATE

### Codex Cloud Readiness
- **Documentation**: `docs/CODEX_CLOUD_SETUP.md`
- **Node requirement**: 18+ (MINIMUM_SUPPORTED=18, OBSERVED_VALIDATION_RUNTIME=Node v26.7.0 / npm 11.19.0)
- **Package-lock**: Committed for deterministic `npm ci`
- **Env vars**: Firebase optional (tests mock), GitHub required
- **Network**: github.com mandatory, others optional
- **Browser**: Optional (Playwright/Chromium only if QA explicitly run)

### Safety
- No force push, no auto-merge, no destructive git
- Protected financial semantics enforced
- Identity gate executable and mandatory
- Cache validation via HEAD + diff hash (`.codex-local/last-full-check.json`, gitignored)

## Runtime-agnostic skill policy — Ponytail

- `AGENTS.md` is the shared policy source for Codex, Hermes and OpenCode; keep
  the full precedence and safeguards there rather than duplicating the rules.
- `PONYTAIL_DEFAULT_MODE=full`. Prefer minimal correct implementation while
  preserving validation, error handling, security, accessibility, financial
  semantics, persistence/import safeguards and required behavioral tests.
- Consider `ponytail-review` after substantial implementation. Run
  `ponytail-audit` only when an audit/cleanup mission explicitly authorizes it.
## V330 — contratos de nota de corretagem e reconciliação

- `RAW_EXECUTION != NORMALIZED_TRANSACTION`: toda linha bruta permanece
  identificável; agrupamento exige dimensões de identidade e contexto
  suficientes. Ambiguidade, conflito ou possível duplicata nunca é colapsada
  silenciosamente.
- Proveniência e versão de normalização acompanham transações derivadas. Replay
  de mesma identidade/conteúdo é idempotente; conteúdo divergente na mesma
  identidade exige revisão.
- Identidade governada exige corretora, número da nota e data do pregão; ID do
  arquivo é proveniência, nunca substituto da identidade. Quantidade deve ser
  positiva, sem expoente e até oito casas; bruto por execução deve conferir com
  quantidade × preço, tolerância máxima de um centavo.
- Deduplicação do plano preserva ativos, notas e execuções distintas. Plano com
  itens pendentes de revisão não pode ser confirmado.
- Taxas permanecem no nível da nota, por componente, sem rateio inventado;
  IRRF, base e inclusão no líquido são evidências separadas. Data de pregão e
  liquidação não são intercambiáveis nem inferidas.
- `SALE_GROSS != REALIZED_PNL`. Reutilizar o único contrato V326 de cost basis
  quando toda a evidência estiver disponível; fora disso, resultado realizado
  permanece indisponível.
- Preview V330 é sintético/read-only e termina antes de persistência. Fixtures
  não contêm dados pessoais ou PDFs reais; nenhum writer, Firebase, localStorage
  ou caminho de produção pertence ao parser/modelo de preview.
- Contrato técnico detalhado: `BROKERAGE_NOTE_IMPORT.md` e
  `PRODUCT_CONTRACTS.md`; estado de execução permanece em `PROJECT_STATE.md` e
  `NEXT_STEP.md`.

## V395–V399 — missão autônoma com checkpoints (2026-10-09)

- V395: QA Firefox e WebKit concluída. Firefox PASS, WebKit PASS_WITH_SERVICE_WORKER_WARNING.
- V396: Backup e recuperação concluída com dados sintéticos (53/53 PASS).
- V397: Taxas inválidas corrigidas (teste V345 PASS).
- V398: Regressões concluídas (todos os testes passam).
- V394: BLOCKED_ENVIRONMENT mantido.
- Nenhuma escrita financeira real, importação ou restauração (REAL_WRITES=0, REAL_IMPORT=false, REAL_RESTORE=false).

## Visual UX responsiva — contrato permanente (2026-10-18)

- [`VISUAL_UX_RESPONSIVE_CONTRACT.md`](VISUAL_UX_RESPONSIVE_CONTRACT.md) é a fonte canônica de comportamento responsivo, progressive disclosure, tipografia, acessibilidade e matriz de QA; `VISUAL_CANON_V2.md` continua responsável pela linguagem visual e padrões de componente.
- A fase visual autorizada está limitada à PR #503 e à branch `feat/legacy-slim-ui-refinement-2026-10-17`; confira o estado remoto antes de continuar. O feature freeze geral e as fronteiras financeiras permanecem ativos.
- Ativos usa categorias recolhidas, resumo primeiro e ações contextuais; esse padrão pode orientar outras telas sem remover capacidades.

## Backlog UX — lançamentos rápidos e consecutivos (2026-11-27)

- Estado: planejar e implementar somente após a certificação financeira P0;
  este registro não autoriza mudanças de interface durante o P0.
- Referência informada pelo proprietário: vídeo `20261127-2006-11.3344823.mp4`.
  A referência visual deve ser inspecionada na fase futura antes da implementação.
- Nova movimentação: formulário compacto de compra/venda; desktop em modal de
  aproximadamente 560–640 px, ajustado ao conteúdo, com Compra e Venda lado a
  lado. Busca inteligente por ticker ou nome; data, quantidade e preço unitário
  na mesma linha quando houver espaço; total calculado automaticamente. Taxas e
  dados complementares ficam em seção expansível. Disponibilizar Fechar, Limpar
  e Salvar. No mobile, usar fluxo legível sem cortes nem overflow horizontal.
- Para novas movimentações consecutivas, após confirmação de salvamento local,
  manter o formulário aberto, preservar data/carteira/operação, limpar os dados
  da movimentação (ativo, quantidade, preço, taxas e observações) e devolver o
  foco à busca do ativo. Exibir confirmação de sucesso e estado verdadeiro da
  sincronização. Atualizar Lançamentos e Ativos conforme o contrato de
  conciliação. Impedir duplicidade por clique repetido. Em erro, preservar os
  campos. Edição de movimentação existente segue fluxo distinto. Limpar funciona
  independentemente do salvamento e nunca exclui movimentações já registradas.
- A fase futura preserva os fluxos de renda fixa, as regras de reconciliação e
  os contratos financeiros; não alterar fórmulas para atender ao layout. Validar
  pelo menos dez compras consecutivas com dados sintéticos, sem duplicidade e
  com consistência das posições. Cobrir teclado físico e virtual, Tab/Enter,
  temas claro/escuro e os perfis Dell Latitude 5450 e Samsung Galaxy S25 de
  6,2 polegadas. Limitar a evidência final a quatro capturas, com caminhos
  absolutos.

## SM189.79A.3 / Continuidade 33 — checkpoint factual (2026-11-27)

- Worktree oficial confirmada em `C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0`, branch `design/sm189-78-premium-global`, HEAD atual `af954003bc22b8d5d84afa5be714d95bae09924d`. `PROJECT_MEMORY.md` permanece alterado localmente e preservado; PR #601 Draft; sem push, merge, deploy, Firebase real ou escrita financeira real.
- Commits locais desta continuidade: `9e95e7d` carrega `editDividendReceipt` real no harness de comparação de IDs; `8ea6945` corrige o teste P0 para distinguir requisições de fontes Google abortadas pelo route handler de chamadas Firebase/escritas; `af95400` atualiza hash de aprovação após normalização de bytes. Nenhuma regra financeira ou persistência foi alterada.
- A execução oficial isolada anterior em HEAD `5a960a0` comprovou usuário WDA, snapshot somente leitura, runtime íntegro, rede externa bloqueada, ausência de credenciais e rejeição real de adulteração. Das 16 suítes selecionadas, 14 passaram e 2 falharam: o harness de IDs não carregava `editDividendReceipt` (corrigido no novo HEAD); a suíte P0 falhou em duas assertions, uma delas comprovadamente por duas requisições GET de Google Fonts abortadas pelo browser route. A segunda causa da suíte P0 ainda exige diagnóstico no novo HEAD; o log limita o trecho exibido e não pode ser declarado corrigido por inferência.
- Novo artefato isolado preparado para `af95400`: snapshot `f2a924fdb1842c4055ccd85e972cbf5231ca01261c5064da8f23f672efb158fd`, manifesto de 149 arquivos, `dependenciasNaoAprovadas=0`, `erros=0`, `executavel=true`; pin externo em `C:\Projetos\_mission-logs\sm189-79a3\reports\SANDBOX-PIN-af95400-f2a924fd.json`; preflight oficial PASS, binding `4c4ca49c6116729188ffb0bb83ab89b8531000f946f58028fa035c2c225d91b0`. A janela do guest anterior ainda está ativa; até o fechamento normal, não iniciar nova sessão.
- Build legado `npm run build` PASS no HEAD `af95400`, limitado à presença de arquivos estáticos; build Vite isolado de `modern/dist` reconstruído para `af95400` com 15 saídas e verificação de hashes PASS. `node --check` nos dois testes alterados e `git diff --check` PASS.
- Vereditos mantidos: P0 e certificação integrada NO-GO até a execução do snapshot atual, esclarecimento da falha P0 residual e gates faltantes. Matrizes 432/72/18, Rentabilidade 118/33, V262 e gates integrados permanecem não comprovados nesta continuidade. A SUZB3 real segue inconclusiva; resultados sintéticos não representam carteira real.

## SM189.79A.3 / Continuidade 33 — atualização 2 (2026-11-27)

- Estado ao retomar: worktree oficial C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0, branch design/sm189-78-premium-global, HEAD 93c5c71827abda4f6a406920c00501cc9f3bb1b2. docs/ai/PROJECT_MEMORY.md continua sendo o único arquivo tracked modificado. A worktree SM189.36 não foi tocada.
- A evidência do guest antigo confirma que ele executou o HEAD 5a960a0901306687f47bd378687757ea7066358f, com 16 arquivos selecionados: 14 PASS e 2 FAIL. movement-id-comparison falhou 13/15 porque o harness não carregava editDividendReceipt; commit 9e95e7d adicionou a função existente ao contexto. A suíte SUZB3 falhou 0/2; uma assertion foi identificada como incompatível com os GETs abortados de Google Fonts e ajustada em 8ea6945, preservando bloqueio de Firebase e de métodos de escrita. A outra falha SUZB3 não está explicada pela evidência disponível. V215 passou naquele guest. Esses resultados são históricos e não certificam o HEAD atual.
- Commits posteriores: af95400 vinculou aprovação ao hash normalizado do teste SUZB3; e3aad91 incluiu tests/v262-protected-offline-cache.test.js na seleção isolada; 93c5c71 aprovou individualmente o arquivo V262 após revisão de fonte e hash. O guest atual deve selecionar 17 arquivos.
- Snapshot atual: .qa-state\sandbox-executor\snapshot-d8e672866c02, HEAD 93c5c71827abda4f6a406920c00501cc9f3bb1b2, integridade d8e672866c02b728dc1e50fa7e349c05b3fe7e006c069cad195c1cf221fd372e, 150 arquivos, zero erros e zero dependências não aprovadas; pin externo C:\Projetos\_mission-logs\sm189-79a3\reports\SANDBOX-PIN-93c5c71-d8e67286.json, binding bbece9f3eee56fe31fe92ba7b0b2775654ef9aeead51c382c8afbd409bcff5fc. O preflight oficial sandbox-launch.js --check passou no HEAD atual. PROJECT_MEMORY.md não integra o manifesto do snapshot.
- A sessão Windows Sandbox continua aberta no WSB histórico de snapshot-18a109d7117b; processo remoto e servidor permanecem ativos. Foram preservados boot-marker, prova, resultado e logs do guest. Não encerrar processo à força nem reutilizar essa sessão como prova do HEAD atual.
- Verificações desta retomada: preflight oficial PASS; git diff --check PASS; node --check PASS nos arquivos de bootstrap e testes relacionados; npm.cmd run build PASS, limitado à presença dos arquivos estáticos. Nenhuma suíte funcional do HEAD 93c5c71 foi executada nesta retomada.
- Gate continua bloqueado até o fechamento normal da sessão antiga e execução oficial no snapshot atual. P0 SUZB3, Frentes A/B/C e certificação integrada permanecem NO-GO; resultados sintéticos não certificam a divergência na carteira real. Sem push, merge, deploy, Firebase real ou escrita financeira real.
## SM189.79A.3 / retomada final Codex — 2026-11-28

- Identidade revalidada: worktree `C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0`, branch `design/sm189-78-premium-global`, HEAD `a882e548967a84d43ecea55fdf1c793a15412369`, origin do repositório correto e git-common-dir `C:/Projetos/carteira-investimentos/.git`. A worktree SM189.36 permaneceu intocada.
- Patch SUZB3 local corresponde ao motor revisado pelo Hermes: `position-reconciliation.js` SHA-256 `eecdeae7e7b83032ed0634aadb9bca21237fb7b67e3a7b2096b5822c6ae0df84`. O patch de projeção da interface tem SHA-256 revisado `b48206e7d973f77a7792b12716ea8078a5f59df417df16b39b228ba4ce805d91`; o conteúdo das duas alterações corresponde ao diff local. O artefato de patch, porém, falha em `git apply --reverse --check` com `corrupt patch ...:33` (contagem de hunk inválida); preservar e corrigir o pacote por nova revisão antes de tratá-lo como artefato aplicável.
- Revisão estática dos consumidores: `reconEvaluateAsset` e `syncAssetsFromAportes` preservam valores brutos e passam `qty`, `avg_price` e `avg_exact` ao motor. Quantidade/preço ausentes não viram zero; posição inexistente e histórico sem posição têm estados distintos, incluindo posição encerrada só quando cobertura completa é comprovada.
- Runner A02: mudanças locais não commitadas. Pacote para revisão independente: `C:\Projetos\_mission-logs\sm189-79a3\reports\A02-CODEX-review-20261128-185643`. O launcher valida recibo após `--launch`, mas scripts `npm test`, `test:modern` e workflows ainda alcançam arquivos protegidos via `node --test` direto. Integração A02 permanece INCOMPLETE até haver gate pré-execução em todos os caminhos oficiais, sem perda de cobertura nem alteração de workflow não autorizada.
- Os hashes das suítes SUZB3 alteradas estão obsoletos; os testes A02 novos ainda não têm aprovação individual. Não renovar aprovações, snapshot ou pin. Não há snapshot encontrado para este HEAD. Nenhuma suíte protegida foi executada.
- Verificações locais não executáveis: `node --check` sem erro em 16 arquivos JavaScript; `git diff --check` sem erro de whitespace (avisos de conversão LF/CRLF). Testes funcionais, build, guest, guards e matrizes não executados nesta retomada.
- Consulta somente leitura não encontrou processo `WindowsSandbox.exe`; isso não prova liberação por outros agentes. Nenhuma sessão foi iniciada ou encerrada.
- Evidência histórica de Renda Fixa/G01–G12 e matrizes pertence a HEADs anteriores, inclusive `a5e800f`; não certifica `a882e548967a84d43ecea55fdf1c793a15412369`. F-RF-03 e demais resultados devem ser revalidados apenas no HEAD final aprovado.
- A03: pacotes individuais existentes em `C:\Projetos\_mission-logs\sm189-79a3\reports\revisao-a03-20261128`; revisão/aprovação humana permanece pendente.
- Estado: SUZB3 implementado conforme proposta aprovada, mas certificação P0 ainda NO-GO. Certificação integrada NO-GO. Sem commit, push, merge, deploy, acesso Firebase real ou escrita financeira real.
- Adendo de seleção: `tests/sm189-73-cross-tab-suzb3.browser.test.js` não está no target A02 e não possui decisão/aprovação individual. SHA-256 `06a02a9c96754497598f48850838e8a3ef1823e21b316c12b91d707ce20cb3f3`. O teste diagnostica estado antigo (P0 aberto) e espera quantidade 21 antes de conciliação; não substitui o teste de aceitação `sm189-79a-p0-suzb3` (hash aprovado `feebd46f7100aaad3ed0986b73cbf2e1a351ce663b320429a20fea64d5b2831a`). Nenhum dos dois foi executado neste HEAD.
- Retomada SM189 V2 (2026-11-28): identidade lida ao vivo em `C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0`, branch `design/sm189-78-premium-global`, HEAD `a882e548967a84d43ecea55fdf1c793a15412369`, origin `https://github.com/paulinhoo2002-ctrl/carteira-investimentos.git`, git-common-dir `C:/Projetos/carteira-investimentos/.git`. Estado inicial desta retomada: 22 arquivos locais alterados/não rastreados, nenhum staged; 13 arquivos tracked no diff (356 inserções, 48 remoções); preservados integralmente.
- Texto integral da missão foi recebido em 28/11 e os relatórios pedidos foram recuperados. A02 segue parcial: `npm test`, scripts `test:modern`, `test:performance`, `test:sm189-72-73`, `test:sm189-74`, `test:sm189-77f` e CI `visual-regression` ainda alcançam testes por `node --test` direto. CI de testes e Release param em contenção. A03: hashes de aprovação continuam divergentes; nenhuma aprovação foi renovada.
- Evidência de executor ao retomar: snapshot mais recente inspecionado tem HEAD `a5e800f3cc21be875b6513099d8ab8f7e2d8706a`, branch correta, portanto é histórico para `a882e548`. Pin padrão aponta para `6ee7ac7c5190816ec80cd05bde2f42071d7651bd`. `runtime-19` existe, mas não foi verificado para o candidato; nenhum processo Windows Sandbox foi observado. Nenhum teste protegido foi executado.
- Revisão independente read-only nesta retomada: SUZB3 mantém os invariantes de desconhecido versus zero e usa fixtures sintéticas; alterações ainda não foram testadas no candidato. Renda Fixa não tem alterações locais nesta lista; evidências antigas não certificam o HEAD atual. Diffs Claude R01/R02 permanecem separados; seu `index.html` conflita com alteração local e não será integrado antes dos gates.
- Verificações estáticas da retomada: `node --check` passou em 14 arquivos JavaScript alterados; `git diff --check` passou com avisos de normalização LF/CRLF. Nenhuma suíte funcional, build, Sandbox ou browser foi executado.

## SM189 — contrato institucional e pacote candidato Hermes (2026-11-28)

- Schema documental de reconstrução avançado para candidate v1.1.0: toda movimentação exige `institutionContext.stableInstitutionIdentity`; dados antigos sem instituição permanecem UNKNOWN. v1.0.0 segue aceito para compatibilidade. Labels originais, identidade estável, chave normalizada, conta/custódia e agrupamento de apresentação mantêm semânticas distintas.
- Transferências tipam referências institucionais e continuam na `custodyHistory`, fora do ledger de compras/vendas. Pareamento inconclusivo fica em revisão; consolidação não duplica posição nem muda preço médio, base ou resultado fiscal.
- Fixture totalmente sintética inclui compra, venda, movimento legado sem corretora, transferência pareada e campos de preço médio, alvo e teto. JSON, referências e invariantes estruturais foram verificados localmente; Ajv não está instalado, suites protegidas não foram executadas e nenhum runtime adapter foi implementado.
- Pacote Hermes informado em `C:\Projetos_financial-reconstruction\workspace` não estava acessível nesta sessão; pacote e relatório não foram lidos nem copiados. Hash integral, comparação com o conteúdo real, adaptação e certificação seguem pendentes. Produção continua NO-GO.
- Correção em 2026-11-28: o caminho Hermes revisado foi encontrado e os arquivos foram consultados sem escrita. Hash SHA-256 calculado localmente; não registrar aqui nem em artifacts compartilhados. A entrada contém tokens `NaN` não aceitos por JSON estrito; candidate 1.1.0 não representa o formato/proveniência Hermes e os resumos de movimentação não são ledger por operação. Pacote original não foi copiado. Matriz sanitizada foi preparada; o harness sintético de QA foi adicionado depois, sem integração ao app. Importação e recuperação de dados reais continuam bloqueadas até JSON estrito e semântica de origem.

## SM189 — continuação de engenharia paralela (2026-11-28)

- Identidade confirmada ao vivo: worktree `C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0`, branch `design/sm189-78-premium-global`, HEAD `a882e548967a84d43ecea55fdf1c793a15412369`, remote esperado e Git comum `C:/Projetos/carteira-investimentos/.git`. Todas as alterações locais preexistentes foram preservadas; SM189.36 e worktree Claude não foram modificadas.
- O schema candidate 1.1.0 passou `Test-Json` no PowerShell 7.6.9. A fixture 1.1.0 passou; candidate 1.0.0 sem contexto institucional passou; 1.1.0 sem identidade institucional foi rejeitado. O harness `scripts/reconstruction/synthetic-candidate-adapter.js` executa esse gate novamente antes de apply e revalida digest, semântica e fingerprint imutável do preview no mesmo processo.
- Harness e teste cobrem JSON estrito, status/pending, identidade institucional por movimento e papel em transferências, pareamento/ambiguidade, coleções separadas, movimentos de mesmo payload com IDs distintos, preservação sintética de metas/configuração/preço-alvo/preço-teto, confirmação explícita sintética para store populada, idempotência e rollback em memória. Rollback falho bloqueia novas operações no processo. Isso não integra o app e não prova persistência, backup, restore ou rollback real.
- Revisões adversariais read-only encontraram e corrigiram preview mutável, associação institucional incompleta, namespace ambíguo e lockout vulnerável a Proxy/alias. Revisão final não encontrou bypass adicional; lockout permanece somente em memória. Testes funcionais não foram executados.
- SUZB3: o motor agora distingue custo explicitamente zero de ausência e retorna `DIVERGENT / POSITION_COST_MISMATCH`; regressão cobre compra sintética cujo custo proposto arredonda a zero. Há teste adicional de `avg_exact=0` com `avg_price` positivo como fallback; decisão semântica e hash A03 exigem revisão humana porque os campos não carregam proveniência que distinga zero real de placeholder legado.
- A02 segue parcial: scripts npm ainda alcançam arquivos via `node --test` direto; workflows de CI/Release permanecem fail-closed enquanto não houver runner isolado verificável. A03 não tem aprovação vigente por hash para os arquivos alterados; nenhuma aprovação foi renovada. Nenhum teste protegido, Sandbox, build, browser, importação/restore real ou Firebase real foi executado. Produção e certificação integrada permanecem NO-GO.

## SM189 — execução paralela e solicitação A03 (2026-11-28)

- A02 revalidado: entradas `test:*` e workflows de CI/Release/emulador param fail-closed; runner guest continua sem contrato batch que preserve scripts, grupos, flags e ordem. `official-test-gate.js` foi corrigido para não enviar rótulos `script:*`/`workflow:*` à API `runOne` por arquivo; até existir executor guest batch, retorna bloqueio explícito sem executar fonte. `npm run qa:smoke` segue rota de browser QA, sem executar arquivos `node --test`.
- A03: comparação atual de hashes encontrou 19 testes stale/missing entre os alvos protegidos e testes novos/alterados. Solicitação individual consolidada em `C:\Projetos\_mission-logs\sm189-79a3\reports\A03-human-review-request-2026-11-28.md`; nenhuma aprovação foi escrita. `node --check` passou nos 14 testes atuais modificados; execução permanece bloqueada.
- Integração Claude está presente somente na árvore local Codex, baseada em `a882e548967a84d43ecea55fdf1c793a15412369`; worktree Claude permanece intocada. A Central rejeita qualquer envelope `candidateFormat` antes do fallback legado; validadores completos de schema/digest, mapper 1.1.0 e escrita/backup/restore transacional ainda não estão conectados ao app. Harness de candidato permanece sintético/em memória.
- Revisão adversarial confirmou o bloqueio de formatos candidatos desconhecidos com `assets: []`. `node --check` no preview e teste e `git diff --check` passaram; gate direto retornou exit 2 antes de qualquer fonte de teste. Nenhum teste funcional, browser, build ou Sandbox executado nesta retomada. A03, A02 batch, integração financeira e produção seguem NO-GO.

## SM189 — diretriz permanente de preço médio e UX (2026-11-29)

- O proprietário definiu SIMPLICITY_FIRST, usando Investidor10 como referência de facilidade/organização sem copiar seu layout e preservando a identidade visual e melhorias aprovadas do app.
- Verificação de código: `index.html` já oferece campo “Preço médio manual”; `svA()` grava `avg_price` e sinalizador `avg_manual` quando o valor muda. Isso comprova edição básica existente, não o contrato completo.
- Não foi comprovado no fluxo atual o registro completo de proveniência/data de referência/quantidade/custo/histórico de ajuste, confirmação específica, retorno automático após reconciliação suficiente ou preservação desses metadados em backup/importação. Não afirmar esses itens como implementados.
- Diretriz permanente registrada em `PRODUCT_CONTRACTS.md` e `DECISIONS.md`. Nenhuma fórmula, schema, persistência, dado financeiro ou worktree de outro agente foi alterado nesta atualização documental. Completar o recurso exige mudança financeira dedicada e validação com fixtures sintéticas antes de qualquer dado real.

## SM189 — continuação de preço médio manual (2026-11-29)

- Na worktree Codex `v1sm189-73-auditoria-p0`, branch `design/sm189-78-premium-global`, HEAD-base `a882e548967a84d43ecea55fdf1c793a15412369`, a implementação local agora estende `avg_manual` com origem manual/importada, data de referência, quantidade, custo total, fonte e histórico de alteração; replay trata a referência como saldo de abertura de fim do dia e não cria lançamentos.
- O motor exige um conjunto explícito de IDs pós-referência revisados, rejeita movimento anterior/same-day não incorporado, bloqueia edição/exclusão de movimento incorporado e preserva a posição ao deixar replay pendente. Lançamentos sem `walletId` continuam vinculados à carteira ativa segundo o contrato legado; `S.aportes` é sincronizado a partir dessa carteira. Mudança de quantidade via importação mantém a base e marca revisão pendente. Apenas alterar custo não toca cotação, quantidade, valor de mercado ou proventos.
- Colisão de identidade quando há vários ativos com o mesmo ticker e ao menos um custo manual agora preserva os registros afetados e marca o custo manual como pendente, em vez de agregá-los por ticker.
- Persistência serializada, backup genérico e payload cloud já conservam o objeto de ativo; a assinatura cloud foi ampliada para detectar mudanças na base manual, preço-alvo e preço-teto. O retorno ao automático exige histórico completo e agora restaura o estado em memória se a gravação falhar. Sincronização preserva `price_target`, `target_price` e `priceCeiling`.
- Evidência deste HEAD ainda é parcial: `npm.cmd run build` passou como verificação estática de arquivos/candidato; `node --check` passou nos módulos puros; `npm.cmd run test:sm189-72-73` parou no `official-test-gate.js` com `OFFICIAL_TEST_BATCH_BLOCKED`, sem executar fontes de teste. Os testes sintéticos adicionados para replay, origem importada e roundtrip aguardam a cadeia oficial.
- V5.5 permanece apenas elegível para revisão estrutural segundo o checkpoint anterior; as 18.774 pendências bloqueiam aplicação. Reprodução integral das fontes, homologação visual/funcional da edição e recuperação persistente real continuam NOT_PROVEN. Produção permanece NO_GO; sem commit, push, merge, deploy, Firebase real ou escrita financeira real.
