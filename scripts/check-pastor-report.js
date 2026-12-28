// Relatório para o pastor, link assinado do vídeo e capa dos vídeos: banco simulado, sem rede externa.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

process.env.SESSION_SECRET = 'chave-de-teste-do-relatorio';

// JPEG real de 32x24 (azul com um retângulo âmbar)
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAYACADASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAAAAMFBv/EACEQAAEEAAYDAAAAAAAAAAAAAAABBBESAgMGEyFxRILB/8QAFwEBAQEBAAAAAAAAAAAAAAAAAAQDBf/EAB4RAAIBBAMBAAAAAAAAAAAAAAECAwAEETEFElFx/9oADAMBAAIRAxEAPwDnizZpnurbGC1YnlEieyJtad8j1+nb5G5e2tmmTYxv6BUttGJZQh0ay3LTPa138FbTHKLMdETa1F4/t8MUcdcvc2yzPs519IpcxiKUoNChZs7z2ttjHW0TwizHYBU8aSL1cZHhrJWKnIODRy7z3Vd/HasxwiRPREAJGka9UGB4KMxY5Jya/9k=', 'base64');

// ---------- Banco simulado ----------
const state = { tableOn: false, failInsert: false, inserts: [], covers: [], videoRow: null, requestRow: null, files: [], role: 'revisor' };
const query = async (sql, params = []) => {
  const s = String(sql);
  if (s.includes('information_schema')) return [state.tableOn ? [{ 1: 1 }] : []];
  if (s.includes('FROM users')) return [[{ id: 7, name: 'Equipe', role: state.role, is_active: 1 }]];
  if (s.startsWith('INSERT INTO request_video_covers')) {
    if (state.failInsert) throw new Error('falha simulada no banco');
    state.inserts.push(params);
    return [{ affectedRows: 1 }];
  }
  if (s.includes('FROM request_video_covers WHERE request_id')) return [state.covers.filter((c) => c.request_id === params[0])];
  if (s.includes('FROM request_video_covers WHERE video_file_id')) return [state.covers.filter((c) => c.video_file_id === params[0])];
  if (s.includes('FROM request_files rf') && s.includes('INNER JOIN requests r')) {
    return [state.videoRow && state.videoRow.id === params[0] ? [state.videoRow] : []];
  }
  if (s.startsWith('SELECT id FROM request_files')) {
    return [state.files.filter((f) => f.id === params[0] && f.request_id === params[1] && String(f.mime_type).startsWith('video/'))];
  }
  if (s.startsWith('SELECT r.* FROM requests r')) return [state.requestRow && state.requestRow.id === params[0] ? [state.requestRow] : []];
  if (s.includes('FROM request_files WHERE request_id')) return [state.files.filter((f) => f.request_id === params[0])];
  return [[]];
};
const db = { query, getConnection: async () => ({ query, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {} }) };
require.cache[require.resolve('../src/db')] = { exports: db };

const { createVideoToken, readVideoToken, videoShareLink } = require('../src/utils/videoLinks');
const covers = require('../src/utils/videoCovers');
const { drawPastorReportPdf, pastorReportFilename, clean } = require('../src/utils/pastorReportPdf');
const { createPdfBuffer } = require('../src/utils/dbFiles');

const DAY = 24 * 60 * 60 * 1000;
const pageCount = (pdf) => (pdf.toString('latin1').match(/\/Type \/Page[^s]/g) || []).length;

