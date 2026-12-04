# Plano - Experiencia Simples para Usuarios Leigos

Data: 2026-06-24  
Assunto: tornar formulário e painel administrativo mais fáceis de manusear

## Objetivo
Simplificar a experiência do sistema para pessoas leigas, deixando o fluxo mais guiado, com linguagem simples, passos visuais e orientação clara sobre o que fazer em cada tela.

## Escopo
- Melhorar o formulário público com etapas visuais, textos de ajuda e instruções simples.
- Adicionar guia rápido no dashboard admin/revisor com os principais passos operacionais.
- Adicionar no detalhe da OS um bloco “Próximo passo recomendado” baseado no status atual.
- Melhorar microtextos dos botões administrativos, reduzindo termos técnicos isolados.
- Adicionar CSS de cards/avisos de ajuda sem criar dependências externas.
- Atualizar STATUS e registrar report.

## Decisões
- Não alterar banco de dados.
- Não alterar rotas/endpoints.
- Não alterar regras de aprovação, checklist, orçamento ou COMBENS.
- Usar EJS/CSS existentes e pequenos helpers locais na view.

## Critérios de aceite
- Usuário público entende o formulário como 3 passos simples.
- Admin/revisor vê um guia operacional no dashboard.
- Admin/revisor vê o próximo passo recomendado na página da OS.
- Views EJS e JS passam nas validações.
