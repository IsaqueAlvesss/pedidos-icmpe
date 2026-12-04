# Report - Tipos de OS Restritos

Data: 2026-06-24  
Assunto: limitar Tipo de OS no formulário público

## Implementado
- O campo “Tipo de OS” do formulário público agora exibe somente:
  - Manutenção
  - Aquisição
  - Instalação
- A lista `needTypes` no backend foi reduzida para os três valores permitidos.
- A view pública removeu labels de tipos não utilizados.
- Adicionada validação server-side para recusar envio manual de tipos fora da lista permitida.
- STATUS atualizado.

## Arquivos principais
- `src/routes/os.js`
- `src/views/public/os-new.ejs`
- `docs/STATUS.md`

## Banco de dados
- Nenhuma alteração de schema.

## Validações executadas
- `node --check` em `src/routes/os.js`.
- Compilação EJS de todas as views.
