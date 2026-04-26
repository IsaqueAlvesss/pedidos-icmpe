# Plano - Forçar landing em /dashboard para membros

Data: 2026-02-20  
Assunto: garantir landing de membros em "Minhas solicitações"

## Objetivo
Mesmo após autenticação, garantir que a primeira navegação do usuário membro caia em `/dashboard`, evitando retorno automático para `/catalog`.

## Passos
1. Marcar sessão com flag pós-login.
2. Adicionar middleware de landing que respeite assets e perfil incompleto.
3. Atualizar documentação.

## Critérios de aceite
- Membro sempre inicia em `/dashboard` após login/registro.
- Admin/revisor mantêm landing em suas páginas.
