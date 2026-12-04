# Plano - Melhorias Operacionais OS Sonorizacao

Data: 2026-06-23  
Assunto: implementar melhorias completas para fluxo operacional da OS Sonorizacao

## Objetivo
Adicionar recursos operacionais ao sistema de OS Sonorizacao para reduzir WhatsApp, melhorar acompanhamento publico, facilitar analise interna e gerar documentos.

## Escopo
- Codigo publico curto para acompanhamento.
- Cadastro/consulta de igrejas por codigo.
- Resposta publica do pastor quando houver pedido de ajustes.
- Upload complementar publico e interno.
- Logs de notificacao preparados para WhatsApp/e-mail.
- Timeline publica mais clara.
- Checklist tecnico persistente no painel admin.
- PDF da OS para download interno.
- Dashboard administrativo com metricas operacionais.
- Migrações, README e STATUS.

## Decisoes
- Notificacoes automaticas externas serao registradas em tabela de logs e exibidas como historico, sem envio real por WhatsApp/e-mail porque nao existe provedor configurado.
- Downloads de anexos continuam protegidos para equipe interna.
- Fluxo publico continua acessivel por protocolo/codigo curto + telefone.

## Criterios de aceite
- Nova OS gera protocolo e codigo curto.
- Pastor consegue consultar e responder ajustes pelo portal.
- Admin/revisor visualiza respostas, checklist, anexos e PDF.
- Busca por codigo da igreja preenche dados quando houver cadastro.
- Templates e rotas principais passam nas validacoes.
