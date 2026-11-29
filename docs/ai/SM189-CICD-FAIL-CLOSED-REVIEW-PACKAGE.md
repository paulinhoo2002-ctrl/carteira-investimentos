# SUPERPOWERS + PONYTAIL FULL + CAVEMAN

# SM189 — CI/CD Fail-Closed — pacote local para revisão

STATUS=LOCAL_REVIEW_PACKAGE_NOT_PUBLISHED
PROJECT=CARTEIRA_INVESTIMENTOS
WORKTREE=C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0
BRANCH=design/sm189-78-premium-global
HEAD=a882e548967a84d43ecea55fdf1c793a15412369
WORKTREE_DIRTY=YES
PUSH=NO
MERGE=NO
DEPLOY=NO

## 1. Escopo e método

Este pacote documenta a proposta local de fail-closed e a ligação estática do executor A02. Nenhum teste protegido foi executado nesta rodada. A matriz foi calculada cruzando `scripts/qa/sandbox-targets.js` com o grafo de scripts alcançável a partir de `npm test`, além das decisões, aprovações e imports locais atuais. Os oito abaixo são os alvos protegidos alcançados pela cadeia oficial; não são presumidos como os oito itens `blocked` do relatório C01.

O estado de aprovação diferencia bytes do blob de HEAD e bytes da worktree. Isso é necessário porque o executor aprova SHA-256 do conteúdo efetivamente lido.

## 2. Matriz dos oito alvos protegidos alcançados por `npm test`

`RUN_POLICY=run` significa apenas que a decisão de inventário permite considerar a execução. Não substitui aprovação atual por hash, prova de isolamento ou pin.

| Arquivo | Cadeia alcançável | Dependências locais/runtime | Motivo e ambiente exigido | Aprovação do blob HEAD | Aprovação dos bytes atuais |
|---|---|---|---|---|---|
| `tests/v262-protected-offline-cache.test.js` | `test` → `test:performance` | `index.html` avaliado via VM; Node; Sandbox | Contrato do cache offline protegido. Windows Sandbox; sem rede/Firebase. | **DIVERGE** — aprovado `545455b8…`, blob `c830acc5…` | **MATCH** — worktree CRLF `545455b8…` |
| `tests/position-reconciliation.test.js` | `test` → `test:sm189-72-73` | `position-reconciliation.js` | Conciliação sintética; sem rede/persistência. Windows Sandbox. | **MATCH** `a18e271c…` | **DIVERGE** — worktree `5e204fd5…` |
| `tests/reconciliation-engine.test.js` | `test` → `test:sm189-72-73` | `position-reconciliation.js`, `position-baseline.js` | Reconciliação SUZB3 sintética. Windows Sandbox. | **MATCH** `9b60206e…` | **DIVERGE** — worktree `7701e5e2…` |
| `tests/position-baseline.test.js` | `test` → `test:sm189-74` | `position-baseline.js` | Parsing e compatibilidade de baseline sintético. Windows Sandbox. | **MATCH** `6a557943…` | **MATCH** `6a557943…` |
| `tests/sm189-74-reconciliation-flow.browser.test.js` | `test` → `test:sm189-74` | `tests/helpers/chrome-path.js`, `fp-rich-fixture.js`, `fase1-snapshot.js`, `local-http-server.js`, `v17-fin-fixture.js`, `v289-visual-fixtures.js`; Playwright 1.64.0 + Chromium pinado no runtime | Fluxo de conciliação em navegador; operação retroativa/idempotência em carteira sintética. Windows Sandbox, servidor loopback e rede externa bloqueada. | **MATCH** `5092720e…` | **MATCH** `5092720e…` |
| `tests/sm189-77g-suzb3-reconciliation.test.js` | `test` → `test:sm189-77f` | `position-reconciliation.js`, `tests/helpers/chrome-path.js`, `tests/local-http-server.js`; Playwright 1.64.0 + Chromium pinado | Conciliação SUZB3 sintética em navegador. Windows Sandbox, sem rede externa/Firebase. | **MATCH** `f9afe6ce…` | **MATCH** `f9afe6ce…` |
| `tests/sm189-77k-reload-suzb3.browser.test.js` | `test` → `test:sm189-77f` | `position-reconciliation.js`, `tests/helpers/chrome-path.js`, `tests/local-http-server.js`; Playwright 1.64.0 + Chromium pinado | Reload, vendas e falha de salvamento em storage local sintético. Windows Sandbox. | **MATCH** `150ee518…` | **MATCH** `150ee518…` |
| `tests/sm189-79a-p0-suzb3.browser.test.js` | `test` → `test:sm189-72-73` | `tests/helpers/chrome-path.js`, `tests/local-http-server.js`; Playwright 1.64.0 + Chromium pinado; browser carrega `index.html` | Regressão integrada P0 com carteira sintética e bloqueio de origens externas. Windows Sandbox. | **MATCH** `feebd46f…` | **MATCH** `feebd46f…` |

