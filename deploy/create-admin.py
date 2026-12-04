"""Cria o admin com a senha protegida; não altera um administrador existente."""
import os
from pathlib import Path
import subprocess

env = dict(os.environ)
env['ADMIN_INITIAL_PASSWORD'] = Path('/root/pedidos-icmpe-admin-password').read_text().strip()
subprocess.run(['docker', 'compose', 'exec', '-T', '-e', 'ADMIN_INITIAL_PASSWORD',
                'app', 'node', 'scripts/seed-admin.js'], env=env, check=True)
