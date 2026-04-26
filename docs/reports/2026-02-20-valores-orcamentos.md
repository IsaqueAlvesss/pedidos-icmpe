# Relatório - Valores dos Orçamentos na Solicitação

Data: 2026-02-20  
Assunto: coleta de valores (R$) por orçamento

## O que foi feito
- Adicionados campos de valor para os 3 orçamentos no formulário.
- Validação server-side para exigir os 3 valores.
- Persistência no banco (novas colunas em `requests`).
- Exibição dos valores nas telas de detalhes (admin e usuário).
- Documentação atualizada.

## Arquivos alterados
- `schema.sql`
- `src/views/user/new-request.ejs`
- `src/routes/user.js`
- `src/utils/format.js`
- `src/routes/admin.js`
- `src/views/admin/request-detail.ejs`
- `src/views/user/request-detail.ejs`
- `src/public/css/styles.css`
- `README.md`
- `docs/STATUS.md`
- `docs/plans/2026-02-20-valores-orcamentos.md`
