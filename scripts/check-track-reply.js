// Resposta do pastor no acompanhamento: envio em partes, WhatsApp conferido antes dos arquivos,
// resposta repetida sem duplicar e página de confirmação. Banco e arquivos simulados.
const assert = require('node:assert/strict');
const path = require('node:path');
const Module = require('node:module');
const ejs = require('ejs');

function mock(rel, exports) {
  const id = require.resolve(rel);
  const entry = new Module(id);
  entry.filename = id;
  entry.loaded = true;
  entry.exports = exports;
  require.cache[id] = entry;
}

let pending = Promise.resolve();
let uploadError = null;
const uploadStub = () => (req, res, callback) => { pending = Promise.resolve(callback(uploadError)); };
mock('../src/middleware/upload', {
  createUploader: () => ({ fields: uploadStub, array: uploadStub }),
  isVideoFile: () => false,
  IMAGE_MAX_BYTES: 10 * 1024 * 1024,
  VIDEO_MAX_BYTES: 100 * 1024 * 1024,
  matchesSignature: () => true
});
const removed = [];
mock('../src/utils/files', { removeUploadedFiles: (files) => { removed.push(...(files || [])); } });
const inserted = [];
mock('../src/utils/dbFiles', {
  insertRequestFiles: async (connection, requestId, type, files) => { inserted.push({ requestId, type, files }); return files.map((_, i) => 100 + i); },
  createPdfBuffer: async () => Buffer.from('%PDF-test')
});
mock('../src/utils/mailer', { notifyTeamNewRequest: async () => {} });
mock('../src/utils/schemaFeatures', { hasColumn: async () => true, hasTable: async () => false });
const claims = [];
let claimError = null;
mock('../src/utils/chunkUploads', {
  CHUNK_MAX_BYTES: 1024 * 1024,
  startUpload: async () => ({ id: 'x', chunkSize: 1024 }),
  appendChunk: async () => ({ received: 0 }),
  claimUploads: async (ids, destDir, options) => {
    claims.push({ ids, options });
    if (claimError) throw claimError;
    return ids.map((id) => ({ fieldname: 'complementos', originalname: `${id.slice(0, 4)}.jpg`, filename: `${id}.jpg`, path: path.join(destDir, `${id}.jpg`), mimetype: 'image/jpeg', size: 1000 }));
  }
});

const CODE = 'OS-4321';
const request = { id: 9, public_code: CODE, protocol: 'OS-2026-0009', contact: '(81) 99876-5432', pastor_name: 'Pastor Teste', church_name: 'ICM Boa Viagem', status: 'NECESSITA_AJUSTES', os_kind: 'OS_SONORIZACAO', created_at: new Date() };
const updates = [];
let commits = 0;
let rollbacks = 0;
const query = async (sql, params = []) => {
  const s = String(sql);
  if (s.includes('FROM requests') && s.includes('protocol = ? OR public_code = ?')) {
    return [params[0] === CODE || params[1] === CODE ? [{ ...request }] : []];
  }
  if (s.includes('INSERT INTO request_updates')) { updates.push({ author: params[1], message: params[2] }); return [{ insertId: updates.length }]; }
  if (s.includes("UPDATE requests SET status = 'EM_ANALISE'")) { request.status = 'EM_ANALISE'; return [{ affectedRows: 1 }]; }
  return [[]];
};
mock('../src/db', {
  query,
  getConnection: async () => ({ query, beginTransaction: async () => {}, commit: async () => { commits += 1; }, rollback: async () => { rollbacks += 1; }, release: () => {} })
});

const router = require('../src/routes/os');
const handler = (routePath, method) => router.stack.find((layer) => layer.route && layer.route.path === routePath && layer.route.methods[method]).route.stack.at(-1).handle;
const reply = handler('/os/acompanhar/responder', 'post');
const replied = handler('/os/acompanhar/respondido', 'get');

function fakeRes(result) {
  return {
    statusCode: 200,
    locals: {},
    status(code) { this.statusCode = code; return this; },
    json(value) { result.status = this.statusCode; result.json = value; return this; },
    redirect(url) { result.redirect = url; return this; },
    render(view, data) { result.view = view; result.data = data; return this; },
    set() { return this; }
  };
}

