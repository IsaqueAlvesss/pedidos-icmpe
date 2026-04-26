# Plano - Ativar Aba Relatórios

Data: 2026-02-23  
Assunto: ativar página de relatórios no painel admin

## Objetivo
Habilitar a aba "Relatórios" no menu e disponibilizar uma página básica com métricas e listas úteis.

## Passos
1. Criar rota `/admin/reports` protegida por admin.
2. Criar view `admin/reports.ejs` com métricas e tabelas básicas.
3. Ativar item "Relatórios" no sidebar para admin.
4. Atualizar STATUS e relatório.

## Critérios de aceite
- Menu "Relatórios" não aparece como "em breve".
- Página acessível por admin e renderiza dados.
