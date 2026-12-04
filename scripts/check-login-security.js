const assert = require('node:assert/strict');
let match = true;
require.cache[require.resolve('../src/db')] = { exports: { query: async () => [[{ id: 7, username: 'admin', name: 'Admin', role: 'admin', is_active: 1, password_hash: 'mock' }]] } };
require.cache[require.resolve('bcrypt')] = { exports: { compare: async () => match } };
const router = require('../src/routes/auth');
const login = router.stack.find(layer => layer.route?.path === '/login' && layer.route.methods.post).route.stack.at(-1).handle;
async function main() {
  const calls = [];
  const req = { body: { username: 'admin', password: 'mock' }, flash: () => {}, session: { regenerate: callback => {
    calls.push('regenerate');
    req.session = { save: callback => { calls.push('save'); callback(); } };
    callback();
  } } };
  const res = { redirect: target => calls.push(target) };
  await login(req, res);
  assert.deepEqual(calls, ['regenerate', 'save', '/admin/dashboard']);
  assert.equal(req.session.user.id, 7);
  match = false;
  calls.length = 0;
  await login(req, res);
  assert.deepEqual(calls, ['/login']);
  console.log('OK: login renova a sessão antes de autenticar, aguarda gravação e rejeita senha incorreta. Sem banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
