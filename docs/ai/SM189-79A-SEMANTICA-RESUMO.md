# SM189.79A — Semântica do gráfico de evolução do Resumo

Diagnóstico somente leitura. Nenhuma fórmula, fonte ou valor foi alterado.

## Gráfico atual (Resumo)

- Função que renderiza: `dashboardEvolutionPanel(data)` (chamada em `app()`, no painel `dashboard-evolution-card`).
- Dados: `patrimonySnapshot(S.dashPeriod || 12)`.
- Título exibido: **"Aportes líquidos registrados"**, com resumo "Movimento registrado" e nota de cobertura.
- Unidade: R$ (valor de custo das movimentações). Período: últimos N meses (padrão 12; mínimo 3).

## O que a série representa

`patrimonySnapshot` soma, mês a mês, as movimentações de `S.aportes`:

- compra e aporte: somados;
- venda, resgate e vencimento: subtraídos;
- movimentações neutras: ignoradas (`isNeutralMovement`);
- movimentações anteriores à janela: entram como linha de base (`baseline`).

Resultado: **aportes líquidos acumulados** (fluxo de capital investido). Não usa cotação, preço de mercado nem valor das posições. Meses sem movimento ficam `null` e não são preenchidos.

Portanto a série **não é patrimônio histórico**: não reflete valorização, dividendos ou variação de preço.

## Dependência de histórico

- Se o histórico for incompleto, a série só mostra meses com movimento (`sparse`) e a nota informa a cobertura "desconhecida".
- Com um único mês, o painel mostra "Acumulado até <mês>", sem curva.
- Sem movimentos, o painel mostra "Histórico patrimonial ainda não disponível".

## Comparação com 45ad4dd

- Mesma função (`patrimonySnapshot`), mesma fonte (`S.aportes`) e mesmo título "Aportes líquidos registrados" no painel do Resumo.
- Não houve mudança de semântica entre o checkpoint e o HEAD.

## Pontos de atenção (não alterados)

1. `dashboardHomeSummaryPanel` (linha ~31621) ainda existe com o título **"Evolução do patrimônio"** e usa os mesmos aportes acumulados. Ela **não é chamada** pelo Resumo atual, mas o título é enganoso se for reativada. Recomendação: remover em limpeza futura, ou renomear para "Aportes líquidos registrados".
2. Relatórios (seção Patrimônio) usa "Aportes acumulados" e "Patrimônio estimado" em colunas distintas. Essa separação está correta; o gráfico do Resumo não deve usar "patrimônio" para a série de aportes.

## Recomendação de rotulagem

- Manter "Aportes líquidos registrados" como título do gráfico do Resumo.
- Se houver espaço, acrescentar subtítulo: "Soma de compras menos vendas, sem valorização de mercado".
- Não usar "Evolução do patrimônio" para essa série.
- Qualquer gráfico de patrimônio histórico real exige série de valor de mercado e aprovação específica.

## Testes afetados

- `tests/v289-assets-analysis.test.js` (V291 C3): contrato atualizado para "aportes líquidos" e para a ausência de "patrimônio" no título. Ainda assim o teste de Movimentações segue como estava na asserção de extrato.