async function checkVideoLinks() {
  const now = Date.parse('2026-12-27T15:00:00Z');
  const token = createVideoToken(123, { now });
  assert.match(token, /^[0-9a-z]+-[0-9a-z]+-[A-Za-z0-9_-]{22}$/);
  const read = readVideoToken(token, now);
  assert.equal(read.ok, true);
  assert.equal(read.fileId, 123);
  assert.equal(readVideoToken(token, now + 89 * DAY).ok, true, 'vale por 90 dias');
  const late = readVideoToken(token, now + 91 * DAY);
  assert.equal(late.ok, false);
  assert.equal(late.reason, 'expired');

  // assinatura trocada, outro id com a mesma assinatura, lixo
  const [id, day, sig] = token.split('-').length === 3 ? token.split('-') : [token.split('-')[0], token.split('-')[1], token.split('-').slice(2).join('-')];
  const flipped = sig[0] === 'A' ? 'B' + sig.slice(1) : 'A' + sig.slice(1);
  assert.equal(readVideoToken(`${id}-${day}-${flipped}`, now).reason, 'invalid');
  assert.equal(readVideoToken(`${(124).toString(36)}-${day}-${sig}`, now).reason, 'invalid', 'não dá para trocar o id do vídeo');
  for (const junk of ['', '../../etc/passwd', 'a-b-c', `${token}x`, null]) assert.equal(readVideoToken(junk, now).ok, false);

  // outra chave (SESSION_SECRET trocada) invalida os links antigos
  process.env.SESSION_SECRET = 'outra-chave';
  assert.equal(readVideoToken(token, now).ok, false);
  process.env.SESSION_SECRET = 'chave-de-teste-do-relatorio';

  const link = videoShareLink('https://site.test/', 5, { now });
  assert.ok(link.url.startsWith('https://site.test/v/'));
  assert.equal(link.validUntilLabel, '27/03/2027');
  assert.throws(() => createVideoToken(0));
  assert.throws(() => createVideoToken('abc'));
}

async function checkCovers() {
  // sem a tabela: não grava nada, sem erro
  assert.equal(await covers.saveVideoCover({ requestId: 1, videoFileId: 2, buffer: JPEG }), false);
  assert.equal(state.inserts.length, 0);
  assert.equal((await covers.coversForRequest(1)).size, 0);

  state.tableOn = true;
  assert.equal(await covers.saveVideoCover({ requestId: 1, videoFileId: 2, buffer: Buffer.from('não é jpeg'.repeat(20)) }), false);
  assert.equal(await covers.saveVideoCover({ requestId: 1, videoFileId: 2, buffer: Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)]) }), false);
  assert.equal(await covers.saveVideoCover({ requestId: 1, videoFileId: null, buffer: JPEG }), false);
  assert.equal(await covers.saveVideoCover({ requestId: 1, videoFileId: 2, buffer: JPEG, durationSeconds: '41.6', source: 'painel' }), true);
  assert.deepEqual(state.inserts.at(-1).slice(0, 4), [1, 2, JPEG.length, 42]);
  assert.equal(state.inserts.at(-1)[5], 'painel');

  assert.equal(covers.cleanDuration('-3'), null);
  assert.equal(covers.cleanDuration('abc'), null);
  assert.equal(covers.cleanDuration(99999), null);

  // arquivo que chegou em partes: grava e some do disco, mesmo se o banco falhar
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'icmpe-capa-'));
  const ok = path.join(dir, 'ok.jpg');
  await fsp.writeFile(ok, JPEG);
  assert.equal(await covers.saveVideoCoverFile({ file: { path: ok }, requestId: 1, videoFileId: 3 }), true);
  assert.equal(fs.existsSync(ok), false);
  const broken = path.join(dir, 'falha.jpg');
  await fsp.writeFile(broken, JPEG);
  state.failInsert = true;
  const warn = console.warn;
  console.warn = () => {};
  assert.equal(await covers.saveVideoCoverFile({ file: { path: broken }, requestId: 1, videoFileId: 3 }), false);
  state.failInsert = false;
  assert.equal(fs.existsSync(broken), false);
  assert.equal(await covers.saveVideoCoverFile({ file: { path: path.join(dir, 'nao-existe.jpg') }, requestId: 1, videoFileId: 3 }), false);
  console.warn = warn;
  await fsp.rm(dir, { recursive: true, force: true });

  state.covers = [{ request_id: 9, video_file_id: 55, size_bytes: JPEG.length, duration_seconds: 42, image_data: JPEG }];
  const map = await covers.coversForRequest(9, { withData: true });
  assert.equal(map.get(55).duration_seconds, 42);
}

