# Report - Orçamentos COMBENS na OS

Data: 2026-06-24  
Assunto: orçamentos administrativos e pacote COMBENS por OS

## Implementado
- Criada tabela `request_combens_budgets` para orçamentos internos vinculados à OS Sonorização.
- Arquivo de cada orçamento é salvo em `request_files` com `file_type = 'orcamento'`, mantendo download protegido e armazenamento binário no MySQL.
- Criadas rotas administrativas para cadastrar orçamento, marcar recomendado e remover orçamento.
- Criada rota `GET /admin/requests/:id/combens-package` para gerar PDF “Pacote COMBENS”.
- PDF do pacote COMBENS salva cópia no banco em `generated_documents` com tipo `combens_package_pdf`.
- Tela de detalhe da OS recebeu seção “Orçamentos para COMBENS” com total, menor valor, recomendado, lista de orçamentos e formulário de cadastro.
- Fluxo administrativo recebeu os status `ORCAMENTANDO` e `PRONTA_PARA_COMBENS`.
- Dashboard, filtros de solicitações e relatórios foram ajustados para os novos status.
- Máscara monetária existente passou a atender também `.money-input`.
- `schema.sql`, README e STATUS foram atualizados.

## Arquivos principais
- `src/routes/admin.js`
- `src/views/admin/request-detail.ejs`
- `src/views/admin/dashboard.ejs`
- `src/views/admin/requests.ejs`
- `src/views/admin/reports.ejs`
- `src/public/css/styles.css`
- `src/public/js/main.js`
- `schema.sql`
- `scripts/migrations/2026-06-24-orcamentos-combens-os.sql`
- `README.md`
- `docs/STATUS.md`

## Banco de dados
Nova migration:
- `scripts/migrations/2026-06-24-orcamentos-combens-os.sql`

Ela adiciona/ajusta:
- Status `ORCAMENTANDO` e `PRONTA_PARA_COMBENS` em `requests.status`.
- Tabela `request_combens_budgets`.
- Tipo `combens_package_pdf` em `generated_documents.document_type`.

## Validações executadas
- `node --check` em todos os arquivos `.js` de `src/` e scripts.
- Compilação EJS de todas as views.

## Observações
- Para usar a funcionalidade em banco existente, rode a nova migration após as migrations anteriores.
- O orçamento interno exige fornecedor, descrição, valor e um arquivo PDF/JPG/PNG.
- “Marcar pronta para COMBENS” e “Marcar envio ao Presbitério” exigem ao menos um orçamento interno cadastrado.
