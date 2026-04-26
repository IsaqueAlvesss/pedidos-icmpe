const express = require('express');
const PDFDocument = require('pdfkit');
const pool = require('../db');
const { requireAdmin, requireReviewer } = require('../middleware/auth');
const { generateCatalogCode } = require('../utils/ids');
const { formatDate, formatDateTime, formatCategory, formatPriority, formatCurrency } = require('../utils/format');

const router = express.Router();

function buildReportFilters(query) {
  const filters = [];
  const params = [];
  const { start_date, end_date, status, city, category } = query;

  if (start_date) {
    filters.push('created_at >= ?');
    params.push(`${start_date} 00:00:00`);
  }
  if (end_date) {
    filters.push('created_at <= ?');
    params.push(`${end_date} 23:59:59`);
  }
  if (status) {
    filters.push('status = ?');
    params.push(status);
  }
  if (city) {
    filters.push('city LIKE ?');
    params.push(`%${city}%`);
  }
  if (category) {
    filters.push('category = ?');
    params.push(category);
  }

  return {
    where: filters.length ? `WHERE ${filters.join(' AND ')}` : '',
    params,
    filters: { start_date, end_date, status, city, category }
  };
}

router.get('/admin/dashboard', requireReviewer, async (req, res) => {
  const isReviewer = req.session.user && req.session.user.role === 'revisor';
  try {
    const [countsRows] = await pool.query(
      'SELECT status, COUNT(*) AS total FROM requests GROUP BY status'
    );
    const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
    countsRows.forEach((row) => {
      counts[row.status] = row.total;
    });

    const [latest] = isReviewer
      ? await pool.query(
        `SELECT id, protocol, requester_name, church_code, city, status, created_at
         FROM requests
         WHERE status = 'PENDENTE'
         ORDER BY created_at DESC
         LIMIT 10`
      )
      : await pool.query(
        `SELECT id, protocol, requester_name, church_code, city, status, created_at
         FROM requests
         ORDER BY created_at DESC
         LIMIT 10`
      );

    const [avgRows] = await pool.query(
      `SELECT AVG(TIMESTAMPDIFF(HOUR, created_at, approved_at)) AS avg_hours
       FROM requests
       WHERE approved_at IS NOT NULL`
    );
    const avgHours = avgRows[0] && avgRows[0].avg_hours ? Number(avgRows[0].avg_hours) : 0;
    const avgApprovalDays = avgHours ? avgHours / 24 : 0;

    return res.render('admin/dashboard', {
      title: 'Painel Admin',
      counts,
      latest,
      isReviewer,
      avgApprovalDays,
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o painel admin.');
    return res.redirect('/');
  }
});

router.get('/admin/requests', requireReviewer, async (req, res) => {
  const { church_code, pastor_name, city, status, start_date, end_date } = req.query;

  const filters = [];
  const params = [];

  if (church_code) {
    filters.push('r.church_code LIKE ?');
    params.push(`%${church_code}%`);
  }
  if (pastor_name) {
    filters.push('r.pastor_name LIKE ?');
    params.push(`%${pastor_name}%`);
  }
  if (city) {
    filters.push('r.city LIKE ?');
    params.push(`%${city}%`);
  }
  if (status) {
    filters.push('r.status = ?');
    params.push(status);
  }
  if (start_date) {
    filters.push('r.created_at >= ?');
    params.push(`${start_date} 00:00:00`);
  }
  if (end_date) {
    filters.push('r.created_at <= ?');
    params.push(`${end_date} 23:59:59`);
  }

  const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  try {
    const [requests] = await pool.query(
      `SELECT r.id, r.protocol, r.requester_name, r.pastor_name, r.church_code, r.city,
              r.status, r.created_at, r.catalog_code
       FROM requests r
       ${whereClause}
       ORDER BY r.created_at DESC`,
      params
    );

    return res.render('admin/requests', {
      title: 'Solicitações',
      requests,
      filters: { church_code, pastor_name, city, status, start_date, end_date },
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao listar solicitações.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/requests/:id', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS approved_by_name, su.name AS requester_user_name
       FROM requests r
       LEFT JOIN users u ON u.id = r.approved_by
       LEFT JOIN users su ON su.id = r.requester_user_id
       WHERE r.id = ?`,
      [requestId]
    );

    if (rows.length === 0) {
      req.flash('error', 'Solicitação não encontrada.');
      return res.redirect('/admin/requests');
    }

    const request = rows[0];
    const [files] = await pool.query(
      'SELECT id, original_name, mime_type, size_bytes, created_at FROM request_files WHERE request_id = ? ORDER BY id ASC',
      [requestId]
    );

    return res.render('admin/request-detail', {
      title: `Validar ${request.protocol}`,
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
    req.flash('error', 'Erro ao carregar solicitação.');
    return res.redirect('/admin/requests');
  }
});

router.get('/admin/catalog', requireAdmin, async (req, res) => {
  try {
    const [requests] = await pool.query(
      `SELECT r.id, r.protocol, r.requester_name, r.church_code, r.city,
              r.category, r.priority, r.catalog_code, r.approved_at, r.created_at
       FROM requests r
       WHERE r.status = 'APROVADO'
       ORDER BY r.approved_at DESC, r.created_at DESC`
    );

    return res.render('admin/catalog', {
      title: 'Catálogo Geral',
      requests,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o catálogo geral.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/reports', requireAdmin, async (req, res) => {
  const { where, params, filters } = buildReportFilters(req.query);
  const approvalWhere = where ? `${where} AND status = 'APROVADO'` : `WHERE status = 'APROVADO'`;

  try {
    const [countsRows] = await pool.query(
      `SELECT status, COUNT(*) AS total FROM requests ${where} GROUP BY status`,
      params
    );
    const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
    countsRows.forEach((row) => {
      counts[row.status] = row.total;
    });

    const [recent] = await pool.query(
      `SELECT r.id, r.protocol, r.requester_name, r.church_code, r.city, r.status, r.created_at
       FROM requests r
       ${where}
       ORDER BY r.created_at DESC
       LIMIT 20`,
      params
    );

    const [approvalRows] = await pool.query(
      `SELECT r.id, r.protocol, r.catalog_code, r.approved_at, u.name AS approved_by_name
       FROM requests r
       LEFT JOIN users u ON u.id = r.approved_by
       ${approvalWhere}
       ORDER BY r.approved_at DESC
       LIMIT 10`,
      params
    );

    const [byCategory] = await pool.query(
      `SELECT category, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY category
       ORDER BY total DESC`,
      params
    );

    const [byCity] = await pool.query(
      `SELECT city, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY city
       ORDER BY total DESC
       LIMIT 10`,
      params
    );

    return res.render('admin/reports', {
      title: 'Relatórios',
      counts,
      recent,
      approvals: approvalRows,
      byCategory,
      byCity,
      filters,
      formatDate,
      formatDateTime,
      formatCategory
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar relatórios.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/reports/pdf', requireAdmin, async (req, res) => {
  const { where, params, filters } = buildReportFilters(req.query);
  const approvalWhere = where ? `${where} AND status = 'APROVADO'` : `WHERE status = 'APROVADO'`;

  try {
    const [countsRows] = await pool.query(
      `SELECT status, COUNT(*) AS total FROM requests ${where} GROUP BY status`,
      params
    );
    const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
    countsRows.forEach((row) => {
      counts[row.status] = row.total;
    });

    const [recent] = await pool.query(
      `SELECT r.protocol, r.requester_name, r.church_code, r.city, r.status, r.created_at
       FROM requests r
       ${where}
       ORDER BY r.created_at DESC
       LIMIT 20`,
      params
    );

    const [approvalRows] = await pool.query(
      `SELECT r.catalog_code, r.approved_at, u.name AS approved_by_name
       FROM requests r
       LEFT JOIN users u ON u.id = r.approved_by
       ${approvalWhere}
       ORDER BY r.approved_at DESC
       LIMIT 10`,
      params
    );

    const [byCategory] = await pool.query(
      `SELECT category, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY category
       ORDER BY total DESC`,
      params
    );

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=\"relatorios-icmpe.pdf\"');

    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);

    doc.fontSize(18).text('Relatórios - ICM Pernambuco', { align: 'left' });
    doc.moveDown(0.5);
    doc.fontSize(10).fillColor('#555').text(`Gerado em: ${formatDateTime(new Date())}`);
    doc.fillColor('#000');
    doc.moveDown();

    doc.fontSize(12).text('Filtros aplicados', { underline: true });
    doc.fontSize(10).text(`Período: ${filters.start_date || '-'} até ${filters.end_date || '-'}`);
    doc.text(`Status: ${filters.status || '-'}`);
    doc.text(`Cidade: ${filters.city || '-'}`);
    doc.text(`Categoria: ${filters.category || '-'}`);
    doc.moveDown();

    doc.fontSize(12).text('Resumo', { underline: true });
    doc.fontSize(10).text(`Pendentes: ${counts.PENDENTE}`);
    doc.text(`Aprovadas: ${counts.APROVADO}`);
    doc.text(`Recusadas: ${counts.RECUSADO}`);
    doc.text(`Total: ${counts.PENDENTE + counts.APROVADO + counts.RECUSADO}`);
    doc.moveDown();

    doc.fontSize(12).text('Por categoria', { underline: true });
    if (byCategory.length === 0) {
      doc.fontSize(10).text('Sem dados.');
    } else {
      byCategory.forEach((row) => {
        doc.fontSize(10).text(`${formatCategory(row.category)}: ${row.total}`);
      });
    }
    doc.moveDown();

    doc.fontSize(12).text('Solicitações recentes', { underline: true });
    if (recent.length === 0) {
      doc.fontSize(10).text('Sem registros.');
    } else {
      recent.forEach((row) => {
        doc.fontSize(9).text(`${row.protocol} | ${row.requester_name} | ${row.city} | ${row.status} | ${formatDateTime(row.created_at)}`);
      });
    }
    doc.moveDown();

    doc.fontSize(12).text('Aprovações recentes', { underline: true });
    if (approvalRows.length === 0) {
      doc.fontSize(10).text('Sem aprovações.');
    } else {
      approvalRows.forEach((row) => {
        doc.fontSize(9).text(`${row.catalog_code || '-'} | ${row.approved_by_name || '-'} | ${formatDateTime(row.approved_at)}`);
      });
    }

    doc.end();
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao gerar PDF.');
    return res.redirect('/admin/reports');
  }
});

router.get('/admin/users', requireReviewer, async (req, res) => {
  try {
    const [pending] = await pool.query(
      `SELECT id, username, name, role, created_at
       FROM users
       WHERE is_active = 0
       ORDER BY created_at DESC`
    );

    const [recent] = await pool.query(
      `SELECT u.id, u.username, u.name, u.role, u.approved_at, au.name AS approved_by_name
       FROM users u
       LEFT JOIN users au ON au.id = u.approved_by
       WHERE u.is_active = 1
       ORDER BY u.approved_at DESC
       LIMIT 10`
    );

    return res.render('admin/users', {
      title: 'Usuários',
      pending,
      recent,
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar usuários.');
    return res.redirect('/admin/dashboard');
  }
});

router.post('/admin/users/:id/approve', requireReviewer, async (req, res) => {
  const userId = Number(req.params.id);
  if (!userId) {
    req.flash('error', 'Usuário inválido.');
    return res.redirect('/admin/users');
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, is_active FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (rows.length === 0) {
      req.flash('error', 'Usuário não encontrado.');
      return res.redirect('/admin/users');
    }
    if (rows[0].is_active) {
      req.flash('info', 'Usuário já aprovado.');
      return res.redirect('/admin/users');
    }

    await pool.query(
      `UPDATE users
       SET is_active = 1, approved_by = ?, approved_at = NOW()
       WHERE id = ?`,
      [req.session.user.id, userId]
    );

    await pool.query(
      `INSERT INTO audit_logs (user_id, action, meta_json)
       VALUES (?, 'APPROVE_USER', JSON_OBJECT('user_id', ?))`,
      [req.session.user.id, userId]
    );

    req.flash('success', 'Usuário aprovado com sucesso.');
    return res.redirect('/admin/users');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao aprovar usuário.');
    return res.redirect('/admin/users');
  }
});

router.post('/admin/requests/:id/approve', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  const { admin_notes } = req.body;

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT id, status FROM requests WHERE id = ? FOR UPDATE',
      [requestId]
    );
    if (rows.length === 0) {
      await connection.rollback();
      req.flash('error', 'Solicitação não encontrada.');
      return res.redirect('/admin/requests');
    }

    if (rows[0].status !== 'PENDENTE') {
      await connection.rollback();
      req.flash('error', 'A solicitação já foi analisada.');
      return res.redirect(`/admin/requests/${requestId}`);
    }

    const year = new Date().getFullYear();
    const [lastRows] = await connection.query(
      `SELECT catalog_code FROM requests
       WHERE catalog_code LIKE ?
       ORDER BY catalog_code DESC
       LIMIT 1`,
      [`ICMPE-${year}-%`]
    );

    let seq = 1;
    if (lastRows.length > 0 && lastRows[0].catalog_code) {
      const parts = lastRows[0].catalog_code.split('-');
      const lastSeq = Number(parts[2]);
      if (!Number.isNaN(lastSeq)) seq = lastSeq + 1;
    }

    const catalogCode = generateCatalogCode(year, seq);
    const approvedBy = req.session.user.id;

    await connection.query(
      `UPDATE requests
       SET status = 'APROVADO', catalog_code = ?, approved_by = ?, approved_at = NOW(), admin_notes = ?
       WHERE id = ?`,
      [catalogCode, approvedBy, admin_notes || null, requestId]
    );

    await connection.query(
      `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
       VALUES (?, ?, 'APPROVE_REQUEST', JSON_OBJECT('catalog_code', ?))`,
      [approvedBy, requestId, catalogCode]
    );

    await connection.commit();
    req.flash('success', 'Solicitação aprovada com sucesso.');
    return res.redirect(`/admin/requests/${requestId}`);
  } catch (err) {
    console.error(err);
    await connection.rollback();
    req.flash('error', 'Erro ao aprovar solicitação.');
    return res.redirect(`/admin/requests/${requestId}`);
  } finally {
    connection.release();
  }
});

router.post('/admin/requests/:id/reject', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  const { rejected_reason, admin_notes } = req.body;

  if (!rejected_reason) {
    req.flash('error', 'Informe o motivo da recusa.');
    return res.redirect(`/admin/requests/${requestId}`);
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.query(
      'SELECT id, status FROM requests WHERE id = ? FOR UPDATE',
      [requestId]
    );

    if (rows.length === 0) {
      await connection.rollback();
      req.flash('error', 'Solicitação não encontrada.');
      return res.redirect('/admin/requests');
    }

    if (rows[0].status !== 'PENDENTE') {
      await connection.rollback();
      req.flash('error', 'A solicitação já foi analisada.');
      return res.redirect(`/admin/requests/${requestId}`);
    }

    await connection.query(
      `UPDATE requests
       SET status = 'RECUSADO', rejected_reason = ?, admin_notes = ?
       WHERE id = ?`,
      [rejected_reason, admin_notes || null, requestId]
    );

    await connection.query(
      `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
       VALUES (?, ?, 'REJECT_REQUEST', JSON_OBJECT('reason', ?))`,
      [req.session.user.id, requestId, rejected_reason]
    );

    await connection.commit();
    req.flash('success', 'Solicitação recusada.');
    return res.redirect(`/admin/requests/${requestId}`);
  } catch (err) {
    console.error(err);
    await connection.rollback();
    req.flash('error', 'Erro ao recusar solicitação.');
    return res.redirect(`/admin/requests/${requestId}`);
  } finally {
    connection.release();
  }
});

module.exports = router;
