# Plano - OS Sonorizacao Como Fluxo Principal

Data: 2026-06-23  
Assunto: tornar OS Sonorizacao o fluxo principal e atualizar painel administrativo  
Status: concluido

## Objetivo
Transformar a OS Sonorizacao no fluxo principal do sistema e ajustar a linguagem/organizacao do painel administrativo para essa nova finalidade.

## Escopo
- Fazer a rota inicial `/` direcionar para o formulario publico de OS Sonorizacao quando nao houver usuario logado.
- Ajustar textos globais, sidebar, header, login e register para OS Sonorizacao.
- Atualizar dashboard admin/revisor para falar em OS, triagem, COMBENS e status operacionais.
- Atualizar lista administrativa `/admin/requests` para ser a fila de OS Sonorizacao.
- Atualizar detalhe administrativo para remover linguagem antiga quando for OS.
- Atualizar relatorios administrativos para OS Sonorizacao.
- Atualizar schema e criar migracao para `OS_SONORIZACAO`.
- Atualizar documentacao e STATUS.

## Fora do escopo
- Remover rotas antigas de solicitacao interna.
- Quebrar compatibilidade com registros antigos.

## Ajuste de banco previsto
- Atualizar `os_kind` para `OS_SONORIZACAO`.
- Criar migracao para bancos existentes sem perder registros anteriores.

## Criterios de aceite
- Ao acessar `/`, o formulario de OS Sonorizacao aparece como fluxo principal.
- Painel admin/revisor usa nomenclatura de OS Sonorizacao.
- Admin/revisor ve fila e metricas focadas em OS Sonorizacao.
- Templates EJS e rotas principais passam nas validacoes.

## Relatorio
- `docs/reports/2026-06-23-os-sonorizacao-fluxo-principal.md`
