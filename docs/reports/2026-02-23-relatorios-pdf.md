# Relatório - Relatórios com Exportação PDF

Data: 2026-02-23  
Assunto: página de relatórios distinta e download em PDF

## O que foi feito
- Página de relatórios atualizada com filtros (período, status, categoria, cidade).
- Seções específicas: distribuição por categoria, top cidades, recentes e aprovações.
- Endpoint de exportação em PDF com os mesmos filtros.
- Dependência `pdfkit` adicionada.

## Arquivos alterados
- `package.json`
- `src/routes/admin.js`
- `src/views/admin/reports.ejs`
- `docs/STATUS.md`
- `docs/plans/2026-02-23-relatorios-pdf.md`
