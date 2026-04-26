# Plano - Relatórios Diferenciados com Exportação PDF

Data: 2026-02-23  
Assunto: relatórios com filtros e exportação em PDF

## Objetivo
Criar uma página de relatórios distinta do dashboard com filtros, tabelas resumidas e exportação para PDF.

## Passos
1. Atualizar rota `/admin/reports` com filtros e consultas agregadas.
2. Criar endpoint `/admin/reports/pdf` para exportar PDF.
3. Atualizar a view de relatórios para incluir filtros e botão de download.
4. Adicionar dependência para geração de PDF.
5. Atualizar documentação e relatório.

## Critérios de aceite
- Página de relatórios diferente do dashboard.
- Filtros por período/status/cidade/categoria.
- Download de PDF funcionando com os mesmos filtros.