Os hashes completos de aprovação estão no manifesto `scripts/qa/test-execution-approvals.json`; hashes completos atuais são reprodutíveis pela leitura local do arquivo. Para builds hospedados, o snapshot deverá vincular também os bytes do app (`index.html`), imports transitivos, fixtures, servidor, Playwright e binário Chromium. O scanner de imports estáticos, isoladamente, não descobre recursos carregados pelo browser por HTTP local.

### Resultado da matriz

- Todos os oito têm `RUN_POLICY=run`; isso não significa que todos estejam aprovados agora.
- Contra o blob LF de `HEAD`, sete dos oito hashes coincidem; o V262 diverge.
- Contra os bytes atuais da worktree Windows, seis dos oito coincidem; os dois testes de reconciliação foram alterados localmente e estão sem aprovação vigente para esses bytes.
- O arquivo V262 está limpo para o Git, mas o conteúdo local tem 109 terminadores CRLF e o blob de HEAD tem 109 LF. O hash aprovado corresponde ao conteúdo CRLF (`545455…`), não ao blob LF (`c830ac…`). Isso comprova uma divergência de bytes por line endings neste alvo; não prova a causa dos outros 40 casos C01.
- A proposta local de workflows interrompe `npm test` antes que essa cadeia possa executar os alvos diretamente no Ubuntu.

### Hashes completos dos oito testes (approval / blob HEAD / worktree)

| Arquivo | SHA-256 aprovado | SHA-256 blob HEAD | SHA-256 worktree |
|---|---|---|---|
| `v262-protected-offline-cache.test.js` | `545455b8ae8c6dfea06e069a0c6dbe2ac66e568d5312a15699e453da3b2946fb` | `c830acc5fc3134a79815389209ab3c721d1423d6cccab3215a5a60f21b30ac33` | `545455b8ae8c6dfea06e069a0c6dbe2ac66e568d5312a15699e453da3b2946fb` |
| `position-reconciliation.test.js` | `a18e271c38f5db5ed2880369f54def41063073b4e5b95a8d27b0b2afc004c742` | `a18e271c38f5db5ed2880369f54def41063073b4e5b95a8d27b0b2afc004c742` | `5e204fd5bc0946a35fb850b582166a15c2a849abdc4798072b74526db2c59a3f` |
| `reconciliation-engine.test.js` | `9b60206ec7f2c0c83e14ea3fc579dbc12658309e97a4104ef3ac23eaf983e5ae` | `9b60206ec7f2c0c83e14ea3fc579dbc12658309e97a4104ef3ac23eaf983e5ae` | `7701e5e2fb14ffbe0e49461c94f2b7d2faccd034196b237d855febf9cf24f691` |
| `position-baseline.test.js` | `6a5579438ec129de47b858beb0355e719ecb3975d6c03481ab6ec375d475ee3b` | `6a5579438ec129de47b858beb0355e719ecb3975d6c03481ab6ec375d475ee3b` | `6a5579438ec129de47b858beb0355e719ecb3975d6c03481ab6ec375d475ee3b` |
| `sm189-74-reconciliation-flow.browser.test.js` | `5092720ee9a9b9a3729e849c8a1e6bc5e4ca6634d0b65c0e0151f25e327e4999` | `5092720ee9a9b9a3729e849c8a1e6bc5e4ca6634d0b65c0e0151f25e327e4999` | `5092720ee9a9b9a3729e849c8a1e6bc5e4ca6634d0b65c0e0151f25e327e4999` |
| `sm189-77g-suzb3-reconciliation.test.js` | `f9afe6ce6e502ac7237864d68c0c7582ac91564bc2211afd146a0e49e555fa61` | `f9afe6ce6e502ac7237864d68c0c7582ac91564bc2211afd146a0e49e555fa61` | `f9afe6ce6e502ac7237864d68c0c7582ac91564bc2211afd146a0e49e555fa61` |
| `sm189-77k-reload-suzb3.browser.test.js` | `150ee518b815fc2a5f1e4fc5113ed226c5f170b4d26ba1134039527e1b2062ed` | `150ee518b815fc2a5f1e4fc5113ed226c5f170b4d26ba1134039527e1b2062ed` | `150ee518b815fc2a5f1e4fc5113ed226c5f170b4d26ba1134039527e1b2062ed` |
| `sm189-79a-p0-suzb3.browser.test.js` | `feebd46f7100aaad3ed0986b73cbf2e1a351ce663b320429a20fea64d5b2831a` | `feebd46f7100aaad3ed0986b73cbf2e1a351ce663b320429a20fea64d5b2831a` | `feebd46f7100aaad3ed0986b73cbf2e1a351ce663b320429a20fea64d5b2831a` |