function baseRequest(extra = {}) {
  return {
    id: 9, public_code: 'OS-0042', protocol: 'OS-2026-000042', status: 'EM_ANALISE', os_kind: 'OS_SONORIZACAO',
    church_name: 'ICM São José do Egito', city: 'São José do Egito', district: 'Sertão', pastor_name: 'Pr. João',
    requester_name: 'Maria', sound_need_type: 'Manutencao', current_sound_status: 'Sem som', issue_frequency: 'Sempre',
    issue_severity: 'Critica', description: 'A mesa parou 🙏 de funcionar.\tSem som nenhum.', church_needs: 'Conserto da mesa.',
    equipment_console: 'Mesa Yamaha', video_link: 'https://youtu.be/abc123xyz', created_at: new Date('2026-12-20T12:00:00Z'),
    technical_opinion: 'Parecer interno', ...extra
  };
}

async function checkPdf() {
  assert.equal(clean('A\u{1F64F}B\tC  D'), 'AB C D');
  assert.equal(pastorReportFilename({ public_code: 'OS-0042', church_name: 'ICM São José do Egito 🙏' }), 'Relatorio-OS-0042-ICM-Sao-Jose-do-Egito.pdf');

  const link = videoShareLink('https://site.test', 55);
  const photos = [
    { id: 1, file_data: JPEG, created_at: new Date('2026-12-20T12:00:00Z') },
    { id: 2, file_data: JPEG, created_at: new Date('2026-12-20T12:00:00Z') },
    { id: 3, file_data: JPEG, created_at: new Date('2026-12-20T12:00:00Z') },
    { id: 4, file_data: Buffer.from('foto corrompida'), created_at: new Date('2026-12-26T12:00:00Z') }
  ];
  const videos = [{ id: 55, available: true, url: link.url, validUntilLabel: link.validUntilLabel, cover: { image_data: JPEG, duration_seconds: 42 } }];
  const options = { size: 'A5', margin: 0, bufferPages: true };
  const pdf = await createPdfBuffer((doc) => drawPastorReportPdf(doc, { request: baseRequest(), photos, videos, siteUrl: 'https://site.test' }), options);
  const text = pdf.toString('latin1');
  assert.ok(text.startsWith('%PDF'));
  assert.ok(text.includes(`/URI (${link.url})`), 'a prévia do vídeo leva ao link assinado');
  assert.ok(text.includes('/URI (https://site.test/os/acompanhar?codigo=OS-0042)'), 'link de acompanhamento');
  assert.ok(text.includes('/URI (https://youtu.be/abc123xyz)'), 'vídeo enviado por link');

  // sem capa, vídeo que sumiu do disco, sem fotos, indeferido
  const rejected = await createPdfBuffer((doc) => drawPastorReportPdf(doc, {
    request: baseRequest({ status: 'RECUSADO', rejected_reason: 'Equipamento particular.', video_link: 'javascript:alert(1)', church_name: null, description: null }),
    photos: [],
    videos: [{ id: 56, available: false, url: null, cover: null }, { id: 57, available: true, url: link.url, cover: null }]
  }), options);
  assert.ok(rejected.toString('latin1').startsWith('%PDF'));
  assert.ok(!rejected.toString('latin1').includes('javascript:'), 'link que não é http não vira link');

  // texto longo continua nas páginas seguintes
  const long = await createPdfBuffer((doc) => drawPastorReportPdf(doc, {
    request: baseRequest({ description: 'O som falha no meio do culto e volta depois. '.repeat(160), status: 'NECESSITA_AJUSTES', adjustment_request: 'Mande um vídeo.' }),
    photos, videos: []
  }), options);
  assert.ok(pageCount(long) >= 4, `esperava várias páginas, veio ${pageCount(long)}`);
}

