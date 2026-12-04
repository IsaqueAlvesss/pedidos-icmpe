# Plano - Design Limpo Detalhe da OS

Data: 2026-06-24  
Assunto: reduzir excesso de informação e melhorar design da tela de análise da OS

## Objetivo
Melhorar a tela `/admin/requests/:id` para ficar mais fácil de ler e operar, especialmente para usuários leigos, priorizando resumo, próximo passo e ações guiadas.

## Escopo
- Criar um resumo visual principal com igreja, pastor, contato, localidade e problema.
- Recolher dados completos e dados técnicos em seções expansíveis.
- Melhorar visual dos cards de informação, anexos, orçamentos e painel lateral.
- Transformar a lateral em painel de passos com linguagem mais simples.
- Adicionar CSS específico para deixar a tela menos densa e mais moderna.
- Atualizar STATUS e report.

## Decisões
- Não alterar backend, rotas, banco ou regras de negócio.
- Usar `<details>` nativo para reduzir densidade sem dependências novas.
- Manter todos os dados disponíveis para consulta, apenas reorganizados visualmente.

## Critérios de aceite
- Tela exibe primeiro o essencial da OS.
- Informações secundárias ficam em seções recolhíveis.
- Painel lateral fica visualmente mais guiado.
- Views EJS passam na validação.
