# Plano - Arquivos no Banco de Dados

Data: 2026-06-24  
Assunto: salvar anexos e PDFs gerados no MySQL

## Objetivo
Alterar o sistema para salvar o conteúdo binário de imagens, PDFs de orçamento/anexos e relatórios PDF no banco de dados MySQL, mantendo compatibilidade com arquivos já existentes em disco.

## Escopo
- Adicionar coluna binária em `request_files` para armazenar o conteúdo do arquivo.
- Criar tabela para documentos/relatórios PDF gerados pelo sistema.
- Atualizar uploads públicos, uploads internos e solicitações antigas para gravar o blob no banco.
- Atualizar download de arquivos para servir preferencialmente do banco.
- Atualizar geração de PDF da OS e relatório geral para salvar cópia no banco.
- Criar migration e atualizar `schema.sql`, README e STATUS.

## Decisões
- Manter os arquivos também no disco por compatibilidade e segurança operacional, mas o banco passa a ser a fonte preferencial para download.
- Arquivos antigos sem blob continuarão funcionando via fallback no disco.
- Usar `LONGBLOB` para suportar imagens/PDFs maiores, respeitando o limite atual de upload.

## Critérios de aceite
- Novo upload salva metadados e conteúdo binário no MySQL.
- Download funciona mesmo lendo do banco.
- PDFs gerados são gravados em tabela própria.
- Validações JS/EJS passam.
