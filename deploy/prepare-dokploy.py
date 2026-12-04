"""Copia credenciais existentes para os arquivos privados do serviço Dokploy."""
import os
import base64
import subprocess
from pathlib import Path

os.umask(0o077)
values = dict(line.split('=', 1) for line in Path('/opt/pedidos-icmpe/.env').read_text().splitlines() if '=' in line)
target = Path('/etc/dokploy/compose/pedidos-icmpe-xmtyni/files')
target.mkdir(parents=True, exist_ok=True)
db = {'MYSQL_ROOT_PASSWORD': values['MYSQL_ROOT_PASSWORD'], 'MYSQL_DATABASE': 'pedidos_icmpe',
      'MYSQL_USER': 'pedidos_app', 'MYSQL_PASSWORD': values['DB_PASS'], 'TZ': 'America/Fortaleza'}
app = {'NODE_ENV': 'production', 'DB_HOST': 'db', 'DB_PORT': '3306', 'DB_NAME': 'pedidos_icmpe',
       'DB_USER': 'pedidos_app', 'DB_PASS': values['DB_PASS'], 'SESSION_SECRET': values['SESSION_SECRET'],
       'APP_PORT': '3000', 'APP_URL': 'https://sonorizacaoicmpe.isaquealvess.com', 'TZ': 'America/Fortaleza'}
public_key = subprocess.check_output(['docker', 'exec', 'sonorizacaoicmpe-db', 'cat', '/var/lib/mysql/public_key.pem'])
app['DB_SERVER_PUBLIC_KEY_BASE64'] = base64.b64encode(public_key).decode('ascii')
for name, content in [('db.env', db), ('app.env', app)]:
    (target / name).write_text(''.join(key + '=' + value + '\n' for key, value in content.items()))
print('Arquivos privados preparados com as credenciais existentes. Nenhuma senha foi alterada.')
