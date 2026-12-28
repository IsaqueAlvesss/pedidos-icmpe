const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const { IGREJAS_PE, POLOS_PE, findIgreja, resolveChurch } = require('../src/data/igrejasPE');
const source = require('../src/data/igrejasPE.json');
let uploadPending;
const uploads = () => (req, res, callback) => { uploadPending = Promise.resolve(callback(null)); };
require.cache[require.resolve('../src/middleware/upload')] = { exports: {
  createUploader: () => ({ fields: uploads, array: uploads }),
  isVideoFile: () => false, IMAGE_MAX_BYTES: 10 * 1024 * 1024, VIDEO_MAX_BYTES: 100 * 1024 * 1024, matchesSignature: () => true
} };
require.cache[require.resolve('../src/utils/files')] = { exports: { removeUploadedFiles: () => {} } };
require.cache[require.resolve('../src/utils/dbFiles')] = { exports: { insertRequestFiles: async () => {}, createPdfBuffer: async () => Buffer.from('%PDF-test') } };
require.cache[require.resolve('../src/utils/mailer')] = { exports: { notifyTeamNewRequest: async () => {} } };
require.cache[require.resolve('../src/utils/schemaFeatures')] = { exports: { hasColumn: async () => true, hasTable: async () => false } };
const queries = [];
let commits = 0;
let connections = 0;
let savedChurch = null;
const query = async (sql, params) => {
  queries.push({ sql, params });
  if (sql.includes('FROM churches')) return [savedChurch ? [savedChurch] : []];
  if (sql.startsWith('INSERT INTO requests')) return [{ insertId: 42 }];
  return [[]];
};
const db = {
  query,
  getConnection: async () => {
    connections++;
    return { query, beginTransaction: async () => {}, commit: async () => { commits++; }, rollback: async () => {}, release: () => {} };
  }
};
require.cache[require.resolve('../src/db')] = { exports: db };

async function main() {
  assert.equal(source.churches.length, 111);
  assert.equal(IGREJAS_PE.size, 111);
  assert.equal(POLOS_PE.length, 11);
  for (const row of source.churches) {
    assert.match(row.church_code, /^\d{6}$/);
    assert(row.church_name && row.pastor_name && row.area && row.district);
    const church = findIgreja(row.church_code);
    assert.equal(church.district.toLocaleUpperCase('pt-BR'), row.district);
    assert.equal(church.area.toLocaleUpperCase('pt-BR'), row.area);
  }
  const official = findIgreja('150022');
  assert.equal(official.district, 'Cabo - PE');
  assert.equal(official.area, 'Capital I - PE');
  assert(official.pastor_name.endsWith('Neto'));
  const resolved = resolveChurch('150022', { church_name: 'Nome antigo', pastor_name: 'Pastor antigo', district: 'Polo antigo', area: 'Área antiga', city: 'Cidade cadastrada' });
  // o cadastro editado no painel vale mais que a relação oficial
  assert.equal(resolved.church_name, 'Nome antigo');
  assert.equal(resolved.pastor_name, 'Pastor antigo');
  assert.equal(resolved.district, 'Polo antigo');
  assert.equal(resolved.area, 'Área antiga');
  // campos vazios no cadastro são completados pela relação oficial
  const filled = resolveChurch('150022', { pastor_name: '', district: null });
  assert.equal(filled.pastor_name, official.pastor_name);
  assert.equal(filled.district, official.district);
  assert.equal(resolved.city, 'Cidade cadastrada');
  assert.equal(resolveChurch('999999'), null);
  assert.equal(resolveChurch('999999', { church_name: 'Manual', district: 'Polo manual' }).district, 'Polo manual');

  const { syncChurchDirectory } = require('../src/utils/churchDirectory');
  assert.equal(await syncChurchDirectory(db), 111);
  const sync = queries.at(-1);
  assert.equal(sync.params[0].length, 111);
  assert(!/contact|is_active|requests/.test(sync.sql));
  assert(sync.sql.includes('ON DUPLICATE KEY UPDATE'));
  // a sincronização só completa campos vazios
  assert(sync.sql.includes("pastor_name = COALESCE(NULLIF(pastor_name, ''), VALUES(pastor_name))"));

  const router = require('../src/routes/os');
  const lookup = router.stack.find(l => l.route.path === '/os/igrejas/:code').route.stack.at(-1).handle;
  let response;
  const res = {
    locals: {}, status: () => res, json: value => { response = value; },
    render: (view, data) => { response = { view, data }; }, redirect: url => { response = { redirect: url }; }
  };
  savedChurch = { church_code: '150022', church_name: 'Antiga', pastor_name: 'Antigo', district: 'Antigo', area: 'Antiga' };
  await lookup({ params: { code: '150022' } }, res);
  assert.equal(response.church.district, 'Antigo');
  assert.equal(response.church.pastor_name, 'Antigo');
  savedChurch = null;
  await lookup({ params: { code: '150168' } }, res);
  assert.equal(response.found, true);
  await lookup({ params: { code: '999999' } }, res);
  assert.equal(response.found, false);

  const newForm = router.stack.find(l => l.route.path === '/os/nova').route.stack.at(-1).handle;
  newForm({}, res);
  const html = await ejs.renderFile(path.join(__dirname, '../src/views/public/os-new.ejs'), {
    ...response.data, currentUser: null, csrfToken: 'test', flash: {}
  });
  assert(!html.includes('name="city"'));
  assert.equal((html.match(/id="district"/g) || []).length, 1);
  assert(html.includes('id="pe-polos"'));
  assert(html.includes('name="church_confirmed"'));

  const create = router.stack.find(l => l.route.path === '/os' && l.route.methods.post).route.stack.at(-1).handle;
  const body = {
    church_code: '150022', church_name: official.church_name, pastor_name: official.pastor_name,
    district: official.district, contact: '81999999999', requester_name: 'Responsável', church_needs: 'Trocar caixa',
    sound_need_type: 'Manutencao', current_sound_status: 'Sem som', issue_frequency: 'Sempre', issue_severity: 'Alta', description: 'Caixa com defeito'
  };
  const req = {
    body, files: { fotos: [1, 2, 3].map(i => ({ originalname: `${i}.jpg`, filename: `${i}.jpg`, mimetype: 'image/jpeg', size: 100 })) },
    session: {}, flash: () => {}, csrfToken: () => 'test', app: { locals: { csrfProtection: (q, s, callback) => callback(null) } }
  };
  create(req, res); await uploadPending;
  assert.equal(response.view, 'public/os-new');
  assert.equal(connections, 0, 'Não deve gravar sem confirmação');
  req.body = { ...body, church_confirmed: 'on' };
  assert(!('city' in req.body));
  create(req, res); await uploadPending;
  assert.equal(response.view, 'public/os-success');
  assert.equal(commits, 1);
  req.files.fotos = Array.from({ length: 10 }, () => ({ mimetype: 'image/png', size: 100 }));
  create(req, res); await uploadPending;
  assert.equal(response.view, 'public/os-success', 'Deve aceitar fotos extras');
  assert.equal(commits, 2);
  const insert = queries.find(q => q.sql.startsWith('INSERT INTO requests'));
  assert.equal(insert.params[8], 'Cabo - PE');
  assert.equal(insert.params[9], 'Capital I - PE');
  console.log('OK: lista de 111 igrejas/11 polos, nomes completos, prioridade do cadastro editado no painel, busca, confirmação e criação de OS sem Cidade. Sem acesso ao banco real.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
