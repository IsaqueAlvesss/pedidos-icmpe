# Relatorio - Layout Publico OS Sonorizacao

Data: 2026-06-23  
Assunto: ajuste visual das telas publicas da OS Sonorizacao

## Implementado
- Tela `/os/nova` reformulada para visual semelhante a portal de chamados.
- Mantido o nome publico "OS Sonorizacao".
- Adicionado topo simples com marca `ICMPEOS` e botao `Acesso Restrito`.
- Adicionado cabecalho centralizado com icone circular, titulo e subtitulo.
- Formulario reorganizado em card estreito, com campos compactos, labels em uppercase e acoes no rodape.
- Upload de evidencias redesenhado em blocos clicaveis.
- Tela de sucesso alinhada ao mesmo padrao visual.
- Tela `/os/acompanhar` alinhada ao mesmo padrao visual.
- CSS publico isolado por classes `.os-*`, sem alterar painel autenticado.

## Arquivos alterados
- `src/views/public/os-new.ejs`
- `src/views/public/os-success.ejs`
- `src/views/public/os-track.ejs`
- `src/public/css/styles.css`
- `docs/STATUS.md`

## Validacoes executadas
- Compilacao sintatica de todos os templates EJS com `ejs.compile`.

## Observacoes
- Nenhuma rota, regra de negocio, endpoint ou estrutura de banco foi alterada.
- A mudanca foi somente visual/UX nas telas publicas.
