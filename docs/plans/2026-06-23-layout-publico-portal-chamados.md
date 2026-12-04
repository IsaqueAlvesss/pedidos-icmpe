# Plano - Layout Publico Estilo Portal de Chamados

Data: 2026-06-23  
Assunto: aproximar o layout publico da Pre-OS ao modelo visual enviado

## Objetivo
Ajustar apenas o layout publico da abertura/acompanhamento de Pre-OS para uma aparencia mais semelhante ao portal de chamados de referencia: topo simples, marca pequena, acesso restrito, titulo centralizado e cards por etapa.

## Escopo
- Reformular `/os/nova` visualmente em duas etapas: identificacao da igreja e detalhamento.
- Criar topbar publica com marca e botao de acesso restrito.
- Ajustar cards, inputs, upload e botoes para estilo limpo/azulado.
- Harmonizar telas publicas de sucesso e acompanhamento.
- Nao alterar schema, regras de negocio ou endpoints.

## Criterios de aceite
- A pagina publica lembra o portal de chamados enviado como referencia.
- O formulario continua enviando para `POST /os` com os mesmos campos.
- Login interno continua em `/login`.
- Admin/revisor nao sofre alteracao visual global.
