#!/usr/bin/env bash
set -euo pipefail
# Mantém as portas publicadas de outros projetos; a porta 5432 exige revisão separada.
test "$(docker node ls --format '{{.ID}}' | wc -l)" -eq 1
ufw default deny incoming
ufw default allow outgoing
ufw default allow routed
ufw limit 22/tcp
for port in 80 443 3000 8055 8080 5432; do ufw allow "$port/tcp"; done
ufw allow 443/udp
# O Swarm tem um único nó: suas portas internas não precisam de acesso pela Internet.
ufw deny in on eth0 to any port 2377 proto tcp
ufw deny in on eth0 to any port 7946 proto tcp
ufw deny in on eth0 to any port 7946 proto udp
ufw deny in on eth0 to any port 4789 proto udp
cat > /etc/ssh/sshd_config.d/00-icm-security.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
EOF
sshd -t
ufw --force enable
systemctl reload ssh
sshd -T | grep -E '^(passwordauthentication|kbdinteractiveauthentication|permitrootlogin|maxauthtries) '
ufw status
