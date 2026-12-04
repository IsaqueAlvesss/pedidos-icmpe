# VPS — pedidos-icmpe

Destino: `/opt/pedidos-icmpe`, Ubuntu com Docker Compose e rede externa `dokploy-network`.
O sistema agora é gerenciado no Dokploy, no projeto **Sonorizacao ICM PE**, serviço **Portal e MySQL**.
Projeto: https://painel.isaquealvess.com/dashboard/project/nWIdxWonhezvqBauYTdnF/environment/RmOgc78MI8SDCMgAh8wRf
Identificador do Compose: `pedidos-icmpe-xmtyni`.
O `compose.yaml` na raiz registra a primeira instalação. Não o iniciar novamente: os containers antigos estão parados para evitar dois MySQL no mesmo volume.
O Traefik existente recebe somente um arquivo novo em `/etc/dokploy/traefik/dynamic/pedidos-icmpe.yml`.

## Primeira instalação

Enviar o código sem `.env`, `node_modules` ou uploads locais. No diretório do projeto:

```sh
python3 deploy/initialize-secrets.py
docker compose up -d --build --wait --wait-timeout 240
python3 deploy/create-admin.py
```

O schema completo é importado automaticamente apenas no volume MySQL vazio.
Não aplicar as migrações antigas depois de importar esse schema.
O banco existente na hospedagem anterior não é usado nem alterado.
Senha inicial e instruções em `/root/pedidos-icmpe-acesso.txt` (acesso restrito).

## Domínio

Criar registro A `sonorizacaoicmpe.isaquealvess.com` para `179.198.122.182`.
Depois que o DNS apontar corretamente, instalar `deploy/traefik.yml` no diretório dinâmico do Traefik.
O proxy emite o certificado Let's Encrypt. O app usa cookies seguros e precisa de HTTPS.

## Operação

```sh
cd /opt/pedidos-icmpe
docker compose -p pedidos-icmpe-xmtyni -f /etc/dokploy/compose/pedidos-icmpe-xmtyni/code/compose.dokploy.yaml ps
docker logs --tail 100 sonorizacaoicmpe-app
bash deploy/backup.sh
```

## Publicação pelo GitHub

Repositório: `IsaqueAlvesss/pedidos-icmpe`, branch `main`.
Compose Path no Dokploy: `./compose.dokploy.yaml`.
O Compose da raiz constrói a imagem a partir do Dockerfile do commit recebido. O serviço usa o provedor GitHub, a integração já existente `Dokploy-2026-08-10-atca56`, gatilho `On Push` e Auto Deploy ativado.
Integração verificada com um push real: o Dokploy baixou o commit, reconstruiu a aplicação e os testes autenticados de painel, prioridades e relatórios passaram. HTTPS público e backup também foram verificados.
Ao enviar um commit para `main`, o Dokploy baixa o código e reconstrói a aplicação. Editar um arquivo somente no computador não publica: é necessário fazer commit e push.
O banco e os uploads permanecem nos volumes externos. Alterações na estrutura do banco exigem migrações específicas; os SQLs antigos não devem ser executados automaticamente a cada publicação.
O Compose Raw anterior (`deploy/dokploy-compose.yaml`) fica apenas como referência da transição. A produção deve usar `compose.dokploy.yaml` na raiz.

O serviço no painel usa os volumes externos `pedidos-icmpe_mysql_data` e `pedidos-icmpe_uploads`, e os arquivos privados `../files/app.env` e `../files/db.env`. Esses arquivos ficam fora do diretório `code`, preservados durante o clone. As credenciais não são enviadas ao GitHub. A chave pública RSA do próprio MySQL é fixada em `DB_SERVER_PUBLIC_KEY_BASE64`; o store de sessões compartilha o pool autenticado da aplicação.
Os backups continuam agendados em `/etc/cron.d/pedidos-icmpe-backup`; `deploy/runtime.env` aponta para os containers gerenciados pelo Dokploy.

O banco e os uploads têm volumes persistentes. Não usar `docker compose down -v`.
Backups locais ficam em `/var/backups/pedidos-icmpe`, com retenção de 14 dias.
Eles precisam também ser copiados para um destino fora da VPS para cobrir perda do servidor.
As senhas do MySQL e da sessão ficam no `.env` remoto, que não deve ser versionado.
