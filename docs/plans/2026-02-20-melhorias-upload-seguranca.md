# Plano - Melhorias de Upload e Segurança

Data: 2026-02-20  
Assunto: reduzir lag no preview de orçamentos e alinhamento de segurança

## Objetivo
1. Evitar travamento ao selecionar os 3 orçamentos no formulário.  
2. Propor melhorias de infraestrutura/segurança sem quebrar funcionalidades atuais.

## Passos
1. Otimizar preview no front-end (reuso, revoke de object URLs, loading lazy).
2. Validar comportamento com 3 arquivos grandes.
3. Alinhar com o usuário o que significa "bloquear códigos" e aplicar medidas escolhidas.
4. Registrar relatório da mudança.

## Critérios de aceite
- Seleção de 3 arquivos não causa lag perceptível.
- Preview continua funcionando.
- Nenhuma regra de negócio alterada.