function request(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: pathname, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

async function checkPublicVideoPage() {
  const express = require('express');
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'src', 'views'));
  Object.assign(app.locals, require('../src/utils/status'), { siteUrl: 'https://site.test', assetVersion: 'teste' });
  app.use((req, res, next) => { Object.assign(res.locals, { currentUser: null, csrfToken: '', flash: {}, currentPath: req.path }); next(); });
  app.use(require('../src/routes/videoLinks'));

  const anexos = path.join(__dirname, '..', 'uploads', 'anexos');
  await fsp.mkdir(anexos, { recursive: true });
  const stored = `teste-relatorio-${crypto.randomBytes(8).toString('hex')}.mp4`;
  const videoPath = path.join(anexos, stored);
  const bytes = crypto.randomBytes(4096);
  await fsp.writeFile(videoPath, bytes);
  state.videoRow = { id: 77, original_name: 'VID 001.mp4', stored_name: stored, mime_type: 'video/mp4', size_bytes: bytes.length, public_code: 'OS-0042', protocol: 'OS-2026-000042', church_name: 'ICM <Teste>', city: 'Recife', created_at: new Date() };
  state.covers = [{ request_id: 9, video_file_id: 77, size_bytes: JPEG.length, duration_seconds: 12, image_data: JPEG }];

  const server = app.listen(0);
  const { port } = server.address();
  try {
    const bad = await request(port, '/v/qualquer-coisa');
    assert.equal(bad.status, 404);
    assert.ok(bad.body.toString().includes('Link de vídeo inválido'));
    assert.equal(bad.headers['x-robots-tag'], 'noindex, nofollow');

    const expired = await request(port, `/v/${createVideoToken(77, { now: Date.now() - 120 * DAY })}`);
    assert.equal(expired.status, 410);
    assert.ok(expired.body.toString().includes('Este link expirou'));

    const other = await request(port, `/v/${createVideoToken(78)}`);
    assert.equal(other.status, 404);
    assert.ok(other.body.toString().includes('Vídeo indisponível'));

    const token = createVideoToken(77);
    const page = await request(port, `/v/${token}`);
    const html = page.body.toString();
    assert.equal(page.status, 200);
    assert.ok(html.includes(`src="/v/${token}/arquivo"`));
    assert.ok(html.includes(`poster="/v/${token}/capa"`));
    assert.ok(html.includes('ICM &lt;Teste&gt;'), 'nome da igreja escapado');
    assert.equal(page.headers['cache-control'], 'private, no-store');

    const partial = await request(port, `/v/${token}/arquivo`, { Range: 'bytes=0-9' });
    assert.equal(partial.status, 206, 'o player consegue pedir pedaços do vídeo');
    assert.equal(partial.body.length, 10);
    assert.deepEqual(partial.body, bytes.subarray(0, 10));
    assert.equal(partial.headers['content-type'], 'video/mp4');
    assert.match(partial.headers['content-disposition'], /^inline/);

    const full = await request(port, `/v/${token}/arquivo?baixar=1`);
    assert.equal(full.status, 200);
    assert.equal(full.headers['content-disposition'], 'attachment; filename="video-OS-0042.mp4"');
    assert.deepEqual(full.body, bytes);

    const cover = await request(port, `/v/${token}/capa`);
    assert.equal(cover.status, 200);
    assert.equal(cover.headers['content-type'], 'image/jpeg');
    assert.deepEqual(cover.body, JPEG);

    const forged = await request(port, `/v/${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}/arquivo`);
    assert.equal(forged.status, 404);

    await fsp.rm(videoPath, { force: true });
    const gone = await request(port, `/v/${token}`);
    assert.equal(gone.status, 404);
    assert.ok(gone.body.toString().includes('Vídeo indisponível'));
  } finally {
    server.close();
    await fsp.rm(videoPath, { force: true });
  }
}

