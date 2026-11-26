# SM189.76 — Contrato de venda pendente e criação de posição

Status: implementado somente em ambiente de teste local. Sem migração, sem reprocessamento, sem confirmação em massa.

## Venda pendente
- Venda registrada pela interface é gravada como `PENDING_RECONCILIATION` (fluxo existente) e não altera a posição.
- Resolução explícita: "Revisar venda" (pelo diálogo de conciliação do ativo ou pelo cartão de Lançamentos).
- Requisitos para resolver: base reconciliada do ativo; nenhuma operação anterior pendente ou não conciliada; quantidade vendida ≤ quantidade disponível; venda ainda não resolvida.
- Venda parcial: quantidade − vendida; custo baixado = custo total × (vendida ÷ quantidade anterior), em centavos; custo remanescente = custo total − custo baixado (sem baixa duplicada).
- Venda total (quantidade vendida = disponível): quantidade e custo zerados; histórico preservado; posição não é excluída.
- Resultado realizado = receita (quantidade × preço) − taxas − custo baixado. Taxas ausentes não são inventadas: o resultado é exibido como "sem taxas".
- Valores exibidos: conhecido (valor), ausente ("—"), inválido (erro). Zero não substitui ausência.

## Criação de posição para ativo novo
- Compra não cria posição automaticamente.
- Criação controlada: histórico só com compras comprovadas, sem vendas, sem campos desconhecidos, sem posição existente para o ativo, com confirmação explícita de histórico completo.
- Quantidade e custo vêm das compras; preço médio exato é preservado; cotação ainda não informada é mostrada como "valor a custo" (não é cotação de mercado).

## Pendências de decisão do owner (não implementadas por suposição)
- Regras fiscais de custo e de IR sobre venda: não definidas no produto.
- Cotação atual de ativo novo: hoje o valor a custo é um marcador e precisa de decisão.
