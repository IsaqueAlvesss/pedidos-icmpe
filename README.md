# OS Sonorização ICM PE

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-111111?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8%2B-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![EJS](https://img.shields.io/badge/EJS-Server%20Rendered-B4CA65?style=for-the-badge)

Sistema web para abertura, triagem e acompanhamento de **OS Sonorização** das ICMs do Nordeste. O pastor abre a OS pelo portal público, envia dados da igreja e fotos técnicas; a equipe interna analisa, solicita ajustes quando necessário e registra o código oficial OS/COMBENS.

A proposta é concentrar as demandas em um único portal, reduzindo pedidos por WhatsApp e organizando o fluxo antes da abertura oficial no portal do Presbitério/COMBENS.

## Destaques

- Formulário público de OS Sonorização sem cadastro
- Experiência guiada para pessoas leigas, com passos visuais e textos de ajuda
- Abertura da OS com exatamente 3 fotos obrigatórias da igreja/material/problema
- Acompanhamento público por protocolo/código curto + telefone
- Cadastro automático e busca de igrejas pelo código
- Resposta pública do pastor quando a equipe solicita ajustes
- Bloqueio de OS duplicada aberta para a mesma igreja
- Gestão interna de igrejas por código, polo, área e pastor
- Registro interno de parecer técnico, pedido de ajustes e código OS/COMBENS
- Orçamentos internos por OS para montar o pacote de abertura COMBENS
- PDF “Pacote COMBENS” com dados da OS, evidências e orçamentos
- Checklist técnico persistente, anexos internos e PDF individual da OS
- Checklist obrigatório antes de aprovar para COMBENS
- Links manuais de WhatsApp com mensagem pronta e logs preparados para integração futura
- SLA/tempo parado, ranking de igrejas e exportação CSV compatível com Excel
- Templates rápidos de parecer e pedido de ajustes
- Painel administrativo em formato de centro de operação
- Painel administrativo com guia rápido e próximo passo recomendado por OS
- Tela de análise da OS com resumo essencial, dados recolhíveis e ações guiadas
- Central de notificações com envio manual por WhatsApp
- Tela de auditoria para rastrear ações do sistema
- Painel administrativo para `revisor` e `admin`
- Cadastro interno de usuários com aprovação manual
- Upload protegido com validação de tipo e tamanho de arquivo
- Imagens, PDFs de orçamento/anexos e PDFs gerados salvos também no MySQL
- Relatórios com filtros e exportação em PDF premium para controle operacional
- Logs de auditoria para ações importantes
- Interface EJS server-rendered, simples de hospedar e manter

## Stack

| Camada | Tecnologia |
| --- | --- |
| Backend | Node.js, Express |
| Views | EJS |
| Banco de dados | MySQL |
| Autenticação | express-session, bcrypt |
| Uploads | multer |
| Segurança | helmet, csurf, cookie httpOnly |
| PDF | PDFKit |

## Fluxo Principal - OS Sonorização

1. O pastor acessa `/os/nova` ou a página inicial do sistema.
2. Preenche dados da igreja, pastor, contato, polo, área e necessidade de som.
3. Anexa exatamente 3 fotos obrigatórias: igreja/ambiente, material/equipamento e problema/defeito.
4. O sistema gera um protocolo interno no formato `OS-AAAA-...`.
5. O sistema também gera um código público curto no formato `OS-1234` para acompanhamento.
6. O sistema bloqueia nova OS se já houver uma OS aberta para a mesma igreja.
7. A equipe interna acessa o painel admin/revisor, analisa as fotos, salva checklist e registra parecer.
8. A equipe interna cadastra os orçamentos obtidos para aquela OS, com fornecedor, valor, descrição, arquivo e orçamento recomendado.
9. O sistema gera o PDF “Pacote COMBENS” com dados da OS, evidências e orçamentos para apoiar a abertura no portal do Presbitério.
10. Para aprovar para COMBENS, o checklist técnico precisa estar completo.
11. A equipe pode pedir ajustes; nesse caso, o pastor responde pelo próprio portal com mensagem e anexos complementares.
12. A equipe aprova para COMBENS, marca envio ao Presbitério, registra o código oficial OS/COMBENS, conclui ou indefere.
13. O pastor acompanha em `/os/acompanhar` usando protocolo ou código curto + telefone.

## Estrutura

```text
src/
  app.js                 # Bootstrap do Express
  db.js                  # Pool MySQL
  middleware/            # Autenticação e upload
  routes/                # Rotas de auth, usuário, admin, OS e arquivos
  utils/                 # Formatação, validações e helpers
  views/                 # Templates EJS
  public/                # CSS e JS do frontend
scripts/
  migrations/            # Migrações manuais para banco existente
  seed-admin.js          # Seed do admin inicial
  create-user.js         # Criação manual de usuários
docs/                    # Planos, histórico e status do projeto
schema.sql               # Estrutura do banco MySQL
```

## Publicação pelo GitHub

Repositório `IsaqueAlvesss/pedidos-icmpe`, branch `main`, arquivo `compose.dokploy.yaml`. O código enviado por commit e push é reconstruído na VPS quando o Auto Deploy está configurado. Consulte [a operação da VPS](deploy/README.md). Banco e uploads persistem entre publicações; mudanças de estrutura do banco precisam de migrações próprias.

## Como Rodar Localmente

Requisitos:

- Node.js 18+
- MySQL 8+ ou MariaDB compatível

Instale as dependências:

```bash
npm install
```

Crie o banco e as tabelas:

```bash
mysql -u root -p < schema.sql
```

Configure as variáveis de ambiente:

```bash
copy .env.example .env
```

Edite o arquivo `.env` com os dados do seu MySQL:

```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=pedidos_icmpe
DB_USER=root
DB_PASS=sua_senha
DB_CHARSET=utf8mb4
SESSION_SECRET=troque-por-uma-chave-grande-e-segura
APP_PORT=3000
APP_URL=http://localhost:3000
```

Crie o admin inicial:

```bash
npm run seed:admin
```

Inicie o servidor:

```bash
npm run dev
```

Acesse:

```text
http://localhost:3000
```

Para acesso interno da equipe:

```text
http://localhost:3000/login
```

## Rotas Principais

```text
GET  /os/nova             Formulário público de OS Sonorização
POST /os                  Cria OS Sonorização
GET  /os/igrejas/:code    Consulta pública de igreja por código
GET  /os/acompanhar       Acompanhamento público
POST /os/acompanhar       Consulta por protocolo/código curto + telefone
POST /os/acompanhar/responder
                           Resposta pública a pedido de ajustes
GET  /admin/dashboard     Dashboard admin/revisor
GET  /admin/requests      Fila de OS Sonorização
GET  /admin/requests/:id  Análise, parecer e COMBENS
GET  /admin/requests/:id/pdf
                           PDF individual da OS
GET  /admin/requests/:id/combens-package
                           PDF do pacote COMBENS com orçamentos
POST /admin/requests/:id/combens-budgets
                           Cadastra orçamento interno COMBENS
POST /admin/requests/:id/combens-budgets/:budgetId/recommend
                           Marca orçamento recomendado
POST /admin/requests/:id/combens-budgets/:budgetId/delete
                           Remove orçamento interno COMBENS
POST /admin/requests/:id/attachments
                           Observações/anexos internos
GET  /admin/churches       Gestão interna de igrejas
POST /admin/churches       Cria/atualiza igreja
GET  /admin/notifications  Central de notificações
POST /admin/notifications/:id/mark-sent
                           Marca notificação como enviada manualmente
GET  /admin/audit          Auditoria administrativa
GET  /admin/reports       Relatórios administrativos
GET  /admin/reports/csv   Exportação CSV compatível com Excel
```

## Migração Para Banco Existente

Se o banco já existe, rode as migrações abaixo no phpMyAdmin ou cliente MySQL:

```text
scripts/migrations/2026-06-23-os-sonorizacao-base.sql
scripts/migrations/2026-06-23-os-sonorizacao-principal.sql
scripts/migrations/2026-06-23-melhorias-operacionais-os.sql
scripts/migrations/2026-06-24-evolucao-completa-os-sonorizacao.sql
scripts/migrations/2026-06-24-arquivos-no-banco.sql
scripts/migrations/2026-06-24-orcamentos-combens-os.sql
```

A primeira adiciona os campos operacionais da OS. A segunda padroniza o fluxo para `OS_SONORIZACAO`.
A terceira adiciona código público, cadastro de igrejas, respostas do pastor, checklist, logs de notificação e histórico operacional.
A quarta adiciona gravidade, link de vídeo/evidência, contato/status de igrejas e campos de notificação.
A quinta adiciona armazenamento binário dos arquivos no banco e a tabela de PDFs gerados.
A sexta adiciona orçamentos internos COMBENS, os status `ORCAMENTANDO` e `PRONTA_PARA_COMBENS`, e o PDF `combens_package_pdf`.

Para copiar arquivos antigos do disco para o banco:

```bash
npm run backfill:files
```

Observação: como os arquivos passam a ser gravados em `LONGBLOB`, confirme se o MySQL permite pacotes maiores que o limite de upload usado pelo sistema. Em produção, ajuste `max_allowed_packet` se necessário.

## Scripts

```bash
npm start
```

Executa a aplicação em modo normal.

```bash
npm run dev
```

Executa com `nodemon` para desenvolvimento.

```bash
npm run seed:admin
```

Cria o usuário administrador inicial.

```bash
npm run create:user -- joao "Joao Silva" senha123 membro
```

Cria usuários manualmente com role `membro`, `revisor` ou `admin`.

```bash
npm run backfill:files
```

Preenche `request_files.file_data` com arquivos já existentes em `uploads/orcamentos` e `uploads/anexos`.

## Acessos Iniciais

Depois de executar `npm run seed:admin`, o sistema cria:

```text
Usuário: admin
Senha: admin123
```

Troque essa senha antes de usar em qualquer ambiente público.

## Segurança

- Senhas com hash usando `bcrypt`
- Sessões persistidas no MySQL
- Cookies `httpOnly`
- CSRF em formulários comuns
- Headers de segurança com `helmet`
- Downloads protegidos por permissão
- Uploads fora da pasta pública da aplicação
- `.env` ignorado pelo Git

## Deploy

Para produção, configure as variáveis no ambiente da hospedagem:

```env
NODE_ENV=production
DB_HOST=seu-host-mysql
DB_PORT=3306
DB_NAME=seu-banco
DB_USER=seu-usuario
DB_PASS=sua-senha
SESSION_SECRET=uma-chave-longa-e-segura
APP_PORT=3000
APP_URL=https://seu-dominio.com
```

Em VPS, uma opção simples é usar `pm2`:

```bash
npm install --production
npm install -g pm2
pm2 start src/app.js --name os-sonorizacao-icmpe
pm2 save
```

Depois, configure Nginx ou Apache como reverse proxy para a porta definida em `APP_PORT`.




## Planejamento de prioridades (dezembro de 2026)

Na análise do pedido, a equipe pode salvar ano, semestre e uma mensagem pública de até 4.000 caracteres. O período e a mensagem aparecem no acompanhamento do pastor; as notas internas continuam separadas.

A aba **Prioridades** reúne OS de sonorização aprovadas ainda não concluídas: urgências de qualquer ano, 1º semestre, 2º semestre e planejamento a definir. O filtro inicia em 2027. O relatório PDF usa o mesmo recorte e destaca urgências, gravidade alta/crítica, planejamento indefinido e pedidos sem atualização há 30 dias. O planejamento é uma previsão, não uma data garantida.

Para bancos existentes, aplique uma vez `scripts/migrations/2026-12-04-planejamento-prioridades.sql` após as migrações anteriores (incluindo necessidade da igreja). Nenhuma migração é executada automaticamente.

Na seção Fotos da OS, **Baixar foto** salva o arquivo original para anexar ao COMBENS; abrir/ampliar a foto continua disponível. Os downloads exigem acesso autorizado.
