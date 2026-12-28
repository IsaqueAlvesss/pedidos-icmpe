const express = require('express');
const path = require('path');
const pool = require('../db');
const rateLimit = require('express-rate-limit');
const { createUploader, isVideoFile, IMAGE_MAX_BYTES } = require('../middleware/upload');
const { removeUploadedFiles } = require('../utils/files');
const { insertRequestFiles, createPdfBuffer } = require('../utils/dbFiles');
const { drawReceiptPdf } = require('../utils/receiptPdf');
const { generateOsProtocol, generatePublicCode, normalizeOsIdentifier } = require('../utils/ids');
const { logNotification } = require('../utils/notifications');
const { isValidPhone, normalizePhone } = require('../utils/validation');
const { formatDateTime, formatCategory, formatPriority } = require('../utils/format');
const { notifyTeamNewRequest } = require('../utils/mailer');
const { findIgreja, resolveChurch, POLOS_PE } = require('../data/igrejasPE');
const { hasColumn } = require('../utils/schemaFeatures');
const chunkUploads = require('../utils/chunkUploads');
const { saveVideoCoverFile, cleanDuration } = require('../utils/videoCovers');

const router = express.Router();
const OS_KIND = 'OS_SONORIZACAO';
const LEGACY_OS_KIND = ['PRE', 'OS', 'SONORIZACAO'].join('_');
const OS_KIND_VALUES = [OS_KIND, LEGACY_OS_KIND];

const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'anexos');
const upload = createUploader(uploadDir, { maxFiles: 11, allowVideo: true });
const complementUpload = createUploader(uploadDir, { maxFiles: 5 });

const needTypes = [
  'Manutencao',
  'Aquisicao',
  'Instalacao'
];

const needTypeLabels = {
  Manutencao: 'Manutenção',
  Aquisicao: 'Aquisição',
  Instalacao: 'Instalação'
};

const soundStatusOptions = ['Funcionando', 'Parcial', 'Sem som', 'Nao informado'];
const issueFrequencyOptions = ['Sempre', 'Alguns cultos', 'Eventual', 'Nao informado'];
const severityOptions = ['Baixa', 'Media', 'Alta', 'Critica'];

// Limites contra abuso nas rotas públicas (sem login).
const createOsLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    const message = 'Muitas OS enviadas a partir desta conexão. Aguarde uma hora e tente novamente.';
    if (req.xhr) return res.status(429).json({ ok: false, error: message, code: 'rate_limit' });
    req.flash('error', message);
    return res.redirect('/os/nova');
  }
});

// Envio em partes: um pedido completo usa até 12 arquivos e algumas centenas de partes.
const uploadStartLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 150,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ ok: false, error: 'Muitos envios seguidos desta conexão. Aguarde alguns minutos e toque em Enviar de novo.', code: 'rate_limit' })
});

const uploadChunkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ ok: false, error: 'Muitos envios seguidos desta conexão. Aguarde alguns minutos e toque em Enviar de novo.', code: 'rate_limit' })
});

const rawChunk = express.raw({ type: 'application/octet-stream', limit: chunkUploads.CHUNK_MAX_BYTES + 64 * 1024 });
const SUBMISSION_ID = /^[a-f0-9]{32}$/;

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    const message = 'Muitas consultas seguidas. Aguarde alguns minutos e tente novamente.';
    if (req.xhr) return res.status(429).json({ ok: false, error: message, code: 'rate_limit' });
    req.flash('error', message);
    return res.redirect('/os/acompanhar');
  }
});

// Resposta do pastor no acompanhamento: até 5 fotos ou PDFs.
const REPLY_MAX_FILES = 5;

const churchLookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ found: false, error: 'Muitas buscas. Aguarde alguns minutos.' })
});

function renderNewOs(res, data = {}) {
  return res.render('public/os-new', {
    title: 'Nova OS Sonorização',
    needTypes,
    needTypeLabels,
    soundStatusOptions,
    issueFrequencyOptions,
    severityOptions,
    polos: POLOS_PE,
    form: data.form || {}
  });
}

