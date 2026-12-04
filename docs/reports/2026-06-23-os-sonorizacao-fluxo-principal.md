# Relatorio - OS Sonorizacao Como Fluxo Principal

Data: 2026-06-23  
Assunto: tornar OS Sonorizacao o fluxo principal e atualizar painel administrativo

## Implementado
- O formulário público de OS Sonorização permanece como entrada principal para usuários sem login.
- Novas OS agora são gravadas com `os_kind = OS_SONORIZACAO`.
- Novos protocolos passam a ser gerados no formato `OS-AAAA-...`.
- Painel admin/revisor ajustado para linguagem de OS Sonorização, triagem técnica e COMBENS.
- Fila administrativa `/admin/requests` ajustada para OS Sonorização e exibição do código COMBENS.
- Tela de análise administrativa ajustada para ações de OS, sem nomenclatura antiga na interface.
- Relatórios administrativos ajustados para OS e COMBENS.
- Sidebar, header, login, cadastro, README, STATUS e schema atualizados para OS Sonorização.
- Criada migração `scripts/migrations/2026-06-23-os-sonorizacao-principal.sql` para padronizar bancos existentes.

## Compatibilidade
- O código ainda reconhece registros de uma nomenclatura técnica anterior para não ocultar dados já cadastrados.
- A migração nova converte esses registros para `OS_SONORIZACAO`.

## Validações executadas
- `node --check src/routes/os.js`
- `node --check src/routes/admin.js`
- `node --check src/utils/ids.js`
- Compilação sintática de todos os templates EJS.

## Observações
- Após aplicar em banco existente, rode:
  - `scripts/migrations/2026-06-23-os-sonorizacao-base.sql`
  - `scripts/migrations/2026-06-23-os-sonorizacao-principal.sql`