### Hashes completos das dependências locais observadas

| Caminho | SHA-256 worktree |
|---|---|
| `index.html` (recurso carregado pelos testes de browser/VM) | `ee2fc62007c5a274afe3f1577e013e71c159fa98488040df8cf3d83f9f9ce181` |
| `position-reconciliation.js` | `eecdeae7e7b83032ed0634aadb9bca21237fb7b67e3a7b2096b5822c6ae0df84` |
| `position-baseline.js` | `8b377ac8fbd2df8fade4e3c25c77f45e0eeb8dbcda8cd144f3b454d243df2035` |
| `tests/helpers/chrome-path.js` | `a5efd6314cffee1ebbd271131b11ccef1f32e110f025f8c828f43d0176070060` |
| `tests/helpers/fase1-snapshot.js` | `bcccbd203d9bee590f91710ba1e770ab544d7cb20bf56dcb1254da6086459161` |
| `tests/helpers/fp-rich-fixture.js` | `6c295446fbabebefff06df1c99b21bcc1b495eba39a40335aea8df88bb8c0b41` |
| `tests/helpers/v17-fin-fixture.js` | `1b444540635f84a3c24c4a5798ad16daf403e7a11ac011e0bd02050bb14a5860` |
| `tests/helpers/v289-visual-fixtures.js` | `366e19f816624df76b37c112a60f18864ab68a5815752fb3f1a25246c37cb2ec` |
| `tests/local-http-server.js` | `f46fecde95e6f0409a47656052e5335e8c23d57117953ade60801deda3ac9df6` |

Playwright approval runtime: `playwright-core@1.64.0`; Chromium is expected from runtime-19 manifest. Runtime manifest/hash for a current guest does not exist, so the runtime is **not yet bound to this candidate**.

## 3. Arquitetura CI/CD proposta

### A — CI convencional

- Manter dependency check, lockfile, auditoria, build estático e verificações autorizadas para o runner convencional.
- Criar uma cadeia convencional explicitamente enumerada, sem scripts agregados cujo fecho transitivo alcance qualquer alvo protegido.
- Guardar a enumeração em verificação fail-closed que compare workflow + scripts npm + manifestos gerados contra `sandbox-targets.js`; arquivo desconhecido, chamada indireta ou drift deve falhar antes do comando.
- Não chamar `npm test`, `verify:release` ou um script agregador equivalente nesse job enquanto eles incluírem os alvos protegidos.
- Não marcar a cobertura protegida como skipped/pass; o check convencional não substitui a certificação.

### B — Certificação protegida

