# Report - Correcao Dashboard Admin

Data: 2026-06-24  
Assunto: corrigir falha ao abrir dashboard administrativo

## Problema
O `/admin/dashboard` podia falhar quando o banco ainda nao tinha recebido todas as migrations recentes. As consultas avancadas do painel usavam campos/tabelas opcionais como `issue_severity`, `public_code` e `notification_logs`.

## Correcao
- Adicionado helper `optionalQuery` em `src/routes/admin.js`.
- Consultas de SLA avancado, alertas criticos e notificacoes pendentes passaram a ser tolerantes a schema pendente.
- Se a coluna/tabela ainda nao existir, o dashboard carrega normalmente com esses blocos zerados/vazios.

## Arquivos alterados
- `src/routes/admin.js`
- `docs/plans/2026-06-24-correcao-dashboard-admin.md`
- `docs/reports/2026-06-24-correcao-dashboard-admin.md`

## Validacoes
- `node --check src/routes/admin.js`
- Compilacao EJS de `src/views/admin/dashboard.ejs`

## Observacao
As migrations ainda devem ser aplicadas para liberar todos os indicadores avancados, mas o dashboard nao deve mais ficar inacessivel por causa disso.
