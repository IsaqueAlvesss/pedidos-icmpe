# Report - Arquivos no Banco de Dados

Data: 2026-06-24  
Assunto: salvar anexos e PDFs gerados no MySQL

## Implementado
- Adicionada coluna `request_files.file_data LONGBLOB` para armazenar o conteúdo binário dos uploads.
- Criada tabela `generated_documents` para armazenar PDFs gerados pelo sistema.
- Upload público de OS Sonorização salva imagens no banco.
- Resposta complementar do pastor salva anexos no banco.
- Solicitação interna/orçamentos salva PDFs/imagens no banco.
- Upload interno do admin/revisor salva anexos no banco.
- Download de arquivos passa a ler primeiro do banco e mantém fallback para arquivos antigos no disco.
- PDF geral de relatórios é gerado em memória, salvo no banco e enviado ao navegador.
- PDF individual da OS é gerado em memória, salvo no banco e enviado ao navegador.
- Criado script `npm run backfill:files` para copiar arquivos antigos de `uploads/` para o banco.
- Criada rota protegida `/admin/documents/:id/download` para recuperar PDFs gerados salvos no banco.

## Arquivos principais
- `schema.sql`
- `scripts/migrations/2026-06-24-arquivos-no-banco.sql`
- `scripts/backfill-file-data.js`
- `src/utils/dbFiles.js`
- `src/routes/os.js`
- `src/routes/user.js`
- `src/routes/admin.js`
- `src/routes/files.js`
- `package.json`
- `README.md`
- `docs/STATUS.md`

## Banco de dados
Nova migration:
- `scripts/migrations/2026-06-24-arquivos-no-banco.sql`

Ela adiciona:
- `request_files.file_data LONGBLOB`
- tabela `generated_documents`

## Validações executadas
- `node --check` em rotas/helpers/scripts alterados.
- Compilação EJS de todas as views.

## Observações
- Arquivos novos serão salvos no banco; arquivos antigos precisam do `npm run backfill:files`.
- O sistema mantém cópia/fallback em disco para compatibilidade operacional.
- Em produção, pode ser necessário ajustar `max_allowed_packet` do MySQL conforme o limite de upload.
