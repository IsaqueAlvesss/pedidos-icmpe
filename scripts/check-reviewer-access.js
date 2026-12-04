// Confere as permissões com os middlewares reais, sem acessar o banco real.
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
let role = 'revisor';
const changes = [];
const pdf = Buffer.from('%PDF-teste');
const query = async (sql, params) => {
  if (sql.includes('FROM users')) return [[{ id: 7, name: 'Equipe', role, is_active: 1 }]];
  if (sql.includes('FROM generated_documents')) return [[{ document_type: 'reports_pdf', filename: 'relatorio.pdf', mime_type: 'application/pdf', file_data: pdf }]];
  if (sql.startsWith('SELECT id FROM requests')) return [[{ id: 42 }]];
  if (sql.startsWith('UPDATE requests SET planning_year')) changes.push(params);
  return [[]];
};
const db = { query, getConnection: async () => ({ query, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {} }) };
require.cache[require.resolve('../src/db')] = { exports: db };
require.cache[require.resolve('../src/utils/schemaFeatures')] = { exports: { hasColumn: async () => true, hasTable: async () => true } };
const admin = require('../src/routes/admin');
const priorities = require('../src/routes/priorities');
function fixture() {
  const out = { allowed: false };
  const req = { params: { id: '42' }, session: { user: { id: 7, name: 'Equipe', role, is_active: true } }, flash: () => {} };
  const res = {
    locals: {}, status: code => { out.status = code; return res; }, send: value => { out.sent = value; },
    redirect: url => { out.redirect = url; }, setHeader: () => {}
  };
  return { req, res, out };
}
function route(router, url, method = 'get') {
  const found = router.stack.find(layer => layer.route && layer.route.path === url && layer.route.methods[method]);
  assert(found, 'Rota ausente: ' + url);
  return found.route.stack;
}
async function checkGuard(stack, allowed) {
  const f = fixture();
  await stack[0].handle(f.req, f.res, () => { f.out.allowed = true; });
  assert.equal(f.out.allowed, allowed, role + ': permissão inesperada');
  if (!allowed) assert.equal(f.out.status, 403);
  return f;
}
async function main() {
  const reports = ['/admin/reports', '/admin/reports/pdf', '/admin/reports/csv', '/admin/reports/mensal', '/admin/documents/:id/download'];
  for (role of ['admin', 'revisor', 'membro']) {
    for (const url of reports) await checkGuard(route(admin, url), role !== 'membro');
    for (const url of ['/admin/users', '/admin/audit']) await checkGuard(route(admin, url), role === 'admin');
    await checkGuard(route(priorities, '/admin/requests/:id/planning', 'post'), role !== 'membro');
  }
  role = 'revisor';
  const download = route(admin, '/admin/documents/:id/download');
  const file = await checkGuard(download, true);
  await download.at(-1).handle(file.req, file.res);
  assert.deepEqual(file.out.sent, pdf, 'Revisor deve baixar relatórios já gerados');

  const planning = route(priorities, '/admin/requests/:id/planning', 'post');
  for (const semester of ['1', '2']) {
    const f = await checkGuard(planning, true);
    f.req.body = { planning_year: '2027', planning_semester: semester, public_technical_note: 'Prioridade definida pela equipe' };
    await planning.at(-1).handle(f.req, f.res);
    assert.equal(f.out.redirect, '/admin/requests/42#planejamento');
  }
  assert.deepEqual(changes.map(params => params.slice(0, 2)), [[2027, 1], [2027, 2]]);
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/partials/sidebar.ejs'), {
    currentUser: { name: 'Revisor', role: 'revisor' }, isAdmin: false, currentPath: '/admin/reports', navCounts: {}, csrfToken: 'test'
  });
  assert(html.includes('href="/admin/reports"'));
  assert(html.includes('href="/admin/priorities"'));
  assert(!html.includes('href="/admin/users"'));
  assert(!html.includes('href="/admin/audit"'));
  console.log('OK: revisor acessa relatórios/PDF/CSV/mensal, baixa PDFs salvos e define 1º/2º semestre; equipe e auditoria continuam exclusivas do admin. Sem acesso ao banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
