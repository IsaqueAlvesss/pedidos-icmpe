# Plano - Orçamentos COMBENS na OS

Data: 2026-06-24  
Assunto: orçamentos administrativos e pacote COMBENS por OS

## Objetivo
Permitir que admin/revisor cadastre orçamentos internos vinculados a uma OS Sonorização, anexe arquivos, marque orçamento recomendado e gere um pacote PDF para abertura no portal do Presbitério/COMBENS.

## Escopo
- Criar tabela própria para orçamentos COMBENS vinculados à OS.
- Reaproveitar `request_files` para armazenar os arquivos PDF/imagem dos orçamentos, incluindo conteúdo no banco via `file_data`.
- Criar rotas administrativas para adicionar, recomendar e remover orçamentos.
- Criar rota para gerar PDF “Pacote COMBENS” com dados da OS, evidências e orçamentos cadastrados.
- Atualizar detalhe da OS com seção “Orçamentos para COMBENS”, totais, menor valor, recomendado e ações.
- Adicionar status operacionais `ORCAMENTANDO` e `PRONTA_PARA_COMBENS` ao fluxo.
- Atualizar documentação, schema, migration e relatório final.

## Decisões
- O formulário público não será alterado nesta etapa.
- Orçamentos internos são visíveis e editáveis apenas por admin/revisor.
- O arquivo do orçamento será salvo em `request_files` com `file_type = 'orcamento'` e vinculado em tabela própria para guardar fornecedor/valor/recomendação.
- A geração do pacote COMBENS será PDF interno, salvo em `generated_documents`.

## Critérios de aceite
- Admin/revisor consegue adicionar orçamento com fornecedor, descrição, valor e arquivo.
- Admin/revisor consegue marcar um orçamento como recomendado.
- Detalhe da OS mostra total, menor valor e orçamento recomendado.
- PDF do pacote COMBENS é baixado e salvo no banco.
- JS e views EJS passam nas validações.
