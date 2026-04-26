# Relatório - Aprovação de Usuários Pós-Registro

Data: 2026-02-20  
Assunto: aprovação obrigatória por admin/revisor

## O que foi feito
- Adicionado controle de ativação de usuários (`is_active`) no schema.
- Registro público passa a criar usuário pendente.
- Login bloqueia usuários não aprovados.
- Rotas e tela de aprovação de usuários em `/admin/users`.
- Scripts de seed/criação de usuário ajustados para admins/revisores ativos.
- Documentação atualizada.

## Arquivos alterados
- `schema.sql`
- `src/routes/auth.js`
- `src/middleware/auth.js`
- `src/routes/admin.js`
- `src/views/admin/users.ejs`
- `src/views/partials/sidebar.ejs`
- `scripts/create-user.js`
- `scripts/seed-admin.js`
- `README.md`
- `docs/STATUS.md`
- `docs/plans/2026-02-20-aprovacao-usuarios.md`
