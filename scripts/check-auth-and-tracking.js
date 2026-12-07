// Regressões isoladas: não acessa nem altera o banco real.
const assert = require('node:assert/strict');
const { normalizeOsIdentifier } = require('../src/utils/ids');
const db = { query: async () => [[]] };
require.cache[require.resolve('../src/db')] = { exports: db };
const { requireAuth, requireAdmin, requireReviewer } = require('../src/middleware/auth');

function fixture(role = 'admin') {
  const result = { next: 0, destroyed: false };
  const req = {
    session: {
      user: { id: 7, name: 'Nome antigo', role, is_active: true },
      destroy: callback => { result.destroyed = true; callback(); }
    }
  };
  const res = {
    locals: {}, clearCookie: name => { result.cleared = name; },
    redirect: url => { result.redirect = url; },
    status: code => { result.status = code; return res; },
    send: text => { result.body = text; }
  };
  return { req, res, result, next: () => { result.next++; } };
}

async function main() {
  for (const input of ['1234', ' OS-1234 ', 'os 1234', 'os1234', ' oS -\t1234\n']) {
    assert.equal(normalizeOsIdentifier(input), 'OS-1234');
  }
  assert.equal(normalizeOsIdentifier('os-2026-1204112233-abcd'), 'OS-2026-1204112233-ABCD');
  assert.equal(normalizeOsIdentifier('dddd'), 'DDDD');
  assert.equal(normalizeOsIdentifier(), '');

  let current = { id: 7, name: 'Nome atual', role: 'admin', is_active: 1 };
  let calls = 0;
  db.query = async (sql, params) => {
    assert.deepEqual(params, [7]); calls++;
    return [current ? [{ ...current }] : []];
  };
  const active = fixture();
  await requireAdmin(active.req, active.res, active.next);
  assert.equal(active.result.next, 1);
  assert.equal(active.req.session.user.name, 'Nome atual');
  assert.equal(active.res.locals.isAdmin, true);

  // O mesmo cookie que funcionou antes deve ser rejeitado na próxima requisição.
  current.is_active = 0;
  await requireAdmin(active.req, active.res, active.next);
  assert.equal(active.result.next, 1);
  assert.equal(active.result.destroyed, true);
  assert.equal(active.result.cleared, 'icmpe.sid');
  assert.equal(active.result.redirect, '/login');

  for (const middleware of [requireAuth, requireReviewer]) {
    const inactive = fixture();
    await middleware(inactive.req, inactive.res, inactive.next);
    assert.equal(inactive.result.destroyed, true);
    assert.equal(inactive.result.next, 0);
  }
  current = null;
  const deleted = fixture();
  await requireAuth(deleted.req, deleted.res, deleted.next);
  assert.equal(deleted.result.destroyed, true);
  assert.equal(deleted.result.next, 0);

  current = { id: 7, name: 'Revisor', role: 'revisor', is_active: 1 };
  const demoted = fixture('admin');
  await requireAdmin(demoted.req, demoted.res, demoted.next);
  assert.equal(demoted.result.status, 403);
  assert.equal(demoted.result.next, 0);
  assert.equal(demoted.req.session.user.role, 'revisor');
  assert.equal(demoted.res.locals.isAdmin, false);
  assert.equal(demoted.res.locals.isReviewer, true);
  const reviewer = fixture('admin');
  await requireReviewer(reviewer.req, reviewer.res, reviewer.next);
  assert.equal(reviewer.result.next, 1);

  const anonymous = fixture(); delete anonymous.req.session.user;
  const before = calls;
  await requireAdmin(anonymous.req, anonymous.res, anonymous.next);
  assert.equal(anonymous.result.redirect, '/login');
  assert.equal(calls, before);

  db.query = async () => { throw new Error('Banco indisponível no teste'); };
  const unavailable = fixture();
  const log = console.error;
  try {
    console.error = () => {};
    await requireReviewer(unavailable.req, unavailable.res, unavailable.next);
  } finally { console.error = log; }
  assert.equal(unavailable.result.status, 503);
  assert.equal(unavailable.result.next, 0);
  assert.equal(unavailable.result.destroyed, false);

  // Confere a rota pública real e os parâmetros usados na consulta SQL.
  const router = require('../src/routes/os');
  const track = router.stack.find(layer => layer.route.path === '/os/acompanhar' && layer.route.methods.post).route.stack.at(-1).handle;
  let requestQuery;
  const code = 'OS-A1B2C3D4E5F60718';
  db.query = async (sql, params) => {
    if (sql.includes('FROM requests')) {
      requestQuery = params;
      return [[{ id: 15, public_code: code, contact: '81999999999' }]];
    }
    return [[]];
  };
  // Códigos novos (com ou sem prefixo, maiúsculas ou minúsculas) abrem o acompanhamento.
  for (const input of [code, code.slice(3).toLowerCase(), 'os ' + code.slice(3)]) {
    let rendered;
    requestQuery = null;
    await track({ body: { protocol: input }, flash: () => {} }, {
      render: (view, data) => { rendered = { view, data }; },
      redirect: () => assert.fail('Consulta válida não deve redirecionar')
    });
    assert.deepEqual(requestQuery.slice(0, 2), [code, code]);
    assert.equal(rendered.view, 'public/os-track');
    assert.equal(rendered.data.request.public_code, code);
  }
  // Códigos antigos de 4 dígitos (fáceis de adivinhar) não chegam a consultar o banco.
  for (const input of ['1234', 'os 1234', 'OS-1234']) {
    requestQuery = null;
    let redirected = false;
    await track({ body: { protocol: input }, flash: () => {} }, {
      render: () => assert.fail('Código antigo não deve abrir o pedido'),
      redirect: () => { redirected = true; }
    });
    assert.equal(requestQuery, null);
    assert(redirected);
  }
  console.log('OK: códigos novos aceitos, códigos antigos recusados, consulta pública, sessão desativada/removida, mudança de permissão e bloqueio quando o banco falha. Sem acesso ao banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