function normalizeDigits(value) {
  return normalizePhone(value).replace(/\D/g, '');
}

async function generateUniquePublicCode(connection) {
  for (let i = 0; i < 20; i += 1) {
    const code = generatePublicCode();
    const [rows] = await connection.query(
      'SELECT id FROM requests WHERE public_code = ? LIMIT 1',
      [code]
    );
    if (rows.length === 0) return code;
  }
  throw new Error('Não foi possível gerar um código público único.');
}

// contactDigits é opcional: a consulta usa só o código; responder exige o WhatsApp.
async function loadPublicOs(rawIdentifier, contactDigits) {
  const identifier = normalizeOsIdentifier(rawIdentifier);
  if (!identifier) return null;
  const [rows] = await pool.query(
    `SELECT *
     FROM requests
     WHERE (protocol = ? OR public_code = ?) AND os_kind IN (?, ?)
     LIMIT 1`,
    [identifier, identifier, ...OS_KIND_VALUES]
  );

  if (rows.length === 0 || (contactDigits !== undefined && normalizeDigits(rows[0].contact) !== contactDigits)) {
    return null;
  }

  const request = rows[0];
  const [files] = await pool.query(
    'SELECT id, original_name, mime_type, size_bytes, created_at FROM request_files WHERE request_id = ? ORDER BY id ASC',
    [request.id]
  );
  const [updates] = await pool.query(
    'SELECT author_type, author_name, message, created_at FROM request_updates WHERE request_id = ? ORDER BY created_at ASC',
    [request.id]
  );
  const [notifications] = await pool.query(
    `SELECT event, channel, message, status, created_at
     FROM notification_logs
     WHERE request_id = ?
     ORDER BY created_at DESC
     LIMIT 10`,
    [request.id]
  );

  return { request, files, updates, notifications };
}

function renderTrack(res, data = {}) {
  return res.render('public/os-track', {
    title: 'Acompanhar OS Sonorização',
    request: data.request || null,
    files: data.files || [],
    updates: data.updates || [],
    notifications: data.notifications || [],
    trackingCode: data.trackingCode || '',
    replySent: data.replySent === true,
    formatDateTime,
    formatCategory,
    formatPriority
  });
}

// A raiz entrega HTML completo, incluindo a prévia, sem depender de redirect.
router.get('/', (req, res) => renderNewOs(res));

router.get('/os/nova', (req, res) => {
  return renderNewOs(res);
});

router.get('/os', (req, res) => {
  return res.redirect('/os/nova');
});

router.get('/os/igrejas/:code', churchLookupLimiter, async (req, res) => {
  const code = String(req.params.code || '').replace(/\D/g, '');
  if (!code) {
    return res.status(400).json({ found: false });
  }

  // A relação atualizada prevalece sobre dados antigos do cadastro local.
  let saved = null;
  try {
    const [rows] = await pool.query(
      `SELECT church_code, church_name, city, district, area, pastor_name
       FROM churches
       WHERE church_code = ? AND is_active = 1
       LIMIT 1`,
      [code]
    );
    saved = rows[0] || null;
  } catch (err) {
    console.error(err);
  }

  const church = resolveChurch(code, saved);
  if (!church) {
    return res.json({ found: false });
  }

  return res.json({ found: true, church });
});

// Envio em partes usado pelo formulário do pedido e pela resposta no acompanhamento
// (sem JavaScript, os dois continuam pelo envio comum, num pedaço só).
router.get('/os/envio/token', (req, res) => {
  res.set('Cache-Control', 'no-store');
  return res.json({ token: req.csrfToken() });
});

function sendUploadError(res, err) {
  if (err && err.status) return res.status(err.status).json({ ok: false, error: err.message, code: err.code });
  console.error(err);
  return res.status(500).json({ ok: false, error: 'Falha ao receber o arquivo. Tente de novo.', code: 'server' });
}

