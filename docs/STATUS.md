# STATUS

## Resumo do sistema
Publicação em `https://sonorizacaoicmpe.isaquealvess.com`, gerenciada no projeto **Sonorizacao ICM PE** do Dokploy. Origem de produção: `IsaqueAlvesss/pedidos-icmpe`, branch `main`, Compose `./compose.dokploy.yaml`, gatilho `On Push` e Auto Deploy ativado. Ajustes de código precisam de commit e push para chegar ao site. Banco e uploads persistem; migrações de estrutura são tratadas separadamente.

Plataforma ICM Pernambuco para triagem pública de OS Sonorização das ICMs do Nordeste e painel interno de análise COMBENS.

A OS Sonorização funciona como filtro operacional: o pastor registra a necessidade, fotos e dados da igreja sem cadastro; a equipe interna analisa e decide se abre OS oficial no portal do Presbitério/COMBENS.

## Arquitetura
- Node.js + Express
- MySQL
- Views EJS server-rendered
- Upload com multer
- Sessão com express-session + MySQL

## Estado atual
- Revisor técnico pode consultar e exportar relatórios (PDF, mensal, CSV e documentos gerados), além de definir ano e prioridade por semestre em cada OS. Gestão da equipe e auditoria permanecem exclusivas do administrador.
- Relação de igrejas atualizada pelo CSV de 04/12/2026: código, igreja, pastor, polo e área. O formulário público mostra Polo no lugar de Cidade e exige confirmação dos dados; trocar o código limpa o preenchimento automático anterior.
- Acompanhamento aceita código numérico, com prefixo, com espaços ou protocolo completo; a resposta pública usa a mesma normalização.
- Cada acesso protegido revalida a conta no banco: desativação/remoção encerra a sessão e mudanças de perfil valem na próxima requisição. Se o banco não puder validar a conta, o acesso retorna 503.
- Regressões de autenticação, acompanhamento e planejamento podem ser verificadas com `npm run test:regressions`, sem acessar o banco real.
- Formulário público de OS Sonorização é a entrada principal do sistema.
- Formulário público exige exatamente 3 fotos obrigatórias da igreja/material/problema.
- Tipo de OS no formulário público fica restrito a Manutenção, Aquisição e Instalação.
- Experiência do sistema foi simplificada para usuários leigos, com passos visuais, dicas nos campos e próximo passo recomendado na OS.
- Painel admin/revisor focado em fila de OS, triagem técnica e COMBENS.
- Cadastro de usuários internos exige aprovação por admin/revisor.
- Relatórios administrativos com exportação PDF premium.
- Layout público atualizado em estilo portal de chamados.
- Português do formulário público revisado e corrigido.
- Acompanhamento público por protocolo/código curto + telefone implementado.
- Cadastro/busca de igrejas por código implementado.
- Gestão interna de igrejas por admin/revisor implementada.
- Bloqueio de duplicidade impede nova OS aberta para igreja que já possui OS não encerrada.
- Classificação de gravidade, link de vídeo/evidência e instruções públicas adicionados.
- Resposta pública do pastor para pedidos de ajustes implementada.
- Checklist técnico, anexos internos, logs de notificação e PDF individual da OS implementados para admin/revisor.
- Checklist técnico passou a ser obrigatório para aprovar a OS para COMBENS.
- Dashboard/relatórios possuem SLA, tempo parado, ranking de igrejas e exportação CSV compatível com Excel.
- Templates rápidos de parecer/ajustes e links manuais de WhatsApp foram adicionados.
- Painel administrativo reorganizado como centro de operação, com hero, atalhos, alertas críticos e sidebar revisada.
- Dashboard admin/revisor possui atalho direto para abrir o formulário público principal da OS.
- Dashboard admin/revisor possui guia rápido de uso diário em modo fácil.
- Tela de análise da OS reorganizada com resumo essencial, dados completos recolhíveis e painel lateral mais guiado.
- Central de notificações em `/admin/notifications` permite abrir WhatsApp com mensagem pronta e marcar envio manual.
- Auditoria administrativa em `/admin/audit` permite rastrear ações registradas em `audit_logs`.
- Arquivos enviados (imagens/PDFs/anexos/orçamentos) passam a ser salvos também no MySQL em `request_files.file_data`.
- PDFs gerados pelo sistema passam a ser salvos no MySQL em `generated_documents`.
- Revisor/admin pode iniciar análise, pedir ajustes, aprovar para COMBENS, marcar envio, registrar código OS/COMBENS, concluir ou indeferir.
- Revisor/admin pode cadastrar orçamentos internos por OS, anexar o PDF/imagem do orçamento, marcar recomendado e gerar o PDF “Pacote COMBENS”.

## Pendências conhecidas
- Rodar as migrações `scripts/migrations/2026-06-23-os-sonorizacao-base.sql`, `scripts/migrations/2026-06-23-os-sonorizacao-principal.sql`, `scripts/migrations/2026-06-23-melhorias-operacionais-os.sql`, `scripts/migrations/2026-06-24-evolucao-completa-os-sonorizacao.sql`, `scripts/migrations/2026-06-24-arquivos-no-banco.sql` e `scripts/migrations/2026-06-24-orcamentos-combens-os.sql` no banco existente antes de usar em produção.
- Rodar `npm run backfill:files` para copiar arquivos antigos de `uploads/` para o banco.
- Futuro desejável: conectar os logs de notificação a um provedor real de WhatsApp/e-mail.

## Decisões relevantes
- A página inicial pública redireciona para `/os/nova` quando não há login.
- O pastor não precisa se registrar para criar OS Sonorização.
- A OS gera protocolo interno `OS-AAAA-...` e código público curto `OS-1234`.
- O acompanhamento público exige protocolo + telefone para reduzir exposição de dados.
- Quando a igreja é informada no formulário, o sistema cria/atualiza cadastro local para preencher aberturas futuras por código.
- Se houver OS aberta para a mesma igreja, o formulário público bloqueia nova abertura para reduzir duplicidade.
- Envio automático real por WhatsApp ainda depende de provedor externo; hoje há link manual com mensagem pronta e log interno.
- Arquivos novos ficam no banco em `request_files.file_data`; o disco permanece como cópia/fallback operacional.
- Download de arquivos lê primeiro do banco e, para registros antigos sem blob, usa fallback no disco.
- Admin/revisor usam `/admin/dashboard` para acompanhar a fila.
- Orçamentos internos COMBENS usam `request_combens_budgets`; o arquivo fica em `request_files` e é baixado pelo endpoint protegido existente.

## Planos e relatórios
- Plano atual: `docs/plans/2026-06-24-design-limpo-detalhe-os.md`
- Relatório atual: `docs/reports/2026-06-24-design-limpo-detalhe-os.md`
- Histórico anterior mantido em `docs/plans/` e `docs/reports/`.



