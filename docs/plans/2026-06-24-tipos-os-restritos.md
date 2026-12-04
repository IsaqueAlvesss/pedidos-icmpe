# Plano - Tipos de OS Restritos

Data: 2026-06-24  
Assunto: limitar Tipo de OS no formulário público

## Objetivo
Restringir o campo “Tipo de OS” do formulário público de OS Sonorização para somente três opções: Manutenção, Aquisição e Instalação.

## Escopo
- Atualizar a lista `needTypes` usada pelo backend/renderização do formulário.
- Remover labels não utilizados da view pública para manter consistência.
- Atualizar STATUS e registrar report final.

## Decisões
- Não alterar banco de dados nesta etapa, pois o ENUM atual continua aceitando essas três opções.
- Manter os valores internos existentes: `Manutencao`, `Aquisicao` e `Instalacao`.

## Critérios de aceite
- Campo Tipo de OS mostra apenas Manutenção, Aquisição e Instalação.
- Views EJS e JS passam nas validações.
