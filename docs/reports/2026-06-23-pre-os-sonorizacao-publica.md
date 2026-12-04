# Relatorio - Pre-OS Publica de Sonorizacao

Data: 2026-06-23  
Assunto: adaptacao do sistema para triagem publica de Pre-OS

## Implementado
- Criada entrada publica `/os/nova` para pastor abrir Pre-OS sem cadastro.
- Criada rota `POST /os` para salvar Pre-OS no banco com protocolo interno.
- Criada consulta publica `/os/acompanhar` por protocolo + telefone.
- Adicionado fluxo de status para Pre-OS: aberta, em analise, ajustes, aprovada para COMBENS, enviada ao Presbiterio, OS COMBENS gerada, concluida e recusada.
- Painel admin/revisor passou a listar e abrir Pre-OS junto das solicitacoes.
- Tela de detalhe administrativa passou a exibir dados tecnicos de sonorizacao, fotos/anexos, checklist e acoes COMBENS.
- Admin/revisor pode iniciar analise, pedir ajustes, aprovar para COMBENS, marcar envio, registrar codigo OS/COMBENS, concluir ou indeferir.
- Dashboard e relatorios consolidam os novos status nas metricas de pendentes/aprovadas/recusadas.
- Criada migracao segura para banco existente: `scripts/migrations/2026-06-23-pre-os-sonorizacao.sql`.
- Atualizados `schema.sql`, `README.md` e `docs/STATUS.md`.

## Arquivos principais
- `src/routes/os.js`
- `src/app.js`
- `src/routes/admin.js`
- `src/views/public/os-new.ejs`
- `src/views/public/os-success.ejs`
- `src/views/public/os-track.ejs`
- `src/views/admin/request-detail.ejs`
- `src/public/css/styles.css`
- `schema.sql`
- `scripts/migrations/2026-06-23-pre-os-sonorizacao.sql`

## Validacoes executadas
- `node --check src/app.js`
- `node --check src/routes/os.js`
- `node --check src/routes/admin.js`
- `node --check src/middleware/upload.js`
- `node --check src/utils/ids.js`
- Compilacao sintatica de todos os templates EJS com `ejs.compile`.

## Observacoes
- Para usar em banco ja existente, rode a migracao SQL antes de testar a Pre-OS.
- A Pre-OS publica exige pelo menos 5 imagens JPG/PNG, ate 10MB por arquivo.
- O publico nao baixa anexos; somente admin/revisor acessa arquivos pelo endpoint autenticado.
- Futuro recomendado: permitir envio complementar de fotos quando a equipe solicitar ajustes.