- Reusar `sandbox-launch.js` → `sandbox-guest-bootstrap.js` → `test-inventory-run.js`; nenhuma segunda infraestrutura.
- Pré-condição: guest real do Windows Sandbox, snapshot imutável do HEAD completo, manifesto com bytes e dependências, runtime/Chromium pinados e pin independente fora do snapshot.
- O bootstrap valida as provas do guest antes de chamar o runner. O runner aceita `--include-test-chain` apenas com `--guest-run`, prova de isolamento e lista explícita de alvos.
- Cada resultado deve conter vínculo de HEAD/snapshot/runtime/prova, hashes dos alvos e dependências, resultado completo e status somente PASS quando todos os casos passarem, sem falhas, skips ou incompletude.
- O verificador host-side aceita somente evidência completa e correspondente ao pin e ao mesmo HEAD. `BLOCKED`, ausente, divergente, obsoleto ou parcial permanece não aprovado.
- Ubuntu, container ou self-hosted runner não são equivalentes ao Sandbox por nome. Nenhum runner externo deve ser instalado ou configurado nesta proposta.

### C — Gate de publicação

- O job de publicação depende de CI convencional **e** certificação protegida válida para o mesmo SHA.
- Verificar HEAD, snapshot, manifesto, dependências, runtime, pin, recibo, resultados e cadeia completa imediatamente antes da etapa de release.
- Ausência, divergência ou status não-PASS encerra o job antes de qualquer ação de publicação. `workflow_dispatch` não ignora esse requisito.
- Remover caminhos paralelos de `npm test` direto somente quando houver um executor equivalente comprovado e a cobertura integral estiver preservada.

## 4. Proposta local aplicada aos workflows

Arquivos: `.github/workflows/ci.yml` e `.github/workflows/release.yml`.

Ambos contêm um step temporário logo após a configuração do Node e antes de `npm ci`, `npm test` ou `semantic-release`. O step encerra com erro explícito porque os jobs usam `ubuntu-latest` e não demonstram launcher, snapshot e pin necessários. Isso é um **bloqueio preventivo**, não a arquitetura definitiva. Não foi removido teste nem convertido BLOCKED em PASS. CI test e Release ficarão vermelhos até que exista a integração B e C comprovada. A proposta não está publicada.

WORKFLOW_DIFF_SHA256=`d9cba1498b1758f58ab70a3aca634d73184874dc648b85e6ba5039cb6728365b`
Os hashes reportados anteriormente (`5638c30be4fc60eacfe7af05d4804d270cdcf8cd274d555cbdb638e058a3290a` e `6a66ca4b62ff195f41969cebe6d042894fb03ffd164e57390bd68d1d47a60b4c`) foram supersedidos após mover o bloqueio para antes de `npm ci`; usar somente o hash atual.

## 5. A02 — vinculação na cadeia oficial

Ligação observada estaticamente no código local:

1. `sandbox-launch.js --launch` executa `preflight` antes de criar/abrir a sessão; valida identidade do snapshot/branch/HEAD, hashes de arquivos materializados, runtime e pin.
2. `sandbox-guest-bootstrap.js` valida as provas de isolamento e chama o `test-inventory-run.js` do snapshot com `--guest-run --include-test-chain`, `--isolation-proof`, `--expected-binding` e `--only` explícito para cada alvo protegido.
3. `test-inventory-run.js` deriva aprovações do snapshot, valida a prova/identidade guest antes da seleção e gera `execution` com hashes de alvos, dependências e resultados.
4. Ao concluir, `sandbox-launch.js` chama `verifyCompletedRun` → `verifyGuestRunEvidence` → `verifyFromPaths` → `verifyExecutionReceipt`; qualquer erro ou resultado não-PASS resulta em exit code não zero.

Conclusão: `A02_SANDBOX_CHAIN=STATICALLY_CONNECTED`; `A02_INTEGRATION=PARTIAL`. O launcher oficial chama o verificador host-side, mas a cadeia genérica `npm test` ainda invoca diretamente arquivos protegidos e não chama esse verificador. Os dois workflows locais agora bloqueiam a execução remota dessa cadeia, porém uma invocação local direta de `npm test` ainda não está guardada. A correção desse bypass e a separação convencional/protegida são itens pendentes de implementação/revisão, não algo certificado aqui. O recibo é registro de consistência, não atestação TPM/host. A execução real aguarda approvals atuais, snapshot/pin correspondente e Sandbox disponível.

No conjunto de 20 alvos exigido por `sandbox-targets.js`, a leitura atual encontrou **3 hashes alterados** (`position-reconciliation.test.js`, `reconciliation-engine.test.js`, `test-runner-guest-mode.test.js`) e **2 approvals ausentes** (`execution-receipt.test.js`, `sandbox-launch-receipt.test.js`). Os outros alvos coincidem com a aprovação em bytes atuais. O preflight oficial do launcher exige todos os 20; portanto o candidato atual é recusado antes do guest até revisão/aprovações individuais. Não houve renovação automática.