router.post('/os/envio/arquivo', uploadStartLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const started = await chunkUploads.startUpload({ field: body.field, name: body.name, type: body.type, size: body.size });
    return res.json({ ok: true, ...started });
  } catch (err) {
    return sendUploadError(res, err);
  }
});

router.post('/os/envio/arquivo/:id', uploadChunkLimiter, (req, res, next) => rawChunk(req, res, (err) => {
  if (!err) return next();
  const tooLarge = err.status === 413 || err.type === 'entity.too.large';
  return res.status(tooLarge ? 413 : 400).json({
    ok: false,
    error: tooLarge ? 'Parte grande demais.' : 'Parte inválida.',
    code: tooLarge ? 'chunk_too_large' : 'bad_chunk'
  });
}), async (req, res) => {
  try {
    const result = await chunkUploads.appendChunk(req.params.id, req.get('X-Upload-Offset'), req.body);
    if (result.conflict) return res.status(409).json({ ok: false, received: result.received, code: 'offset' });
    return res.json({ ok: true, received: result.received });
  } catch (err) {
    return sendUploadError(res, err);
  }
});

router.post('/os', createOsLimiter, (req, res) => {
  upload.fields([{ name: 'fotos', maxCount: 10 }, { name: 'video', maxCount: 1 }])(req, res, async (err) => {
    // O formulário com JavaScript recebe JSON e mostra o aviso sem perder nada do que foi preenchido.
    const asJson = req.xhr === true;
    const fail = (status, message, options = {}) => {
      if (asJson) return res.status(status).json({ ok: false, error: message, code: options.code || 'invalid' });
      req.flash('error', message);
      if (options.keepForm) {
        res.locals.csrfToken = req.csrfToken();
        return renderNewOs(res, { form: req.body });
      }
      return res.redirect('/os/nova');
    };
    const sendCreated = (created) => {
      if (asJson) return res.json({ ok: true, redirect: '/os/enviada', publicCode: created.publicCode });
      return res.render('public/os-success', {
        title: 'OS Sonorização recebida',
        protocol: created.protocol,
        publicCode: created.publicCode,
        contact: created.contact
      });
    };

    if (err) {
      let message = err.message || 'Falha no upload.';
      if (err.code === 'LIMIT_FILE_SIZE') message = 'O vídeo excede 100MB. Grave um trecho mais curto (até 1 minuto).';
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') message = 'Envie de 3 a 10 fotos e, se quiser, 1 vídeo.';
      return fail(400, message, { code: 'upload' });
    }

    let photos = (req.files && req.files.fotos) || [];
    let videos = (req.files && req.files.video) || [];
    let covers = [];
    const sentFiles = [...photos, ...videos];

    const csrfError = await new Promise((resolve) => req.app.locals.csrfProtection(req, res, resolve));
    if (csrfError) {
      removeUploadedFiles(sentFiles, uploadDir);
      return fail(403, 'Token inválido. Atualize a página e tente novamente.', { code: 'csrf' });
    }

    // O mesmo envio repetido (a resposta se perdeu na internet) devolve o pedido já criado.
    const submissionId = SUBMISSION_ID.test(String(req.body.submission_id || '')) ? String(req.body.submission_id) : '';
    const previous = req.session && req.session.osCreated;
    if (submissionId && previous && previous.submissionId === submissionId) {
      removeUploadedFiles(sentFiles, uploadDir);
      return sendCreated(previous);
    }

    const {
      pastor_name,
      church_name,
      church_code,
      contact,
      district,
      sound_need_type,
      current_sound_status,
      equipment_console,
      equipment_speakers,
      equipment_microphones,
      issue_frequency,
      issue_severity,
      video_link,
      previous_attempts,
      description
    } = req.body;

    const churchCode = String(church_code || '').replace(/\D/g, '');
    const official = findIgreja(churchCode);
    const area = String(req.body.area || (official && official.area) || '').trim();
    const cleanedContact = normalizePhone(contact);
    // Cidade saiu do formulário: vem do cadastro da igreja (editável no painel) ou da relação oficial.
    let savedCity = '';
    try {
      const [cityRows] = await pool.query('SELECT city FROM churches WHERE church_code = ? LIMIT 1', [churchCode]);
      savedCity = String((cityRows[0] && cityRows[0].city) || '').trim();
    } catch (cityErr) {
      console.error(cityErr);
    }
    const cityName = savedCity || (official && official.city) || '';
    const fillerName = String(req.body.requester_name || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const churchNeeds = String(req.body.church_needs || '').trim().slice(0, 2000);
    const hasNeedsColumn = await hasColumn('requests', 'church_needs');
    const required = [
      fillerName,
      churchNeeds,
      pastor_name,
      church_name,
      churchCode,
      cleanedContact,
      district,
      sound_need_type,
      current_sound_status,
      issue_frequency,
      issue_severity,
      description
    ];

    // Os campos são conferidos antes dos arquivos: assim um erro de digitação não obriga a reenviar as fotos.
    if (req.body.church_confirmed !== 'on') {
      removeUploadedFiles(sentFiles, uploadDir);
      return fail(400, 'Confirme os dados da igreja antes de enviar o pedido.', { keepForm: true, code: 'church' });
    }

    if (required.some((value) => !value)) {
      removeUploadedFiles(sentFiles, uploadDir);
      return fail(400, 'Preencha todos os campos obrigatórios.', { keepForm: true, code: 'required' });
    }

    if (!needTypes.includes(sound_need_type)) {
      removeUploadedFiles(sentFiles, uploadDir);
      return fail(400, 'Selecione um tipo de OS válido.', { keepForm: true, code: 'need' });
    }

    if (!isValidPhone(cleanedContact)) {
      removeUploadedFiles(sentFiles, uploadDir);
      return fail(400, 'Informe um WhatsApp/telefone válido com DDD, por exemplo (81) 9 9876-5432.', { keepForm: true, code: 'contact' });
    }

    // Arquivos que já chegaram em partes: confere cada um e move para a pasta definitiva.
    const uploadIds = [].concat(req.body.upload_ids || []).map(String).filter(Boolean);
    if (!sentFiles.length && uploadIds.length) {
      let claimed;
      try {
        claimed = await chunkUploads.claimUploads(uploadIds, uploadDir);
      } catch (claimErr) {
        if (!claimErr.status) console.error(claimErr);
        return fail(claimErr.status || 500, claimErr.message || 'Não foi possível preparar os arquivos. Tente de novo.', { code: claimErr.code || 'uploads_missing' });
      }
      photos = claimed.filter((file) => file.fieldname === 'fotos');
      videos = claimed.filter((file) => file.fieldname === 'video');
      covers = videos.length ? claimed.filter((file) => file.fieldname === 'capa').slice(0, 1) : [];
      removeUploadedFiles(claimed.filter((file) => !photos.includes(file) && !videos.includes(file) && !covers.includes(file)), uploadDir);
    }
    const files = [...photos, ...videos];
    const allFiles = [...files, ...covers];

    if (photos.length < 3 || photos.length > 10) {
      removeUploadedFiles(allFiles, uploadDir);
      return fail(400, 'Envie de 3 a 10 fotos para a triagem técnica.', { code: 'photos' });
    }

    const onlyImages = photos.every((file) => ['image/jpeg', 'image/png'].includes(file.mimetype));
    if (!onlyImages) {
      removeUploadedFiles(allFiles, uploadDir);
      return fail(400, 'Para OS Sonorização, envie apenas imagens JPG ou PNG.', { code: 'photos' });
    }

    if (photos.some((file) => file.size > IMAGE_MAX_BYTES)) {
      removeUploadedFiles(allFiles, uploadDir);
      return fail(400, 'Cada foto pode ter no máximo 10MB.', { code: 'photos' });
    }

    if (videos.length > 1 || videos.some((file) => !isVideoFile(file))) {
      removeUploadedFiles(allFiles, uploadDir);
      return fail(400, 'O vídeo deve estar em MP4, MOV ou WEBM.', { code: 'video' });
    }

    const protocol = generateOsProtocol();
    let connection;
    try {
      connection = await pool.getConnection();
    } catch (connErr) {
      console.error(connErr);
      removeUploadedFiles(allFiles, uploadDir);
      return fail(503, 'O sistema ficou fora do ar por um instante. Tente de novo em alguns minutos.', { code: 'server' });
    }

    try {
      await connection.beginTransaction();
      const publicCode = await generateUniquePublicCode(connection);

      const [duplicateRows] = await connection.query(
        `SELECT id, protocol, public_code, status
         FROM requests
         WHERE church_code = ?
           AND os_kind IN (?, ?)
           AND status NOT IN ('RECUSADO','CONCLUIDA')
         ORDER BY created_at DESC
         LIMIT 1
         FOR UPDATE`,
        [churchCode, ...OS_KIND_VALUES]
      );

      if (duplicateRows.length > 0) {
        await connection.rollback().catch(() => {});
        removeUploadedFiles(allFiles, uploadDir);
        const duplicate = duplicateRows[0];
        return fail(409, `Já existe uma OS aberta para esta igreja (${duplicate.public_code || duplicate.protocol}) com status ${duplicate.status}. Acompanhe ou aguarde o encerramento antes de abrir outra.`, { keepForm: true, code: 'duplicate' });
      }

      await connection.query(
        `INSERT INTO churches (church_code, church_name, city, district, area, pastor_name, contact)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           church_name = VALUES(church_name),
           city = COALESCE(NULLIF(VALUES(city), ''), city),
           district = VALUES(district),
           area = COALESCE(NULLIF(VALUES(area), ''), area),
           pastor_name = VALUES(pastor_name),
           contact = VALUES(contact),
           is_active = 1`,
        [
          churchCode,
          church_name.trim(),
          cityName,
          district.trim(),
          String(area || '').trim(),
          pastor_name.trim(),
          cleanedContact
        ]
      );

      const [result] = await connection.query(
        `INSERT INTO requests
         (protocol, public_code, requester_user_id, requester_name, pastor_name, church_name, church_code, contact,
          city, district, area, os_kind, sound_need_type, current_sound_status, equipment_console,
          equipment_speakers, equipment_microphones, issue_frequency, issue_severity, video_link, previous_attempts,
          category, description, priority, status)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Som', ?, ?, 'ABERTA')`,
        [
          protocol,
          publicCode,
          fillerName,
          pastor_name.trim(),
          church_name.trim(),
          churchCode,
          cleanedContact,
          cityName,
          district.trim(),
          String(area || '').trim(),
          OS_KIND,
          sound_need_type,
          current_sound_status,
          equipment_console || null,
          equipment_speakers || null,
          equipment_microphones || null,
          issue_frequency,
          issue_severity,
          video_link || null,
          previous_attempts || null,
          hasNeedsColumn ? description.trim() : `${description.trim()}

O que a igreja precisa: ${churchNeeds}`,
          issue_severity === 'Critica' ? 'Alta' : issue_severity
        ]
      );

      const requestId = result.insertId;
      if (hasNeedsColumn) {
        await connection.query('UPDATE requests SET church_needs = ? WHERE id = ?', [churchNeeds, requestId]);
      }
      const fileIds = await insertRequestFiles(connection, requestId, 'anexo', files);
      const videoFileId = videos.length ? fileIds[photos.length] || null : null;
      if (videos.length) {
        await connection.query(
          `INSERT INTO request_updates (request_id, author_type, author_name, message)
           VALUES (?, 'sistema', 'Portal', 'Vídeo de evidência anexado pelo pastor.')`,
          [requestId]
        );
      }

      await connection.query(
        `INSERT INTO request_updates (request_id, author_type, author_name, message)
         VALUES (?, 'sistema', 'Portal', ?)`,
        [requestId, `OS criada no portal público. Código de acompanhamento: ${publicCode}.`]
      );

      await connection.query(
        `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
         VALUES (NULL, ?, 'CREATE_OS_SONORIZACAO', JSON_OBJECT('protocol', ?, 'public_code', ?))`,
        [requestId, protocol, publicCode]
      );

      await connection.query(
        `INSERT INTO notification_logs (request_id, channel, event, recipient, message, status)
         VALUES (?, 'system', 'OS_CREATED', ?, ?, 'queued')`,
        [requestId, cleanedContact, `OS ${publicCode} recebida. A equipe técnica fará a triagem.`]
      );

      await connection.commit();
      req.session.receipt = { id: requestId, protocol };
      req.session.osCreated = { submissionId, protocol, publicCode, contact: cleanedContact };
      // Grava a sessão antes de responder: se a resposta se perder, a nova tentativa reconhece o pedido já criado.
      if (typeof req.session.save === 'function') await new Promise((resolve) => req.session.save(() => resolve()));
      // Capa do vídeo (quadro capturado no aparelho do pastor): tabela própria, depois do pedido gravado.
      // Se falhar, o pedido continua valendo; a capa pode ser refeita pelo painel.
      if (covers.length) {
        await saveVideoCoverFile({ file: covers[0], requestId, videoFileId, durationSeconds: cleanDuration(req.body.video_duration), source: 'envio' }).catch(() => false);
      }
      notifyTeamNewRequest({
        id: requestId,
        publicCode,
        churchName: church_name.trim(),
        city: cityName,
        severity: issue_severity,
        description: description.trim()
      }).catch(() => {});
      return sendCreated(req.session.osCreated);
    } catch (dbErr) {
      console.error(dbErr);
      await connection.rollback().catch(() => {});
      removeUploadedFiles(allFiles, uploadDir);
      return fail(500, 'Erro ao salvar a OS Sonorização. Tente novamente em instantes.', { code: 'server' });
    } finally {
      connection.release();
    }
  });
});

// Página de "pedido recebido" depois do envio pelo formulário (pode ser recarregada sem reenviar nada).
router.get('/os/enviada', (req, res) => {
  const created = req.session && req.session.osCreated;
  res.set('Cache-Control', 'no-store');
  if (!created) return res.redirect('/os/acompanhar');
  return res.render('public/os-success', {
    title: 'OS Sonorização recebida',
    protocol: created.protocol,
    publicCode: created.publicCode,
    contact: created.contact
  });
});

router.get('/os/duvidas', (req, res) => res.render('public/os-faq', { title: 'Dúvidas frequentes' }));

router.get('/os/comprovante/:protocol', async (req, res) => {
  const receipt = req.session.receipt;
  res.setHeader('Cache-Control', 'no-store');
  if (!receipt || receipt.protocol !== req.params.protocol) return res.status(403).send('O comprovante está disponível na sessão que enviou o pedido.');
  try {
    const [rows] = await pool.query('SELECT id, church_name, church_code, city, pastor_name, requester_name, sound_need_type, public_code, protocol, created_at FROM requests WHERE id = ? AND protocol = ?', [receipt.id, receipt.protocol]);
    if (!rows.length) return res.status(404).send('Pedido não encontrado.');
    const buffer = await createPdfBuffer(doc => drawReceiptPdf(doc, rows[0], { siteUrl: (req.app && req.app.locals.siteUrl) || process.env.APP_URL || '' }), { size: 'A4', margin: 42 });
    res.attachment('comprovante-' + rows[0].protocol + '.pdf');
    return res.send(buffer);
  } catch (error) {
    console.error(error);
    return res.status(503).send('Não foi possível gerar o comprovante. Tente novamente.');
  }
});

router.get('/os/acompanhar', (req, res) => {
  return renderTrack(res, { trackingCode: normalizeOsIdentifier(req.query.codigo || '') });
});

router.post('/os/acompanhar', trackLimiter, async (req, res) => {
  const identifier = normalizeOsIdentifier(req.body.protocol);

  if (!identifier) {
    req.flash('error', 'Informe o código do pedido.');
    return res.redirect('/os/acompanhar');
  }

  try {
    const data = await loadPublicOs(identifier);
    if (!data) {
      req.flash('error', 'Não encontramos nenhum pedido com esse código. Confira e tente de novo.');
      return res.redirect('/os/acompanhar');
    }

    return renderTrack(res, data);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao consultar a OS Sonorização.');
    return res.redirect('/os/acompanhar');
  }
});

router.post('/os/acompanhar/responder', trackLimiter, (req, res) => {
  complementUpload.array('complementos', REPLY_MAX_FILES)(req, res, async (err) => {
    // A página com JavaScript recebe JSON: o aviso aparece sem perder a resposta e os arquivos escolhidos.
    const asJson = req.xhr === true;
    const fail = (status, message, code) => {
      if (asJson) return res.status(status).json({ ok: false, error: message, code: code || 'invalid' });
      req.flash('error', message);
      return res.redirect('/os/acompanhar');
    };
    const sendDone = () => {
      if (asJson) return res.json({ ok: true, redirect: '/os/acompanhar/respondido' });
      return res.redirect('/os/acompanhar/respondido');
    };

    if (err) {
      let message = err.message || 'Falha no envio dos arquivos.';
      if (err.code === 'LIMIT_FILE_SIZE') message = 'Cada arquivo pode ter no máximo 10MB.';
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') message = `Envie no máximo ${REPLY_MAX_FILES} arquivos.`;
      return fail(400, message, 'files');
    }

    let files = req.files || [];
    const csrfError = await new Promise((resolve) => req.app.locals.csrfProtection(req, res, resolve));
    if (csrfError) {
      removeUploadedFiles(files, uploadDir);
      return fail(403, 'Token inválido. Atualize a página e tente novamente.', 'csrf');
    }

    const identifier = normalizeOsIdentifier(req.body.protocol);
    const contact = normalizeDigits(req.body.contact);
    const message = String(req.body.message || '').trim();
    const uploadIds = [].concat(req.body.upload_ids || []).map(String).filter(Boolean);

    // A mesma resposta repetida (a confirmação se perdeu na internet) não é gravada de novo.
    const submissionId = SUBMISSION_ID.test(String(req.body.submission_id || '')) ? String(req.body.submission_id) : '';
    const previous = req.session && req.session.osReplied;
    if (submissionId && previous && previous.submissionId === submissionId) {
      removeUploadedFiles(files, uploadDir);
      return sendDone();
    }

    if (!identifier || !contact || (!message && !files.length && !uploadIds.length)) {
      removeUploadedFiles(files, uploadDir);
      return fail(400, 'Escreva uma resposta ou escolha fotos ou arquivos para enviar.', 'required');
    }
    if (files.length + uploadIds.length > REPLY_MAX_FILES) {
      removeUploadedFiles(files, uploadDir);
      return fail(400, `Envie no máximo ${REPLY_MAX_FILES} arquivos.`, 'files');
    }

    // Confere o WhatsApp antes de mexer nos arquivos: corrigido o número, a nova tentativa não reenvia nada.
    let found = null;
    try {
      const [lookupRows] = await pool.query(
        `SELECT id, contact
         FROM requests
         WHERE (protocol = ? OR public_code = ?) AND os_kind IN (?, ?)
         LIMIT 1`,
        [identifier, identifier, ...OS_KIND_VALUES]
      );
      found = lookupRows[0] || null;
    } catch (lookupErr) {
      console.error(lookupErr);
      removeUploadedFiles(files, uploadDir);
      return fail(503, 'O sistema ficou fora do ar por um instante. Tente de novo em alguns minutos.', 'server');
    }
    if (!found || normalizeDigits(found.contact) !== contact) {
      removeUploadedFiles(files, uploadDir);
      return fail(400, 'O WhatsApp não confere com o informado no pedido. Use o mesmo número do envio.', 'contact');
    }

    // Arquivos que já chegaram em partes: confere cada um e move para a pasta definitiva.
    if (!files.length && uploadIds.length) {
      try {
        files = await chunkUploads.claimUploads(uploadIds, uploadDir, {
          maxFiles: REPLY_MAX_FILES,
          tooMany: `Envie no máximo ${REPLY_MAX_FILES} arquivos.`,
          fields: ['complementos']
        });
      } catch (claimErr) {
        if (!claimErr.status) console.error(claimErr);
        return fail(claimErr.status || 500, claimErr.message || 'Não foi possível preparar os arquivos. Tente de novo.', claimErr.code || 'uploads_missing');
      }
    }

    let connection;
    try {
      connection = await pool.getConnection();
    } catch (connErr) {
      console.error(connErr);
      removeUploadedFiles(files, uploadDir);
      return fail(503, 'O sistema ficou fora do ar por um instante. Tente de novo em alguns minutos.', 'server');
    }

    try {
      await connection.beginTransaction();

      const [rows] = await connection.query(
        `SELECT *
         FROM requests
         WHERE (protocol = ? OR public_code = ?) AND os_kind IN (?, ?)
         LIMIT 1
         FOR UPDATE`,
        [identifier, identifier, ...OS_KIND_VALUES]
      );

      if (rows.length === 0 || normalizeDigits(rows[0].contact) !== contact) {
        await connection.rollback().catch(() => {});
        removeUploadedFiles(files, uploadDir);
        return fail(400, 'O WhatsApp não confere com o informado no pedido. Use o mesmo número do envio.', 'contact');
      }

      const request = rows[0];
      const updateMessage = message || 'Novos anexos complementares enviados pelo pastor.';
      await connection.query(
        `INSERT INTO request_updates (request_id, author_type, author_name, message)
         VALUES (?, 'pastor', ?, ?)`,
        [request.id, request.pastor_name, updateMessage]
      );

      if (files.length > 0) {
        await insertRequestFiles(connection, request.id, 'anexo', files);
      }

      if (request.status === 'NECESSITA_AJUSTES') {
        await connection.query(
          `UPDATE requests SET status = 'EM_ANALISE' WHERE id = ?`,
          [request.id]
        );
      }

      await connection.query(
        `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
         VALUES (NULL, ?, 'PUBLIC_OS_RESPONSE', JSON_OBJECT('files', ?))`,
        [request.id, files.length]
      );

      await connection.query(
        `INSERT INTO notification_logs (request_id, channel, event, recipient, message, status)
         VALUES (?, 'system', 'OS_RESPONSE_RECEIVED', ?, ?, 'queued')`,
        [request.id, request.contact, 'O pastor enviou resposta/anexos complementares pelo portal.']
      );

      await connection.commit();
      req.session.osReplied = { submissionId, identifier: request.public_code || request.protocol, contact };
      // Grava a sessão antes de responder: se a confirmação se perder, a nova tentativa reconhece a resposta já gravada.
      if (typeof req.session.save === 'function') await new Promise((resolve) => req.session.save(() => resolve()));
      return sendDone();
    } catch (dbErr) {
      console.error(dbErr);
      await connection.rollback().catch(() => {});
      removeUploadedFiles(files, uploadDir);
      return fail(500, 'Erro ao enviar a resposta. Tente de novo em instantes.', 'server');
    } finally {
      connection.release();
    }
  });
});

// Pedido atualizado depois da resposta (com ou sem JavaScript): pode ser recarregada sem reenviar nada.
router.get('/os/acompanhar/respondido', async (req, res) => {
  const replied = req.session && req.session.osReplied;
  res.set('Cache-Control', 'no-store');
  if (!replied) return res.redirect('/os/acompanhar');
  try {
    const data = await loadPublicOs(replied.identifier, replied.contact);
    if (!data) return res.redirect('/os/acompanhar');
    return renderTrack(res, { ...data, replySent: true });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao consultar a OS Sonorização.');
    return res.redirect('/os/acompanhar');
  }
});

module.exports = router;