async function send(body, options = {}) {
  const result = { flash: [] };
  const session = options.session || {};
  session.save = (callback) => callback();
  const req = {
    body,
    files: options.files || [],
    xhr: options.xhr !== false,
    session,
    flash: (type, message) => { result.flash.push({ type, message }); },
    csrfToken: () => 'token',
    app: { locals: { csrfProtection: (q, s, callback) => callback(options.csrfError || null) } }
  };
  reply(req, fakeRes(result));
  await pending;
  return result;
}

const ids = (n, letter = 'a') => Array.from({ length: n }, (_, i) => `${letter}${i}`.padEnd(32, letter));
const base = { protocol: CODE, contact: '(81) 99876-5432', submission_id: 'c'.repeat(32) };

async function main() {
  // Sem texto e sem arquivo: pede a resposta, e o aviso vai para o campo da mensagem.
  let r = await send({ ...base, message: '  ' });
  assert.equal(r.status, 400);
  assert.equal(r.json.code, 'required');

  // Mais de 5 arquivos.
  r = await send({ ...base, message: 'oi', upload_ids: ids(6) });
  assert.equal(r.status, 400);
  assert.equal(r.json.code, 'files');
  assert.equal(claims.length, 0);

  // WhatsApp errado: recusa antes de mexer nos arquivos, que ficam guardados para a nova tentativa.
  r = await send({ ...base, contact: '(81) 91111-2222', message: 'oi', upload_ids: ids(2) });
  assert.equal(r.status, 400);
  assert.equal(r.json.code, 'contact');
  assert.equal(claims.length, 0, 'não pode usar os arquivos com o WhatsApp errado');
  assert.equal(commits, 0);

  // Código inexistente: o mesmo aviso (não revela se o pedido existe).
  r = await send({ ...base, protocol: 'OS-9999', message: 'oi' });
  assert.equal(r.json.code, 'contact');

  // Token vencido.
  r = await send({ ...base, message: 'oi' }, { csrfError: new Error('csrf') });
  assert.equal(r.status, 403);
  assert.equal(r.json.code, 'csrf');

  // Arquivos que expiraram no servidor: o navegador manda de novo sozinho.
  claimError = Object.assign(new Error('Alguns arquivos expiraram no servidor.'), { status: 409, code: 'uploads_missing' });
  r = await send({ ...base, message: 'oi', upload_ids: ids(1) });
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'uploads_missing');
  assert.equal(commits, 0);
  claimError = null;
  claims.length = 0;

  // Resposta com 2 arquivos enviados em partes.
  const session = {};
  r = await send({ ...base, message: 'Segue a foto da mesa e o manual.', upload_ids: ids(2) }, { session });
  assert.deepEqual(r.json, { ok: true, redirect: '/os/acompanhar/respondido' });
  assert.equal(claims.length, 1);
  assert.equal(claims[0].options.maxFiles, 5);
  assert.deepEqual(claims[0].options.fields, ['complementos']);
  assert.equal(inserted.length, 1);
  assert.equal(inserted[0].requestId, 9);
  assert.equal(inserted[0].type, 'anexo');
  assert.equal(inserted[0].files.length, 2);
  assert.equal(updates.at(-1).message, 'Segue a foto da mesa e o manual.');
  assert.equal(request.status, 'EM_ANALISE', 'volta para análise');
  assert.equal(commits, 1);
  assert.deepEqual({ ...session.osReplied }, { submissionId: base.submission_id, identifier: CODE, contact: '81998765432' });

  // A confirmação se perdeu e o navegador repete: não grava de novo.
  r = await send({ ...base, message: 'Segue a foto da mesa e o manual.', upload_ids: ids(2) }, { session });
  assert.equal(r.json.ok, true);
  assert.equal(commits, 1, 'não pode duplicar a resposta');
  assert.equal(claims.length, 1);
  assert.equal(inserted.length, 1);

  // Só texto, sem arquivos.
  request.status = 'NECESSITA_AJUSTES';
  r = await send({ ...base, submission_id: 'd'.repeat(32), message: 'A caixa voltou a funcionar.' }, { session: {} });
  assert.equal(r.json.ok, true);
  assert.equal(inserted.length, 1, 'sem arquivo, nada é gravado como anexo');
  assert.equal(commits, 2);

  // Sem JavaScript (envio comum, arquivos pelo multer): termina na página de confirmação.
  request.status = 'NECESSITA_AJUSTES';
  const plainSession = {};
  const multerFiles = [{ fieldname: 'complementos', originalname: 'nota.pdf', filename: 'n.pdf', path: '/tmp/n.pdf', mimetype: 'application/pdf', size: 500 }];
  r = await send({ protocol: CODE, contact: '81998765432', message: '' }, { xhr: false, files: multerFiles, session: plainSession });
  assert.equal(r.redirect, '/os/acompanhar/respondido');
  assert.equal(inserted.at(-1).files[0].originalname, 'nota.pdf');
  assert.equal(updates.at(-1).message, 'Novos anexos complementares enviados pelo pastor.');
  assert.equal(plainSession.osReplied.identifier, CODE);
  assert.equal(r.flash.filter((f) => f.type === 'error').length, 0);

  // Sem JavaScript, com erro: aviso e volta para a consulta.
  r = await send({ protocol: CODE, contact: '81900000000', message: 'oi' }, { xhr: false, files: multerFiles });
  assert.equal(r.redirect, '/os/acompanhar');
  assert.equal(r.flash[0].type, 'error');
  assert(removed.some((file) => file.originalname === 'nota.pdf'), 'arquivo do envio recusado é apagado');

  // Limite do multer no envio comum.
  uploadError = Object.assign(new Error('Too many files'), { code: 'LIMIT_FILE_COUNT' });
  r = await send({ ...base, message: 'oi' });
  assert.equal(r.json.code, 'files');
  assert.equal(r.json.error, 'Envie no máximo 5 arquivos.');
  uploadError = null;

  // Página de confirmação: sem resposta na sessão volta para a consulta; com resposta mostra o pedido.
  let page = {};
  await replied({ session: {}, flash: () => {} }, fakeRes(page));
  assert.equal(page.redirect, '/os/acompanhar');
  page = {};
  await replied({ session: { osReplied: { identifier: CODE, contact: '81998765432' } }, flash: () => {} }, fakeRes(page));
  assert.equal(page.view, 'public/os-track');
  assert.equal(page.data.replySent, true);
  assert.equal(page.data.request.public_code, CODE);

  // A página: formulário com envio em partes enquanto espera a resposta; aviso de "Resposta enviada" depois.
  const status = require('../src/utils/status');
  const view = path.join(__dirname, '../src/views/public/os-track.ejs');
  const common = { ...status, title: 'Acompanhar', currentUser: null, csrfToken: 'test', flash: {}, files: [], updates: [], notifications: [], trackingCode: '', formatDateTime: () => '27/12/2026' };
  const waiting = await ejs.renderFile(view, { ...common, replySent: false, request: { ...request, status: 'NECESSITA_AJUSTES', adjustment_request: 'Mande uma foto da mesa ligada.' } });
  assert(waiting.includes('data-reply-form'));
  assert(waiting.includes('data-send-panel'));
  assert(waiting.includes('data-send-button'));
  assert(!waiting.includes('Resposta enviada'));
  const done = await ejs.renderFile(view, { ...common, replySent: true, request: { ...request, status: 'EM_ANALISE' } });
  assert(done.includes('Resposta enviada'));
  assert(!done.includes('data-reply-form'));
  const older = await ejs.renderFile(view, { ...common, request: { ...request, status: 'EM_ANALISE' } });
  assert(!older.includes('Resposta enviada'), 'sem replySent (outras telas), sem aviso');

  console.log('OK: resposta no acompanhamento com envio em partes, WhatsApp conferido antes dos arquivos, sem duplicar, só texto, sem JavaScript e página de confirmação. Sem acesso ao banco real.');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
