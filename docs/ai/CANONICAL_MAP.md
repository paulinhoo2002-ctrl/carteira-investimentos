# Mapa canônico da memória técnica permanente

Este documento não cria regras novas. Ele aponta, para cada tema obrigatório, o documento canônico já existente no repositório. Quando um tema tiver mais de um documento, o primeiro da lista é a fonte principal e os demais complementam. Em caso de conflito, siga `AGENTS.md`, depois os contratos financeiros e de produto, e só então os demais.

Qualquer agente (humano ou IA) deve ler este mapa antes de alterar o sistema, e atualizar o documento correspondente no mesmo ciclo quando a missão mudar um padrão.

## Mapa por tema

| Tema | Fonte canônica | Complementos |
| --- | --- | --- |
| Governança, identidade do projeto e gates | `AGENTS.md` | `docs/ai/PERMANENT_OPERATING_CONTRACT.md`, `docs/ai/AGENT_AUTONOMY.md` |
| Memória de decisões e estado | `docs/ai/PROJECT_MEMORY.md`, `docs/ai/DECISIONS.md`, `docs/ai/PROJECT_STATE.md` | `docs/ai/NEXT_STEP.md`, `docs/ai/OPEN_WORK.md` |
| Arquitetura | `docs/ai/ARCHITECTURE.md`, `docs/ai/ARCHITECTURE_MAP.md` | `docs/ai/ARCHITECTURE_DECISIONS.md`, `docs/ai/FILE_OWNERSHIP_AND_LOCATION.md` |
| Contratos financeiros (padrão `FINANCIAL_CONTRACTS`) | `docs/ai/PRODUCT_CONTRACTS.md`, `docs/ai/FINANCIAL_RULES.md`, `docs/ai/FINANCIAL_INVARIANTS.md` | `docs/ai/FINANCIAL_SEMANTICS.md`, `docs/ai/PORTFOLIO_PERFORMANCE_CONTRACT.md`, `docs/ai/FIXED_INCOME_VALUATION.md`, `docs/ai/EXTERNAL_CASH_FLOWS.md` |
| Padrões de design visual (padrão `DESIGN_STANDARDS`) | `docs/ai/VISUAL_CANON_V2.md`, `docs/ai/DESIGN_SYSTEM.md` | `docs/ai/FP_DESIGN_SYSTEM.md`, `DESIGN.md` (raiz) |
| Dispositivos e responsividade (padrão `DEVICE_STANDARDS`) | `docs/ai/VISUAL_UX_RESPONSIVE_CONTRACT.md` (seção "Equipamentos oficiais de referência") | `docs/ai/VISUAL_CANON_V2.md` |
| Testes e QA (padrão `QA_STANDARDS`) | `docs/ai/QA_PLAYBOOK.md`, `docs/ai/TESTING_AND_RELEASE.md` | `docs/ai/QA_HARNESS.md`, `docs/ai/QA_RUNTIME.md`, `docs/ai/QA_PROTECTED_READ_ONLY.md` |
| Segurança e isolamento de execução | `AGENTS.md` (seções de Governança, Regras Windows e Lifecycle) | `docs/ai/QA_AUTH_STRATEGY.md`, `docs/ai/ADMIN_RECOVERY_RISK.md` |
| Restrições de produção e dados | `AGENTS.md` (Áreas protegidas, Privacidade de artefatos financeiros) | `docs/ai/KNOWN_RISKS.md` |
| Procedimentos de homologação | `docs/ai/TESTING_AND_RELEASE.md`, `docs/ai/VISUAL_UX_RESPONSIVE_CONTRACT.md` | `docs/ai/PRODUCT_COMPLETION_MATRIX.md` |
| Política de skills e modelos | `.agents/SKILL_ROUTER.md`, `docs/ai/AGENT_ROUTER.md` | `docs/ai/AGENT_MODEL_ROUTING.md` |

## Regras transversais

- Não registrar senhas, tokens, credenciais, chaves ou dados financeiros pessoais em nenhum destes documentos.
- Dados de teste são sintéticos. Dados reais ficam fora do Git, conforme `AGENTS.md`.
- Equipamentos de referência são perfis de emulação. Eles não substituem homologação física, que só vale quando executada no equipamento real.
- Matrizes de cobertura (432, 72 e 18) são obrigatórias. Não podem ser substituídas por contagem de testes externos.
- Decisões de produto precisam de registro explícito em `docs/ai/DECISIONS.md` ou `docs/ai/PROJECT_MEMORY.md`. Uma decisão implícita em código não basta.
- Push, merge e deploy continuam sob autorização explícita, conforme `AGENTS.md`.
