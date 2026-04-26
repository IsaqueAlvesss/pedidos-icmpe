const express = require('express');
const path = require('path');
const bcrypt = require('bcrypt');
const pool = require('../db');
const { requireAuth, requireRoles } = require('../middleware/auth');
const { isValidPhone, normalizePhone } = require('../utils/validation');
const { createUploader } = require('../middleware/upload');
const { removeUploadedFiles } = require('../utils/files');
const { generateProtocol } = require('../utils/ids');
const { formatDate, formatDateTime, formatCategory, formatPriority, formatCurrency } = require('../utils/format');

const router = express.Router();

const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'orcamentos');
const upload = createUploader(uploadDir);

const categoryOptions = [
  { value: 'Som', label: 'Som' },
  { value: 'Projecao', label: 'Projeção' },
  { value: 'Instrumentos', label: 'Instrumentos' },
  { value: 'Informatica', label: 'Informática' },
  { value: 'Mobiliario', label: 'Mobiliário' },
  { value: 'Outros', label: 'Outros' }
];

const priorityOptions = [
  { value: 'Baixa', label: 'Baixa' },
  { value: 'Media', label: 'Média' },
  { value: 'Alta', label: 'Alta' }
];

function parseCurrencyBRL(value) {
  if (!value) return null;
  const cleaned = String(value)
    .replace(/\s/g, '')
    .replace(/R\$/gi, '')
    .replace(/[^\d,.-]/g, '');
  if (!cleaned) return null;
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

async function getRequestsColumns() {
  const [rows] = await pool.query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'requests'`
  );
  return new Set(rows.map((row) => row.COLUMN_NAME));
}

router.get('/dashboard', requireRoles(['membro', 'admin']), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [countsRows] = await pool.query(
      'SELECT status, COUNT(*) AS total FROM requests WHERE requester_user_id = ? GROUP BY status',
      [userId]
    );

    const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
    countsRows.forEach((row) => {
      counts[row.status] = row.total;
    });

    const [requests] = await pool.query(
      `SELECT id, protocol, category, priority, status, created_at, catalog_code
       FROM requests
       WHERE requester_user_id = ?
       ORDER BY created_at DESC`,
      [userId]
    );

    return res.render('user/dashboard', {
      title: 'Meu Painel',
      counts,
      requests,
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o painel.');
    return res.redirect('/');
  }
});

router.get('/requests/new', requireRoles(['membro', 'admin']), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [rows] = await pool.query(
      'SELECT name, pastor_name, phone, church_name FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    const user = rows[0] || {};

    return res.render('user/new-request', {
      title: 'Nova Solicitação',
      categoryOptions,
      priorityOptions,
      prefill: {
        requester_name: user.name || req.session.user.name || '',
        pastor_name: user.pastor_name || '',
        contact: user.phone || '',
        church_name: user.church_name || ''
      }
    });
  } catch (err) {
    console.error(err);
    return res.render('user/new-request', {
      title: 'Nova Solicitação',
      categoryOptions,
      priorityOptions,
      prefill: {
        requester_name: req.session.user.name || '',
        pastor_name: '',
        contact: '',
        church_name: ''
      }
    });
  }
});

router.post('/requests', requireRoles(['membro', 'admin']), (req, res) => {
  upload.array('orcamentos', 3)(req, res, async (err) => {
    if (err) {
      let message = err.message || 'Falha no upload.';
      if (err.code === 'LIMIT_FILE_SIZE') {
        message = 'Um ou mais arquivos excedem 10MB.';
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        message = 'Envie exatamente 3 arquivos.';
      }
      req.flash('error', message);
      return res.redirect('/requests/new');
    }

    const files = req.files || [];
    if (files.length !== 3) {
      removeUploadedFiles(files);
      req.flash('error', `Envie exatamente 3 orçamentos. Você enviou ${files.length}.`);
      return res.redirect('/requests/new');
    }

    const csrfProtection = req.app.locals.csrfProtection;
    return csrfProtection(req, res, async (csrfErr) => {
      if (csrfErr) {
        removeUploadedFiles(files, uploadDir);
        req.flash('error', 'Token inválido. Atualize a página e tente novamente.');
        return res.redirect('/requests/new');
      }

      const {
        requester_name,
        pastor_name,
        church_name,
        church_code,
        contact,
        city,
        district,
        area,
        category,
        description,
        priority,
        needed_date,
        budget_value_1,
        budget_value_2,
        budget_value_3
      } = req.body;

      const value1 = parseCurrencyBRL(budget_value_1);
      const value2 = parseCurrencyBRL(budget_value_2);
      const value3 = parseCurrencyBRL(budget_value_3);

      let finalRequester = requester_name;
      let finalPastor = pastor_name;
      let finalContact = contact;
      let finalChurchName = church_name;

      if (req.session.user.role === 'membro') {
        const [userRows] = await pool.query(
          'SELECT name, pastor_name, phone, church_name FROM users WHERE id = ? LIMIT 1',
          [req.session.user.id]
        );
        const user = userRows[0];
        if (user) {
          finalRequester = user.name || finalRequester;
          finalPastor = user.pastor_name || finalPastor;
          finalContact = user.phone || finalContact;
          finalChurchName = user.church_name || finalChurchName;
        }
      }

      if (!finalRequester || !finalPastor || !finalChurchName || !church_code || !finalContact || !city || !district || !area || !category || !description || !priority) {
        removeUploadedFiles(files);
        req.flash('error', 'Preencha todos os campos obrigatórios.');
        return res.redirect('/requests/new');
      }

      if (!value1 || !value2 || !value3) {
        removeUploadedFiles(files);
        req.flash('error', 'Informe os valores dos 3 orçamentos.');
        return res.redirect('/requests/new');
      }

      const protocol = generateProtocol();
      const userId = req.session.user.id;

      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        const columns = await getRequestsColumns();
        const hasChurchName = columns.has('church_name');
        const hasArea = columns.has('area');
        const hasValue1 = columns.has('budget_value_1');
        const hasValue2 = columns.has('budget_value_2');
        const hasValue3 = columns.has('budget_value_3');

        let insertSql = `INSERT INTO requests
          (protocol, requester_user_id, requester_name, pastor_name, ${hasChurchName ? 'church_name,' : ''} church_code, contact, city, district, ${hasArea ? 'area,' : ''} ${hasValue1 ? 'budget_value_1,' : ''} ${hasValue2 ? 'budget_value_2,' : ''} ${hasValue3 ? 'budget_value_3,' : ''} category, description, priority, needed_date, status)
          VALUES (?, ?, ?, ?, ${hasChurchName ? '?,' : ''} ?, ?, ?, ?, ${hasArea ? '?,' : ''} ${hasValue1 ? '?,' : ''} ${hasValue2 ? '?,' : ''} ${hasValue3 ? '?,' : ''} ?, ?, ?, ?, 'PENDENTE')`;

        const insertParams = [
          protocol,
          userId,
          finalRequester,
          finalPastor
        ];

        if (hasChurchName) insertParams.push(finalChurchName);
        insertParams.push(
          church_code,
          finalContact,
          city,
          district
        );
        if (hasArea) insertParams.push(area);
        if (hasValue1) insertParams.push(value1);
        if (hasValue2) insertParams.push(value2);
        if (hasValue3) insertParams.push(value3);
        insertParams.push(
          category,
          description,
          priority,
          needed_date || null
        );

        const [result] = await connection.query(insertSql, insertParams);

        const requestId = result.insertId;

        const fileValues = files.map((file) => [
          requestId,
          'orcamento',
          file.originalname,
          file.filename,
          file.mimetype,
          file.size
        ]);

        await connection.query(
          `INSERT INTO request_files
          (request_id, file_type, original_name, stored_name, mime_type, size_bytes)
          VALUES ?`,
          [fileValues]
        );

        await connection.query(
          `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
          VALUES (?, ?, 'CREATE_REQUEST', JSON_OBJECT('protocol', ?))`,
          [userId, requestId, protocol]
        );

        await connection.commit();

        req.flash('success', `Solicitação enviada com sucesso. Protocolo: ${protocol}`);
        return res.redirect(`/requests/${requestId}`);
      } catch (dbErr) {
        console.error(dbErr);
        await connection.rollback();
        removeUploadedFiles(files, uploadDir);
        const detail = dbErr.sqlMessage || dbErr.message || 'Erro desconhecido';
        req.flash('error', `Erro ao salvar a solicitação: ${detail}`);
        return res.redirect('/requests/new');
      } finally {
        connection.release();
      }
    });
  });
});

router.get('/requests/:id', requireRoles(['membro', 'admin']), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const requestId = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS approved_by_name
       FROM requests r
       LEFT JOIN users u ON u.id = r.approved_by
       WHERE r.id = ? AND r.requester_user_id = ?`,
      [requestId, userId]
    );

    if (rows.length === 0) {
      req.flash('error', 'Solicitação não encontrada.');
      return res.redirect('/dashboard');
    }

    const request = rows[0];
    const [files] = await pool.query(
      'SELECT id, original_name, mime_type, size_bytes, created_at FROM request_files WHERE request_id = ? ORDER BY id ASC',
      [requestId]
    );

    return res.render('user/request-detail', {
      title: `Solicitação ${request.protocol}`,
      request,
      files,
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority,
      formatCurrency
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar a solicitação.');
    return res.redirect('/dashboard');
  }
});

