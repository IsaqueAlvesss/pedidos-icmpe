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
    req.flash('error', 'Muitas OS enviadas a partir desta conexão. Aguarde uma hora e tente novamente.');
    return res.redirect('/os/nova');
  }
});

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash('error', 'Muitas consultas seguidas. Aguarde alguns minutos e tente novamente.');
    return res.redirect('/os/acompanhar');
  }
});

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
  // Códigos antigos (OS-1234) eram fáceis de adivinhar: não abrem mais o acompanhamento.
  if (!identifier || /^OS-\d{3,6}$/.test(identifier)) return null;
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

router.post('/os', createOsLimiter, (req, res) => {
  upload.fields([{ name: 'fotos', maxCount: 10 }, { name: 'video', maxCount: 1 }])(req, res, async (err) => {
    if (err) {
      let message = err.message || 'Falha no upload.';
      if (err.code === 'LIMIT_FILE_SIZE') message = 'O vídeo excede 100MB. Grave um trecho mais curto (até 1 minuto).';
      if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') message = 'Envie de 3 a 10 fotos e, se quiser, 1 vídeo.';
      req.flash('error', message);
      return res.redirect('/os/nova');
    }

    const photos = (req.files && req.files.fotos) || [];
    const videos = (req.files && req.files.video) || [];
    const files = [...photos, ...videos];
    if (photos.length < 3 || photos.length > 10) {
      removeUploadedFiles(files, uploadDir);
      req.flash('error', 'Envie de 3 a 10 fotos para a triagem técnica.');
      return res.redirect('/os/nova');
    }

    const onlyImages = photos.every((file) => ['image/jpeg', 'image/png'].includes(file.mimetype));
    if (!onlyImages) {
      removeUploadedFiles(files, uploadDir);
      req.flash('error', 'Para OS Sonorização, envie apenas imagens JPG ou PNG.');
      return res.redirect('/os/nova');
    }

    if (photos.some((file) => file.size > IMAGE_MAX_BYTES)) {
      removeUploadedFiles(files, uploadDir);
      req.flash('error', 'Cada foto pode ter no máximo 10MB.');
      return res.redirect('/os/nova');
    }

    if (videos.some((file) => !isVideoFile(file))) {
      removeUploadedFiles(files, uploadDir);
      req.flash('error', 'O vídeo deve estar em MP4, MOV ou WEBM.');
      return res.redirect('/os/nova');
    }

    const csrfProtection = req.app.locals.csrfProtection;
    return csrfProtection(req, res, async (csrfErr) => {
      if (csrfErr) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Token inválido. Atualize a página e tente novamente.');
        return res.redirect('/os/nova');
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
      } catch (err) {
        console.error(err);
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

      if (req.body.church_confirmed !== 'on') {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Confirme os dados da igreja antes de enviar o pedido.');
        res.locals.csrfToken = req.csrfToken();
        return renderNewOs(res, { form: req.body });
      }

      if (required.some((value) => !value)) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Preencha todos os campos obrigatórios.');
        res.locals.csrfToken = req.csrfToken();
        return renderNewOs(res, { form: req.body });
      }

      if (!needTypes.includes(sound_need_type)) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Selecione um tipo de OS válido.');
        res.locals.csrfToken = req.csrfToken();
        return renderNewOs(res, { form: req.body });
      }

      if (!isValidPhone(cleanedContact)) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Informe um WhatsApp/telefone válido.');
        res.locals.csrfToken = req.csrfToken();
        return renderNewOs(res, { form: req.body });
      }

      const protocol = generateOsProtocol();
      const connection = await pool.getConnection();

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
          await connection.rollback();
          removeUploadedFiles(files, uploadDir);
          const duplicate = duplicateRows[0];
          req.flash('error', `Já existe uma OS aberta para esta igreja (${duplicate.public_code || duplicate.protocol}) com status ${duplicate.status}. Acompanhe ou aguarde o encerramento antes de abrir outra.`);
          res.locals.csrfToken = req.csrfToken();
          return renderNewOs(res, { form: req.body });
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
        await insertRequestFiles(connection, requestId, 'anexo', files);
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
        notifyTeamNewRequest({
          id: requestId,
          publicCode,
          churchName: church_name.trim(),
          city: cityName,
          severity: issue_severity,
          description: description.trim()
        }).catch(() => {});
        return res.render('public/os-success', {
          title: 'OS Sonorização recebida',
          protocol,
          publicCode,
          contact: cleanedContact
        });
      } catch (dbErr) {
        console.error(dbErr);
        await connection.rollback();
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Erro ao salvar a OS Sonorização. Tente novamente em instantes.');
        return res.redirect('/os/nova');
      } finally {
        connection.release();
      }
    });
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
  complementUpload.array('complementos', 5)(req, res, async (err) => {
    if (err) {
      let message = err.message || 'Falha no upload complementar.';
      if (err.code === 'LIMIT_FILE_SIZE') message = 'Um ou mais arquivos excedem 10MB.';
      if (err.code === 'LIMIT_FILE_COUNT') message = 'Envie no máximo 5 anexos complementares.';
      req.flash('error', message);
      return res.redirect('/os/acompanhar');
    }

    const files = req.files || [];
    const csrfProtection = req.app.locals.csrfProtection;
    return csrfProtection(req, res, async (csrfErr) => {
      if (csrfErr) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Token inválido. Atualize a página e tente novamente.');
        return res.redirect('/os/acompanhar');
      }

      const identifier = normalizeOsIdentifier(req.body.protocol);
      const contact = normalizeDigits(req.body.contact);
      const message = req.body.message ? req.body.message.trim() : '';

      if (!identifier || !contact || (!message && files.length === 0)) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Informe uma resposta ou envie novos anexos.');
        return res.redirect('/os/acompanhar');
      }

      const connection = await pool.getConnection();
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
          await connection.rollback();
          removeUploadedFiles(files, uploadDir);
          req.flash('error', 'O WhatsApp não confere com o informado no pedido. Use o mesmo número do envio.');
          return res.redirect('/os/acompanhar');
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
        req.flash('success', 'Resposta enviada com sucesso. A equipe técnica foi avisada no histórico interno.');

        const data = await loadPublicOs(identifier, contact);
        res.locals.csrfToken = req.csrfToken();
        return renderTrack(res, data || {});
      } catch (dbErr) {
        console.error(dbErr);
        await connection.rollback();
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Erro ao enviar resposta complementar.');
        return res.redirect('/os/acompanhar');
      } finally {
        connection.release();
      }
    });
  });
});

module.exports = router;
