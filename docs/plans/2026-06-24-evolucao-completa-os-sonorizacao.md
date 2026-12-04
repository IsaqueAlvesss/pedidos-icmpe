# Plano - Evolucao Completa OS Sonorizacao

Data: 2026-06-24  
Assunto: melhorias operacionais completas para OS Sonorizacao

## Objetivo
Implementar as melhorias sugeridas para transformar o sistema em uma central operacional mais completa, reduzindo WhatsApp, evitando duplicidade e melhorando rastreabilidade.

## Escopo
- Tela admin de cadastro/gestao de igrejas.
- Busca por codigo de igreja mais forte no formulario publico.
- Bloqueio de OS duplicada aberta para a mesma igreja.
- Classificacao de gravidade da OS.
- Checklist tecnico obrigatorio para aprovar para COMBENS.
- SLA/tempo parado por status.
- Templates rapidos de parecer/ajuste.
- Notificacoes com link de WhatsApp manual e logs internos.
- Relatorios/ranking e exportacao CSV compativel com Excel.
- Orientacoes publicas antes do formulario.
- Suporte a link de video curto como evidencia complementar.
- Documentacao, migration e report final.

## Decisoes
- WhatsApp automatico real depende de provedor/API externa; nesta etapa sera implementado link manual `wa.me` e logs internos preparados.
- Exportacao Excel sera CSV com separador `;`, abrivel diretamente no Excel, para evitar dependencia extra.
- Upload de video local nao sera habilitado para evitar risco de armazenamento pesado; o sistema aceitará link de video/evidencia externa.
- Aprovacao para COMBENS exigira checklist completo.

## Criterios de aceite
- Admin/revisor consegue cadastrar e editar igrejas.
- Nova OS com igreja ja aberta e nao encerrada e bloqueada com aviso.
- Painel mostra SLA/tempo parado e metricas novas.
- Detalhe da OS possui templates, checklist obrigatorio e links WhatsApp.
- Relatorios exibem ranking e exportam CSV.
- Views e JS passam nas validacoes.
