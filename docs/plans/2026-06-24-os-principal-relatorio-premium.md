# Plano - Ajustes OS Principal e Relatorio Premium

Data: 2026-06-24  
Assunto: atalho admin, limite de fotos e relatório PDF premium

## Objetivo
Melhorar a operação do painel administrativo e o fluxo público da OS Sonorização, adicionando atalho direto para o formulário principal, exigindo exatamente 3 fotos no formulário público e refinando o PDF de relatórios administrativos com visual mais profissional.

## Escopo
- Adicionar botão no dashboard administrativo/revisor apontando para `/os/nova`.
- Ajustar upload público da OS para aceitar somente fotos JPG/PNG e exigir exatamente 3 arquivos.
- Atualizar textos do formulário público para orientar envio de 3 fotos da igreja/material com problema.
- Melhorar geração do PDF de relatórios com capa, resumo executivo, distribuição por status/categoria/cidade, OS recentes e aprovações/COMBENS.
- Atualizar documentação e STATUS.

## Decisões
- O upload de resposta complementar do pastor continua flexível conforme já existente; a regra de exatamente 3 fotos vale para abertura principal da OS.
- O relatório premium será feito com PDFKit, sem novas dependências.
- O botão do admin abre o formulário público em nova aba para facilitar suporte/manual da equipe.

## Critérios de aceite
- Admin/revisor visualiza botão para abrir o formulário principal da OS.
- Abertura pública da OS falha se enviar menos ou mais de 3 fotos.
- PDF de relatório fica mais organizado visualmente e traz indicadores úteis para controle.
- JS e views EJS passam nas validações.
