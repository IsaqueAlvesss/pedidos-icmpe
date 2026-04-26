# Pedidos ICM PE

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-111111?style=for-the-badge&logo=express&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8%2B-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![EJS](https://img.shields.io/badge/EJS-Server%20Rendered-B4CA65?style=for-the-badge)

Sistema web para gerenciamento de solicitações de materiais, com cadastro de membros, envio obrigatório de orçamentos, revisão administrativa, catalogação e relatórios em PDF.

Este projeto foi desenvolvido como uma aplicação full-stack server-rendered, com foco em fluxo real de aprovação, segurança básica de formulários e uma interface administrativa objetiva para uso operacional.

## Destaques

- Autenticação por sessão com perfis `membro`, `revisor` e `admin`
- Cadastro público de membros com aprovação manual
- Criação de solicitações com 3 orçamentos obrigatórios
- Upload protegido com validação de tipo e tamanho de arquivo
- Painel administrativo com revisão, aprovação e recusa
- Geração automática de código de catálogo
- Catálogo de solicitações aprovadas
- Relatórios com filtros e exportação em PDF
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

## Fluxo Principal

1. O membro cria uma conta e aguarda aprovação.
2. Admin ou revisor aprova o usuário.
3. O membro cria uma solicitação e envia no mínimo 3 orçamentos.
4. O revisor/admin analisa a solicitação.
5. A solicitação pode ser aprovada ou recusada.
6. Ao aprovar, o sistema gera um código de catálogo.
7. Admin acompanha catálogo e relatórios.

## Estrutura

```text
src/
  app.js                 # Bootstrap do Express
  db.js                  # Pool MySQL
  middleware/            # Autenticação e upload
  routes/                # Rotas de auth, usuário, admin e arquivos
  utils/                 # Formatação, validações e helpers
  views/                 # Templates EJS
  public/                # CSS e JS do frontend
scripts/                 # Scripts de seed e criação de usuário
docs/                    # Planos, histórico e status do projeto
schema.sql               # Estrutura do banco MySQL
```

## Como Rodar Localmente

Requisitos:

- Node.js 18+
- MySQL 8+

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

## Acessos Iniciais

Depois de executar `npm run seed:admin`, o sistema cria:

```text
Usuário: admin
Senha: admin123
```

Troque essa senha antes de usar em qualquer ambiente público.

## Segurança

O projeto aplica medidas essenciais para um sistema administrativo:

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
pm2 start src/app.js --name pedidos-icmpe
pm2 save
```

Depois, configure Nginx ou Apache como reverse proxy para a porta definida em `APP_PORT`.

## Observações Para Portfólio

Este repositório demonstra:

- Modelagem relacional com MySQL
- Rotas separadas por responsabilidade
- Controle de acesso por perfil
- Validação de formulários e arquivos
- Interface administrativa server-rendered
- Exportação de relatórios em PDF
- Organização de documentação técnica em `docs/`

## Licença

Projeto publicado para fins de estudo e portfólio. Ajuste a licença conforme a finalidade de uso.
