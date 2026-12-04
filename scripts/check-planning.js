// Verificações isoladas: não abre conexão e não modifica o banco.
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const { parsePlanning, groupPlanning, attentionReason, filterPlanning } = require('../src/utils/planning');
const { createPdfBuffer } = (() => {
  require.cache[require.resolve('../src/db')] = { exports: {} };
  return require('../src/utils/dbFiles');
})();

async function main() {
  assert.deepEqual(parsePlanning({ planning_year: '2027', planning_semester: '2', public_technical_note: ' Prioridade 2027 ' }), { year: 2027, semester: 2, note: 'Prioridade 2027' });
  assert.deepEqual(parsePlanning({}), { year: null, semester: null, note: null });
  for (const body of [{ planning_semester: '1' }, { planning_year: '2027.5' }, { planning_year: '2027', planning_semester: '3' }, { public_technical_note: 'x'.repeat(4001) }]) {
    assert.throws(() => parsePlanning(body));
  }
  const rows = [
    { id: 1, planning_year: 2028, planning_semester: 2, urgent_at: new Date(), urgent_reason: 'Sem som', issue_severity: 'Critica' },
    { id: 2, planning_year: 2027, planning_semester: 1 },
    { id: 3, planning_year: 2027, planning_semester: 2 },
    { id: 4, planning_year: 2027 }, { id: 5 }
  ].map(r => ({ ...r, church_code: '123', church_name: 'Igreja teste', city: 'Recife', status: 'APROVADA_PARA_COMBENS' }));
  assert.deepEqual(groupPlanning(rows, 2027).map(g => g.rows.map(r => r.id)), [[1], [2], [3], [4, 5]]);
  assert.match(attentionReason(rows[0]), /Urgente: Sem som/);
  assert.match(attentionReason({ days_waiting: 30 }), /30 dias/);
  assert.deepEqual(filterPlanning(rows, 2027, 'first').map(r => r.id), [2]);
  assert.deepEqual(filterPlanning(rows, 2027, 'second').map(r => r.id), [3]);
  assert.deepEqual(filterPlanning(rows, 2027, 'urgent').map(r => r.id), [1]);
  assert.deepEqual(filterPlanning(rows, 2027, 'undefined').map(r => r.id), [4, 5]);
  const urgentSemester = { ...rows[1], urgent_at: new Date() };
  assert.equal(filterPlanning([urgentSemester], 2027, 'first').length, 1);
  assert.throws(() => filterPlanning(rows, 2027, '__proto__'));

  const calls = [];
  const db = require('../src/db');
  let committed = false;
  Object.assign(db, {
    query: async (sql, params) => { calls.push({ sql, params }); return [rows]; },
    getConnection: async () => ({
      beginTransaction: async () => {}, query: async (sql, params) => { calls.push({ sql, params }); return [[{ id: 2 }]]; },
      commit: async () => { committed = true; }, rollback: async () => {}, release: () => {}
    })
  });
  require.cache[require.resolve('../src/utils/schemaFeatures')] = { exports: { hasColumn: async () => true } };
  const router = require('../src/routes/priorities');
  const getRoute = router.stack.find(r => r.route.methods.get).route.stack.at(-1).handle;
  const postRoute = router.stack.find(r => r.route.methods.post).route.stack.at(-1).handle;
  let viewData, pdf;
  const res = { render: (name, data) => { viewData = data; }, attachment: () => {}, send: value => { pdf = value; }, redirect: () => {}, status: () => res };
  await getRoute({ query: { year: '2027' }, path: '/admin/priorities' }, res);
  assert.equal(viewData.year, 2027);
  assert.match(calls[0].sql, /OR r.urgent_at IS NOT NULL/);
  assert(!calls[0].params[2].includes('CONCLUIDA'));
  await getRoute({ query: { year: '2027' }, path: '/admin/priorities/pdf' }, res);
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  for (const scope of ['first', 'second', 'urgent', 'undefined']) {
    await getRoute({ query: { year: '2027', scope }, path: '/admin/priorities' }, res);
    assert.deepEqual(viewData.rows.map(r => r.id), filterPlanning(rows, 2027, scope).map(r => r.id));
    await getRoute({ query: { year: '2027', scope }, path: '/admin/priorities/pdf' }, res);
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  }
  await getRoute({ query: { year: '2027' }, path: '/admin/priorities' }, res);
  await postRoute({ params: { id: '2' }, body: { planning_year: '2027', planning_semester: '1', public_technical_note: 'Prioridade' }, session: { user: { id: 1 } }, flash: () => {} }, res);
  assert(committed);
  assert(calls.some(c => c.sql.startsWith('UPDATE requests') && c.params[0] === 2027));
  assert(calls.some(c => c.params && c.params.includes('SAVE_OS_PLANNING')));
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/admin/priorities.ejs'), {
    ...viewData, title: 'Prioridades', currentUser: null, csrfToken: 'test', flash: {}, statusPill: () => 'Aprovado',
    attentionReason, groups: groupPlanning(rows.map(r => ({ ...r, public_technical_note: '<script>teste</script>' })), 2027)
  });
  assert(!html.includes('<script>teste</script>'));
  assert(html.includes('&lt;script&gt;teste&lt;/script&gt;'));
  const status = require('../src/utils/status');
  const tracking = await ejs.renderFile(path.join(__dirname, '../src/views/public/os-track.ejs'), {
    ...status, title: 'Acompanhar', currentUser: null, csrfToken: 'test', flash: {},
    request: { status: 'APROVADA_PARA_COMBENS', planning_year: 2027, planning_semester: 2, public_technical_note: '<b>Mensagem pública</b>', admin_notes: 'SEGREDO_INTERNO' },
    formatDateTime: () => '04/12/2026'
  });
  assert(tracking.includes('Prioridade de 2027'));
  assert(tracking.includes('2º semestre'));
  assert(tracking.includes('&lt;b&gt;Mensagem pública&lt;/b&gt;'));
  assert(!tracking.includes('SEGREDO_INTERNO'));
  // Download deve preservar os bytes e forçar anexo, mantendo o bloqueio de terceiros.
  const filesRouter = require('../src/routes/files');
  const download = filesRouter.stack[0].route.stack.at(-1).handle;
  db.query = async () => [[{ original_name: 'foto.jpg', stored_name: 'foto.jpg', file_type: 'anexo', mime_type: 'image/jpeg', file_data: Buffer.from([1, 2, 3]), requester_user_id: null }]];
  let filename;
  res.setHeader = () => {};
  res.attachment = name => { filename = name; };
  await download({ params: { id: '1' }, query: { attachment: '1' }, session: { user: { id: 1, role: 'admin' } } }, res);
  assert.equal(filename, 'foto.jpg');
  assert.deepEqual(pdf, Buffer.from([1, 2, 3]));
  let statusCode;
  res.status = code => { statusCode = code; return res; };
  await download({ params: { id: '1' }, query: { attachment: '1' }, session: { user: { id: 99, role: 'membro' } } }, res);
  assert.equal(statusCode, 403);
  assert((await createPdfBuffer(doc => doc.text('Teste'))).length > 100);
  console.log('OK: validação, semestres, urgências, relatório PDF, gravação/auditoria, escape de HTML e download autorizado. Sem acesso ao banco real.');
}
main().catch(err => { console.error(err); process.exitCode = 1; });