router.get('/catalog', requireRoles(['membro', 'admin']), async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [requests] = await pool.query(
      `SELECT id, protocol, category, priority, status, created_at, approved_at, catalog_code
       FROM requests
       WHERE requester_user_id = ? AND status = 'APROVADO'
       ORDER BY approved_at DESC, created_at DESC`,
      [userId]
    );

    return res.render('user/catalog', {
      title: 'Catálogo',
      requests,
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o catálogo.');
    return res.redirect('/dashboard');
  }
});

router.get('/profile', requireAuth, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [rows] = await pool.query(
      'SELECT id, username, name, church_name, pastor_name, phone, role, created_at FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (rows.length === 0) {
      req.flash('error', 'Usuário não encontrado.');
      return res.redirect('/');
    }

    const profile = rows[0];
    const isMember = profile.role === 'membro';

    let activity = {
      total: 0,
      pendente: 0,
      aprovado: 0,
      recusado: 0,
      reviewedTotal: 0,
      approvedBy: 0,
      rejectedBy: 0
    };

    let recent = [];

    if (isMember) {
      const [countsRows] = await pool.query(
        'SELECT status, COUNT(*) AS total FROM requests WHERE requester_user_id = ? GROUP BY status',
        [userId]
      );
      const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
      countsRows.forEach((row) => {
        counts[row.status] = row.total;
      });
      activity = {
        total: counts.PENDENTE + counts.APROVADO + counts.RECUSADO,
        pendente: counts.PENDENTE,
        aprovado: counts.APROVADO,
        recusado: counts.RECUSADO,
        reviewedTotal: 0,
        approvedBy: 0,
        rejectedBy: 0
      };

      const [recentRows] = await pool.query(
        `SELECT id, protocol, status, created_at
         FROM requests
         WHERE requester_user_id = ?
         ORDER BY created_at DESC
         LIMIT 5`,
        [userId]
      );
      recent = recentRows;
    } else {
      const [actionRows] = await pool.query(
        `SELECT action, COUNT(*) AS total
         FROM audit_logs
         WHERE user_id = ? AND action IN ('APPROVE_REQUEST', 'REJECT_REQUEST')
         GROUP BY action`,
        [userId]
      );
      actionRows.forEach((row) => {
        if (row.action === 'APPROVE_REQUEST') activity.approvedBy = row.total;
        if (row.action === 'REJECT_REQUEST') activity.rejectedBy = row.total;
      });
      activity.reviewedTotal = activity.approvedBy + activity.rejectedBy;

      const [recentRows] = await pool.query(
        `SELECT id, protocol, status, created_at, requester_name
         FROM requests
         ORDER BY created_at DESC
         LIMIT 5`
      );
      recent = recentRows;
    }

    return res.render('user/profile', {
      title: 'Meu perfil',
      profile,
      activity,
      recent,
      formatDate,
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar perfil.');
    return res.redirect('/');
  }
});

