const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { deleteRequest } = require('../src/utils/deleteRequest');

async function main() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'icm-delete-'));
  await fs.mkdir(path.join(root, 'anexos'));
  const photo = path.join(root, 'anexos', 'photo.jpg');
  await fs.writeFile(photo, 'test');
  const outside = path.join(root, 'keep.txt');
  await fs.writeFile(outside, 'keep');
  const calls = [];
  let fail = false;
  let missing = false;
  const connection = {
    beginTransaction: async () => calls.push('begin'),
    query: async (sql, params) => {
      calls.push(sql);
      if (sql.startsWith('SELECT id,')) return [missing ? [] : [{ id: 42, public_code: 'OS0042', church_name: 'Igreja' }]];
      if (sql.startsWith('SELECT stored_name')) return [[{ stored_name: 'photo.jpg', file_type: 'anexo' }, { stored_name: '../keep.txt', file_type: 'anexo' }]];
      if (fail && sql.startsWith('INSERT INTO audit_logs')) throw new Error('database failure');
      if (sql.startsWith('INSERT INTO audit_logs')) assert.equal(JSON.parse(params[2]).code, 'OS0042');
      return [[]];
    },
    commit: async () => { assert.equal(await fs.readFile(photo, 'utf8'), 'test'); calls.push('commit'); },
    rollback: async () => calls.push('rollback'), release: () => calls.push('release')
  };
  const pool = { getConnection: async () => connection, query: async () => [[{ id: 1, role: 'revisor', is_active: 1 }]] };
  require.cache[require.resolve('../src/db')] = { exports: pool };
  const router = require('../src/routes/admin');
  const route = router.stack.find(layer => layer.route?.path === '/admin/requests/:id/delete').route;
  assert(route.methods.post);
  let allowed = false;
  let status;
  await route.stack[0].handle({ session: { user: { id: 1, role: 'revisor' } } }, { locals: {}, status: code => { status = code; return { send: () => {} }; } }, () => { allowed = true; });
  assert.equal(allowed, false);
  assert.equal(status, 403);
  await assert.rejects(deleteRequest(pool, 42, 'wrong', 1, root), /CONFIRMATION_REQUIRED/);
  assert(!calls.some(sql => sql.startsWith('DELETE')));
  fail = true;
  await assert.rejects(deleteRequest(pool, 42, 'OS0042', 1, root), /database failure/);
  assert.equal(await fs.readFile(photo, 'utf8'), 'test');
  assert(!calls.includes('commit'));
  fail = false;
  missing = true;
  await assert.rejects(deleteRequest(pool, 42, 'OS0042', 1, root), /REQUEST_NOT_FOUND/);
  missing = false;
  await deleteRequest(pool, 42, 'OS0042', 1, root);
  await assert.rejects(fs.access(photo), { code: 'ENOENT' });
  assert.equal(await fs.readFile(outside, 'utf8'), 'keep');
  assert(calls.includes('DELETE FROM generated_documents WHERE request_id = ?'));
  assert(calls.includes('DELETE FROM notification_logs WHERE request_id = ?'));
  assert(calls.includes('commit'));
  await fs.unlink(outside);
  await fs.rmdir(path.join(root, 'anexos'));
  await fs.rmdir(root);
  console.log('OK: exclusão restrita ao admin, confirmação obrigatória, transação, rollback e limpeza segura após commit. Nenhum banco real acessado.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
