const assert = require('node:assert/strict');
const ejs = require('ejs');
const path = require('node:path');
let role = 'admin', duplicate = false, missing = false;
const calls = [];
const old = { id: 2, name: 'Nome anterior', username: 'antigo', phone: null, role: 'admin' };
const query = async (sql, params) => {
  calls.push({ sql, params });
  if (sql.startsWith('SELECT id, name, role, is_active')) return [[{ id: 1, name: 'Admin', role, is_active: 1 }]];
  if (sql.startsWith('SELECT id, name, username')) return [missing ? [] : [old]];
  if (sql.startsWith('UPDATE users') && duplicate) throw Object.assign(new Error(), { code: 'ER_DUP_ENTRY' });
  return [[]];
};
require.cache[require.resolve('../src/db')] = { exports: { query, getConnection: async () => ({
  query, beginTransaction: async () => calls.push('begin'), commit: async () => calls.push('commit'), rollback: async () => calls.push('rollback'), release: () => calls.push('release')
}) } };
const router = require('../src/routes/admin');
const get = router.stack.find(l => l.route?.path === '/admin/users/:id/edit' && l.route.methods.get).route.stack;
const post = router.stack.find(l => l.route?.path === '/admin/users/:id/edit' && l.route.methods.post).route.stack;
function fixture(id = '2') {
  const result = {};
  const req = { params: { id }, session: { user: { id: 1, role, name: 'Admin' } }, body: { name: 'Novo nome', username: 'novo.login', phone: '81999999999', role: 'revisor' }, flash: (kind, message) => { result[kind] = message; } };
  const res = { locals: {}, status: code => { result.status = code; return res; }, send: () => {}, redirect: target => { result.redirect = target; }, render: (view, data) => { result.data = data; } };
  return { req, res, result };
}
async function main() {
  for (role of ['admin', 'revisor', 'membro']) for (const stack of [get, post]) {
    const f = fixture(); let allowed = false;
    await stack[0].handle(f.req, f.res, () => { allowed = true; });
    assert.equal(allowed, role === 'admin');
  }
  role = 'admin'; calls.length = 0;
  let f = fixture(); await post.at(-1).handle(f.req, f.res);
  assert(calls.includes('commit'));
  assert(calls.some(c => c.sql?.startsWith('UPDATE users') && c.params[1] === 'novo.login'));
  assert(calls.some(c => c.params?.includes('EDIT_USER')));
  assert(!calls.some(c => c.sql?.includes('password_hash')));
  calls.length = 0; duplicate = true;
  f = fixture(); await post.at(-1).handle(f.req, f.res);
  assert(calls.includes('rollback')); assert(!calls.includes('commit')); assert.match(f.result.error, /já está/);
  duplicate = false; calls.length = 0;
  f = fixture('1'); await post.at(-1).handle(f.req, f.res);
  assert.match(f.result.error, /própria permissão/); assert.equal(calls.length, 0);
  f.req.body.role = 'admin'; await post.at(-1).handle(f.req, f.res);
  assert.equal(f.req.session.user.username, 'novo.login');
  calls.length = 0; f = fixture(); f.req.body.username = 'invalid login'; await post.at(-1).handle(f.req, f.res); assert.equal(calls.length, 0);
  missing = true; f = fixture(); await get.at(-1).handle(f.req, f.res); assert.equal(f.result.status, 404);
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/admin/user-edit.ejs'), { account: { ...old, name: '<script>teste</script>' }, title: 'Editar', currentUser: { id: 1, name: 'Admin', role: 'admin' }, isAdmin: true, currentPath: '/admin/users', navCounts: {}, csrfToken: 'test', flash: {} });
  assert(html.includes('&lt;script&gt;teste&lt;/script&gt;')); assert(!html.includes('<script>teste</script>'));
  console.log('OK: edição exclusiva do admin, login duplicado, rollback, auditoria, validação, proteção do próprio papel e senha preservada. Sem banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
