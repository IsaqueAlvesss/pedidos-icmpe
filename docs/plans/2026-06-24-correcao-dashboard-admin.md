# Plano - Correcao Dashboard Admin

Data: 2026-06-24  
Assunto: corrigir falha ao abrir dashboard administrativo

## Objetivo
Identificar e corrigir o erro que impede abertura do `/admin/dashboard` apos as melhorias recentes.

## Hipotese principal
O dashboard passou a consultar campos/tabelas de migrations recentes, como `issue_severity`, `notification_logs` e campos auxiliares. Se a migration ainda nao foi aplicada no banco, a rota pode falhar.

## Escopo
- Validar consultas usadas no dashboard.
- Adicionar compatibilidade segura quando campos/tabelas opcionais ainda nao existirem.
- Manter funcionalidades atuais quando migrations estiverem aplicadas.
- Atualizar STATUS/report ao final.

## Criterios de aceite
- `/admin/dashboard` carrega mesmo se a migration nova ainda nao foi aplicada.
- Quando a migration existir, os cards avancados continuam funcionando.
- JS/EJS passam nas validacoes.
