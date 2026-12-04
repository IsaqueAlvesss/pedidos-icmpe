# Plano - Melhorias Painel Administrativo

Data: 2026-06-24  
Assunto: funcionalidades e layout do painel administrativo

## Objetivo
Melhorar o painel administrativo da OS Sonorizacao em usabilidade, operacao diaria e visual, mantendo o fluxo principal existente.

## Escopo
- Dashboard em estilo centro de operacoes com hero, acoes rapidas, pipeline de status e alertas de SLA/criticidade.
- Fila de OS com visual mais operacional e atalhos claros.
- Central de notificacoes internas com links WhatsApp e marcacao de envio manual.
- Tela de auditoria para rastrear acoes do sistema.
- Melhorias visuais no detalhe da OS e cards administrativos.
- Atualizacao de sidebar, README e STATUS.

## Decisoes
- Nao criar nova dependencia externa.
- Notificacoes continuam como logs internos com envio manual por WhatsApp.
- Auditoria sera somente leitura, baseada na tabela `audit_logs` existente.
- Nao alterar banco nesta etapa, aproveitando tabelas ja existentes.

## Criterios de aceite
- Admin/revisor ve dashboard mais informativo.
- Admin/revisor acessa central de notificacoes.
- Admin acessa auditoria.
- Views compilam e JS passa em validacao.
