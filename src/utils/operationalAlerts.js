const kinds = ['OS_SONORIZACAO', 'PRE_OS_SONORIZACAO'];
async function operationalAlerts(pool) {
  const conditions = {
    new: "r.status IN ('ABERTA','PENDENTE')",
    replies: `EXISTS (SELECT 1 FROM request_updates p WHERE p.request_id = r.id AND p.author_type = 'pastor'
      AND NOT EXISTS (SELECT 1 FROM request_updates s WHERE s.request_id = r.id AND s.author_type IN ('admin','revisor') AND s.id > p.id)
      AND NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.request_id = r.id AND a.action = 'ACK_PASTOR_RESPONSE'
        AND CAST(JSON_UNQUOTE(JSON_EXTRACT(a.meta_json, '$.response_id')) AS UNSIGNED) >= p.id))`,
    stalled: 'r.updated_at < DATE_SUB(NOW(), INTERVAL 30 DAY)'
  };
  const groups = await Promise.all(Object.entries(conditions).map(async ([key, condition]) => {
    const [rows] = await pool.query(`SELECT r.id, r.public_code, r.protocol, r.church_name, r.church_code, r.status, r.updated_at,
      TIMESTAMPDIFF(DAY, r.updated_at, NOW()) AS days_waiting, COUNT(*) OVER() AS total_alerts
      FROM requests r WHERE r.os_kind IN (?, ?) AND r.status NOT IN ('CONCLUIDA','RECUSADO') AND ${condition}
      ORDER BY r.updated_at ASC, r.id ASC LIMIT 50`, kinds);
    return [key, { total: Number(rows[0]?.total_alerts) || 0, rows }];
  }));
  return Object.fromEntries(groups);
}
module.exports = { operationalAlerts };
