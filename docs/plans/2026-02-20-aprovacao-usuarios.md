# Plano - Aprovação de Usuários Pós-Registro

Data: 2026-02-20  
Assunto: aprovação obrigatória por admin/revisor

## Objetivo
Garantir que novos usuários cadastrados na plataforma fiquem pendentes de aprovação por administradores ou revisores antes de acessar o sistema.

## Escopo
- Banco: adicionar campos de status/aprovação em `users`.
- Backend: bloquear login de usuários pendentes, não criar sessão após registro.
- Admin/Revisor: tela para aprovar usuários pendentes.
- Docs: atualizar README e STATUS.

## Passos
1. Atualizar `schema.sql` com campos de aprovação.
2. Ajustar registro/login para respeitar aprovação.
3. Adicionar rotas e view de aprovação de usuários.
4. Atualizar scripts de seed/criação para admins ativos.
5. Atualizar documentação e criar relatório.

## Critérios de aceite
- Usuário recém-registrado não acessa o sistema.
- Admin/Revisor consegue aprovar.
- Após aprovação, usuário consegue login.
