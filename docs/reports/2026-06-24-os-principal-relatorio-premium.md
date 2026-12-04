# Report - Ajustes OS Principal e Relatorio Premium

Data: 2026-06-24  
Assunto: atalho admin, limite de fotos e relatório PDF premium

## Implementado
- Adicionado botão “Abrir formulário OS” no hero do dashboard administrativo/revisor, apontando para `/os/nova` em nova aba.
- Formulário público de abertura da OS passou a exigir exatamente 3 fotos.
- Upload principal da OS agora limita `fotos` a 3 arquivos no backend.
- Validação server-side bloqueia menos ou mais de 3 fotos.
- Textos do formulário foram atualizados para orientar as 3 evidências: igreja/ambiente, material/equipamento e problema/defeito.
- Relatório PDF administrativo foi redesenhado com visual premium usando PDFKit.
- PDF de relatório agora inclui capa, filtros, cards executivos, taxa de aprovação, total orçado, distribuição por status/gravidade/categoria, ranking de igrejas/cidades, SLA, OS recentes e aprovadas/COMBENS.
- README e STATUS atualizados.

## Arquivos principais
- `src/routes/os.js`
- `src/views/public/os-new.ejs`
- `src/views/admin/dashboard.ejs`
- `src/routes/admin.js`
- `README.md`
- `docs/STATUS.md`

## Banco de dados
- Nenhuma alteração de schema nesta etapa.

## Validações executadas
- `node --check` em todos os arquivos `.js` de `src/` e scripts.
- Compilação EJS de todas as views.

## Observações
- A regra de exatamente 3 fotos vale para a abertura principal da OS em `/os/nova`.
- A resposta complementar do pastor continua permitindo anexos complementares conforme fluxo já existente.
- O relatório premium continua salvo em `generated_documents` como `reports_pdf`.
