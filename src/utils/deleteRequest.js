const path = require('path');
const fs = require('fs/promises');

// A exclusão no disco só começa depois de confirmar a transação no banco.
async function deleteRequest(pool, id, confirmation, userId, uploadsRoot) {
  const connection = await pool.getConnection();
  let files = [];
  let request;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query('SELECT id, public_code, protocol, church_name FROM requests WHERE id = ? FOR UPDATE', [id]);
    request = rows[0];
    if (!request) throw new Error('REQUEST_NOT_FOUND');
    const code = String(request.public_code || request.protocol || request.id);
    if (String(confirmation || '').trim() !== code) throw new Error('CONFIRMATION_REQUIRED');
    [files] = await connection.query('SELECT stored_name, file_type FROM request_files WHERE request_id = ?', [id]);
    await connection.query('DELETE FROM generated_documents WHERE request_id = ?', [id]);
    await connection.query('DELETE FROM notification_logs WHERE request_id = ?', [id]);
    // Anexos, atualizações e anotações seguem as chaves ON DELETE CASCADE.
    // O cadastro da igreja e seu histórico de manutenção são preservados.
    await connection.query('DELETE FROM requests WHERE id = ?', [id]);
    await connection.query('INSERT INTO audit_logs (user_id, action, meta_json) VALUES (?, ?, ?)',
      [userId, 'REQUEST_DELETED', JSON.stringify({ request_id: id, code, church_name: request.church_name })]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  for (const file of files) {
    const name = String(file.stored_name || '');
    // Não aceitar caminhos vindos do banco como nomes de arquivos.
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) continue;
    const directory = file.file_type === 'anexo' ? 'anexos' : 'orcamentos';
    try {
      await fs.unlink(path.join(uploadsRoot, directory, name));
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Falha ao limpar anexo do pedido apagado:', id, error.code);
    }
  }
  return request;
}

module.exports = { deleteRequest };
