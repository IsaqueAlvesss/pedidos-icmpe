const pool = require('../db');

async function logNotification({
  requestId,
  event,
  recipient,
  message,
  channel = 'system',
  status = 'queued'
}) {
  if (!requestId || !event || !message) return;

  try {
    await pool.query(
      `INSERT INTO notification_logs
       (request_id, channel, event, recipient, message, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [requestId, channel, event, recipient || null, message, status]
    );
  } catch (err) {
    // O log de notificacao nao pode interromper o fluxo principal da OS.
    console.error('Falha ao registrar notificacao:', err.message);
  }
}

module.exports = {
  logNotification
};