SHA-256 do código A02 local (bytes da worktree):

| Arquivo | SHA-256 |
|---|---|
| `scripts/qa/sandbox-launch.js` | `d7c80db55733e75b7e1ce27cd846b2e425f747bff6364ad7eb373acc8ffc195a` |
| `scripts/qa/sandbox-guest-bootstrap.js` | `e7a0020166e81ad03fe740f6026beb3f094059edd105f263c5a7797897b79b71` |
| `scripts/qa/test-inventory-run.js` | `e14c600e7de6e6cb9e956c67cc78cf1db3a341e15bad1b38abee7d3ead372af8` |
| `scripts/qa/execution-receipt.js` | `1a2c2349da1d29a7810b663d0ab0d4912ae89850ce18169db20c44ba193fa59d` |
| `scripts/qa/verify-execution-receipt.js` | `2a2797e6d49d840d20804236cf360c5eaf6dccf05eef537ba0619932eab755cd` |
| `scripts/qa/sandbox-pin.js` | `904736aaa8e6ab2949384dcf61f69b7ec9c5cdc812dd48f4cb64eae81d5d07c1` |
| `scripts/qa/sandbox-targets.js` | `f013d2b0d9cfd88caf7437e9dd1075bce26bc17ebb725b7ec4f89b81642a1b29` |
| `tests/execution-receipt.test.js` | `70be629fc6ac2524584de583e6751d7001acebaea2cbdbc8e8ed4cb5c12818de` |
| `tests/sandbox-launch-receipt.test.js` | `576a1c6ca3f0de91bd4440e2de3d5ccf2a4dd0fd0d11612c268d383dbf5dcf00` |
| `tests/test-runner-guest-mode.test.js` | `6aecf3350a56748dbf9d52a14d3945bdc5f0e3b4476ab8f41823333908dc00c1` |

## 6. Verificações negativas e estado de execução

| Cenário negativo | Evidência no código/teste | Estado |
|---|---|---|
| Snapshot ausente | `verifyFromPaths` lê o snapshot por arquivo seguro; não identifiquei caso dedicado de arquivo ausente na suíte A02. | Lacuna de teste explícita; não executado. |
| Snapshot alterado | `sandbox-launch-receipt.test.js`: `preflight rejects a snapshot with invalid integrity before opening the Sandbox`. | Caso presente; não executado. |
| Pin ausente | Leitura segura do pin falha fechado no verifier; não identifiquei caso dedicado de pin ausente na suíte A02. | Lacuna de teste explícita; não executado. |
| Pin divergente | `execution-receipt.test.js` mismatch; `sandbox-launch-receipt.test.js` pin drift. | Caso presente; não executado. |
| HEAD diferente | `sandbox-launch-receipt.test.js` stale snapshot identity. | Caso presente; não executado. |
| Dependência alterada, omitida ou extra | `execution-receipt.test.js` altered/omitted transitive dependency; `sandbox-launch-receipt.test.js` absent/unexpected dependency closure. | Casos presentes; não executados. |
| Aprovação obsoleta | `test-runner-guest-mode.test.js` hash divergente não executa; approval atual também é validada pelo plano. | Caso presente no código de teste; não executado e o próprio arquivo está com approval obsoleto. |
| Evidência ausente | `sandbox-launch-receipt.test.js` rejeita resultado/prova ausentes e exit guest não zero. | Caso presente; não executado. |
| Resultado parcial/falha/skip | `execution-receipt.test.js` rejeita FAIL/BLOCKED/WARN; verifier exige todos os alvos PASS. | Casos presentes; não executados. |
| Publicação sem certificação | Workflows locais encerram antes de testes/release; não existe teste automatizado demonstrando o gate end-to-end do semantic-release. | Gate local fail-closed; lacuna de integração; não executado. |
| Caminho de execução alternativo | `sandbox-launch-receipt.test.js` confirma que `--write` manual está desabilitado; `test-runner-guest-mode.test.js` rejeita cadeia fora do guest. | Casos presentes; não executados. |
| Artefato incompatível/adulterado | Casos de integridade do recibo, snapshot e dependências acima. | Cobertura parcial por casos; não executados. |

