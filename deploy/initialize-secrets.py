"""Executar na VPS, dentro de /opt/pedidos-icmpe. Nunca imprime senhas."""
import os
from pathlib import Path
import secrets

os.umask(0o077)
env = Path('.env')
if not env.exists():
    env.write_text(
        'MYSQL_ROOT_PASSWORD=' + secrets.token_hex(32) + '\n'
        'DB_PASS=' + secrets.token_hex(32) + '\n'
        'SESSION_SECRET=' + secrets.token_hex(48) + '\n', encoding='utf-8')
    print('Credenciais novas do banco e da sessão criadas.')
admin_file = Path('/root/pedidos-icmpe-admin-password')
if not admin_file.exists():
    admin_file.write_text(secrets.token_urlsafe(24), encoding='utf-8')
    Path('/root/pedidos-icmpe-acesso.txt').write_text(
        'Site: https://sonorizacaoicmpe.isaquealvess.com\n'
        'Login: https://sonorizacaoicmpe.isaquealvess.com/login\n'
        'Usuário: admin\nSenha inicial: ' + admin_file.read_text() + '\n'
        'Troque a senha no perfil após entrar.\n', encoding='utf-8')
    print('Senha inicial aleatória do administrador criada em arquivo protegido.')
