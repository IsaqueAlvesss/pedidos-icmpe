import os
from pathlib import Path
import subprocess

env = dict(os.environ)
env['ADMIN_INITIAL_PASSWORD'] = Path('/root/pedidos-icmpe-admin-password').read_text().strip()
container = env.get('APP_CONTAINER', 'pedidos-icmpe-app-1')
subprocess.run(['docker', 'cp', 'deploy/smoke-test.js', container + ':/tmp/pedidos-smoke-test.js'], check=True)
subprocess.run(['docker', 'exec', '-i', '-e', 'ADMIN_INITIAL_PASSWORD',
                container, 'node', '/tmp/pedidos-smoke-test.js'], env=env, check=True)