async function checkAdminRoutes() {
  const admin = require('../src/routes/admin');
  const route = (url, method = 'get') => {
    const found = admin.stack.find((layer) => layer.route && layer.route.path === url && layer.route.methods[method]);
    assert(found, 'Rota ausente: ' + url);
    return found.route.stack;
  };
  const fixture = (role, extra = {}) => {
    const out = {};
    const req = { params: { id: '9', fileId: '55' }, query: {}, session: { user: { id: 7, name: 'Equipe', role, is_active: true } }, flash: () => {}, app: { locals: { siteUrl: 'https://site.test' } }, ...extra };
    const res = {
      locals: {}, headers: {},
      status(code) { out.status = code; return res; },
      json(value) { out.json = value; return res; },
      send(value) { out.sent = value; return res; },
      end() { out.ended = true; return res; },
      redirect(url) { out.redirect = url; return res; },
      setHeader(key, value) { res.headers[key.toLowerCase()] = value; }
    };
    return { req, res, out };
  };
  const guard = async (stack, role) => {
    state.role = role;
    const f = fixture(role);
    let allowed = false;
    await stack[0].handle(f.req, f.res, () => { allowed = true; });
    return allowed;
  };

  const report = route('/admin/requests/:id/relatorio');
  const upload = route('/admin/requests/:id/videos/:fileId/capa', 'post');
  const poster = route('/admin/videos/:fileId/capa');
  for (const stack of [report, upload, poster]) {
    assert.equal(await guard(stack, 'membro'), false, 'membro não acessa');
    assert.equal(await guard(stack, 'revisor'), true, 'revisor acessa');
  }

  // relatório: PDF na tela, com nome legível
  state.role = 'revisor';
  state.requestRow = baseRequest();
  state.files = [
    { id: 1, request_id: 9, original_name: 'a.jpg', stored_name: 'a.jpg', mime_type: 'image/jpeg', size_bytes: JPEG.length, file_data: JPEG, created_at: new Date() },
    { id: 55, request_id: 9, original_name: 'v.mp4', stored_name: 'nao-existe.mp4', mime_type: 'video/mp4', size_bytes: 10, file_data: null, created_at: new Date() }
  ];
  const r = fixture('revisor');
  await report.at(-1).handle(r.req, r.res);
  assert.ok(Buffer.isBuffer(r.out.sent) && r.out.sent.toString('latin1').startsWith('%PDF'), 'devolve o PDF');
  assert.equal(r.res.headers['content-type'], 'application/pdf');
  assert.equal(r.res.headers['content-disposition'], 'inline; filename="Relatorio-OS-0042-ICM-Sao-Jose-do-Egito.pdf"');
  const d = fixture('revisor', { query: { baixar: '1' } });
  await report.at(-1).handle(d.req, d.res);
  assert.match(d.res.headers['content-disposition'], /^attachment;/);
  const missing = fixture('revisor', { params: { id: '404' } });
  await report.at(-1).handle(missing.req, missing.res);
  assert.equal(missing.out.redirect, '/admin/requests');

  // capa enviada pelo painel
  state.inserts = [];
  const notJpeg = fixture('revisor', { body: Buffer.from('texto qualquer'.repeat(20)) });
  await upload.at(-1).handle(notJpeg.req, notJpeg.res);
  assert.equal(notJpeg.out.status, 400);
  const otherRequest = fixture('revisor', { body: JPEG, params: { id: '10', fileId: '55' } });
  await upload.at(-1).handle(otherRequest.req, otherRequest.res);
  assert.equal(otherRequest.out.status, 404, 'vídeo de outro pedido não recebe capa');
  const photoAsVideo = fixture('revisor', { body: JPEG, params: { id: '9', fileId: '1' } });
  await upload.at(-1).handle(photoAsVideo.req, photoAsVideo.res);
  assert.equal(photoAsVideo.out.status, 404, 'foto não recebe capa');
  const good = fixture('revisor', { body: JPEG, query: { duracao: '37' } });
  await upload.at(-1).handle(good.req, good.res);
  assert.deepEqual(good.out.json, { ok: true });
  assert.deepEqual(state.inserts.at(-1).slice(0, 4), [9, 55, JPEG.length, 37]);
  assert.equal(state.inserts.at(-1)[5], 'painel');
}

async function main() {
  await checkVideoLinks();
  await checkCovers();
  await checkPdf();
  await checkPublicVideoPage();
  await checkAdminRoutes();
  console.log('Relatório para o pastor, link do vídeo e capas: OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
