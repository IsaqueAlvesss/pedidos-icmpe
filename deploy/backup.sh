#!/usr/bin/env bash
set -euo pipefail
umask 077
cd /opt/pedidos-icmpe
backup_dir=/var/backups/pedidos-icmpe
mkdir -p "$backup_dir"
stamp=$(date +%Y%m%d-%H%M%S)
if [[ -f deploy/runtime.env ]]; then source deploy/runtime.env; fi
db_container=${DB_CONTAINER:-pedidos-icmpe-db-1}
app_container=${APP_CONTAINER:-pedidos-icmpe-app-1}
docker exec "$db_container" sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump -u"$MYSQL_USER" --single-transaction --no-tablespaces "$MYSQL_DATABASE"' | gzip > "$backup_dir/$stamp-database.sql.gz"
docker exec "$app_container" tar -czf - -C /app/uploads . > "$backup_dir/$stamp-uploads.tar.gz"
find "$backup_dir" -maxdepth 1 -type f -name '*-database.sql.gz' -mtime +14 -delete
find "$backup_dir" -maxdepth 1 -type f -name '*-uploads.tar.gz' -mtime +14 -delete
echo "Backup concluído: $stamp"
