# Plano - Pre-OS Publica de Sonorizacao

Data: 2026-06-23  
Assunto: adaptar o sistema para triagem publica de Pre-OS de sonorizacao
Status: concluido

## Objetivo
Transformar o fluxo principal em uma central publica de Pre-OS de Sonorizacao para igrejas da ICM Nordeste, sem exigir cadastro do pastor, mantendo admin/revisor como equipe interna.

## Escopo
- Criar formulario publico de Pre-OS.
- Criar acompanhamento publico por protocolo + telefone.
- Salvar dados tecnicos de sonorizacao e fotos guiadas.
- Permitir que admin/revisor registre parecer, ajustes e codigo COMBENS.
- Atualizar schema, README e STATUS.

## Passos
1. Ajustar schema para Pre-OS publica e novos status.
2. Criar rotas publicas `/os/nova`, `/os` e `/os/acompanhar`.
3. Criar views publicas para formulario, sucesso e acompanhamento.
4. Atualizar upload para aceitar fotos/anexos da Pre-OS.
5. Adaptar painel admin para visualizar dados de Pre-OS e registrar COMBENS.
6. Atualizar documentacao.

## Criterios de aceite
- Pastor consegue abrir Pre-OS sem login.
- Sistema gera protocolo interno.
- Pastor consegue consultar pelo protocolo e telefone.
- Admin/revisor consegue analisar, pedir ajustes, aprovar para COMBENS e registrar codigo oficial.

## Relatorio
- `docs/reports/2026-06-23-pre-os-sonorizacao-publica.md`
