# Relatório - Forçar landing em /dashboard para membros

Data: 2026-02-20  
Assunto: garantir landing de membros em "Minhas solicitações"

## O que foi feito
- Adicionada flag de sessão `justLoggedIn` após login/registro.
- Middleware de landing garante primeira navegação para `/dashboard` (membro) e `/admin/dashboard` (admin/revisor).
- Atualizado status do projeto.

## Arquivos alterados
- `src/routes/auth.js`
- `src/app.js`
- `docs/STATUS.md`
- `docs/plans/2026-02-20-landing-dashboard-membro-fix.md`
