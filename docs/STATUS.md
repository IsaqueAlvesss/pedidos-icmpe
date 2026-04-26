# STATUS

## Resumo do sistema
Plataforma ICM Pernambuco para Solicitação de Materiais com autenticação, upload obrigatório de 3 orçamentos e fluxo de aprovação/recusa com catálogo.

## Arquitetura
- Node.js + Express
- MySQL
- Views EJS (server-rendered)
- Upload com multer

## Estado atual
- Fluxo de solicitação, revisão, aprovação e catálogo funcionando.
- Painéis admin/revisor/usuário implementados.
- UI premium para dashboards e validação.

## Pendências conhecidas
- Nenhuma pendência crítica registrada.

## Decisões relevantes
- CSRF aplicado após upload em formulários multipart.
- Revisor pode acessar dashboard e revisar pendências.
- Membros redirecionados para `/dashboard` (Minhas Solicitações) após login.
- Landing pós-login forçada via flag de sessão.
- Cadastro exige aprovação (is_active) por admin/revisor.
- Valores dos orçamentos coletados e armazenados na solicitação.
- Máscara de moeda aplicada nos campos de valores dos orçamentos.
- Preview de orçamentos otimizado (revoga object URLs).
- Hardening de headers para reduzir exposição de código-fonte.
- Aba de relatórios ativa para admins.
- Relatórios com exportação PDF.

## Planos e relatórios
- Plano atual: `docs/plans/2026-02-20-documentacao-base.md`
- Plano em andamento: `docs/plans/2026-02-20-redirect-dashboard-membro.md`
- Relatório: `docs/reports/2026-02-20-redirect-dashboard-membro.md`
- Plano em andamento: `docs/plans/2026-02-20-landing-dashboard-membro-fix.md`
- Relatório: `docs/reports/2026-02-20-landing-dashboard-membro-fix.md`
- Plano em andamento: `docs/plans/2026-02-20-aprovacao-usuarios.md`
- Relatório: `docs/reports/2026-02-20-aprovacao-usuarios.md`
- Plano em andamento: `docs/plans/2026-02-20-valores-orcamentos.md`
- Relatório: `docs/reports/2026-02-20-valores-orcamentos.md`
- Plano em andamento: `docs/plans/2026-02-20-mascara-moeda-orcamentos.md`
- Relatório: `docs/reports/2026-02-20-mascara-moeda-orcamentos.md`
- Plano em andamento: `docs/plans/2026-02-20-melhorias-upload-seguranca.md`
- Relatório: `docs/reports/2026-02-20-melhorias-upload-seguranca.md`
- Plano em andamento: `docs/plans/2026-02-20-hardening-codigo-fonte.md`
- Relatório: `docs/reports/2026-02-20-hardening-codigo-fonte.md`
- Plano em andamento: `docs/plans/2026-02-23-ativar-relatorios.md`
- Relatório: `docs/reports/2026-02-23-ativar-relatorios.md`
- Plano em andamento: `docs/plans/2026-02-23-relatorios-pdf.md`
- Relatório: `docs/reports/2026-02-23-relatorios-pdf.md`