Os testes A02 têm cobertura de fonte para hash divergente, alvo sem approval, falha real/skip não PASS, diretório de trabalho inadequado, `--include-test-chain` fora do guest, prova adulterada/duplicada, runtime/snapshot divergente, dependência ausente/extra, prova autodeclarada no host e mount incorreto. Lacunas acima permanecem abertas.

`NEGATIVE_TESTS=NOT_EXECUTED_THIS_ROUND`. Os novos `tests/execution-receipt.test.js` e `tests/sandbox-launch-receipt.test.js` não possuem approval individual no manifesto. Os testes protegidos não foram executados diretamente no host. Não houve alteração de approval, manifesto, snapshot ou pin nesta rodada.

Validações desta rodada: YAML dos dois workflows parseia; `git diff --check` nos workflows passa. Isso não equivale a execução de workflow GitHub nem a teste de integração.

## 7. A03 e C01

### A03 — aprovações obsoletas

| Teste | SHA aprovado | SHA worktree | SHA blob HEAD | Estado |
|---|---|---|---|---|
| `tests/fase1a-financial-equivalence.test.js` | `520d7b6292a8729e4e11331c33b12cb40f7a29600c10f4bc6d64aae44633106a` | `be0d609702d049f4623cdc5d665e6d1db01c0914d0126bfb5f0bec2726330371` | `7592ffe1e7920ab3cefc508c49f5b8279a7739a939e490f84f2dce71e0515217` | Diverge nos dois; aprovação não renovada. |
| `tests/v289-visual-regression.test.js` | `a65ecf8e55ff3ac1ea8a736cf48c4e876fc682bf754f3d40cbb29e54cd0fb2de` | `d6299620cf7d83e42e4a27a9eb11166b81f55f271f0797023899d99c501b35e5` | `632c3e45c5ca39ed9f54d567d64f9747c2d278fc590b659bab1574f86cf04722` | Diverge nos dois; aprovação não renovada. |

Nenhum deles foi executado nesta rodada. A revisão continua individual e não automática.

### C01 — divergência independente