router.post('/profile', requireAuth, async (req, res) => {
  const { name, church_name, pastor_name, phone } = req.body;
  const cleanedName = name ? name.trim() : '';
  const cleanedChurch = church_name ? church_name.trim() : '';
  const cleanedPastor = pastor_name ? pastor_name.trim() : '';
  const cleanedPhone = normalizePhone(phone);
  const role = req.session.user.role;

  if (!cleanedName) {
    req.flash('error', 'Informe seu nome.');
    return res.redirect('/profile');
  }

  if (role === 'membro') {
    if (!cleanedChurch || !cleanedPastor || !cleanedPhone) {
      req.flash('error', 'Preencha igreja, pastor e telefone.');
      return res.redirect('/profile');
    }
    if (!isValidPhone(cleanedPhone)) {
      req.flash('error', 'Informe um telefone válido.');
      return res.redirect('/profile');
    }
  } else if (cleanedPhone && !isValidPhone(cleanedPhone)) {
    req.flash('error', 'Informe um telefone válido.');
    return res.redirect('/profile');
  }

  try {
    await pool.query(
      'UPDATE users SET name = ?, church_name = ?, pastor_name = ?, phone = ? WHERE id = ?',
      [cleanedName, cleanedChurch || null, cleanedPastor || null, cleanedPhone || null, req.session.user.id]
    );

    req.session.user.name = cleanedName;
    if (role === 'membro') {
      req.session.user.profileComplete = true;
    }

    req.flash('success', 'Perfil atualizado com sucesso.');
    return res.redirect('/profile');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar perfil.');
    return res.redirect('/profile');
  }
});

router.post('/profile/password', requireAuth, async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;

  if (!current_password || !new_password || !confirm_password) {
    req.flash('error', 'Preencha todos os campos de senha.');
    return res.redirect('/profile');
  }

  if (new_password.length < 8) {
    req.flash('error', 'A nova senha deve ter no mínimo 8 caracteres.');
    return res.redirect('/profile');
  }

  if (new_password !== confirm_password) {
    req.flash('error', 'As senhas não conferem.');
    return res.redirect('/profile');
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, password_hash FROM users WHERE id = ? LIMIT 1',
      [req.session.user.id]
    );
    if (rows.length === 0) {
      req.flash('error', 'Usuário não encontrado.');
      return res.redirect('/profile');
    }

    const user = rows[0];
    const match = await bcrypt.compare(current_password, user.password_hash);
    if (!match) {
      req.flash('error', 'Senha atual incorreta.');
      return res.redirect('/profile');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, user.id]);
    req.flash('success', 'Senha atualizada com sucesso.');
    return res.redirect('/profile');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar senha.');
    return res.redirect('/profile');
  }
});

module.exports = router;


