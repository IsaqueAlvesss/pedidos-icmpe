const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
let role = 'admin', latestResponse = 12;
const calls = [];
const request = { id: 42, church_name: 'Igreja de exemplo', church_code: '150168', public_code: 'OS-ABCDEF1234567890', protocol: 'OS-2026-EXEMPLO', created_at: new Date(), status: 'EM_ANALISE' };
const query = async (sql, params) => {
  calls.push({ sql, params });
  if (sql.includes('FROM users')) return [[{ id: 1, name: 'Equipe', role, is_active: 1 }]];
  if (sql.includes('COUNT(*) OVER()')) return [[{ ...request, total_alerts: 2 }]];
  if (sql.startsWith('SELECT MAX(id)')) return [[{ id: latestResponse }]];
  if (sql.includes('FROM requests')) return [[request]];
  return [[]];
};
const db = { query, getConnection: async () => ({ query, beginTransaction: async () => {}, commit: async () => calls.push('commit'), rollback: async () => calls.push('rollback'), release: () => {} }) };
require.cache[require.resolve('../src/db')] = { exports: db };
const admin = require('../src/routes/admin');
const os = require('../src/routes/os');
const { operationalAlerts } = require('../src/utils/operationalAlerts');
const route = (router, url, method = 'get') => router.stack.find(layer => layer.route?.path === url && layer.route.methods[method]).route.stack;
function fixture() {
  const result = {};
  const req = { params: { id: '42', protocol: request.protocol }, session: { user: { id: 1, role }, receipt: { id: 42, protocol: request.protocol } }, body: { response_id: '12' }, flash: (kind, message) => { result[kind] = message; } };
  const res = { locals: {}, status: code => { result.status = code; return res; }, send: data => { result.data = data; }, setHeader: () => {}, attachment: name => { result.filename = name; }, redirect: target => { result.redirect = target; }, render: (view, data) => { result.view = view; result.locals = data; } };
  return { req, res, result };
}
async function main() {
  const alerts = await operationalAlerts(db);
  assert.equal(alerts.replies.total, 2);
  assert(calls.some(c => c.sql?.includes('a.action = \'ACK_PASTOR_RESPONSE\'')));
  assert(calls.some(c => c.sql?.includes('INTERVAL 30 DAY')));
  assert(calls.every(c => !c.sql || c.sql.includes("NOT IN ('CONCLUIDA','RECUSADO')")));
  for (role of ['admin', 'revisor', 'membro']) for (const stack of [route(admin, '/admin/alerts'), route(admin, '/admin/requests/:id/ack-response', 'post')]) {
    const f = fixture(); let allowed = false;
    await stack[0].handle(f.req, f.res, () => { allowed = true; });
    assert.equal(allowed, role !== 'membro');
  }
  role = 'revisor'; calls.length = 0;
  let f = fixture(); await route(admin, '/admin/requests/:id/ack-response', 'post').at(-1).handle(f.req, f.res);
  assert(calls.includes('commit'));
  assert(calls.some(c => c.params?.includes('ACK_PASTOR_RESPONSE') && JSON.parse(c.params[3]).response_id === 12));
  latestResponse = 13; calls.length = 0;
  f = fixture(); await route(admin, '/admin/requests/:id/ack-response', 'post').at(-1).handle(f.req, f.res);
  assert(calls.includes('rollback')); assert(!calls.includes('commit')); assert.match(f.result.error, /mais recente/);
  const receipt = route(os, '/os/comprovante/:protocol').at(-1).handle;
  f = fixture(); delete f.req.session.receipt; calls.length = 0;
  await receipt(f.req, f.res); assert.equal(f.result.status, 403); assert.equal(calls.length, 0);
  f = fixture(); f.req.params.protocol = 'OTHER'; await receipt(f.req, f.res); assert.equal(f.result.status, 403);
  f = fixture(); await receipt(f.req, f.res); assert.equal(f.result.data.subarray(0, 5).toString(), '%PDF-');
  assert.match(f.result.filename, /comprovante/);
  f = fixture(); f.req.query = { codigo: 'osabcdef1234567890' }; await route(os, '/os/acompanhar').at(-1).handle(f.req, f.res);
  assert.equal(f.result.locals.trackingCode, request.public_code);
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/public/os-success.ejs'), { title: 'Recebido', publicCode: request.public_code, protocol: request.protocol, currentUser: null, flash: {} });
  assert(html.includes('data-copy-target="#receipt-code"')); assert(html.includes('/os/comprovante/'));
  console.log('OK: avisos com contagem/limite, acesso de equipe, confirmação vinculada à resposta, proteção contra resposta concorrente e comprovante restrito à sessão de envio. Sem banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