Os artefatos pedidos existem em `C:\Projetos\_mission-logs\sm189-79a3\reports\`, não em `C:\Projetos_mission-logs\sm189-79a3\reports\`. O `C01-STATUS.md` informa 115 decisões, 103 `run`, 8 `blocked`, 3 `probe-manual`, 1 `generated-chain`; 62 aprovações atuais, 41 hashes divergentes; 61 arquivos executados, 399 testes, 385 PASS, 13 FAIL e 1 SKIP. O relatório registra que guard `test-execution-policy` falhou e não houve execução de `npm test`, `verify:full` ou Sandbox.

Não foi encontrado artefato `C01.2` na pasta de reports. A causa agregada das 41 divergências fica pendente do diagnóstico independente solicitado; não foi inferida a partir do caso CRLF do V262.

Backups da proposta anterior de workflow existem separadamente em `C:\Projetos_mission-logs\sm189-79a3\backups\workflow-proposal-20261128\`. Os dois caminhos foram verificados e não são intercambiáveis.

## 8. Estado e bloqueios restantes

- Sandbox: nenhum processo `WindowsSandbox`/`vmmemWindowsSandbox` foi observado nesta consulta; ausência de processo não comprova capacidade/liberação do Sandbox.
- Snapshots: 40 pastas com integridade válida foram localizadas; nenhuma está vinculada ao HEAD atual `a882e548…`. O branch consta como igual nos metadados, mas isso não substitui identidade de HEAD.
- Pin: o arquivo externo existe, porém está vinculado ao HEAD antigo `6ee7ac7c5190816ec80cd05bde2f42071d7651bd`, não ao candidato atual. Portanto é obsoleto para esta execução.
- Runtime: existe `runtime-19/runtime-manifest.json`; não foi verificado para esta execução e não há vínculo com snapshot/pin atual.
- As alterações permanecem sem commit; nenhum candidato imutável atual foi certificado.
- V262: hash aprovado não corresponde ao blob LF do HEAD; investigar/normalizar o contrato de bytes só após revisão individual, sem renovar em lote.
- SUZB3: os dois testes unitários alterados localmente não têm approvals atuais para o conteúdo da worktree; não executados.
- A02: call graph conectado por inspeção; teste integrado e recibo real pendentes.
- A03: duas aprovações seguem obsoletas.
- C01.2: diagnóstico independente não localizado; aguardar sem repetir auditoria geral.
- Renda Fixa G01–G12, F-RF-03, Rentabilidade 118/33, matrizes 432/72/18, Axe e gate financeiro integrado continuam abertos e não são aprovados por este documento.

## 9. Skills e revisão

`SKILLS_DISCOVERED=Superpowers(using-superpowers), Caveman Review, repository skill router`.
`SKILLS_USED=Superpowers(using-superpowers) para sequência/gates; Caveman Review para auditoria concisa do diff.`
`SKILLS_NOT_USED=Doubt-driven-development (fresh-context reviewer não acionado sob a regra vigente de um agente por vez); Playwright e Firebase.`
`SKILL_REEVALUATED=YES` (escopo alterou de apenas workflow para matriz/A02/C01).
`SKILL_GAPS_FOUND=revisão independente fresh-context ainda pendente; nenhuma ferramenta disponível que prove executor remoto Windows Sandbox; não instalar runner ou dependência.`

Revisão independente ainda não solicitada: este pacote e as alterações locais precisam ser enviados ao revisor designado pelo proprietário. Autor da implementação não se autoaprova.

## 10. Evidências

- Worktree: `C:\Projetos\carteira-investimentos.worktrees\v1sm189-73-auditoria-p0`.
- C01 status: `C:\Projetos\_mission-logs\sm189-79a3\reports\C01-STATUS.md`.
- C01 divergências: `C:\Projetos\_mission-logs\sm189-79a3\reports\c01-hash-divergente.txt`.
- C01 TAP: `C:\Projetos\_mission-logs\sm189-79a3\reports\c01-tap-aprovados.txt`.
- C01 lista aprovada: `C:\Projetos\_mission-logs\sm189-79a3\reports\c01-lista-aprovados.txt`.
- Backups dos workflows: `C:\Projetos_mission-logs\sm189-79a3\backups\workflow-proposal-20261128\`.

READY_FOR_RELEASE=NO
CERTIFICATION=BLOCKED_NOT_EXECUTED

## 8. Retomada — contenção adicional e política de hashes (2026-11-28)

- O workflow CI já interrompia o job `test` antes de `npm ci`, mas `visual-regression` e `auth-firestore-emulator` continuavam alcançáveis e iniciavam testes por `npm run`/`node --test` sem recibo do guest. Foram acrescentados bloqueios fail-closed antes da instalação, build, browser e emulador nesses dois jobs.
- A contenção não fecha os atalhos locais de `npm test`, scripts npm nem invocações diretas de `node --test`; A02 segue INCOMPLETE até a cadeia comum oficial controlar todos esses pontos e produzir prova integrada.
- Política de hash ainda NÃO alterada. Decisão técnica em aberto: manter `SHA256` da aprovação ligado ao conteúdo exato aprovado, permitir compatibilidade apenas para pares LF/CRLF comprovadamente equivalentes e, separadamente, manter SHA dos bytes efetivamente materializados/executados no snapshot/recibo. Nunca inferir aprovação a partir de comparação normalizada solta, substituir bytes executados pelo hash normalizado, nem renovar aprovações em lote.
- Não foram renovados hashes, criado snapshot/pin, aberto Windows Sandbox ou executado teste protegido. A ausência de sandbox livre não foi presumida a partir da ausência de processo.
- A divergência dos relatórios A03/C01.2 sobre a proveniência da aprovação de `tests/v289-visual-regression.test.js` permanece sem resolução documental; o gate individual continua bloqueado até reconciliação dos bytes aprovados com o commit de origem.
- Para `tests/fase1a-financial-equivalence.test.js`, verificação equivalente mostra que o hash aprovado `520d7b62…` não corresponde ao CRLF de `1a7b597` (`d9e59c2f…`), mas corresponde ao conteúdo CRLF de `685b9d9` exatamente. Isso confirma que a aprovação não atestava o conteúdo commitado em `1a7b597`, como registrou A03; a renovação continua exigindo revisão individual.
