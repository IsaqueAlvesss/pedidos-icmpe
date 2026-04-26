# Plano - Valores dos Orçamentos no Formulário

Data: 2026-02-20  
Assunto: coletar valores (R$) para os 3 orçamentos

## Objetivo
Adicionar campos para informar os valores dos orçamentos em reais e armazenar na solicitação.

## Passos
1. Adicionar colunas `budget_value_1..3` em `requests` no schema.
2. Atualizar formulário para capturar 3 valores.
3. Validar e persistir valores no backend.
4. Exibir valores nas telas de detalhe.
5. Atualizar documentação e relatório.

## Critérios de aceite
- Usuário informa os 3 valores em R$.
- Dados são gravados no banco.
- Admin e usuário visualizam os valores nas telas de detalhe.
