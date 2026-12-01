# SM189.79A.3 — Cobertura mensal de Dividendos

## Resultado da investigação

**Classificação:** contrato deliberado para preservar desconhecidos; origem mensal completa ainda não implementada no runtime. Não foi encontrado defeito de propagação entre uma fonte existente e a tela.

O contrato V333 em `docs/ai/PRODUCT_CONTRACTS.md` exige confirmação explícita de mês completo, origem identificada e valores válidos antes de classificar um mês vazio como zero confirmado. Sem essa evidência, a UI mantém `UNKNOWN`; média e projeção ficam indisponíveis. Isso preserva `UNKNOWN != ZERO` e `PARTIAL != COMPLETE`.

## Fluxo observado

- **Origem esperada:** confirmação de cobertura de uma fonte que represente o mês inteiro, com `state: COMPLETE`, `source` e `fullMonthConfirmed: true`. A aplicação não possui hoje uma fonte de confirmação mensal completa.
- **Estrutura derivada:** `dividendAnnualMatrixData(rows, coverage = {})` recebe um mapa mensal opcional (`YYYY-MM` → evidência de cobertura). A função valida os dados recebidos antes de marcar um mês vazio como completo.
- **Estado na tela:** chamadas de produção à matriz, inclusive em `index.html` (`dividendAnnualMatrixData(filtered)`), não fornecem esse mapa; por isso a cobertura permanece `UNKNOWN` quando não há recebimentos suficientes.
- **Persistência e importações:** não foi encontrado fluxo de confirmação mensal nem campo persistido que produza essa evidência. Importações existentes fornecem registros, não prova de que todos os eventos do mês foram representados.
- **Motor e testes:** testes sintéticos passam um mapa explícito diretamente à função real. `tests/v333-dividend-month-coverage.test.js` cobre zero confirmado, parcial, desconhecido, estados não recebidos e a indisponibilidade da média sem cobertura. `tests/v333-dividend-month-coverage.browser.test.js` está escrito para navegar por controles visíveis e abrir a explicação de cobertura; a execução dessa suíte não foi confirmada nesta retomada.

## Impacto e severidade

**Severidade: moderada / limitação funcional conhecida.** Recebidos existentes continuam visíveis e totalizados conforme o contrato; média anual e projeção não aparecem quando falta denominador mensal confiável. Não há indicação de valor incorreto ou perda de dados.

**Evidência:** contrato V333; chamadas de produção sem argumento de cobertura; fixture sintética de mês completo em `tests/v333-dividend-month-coverage.test.js`; suíte sintética de cobertura registrada em `C:\Projetos\_mission-logs\sm189-79a3\run-div-cenarios.log` (evidence histórica a revalidar no gate final).

## Classificação A–E

- **A — Contrato deliberado:** sim para não inferir zero e exigir evidência de mês completo (`docs/ai/PRODUCT_CONTRACTS.md` e `docs/ai/PROJECT_MEMORY.md`).
- **B — Funcionalidade operacional não implementada:** sim; falta fonte e confirmação mensal legítima.
- **C — Integração incompleta:** não demonstrada; não há uma origem de cobertura existente para propagar.
- **D — Defeito de propagação:** não encontrado no fluxo V333; as chamadas sem cobertura produzem `UNKNOWN` como especificado.
- **E — Limitação de fixture:** parcial; os testes de cálculo fornecem o mapa diretamente. O browser test foi escrito para percorrer navegação e disclosure com estado sintético, mas ainda não certifica persistência ou confirmação mensal, que não existem.

## Próxima solução possível

Qualquer capacidade futura de declarar meses completos exige uma decisão de produto e uma fonte documental/operacional explícita. Depois disso, avaliar um modelo derivado de cobertura com proveniência e revisão humana. Não inferir cobertura por ausência de registros, data inicial, importação parcial ou existência de recebimentos. Esta missão não altera schema, persistência, importação, regras financeiras ou dados.

**Estado nesta missão:** nenhuma cobertura completa foi fabricada; nenhuma alteração financeira foi feita.

## Ressalva de apresentação no painel V253

Uma revisão independente identificou um painel paralelo que precisa permanecer distinguido da matriz mensal V333: `DividendIntelligence.coverageOf()` classifica o conjunto de eventos como `FULL_COVERAGE` quando há registros e todos são válidos; `v253DividendIntelligencePanel()` apresenta essa classificação como “Cobertura completa” e usa o estado para permitir a exibição de zero.

Essa métrica descreve a validade dos eventos recebidos no conjunto analisado; não comprova que a fonte cobre o mês inteiro. A matriz e a média anual V333 continuam sem receber confirmação mensal. Portanto, a frase “a UI mantém UNKNOWN” aplica-se ao fluxo V333, não a esse painel paralelo. Há risco de interpretação indevida da cobertura no V253; severidade moderada, sem evidência de perda ou alteração de dados.

**Correção aplicada:** o V253 agora identifica “Cobertura mensal não confirmada” no status visível e no texto explicativo; o cálculo e a persistência não foram alterados. A revisão encontrou logs históricos do cenário de dividendos com 9/9 testes aprovados, mas esses logs não registram a versão do Node nem comprovam uma rodada browser 2/2 em Node 22 e 26. Portanto, esses resultados mais específicos não são atribuídos como evidência certificada. A matriz não foi certificada como cobertura completa.
