const express = require('express');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { drawOsPdf } = require('../utils/osPdf');
const { drawPastorReportPdf, pastorReportFilename } = require('../utils/pastorReportPdf');
const { videoShareLink } = require('../utils/videoLinks');
const { coversForRequest, coverForVideo, saveVideoCover, isJpeg, COVER_MAX_BYTES } = require('../utils/videoCovers');
const { drawReportsPdf } = require('../utils/reportsPdf');
const { loadGroupStats, loadMonthly, loadFilterOptions } = require('../utils/reportStats');
const { findIgreja } = require('../data/igrejasPE');
const { syncChurchDirectory } = require('../utils/churchDirectory');

// Atualiza os campos da relação oficial, preservando contatos, situação e histórico.
let officialSynced = false;
async function syncOfficialChurches() {
  if (officialSynced) return;
  await syncChurchDirectory();
  officialSynced = true;
}
const { buildMapPoints, regionLabels, groupByRegion } = require('../utils/peCoords');
const { hasColumn, hasTable } = require('../utils/schemaFeatures');
const { KINDS: REPLY_KINDS, seedIfEmpty: seedReplyTemplates, loadTemplates } = require('../utils/replyTemplates');

const EQUIP_CATEGORIES = ['Mesa de som', 'Caixa de som', 'Amplificador', 'Microfone', 'Retorno', 'Cabos e acessórios', 'Instrumento', 'Outros'];
const EQUIP_CONDITIONS = ['Bom', 'Regular', 'Ruim', 'Parado'];
const EQUIP_OLD_YEARS = 8; // a partir de quantos anos de uso o equipamento é sinalizado

// ---- Pedido urgente (colunas criadas pela migração 2026-12-04) ----
async function urgentSql() {
  const on = await hasColumn('requests', 'urgent_at');
  return {
    on,
    sel: on ? 'r.urgent_at, r.urgent_reason' : 'NULL AS urgent_at, NULL AS urgent_reason',
    order: on ? '(r.urgent_at IS NULL), ' : ''
  };
}

// Fila de avaliação: urgentes, depois gravidade, depois os mais antigos
const TRIAGE_IN = "('ABERTA','PENDENTE','EM_ANALISE','ORCAMENTANDO')";
async function triageQueueIds() {
  const u = await urgentSql();
  const [rows] = await pool.query(
    `SELECT r.id FROM requests r
     WHERE ${osKindWhere('r.')} AND r.status IN ${TRIAGE_IN}
     ORDER BY ${u.order}FIELD(r.issue_severity, 'Critica', 'Alta', 'Media', 'Baixa'), r.created_at ASC`,
    OS_KIND_VALUES
  );
  return rows.map((row) => row.id);
}
const bcrypt = require('bcrypt');
const pool = require('../db');
const { requireAdmin, requireReviewer } = require('../middleware/auth');
const { createPdfBuffer, saveGeneratedDocument } = require('../utils/dbFiles');
const { logNotification } = require('../utils/notifications');
const { statusLabel, FILTER_ALIASES } = require('../utils/status');
const { formatDate, formatDateTime, formatCategory, formatPriority, formatCurrency } = require('../utils/format');

const router = express.Router();
const { operationalAlerts } = require('../utils/operationalAlerts');
router.get('/admin/alerts', requireReviewer, async (req, res) => {
  try {
    return res.render('admin/alerts', { title: 'Avisos da equipe', alerts: await operationalAlerts(pool) });
  } catch (error) {
    console.error(error);
    req.flash('error', 'Não foi possível carregar os avisos.');
    return res.redirect('/admin/dashboard');
  }
});
router.post('/admin/requests/:id/ack-response', requireReviewer, async (req, res) => {
  const id = Number(req.params.id);
  const responseId = Number(req.body.response_id);
  if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(responseId) || responseId < 1) return res.status(400).send('Resposta inválida.');
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT id FROM requests WHERE id = ? AND os_kind IN ('OS_SONORIZACAO','PRE_OS_SONORIZACAO') FOR UPDATE", [id]);
    if (!rows.length) { await connection.rollback(); return res.status(404).send('Pedido não encontrado.'); }
    const [responses] = await connection.query("SELECT MAX(id) AS id FROM request_updates WHERE request_id = ? AND author_type = 'pastor'", [id]);
    if (Number(responses[0]?.id) !== responseId) {
      await connection.rollback();
      req.flash('error', 'Chegou uma resposta mais recente. Confira o histórico antes de marcar.');
    } else {
      await connection.query('INSERT INTO audit_logs (user_id, request_id, action, meta_json) VALUES (?, ?, ?, ?)', [req.session.user.id, id, 'ACK_PASTOR_RESPONSE', JSON.stringify({ response_id: responseId })]);
      await connection.commit();
      req.flash('success', 'Resposta marcada como conferida.');
    }
  } catch (error) {
    if (connection) await connection.rollback();
    console.error(error);
    req.flash('error', 'Não foi possível marcar a resposta.');
  } finally { if (connection) connection.release(); }
  return res.redirect('/admin/requests/' + id);
});
const { deleteRequest } = require('../utils/deleteRequest');
router.post('/admin/requests/:id/delete', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).send('Pedido inválido.');
  try {
    await deleteRequest(pool, id, req.body.confirm_code, req.session.user.id, path.join(__dirname, '..', '..', 'uploads'));
    req.flash('success', 'Pedido apagado com seus anexos e documentos.');
    return res.redirect('/admin/requests');
  } catch (error) {
    if (error.message === 'CONFIRMATION_REQUIRED') {
      req.flash('error', 'Digite exatamente o código do pedido para confirmar a exclusão.');
      return res.redirect('/admin/requests/' + id + '#excluir');
    }
    if (error.message === 'REQUEST_NOT_FOUND') {
      req.flash('error', 'Pedido não encontrado ou já apagado.');
    } else {
      console.error(error);
      req.flash('error', 'Não foi possível apagar o pedido. Tente novamente.');
    }
    return res.redirect('/admin/requests');
  }
});
const OS_KIND = 'OS_SONORIZACAO';
const LEGACY_OS_KIND = ['PRE', 'OS', 'SONORIZACAO'].join('_');
const OS_KIND_VALUES = [OS_KIND, LEGACY_OS_KIND];
const uploadDir = path.join(__dirname, '..', '..', 'uploads', 'anexos');

function osKindWhere(alias = '') {
  return `${alias}os_kind IN (?, ?)`;
}

function parseChecklist(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch (err) {
    return {};
  }
}

function statusNotificationMessage(status, request) {
  const code = request.public_code || request.protocol;
  const messages = {
    EM_ANALISE: `Sua OS ${code} entrou em análise técnica.`,
    NECESSITA_AJUSTES: `Sua OS ${code} precisa de mais informações. Responda pela página de acompanhamento.`,
    APROVADA_PARA_COMBENS: `Sua OS ${code} foi aprovada para abertura no COMBENS.`,
    OS_COMBENS_GERADA: `Sua OS ${code} recebeu código COMBENS: ${request.combens_code || 'em atualização'}.`,
    CONCLUIDA: `Sua OS ${code} foi concluída.`,
    RECUSADO: `Sua OS ${code} foi indeferida.`
  };
  return messages[status] || `Sua OS ${code} foi atualizada: ${statusLabel(status)}.`;
}

function normalizePhoneDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function whatsappUrl(phone, message) {
  const digits = normalizePhoneDigits(phone);
  if (!digits) return '';
  const normalized = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message || '')}`;
}

// Volta para a página anterior do próprio painel (nunca para outro site)
function safeBack(req, fallback) {
  const ref = req.get('referer') || '';
  try {
    const url = new URL(ref);
    if (url.host === req.get('host') && url.pathname.startsWith('/admin/')) return url.pathname + url.search;
  } catch (err) {
    // referer ausente ou inválido
  }
  return fallback;
}

function isChecklistComplete(checklist) {
  return !!(
    checklist &&
    checklist.photos_ok &&
    checklist.church_ok &&
    checklist.problem_ok
  );
}

function isMissingSchemaError(err) {
  return err && ['ER_BAD_FIELD_ERROR', 'ER_NO_SUCH_TABLE'].includes(err.code);
}

async function optionalQuery(sql, params = [], fallback = []) {
  try {
    const [rows] = await pool.query(sql, params);
    return rows;
  } catch (err) {
    if (isMissingSchemaError(err)) {
      console.warn(`Consulta opcional ignorada: ${err.message}`);
      return fallback;
    }
    throw err;
  }
}

function normalizeWorkflowCounts(rows) {
  const counts = { PENDENTE: 0, APROVADO: 0, RECUSADO: 0 };
  rows.forEach((row) => {
    const total = Number(row.total) || 0;
    if (['PENDENTE', 'ABERTA', 'EM_ANALISE', 'NECESSITA_AJUSTES', 'ORCAMENTANDO'].includes(row.status)) {
      counts.PENDENTE += total;
    } else if (['APROVADO', 'PRONTA_PARA_COMBENS', 'APROVADA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'OS_COMBENS_GERADA', 'CONCLUIDA'].includes(row.status)) {
      counts.APROVADO += total;
    } else if (row.status === 'RECUSADO') {
      counts.RECUSADO += total;
    }
  });
  return counts;
}

function buildReportFilters(query) {
  const filters = [osKindWhere()];
  const params = [...OS_KIND_VALUES];
  const { start_date, end_date, status, city, issue_severity, district, area, sound_need_type } = query;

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
  if (district) {
    filters.push('district = ?');
    params.push(String(district));
  }
  if (area) {
    filters.push('area = ?');
    params.push(String(area));
  }
  if (sound_need_type) {
    filters.push('sound_need_type = ?');
    params.push(String(sound_need_type));
  }
  if (issue_severity) {
    filters.push('issue_severity = ?');
    params.push(issue_severity);
  }

  return {
    where: filters.length ? `WHERE ${filters.join(' AND ')}` : '',
    params,
    filters: { start_date, end_date, status, city, issue_severity, district, area, sound_need_type }
  };
}

// Evidências por OS: quantas fotos e se há vídeo (arquivo ou link)
const EVIDENCE_COLUMNS = `
  (SELECT COUNT(*) FROM request_files f WHERE f.request_id = r.id AND f.mime_type LIKE 'image/%') AS photo_count,
  ((SELECT COUNT(*) FROM request_files f WHERE f.request_id = r.id AND f.mime_type LIKE 'video/%') > 0
    OR (r.video_link IS NOT NULL AND r.video_link <> '')) AS has_video`;

// ---- Modo "avaliar fila": abre um pedido atrás do outro ----
router.get('/admin/fila', requireReviewer, async (req, res) => {
  const ids = await triageQueueIds();
  if (!ids.length) {
    req.flash('success', 'Nenhum pedido esperando avaliação.');
    return res.redirect('/admin/dashboard');
  }
  return res.redirect(`/admin/requests/${ids[0]}?fila=1`);
});

router.get('/admin/fila/proximo', requireReviewer, async (req, res) => {
  const after = Number(req.query.depois);
  const ids = await triageQueueIds();
  const idx = ids.indexOf(after);
  const next = idx >= 0 ? ids[idx + 1] : ids.find((id) => id !== after);
  if (!next) {
    req.flash('success', 'Fila concluída! Não há mais pedidos para avaliar.');
    return res.redirect('/admin/dashboard');
  }
  return res.redirect(`/admin/requests/${next}?fila=1`);
});

// ---- Marcar / desmarcar urgente ----
router.post('/admin/requests/:id/urgente', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  const back = `/admin/requests/${requestId}${req.body.fila === '1' ? '?fila=1' : ''}`;
  if (!(await hasColumn('requests', 'urgent_at'))) {
    req.flash('error', 'Rode a migração 2026-12-04-pedido-urgente.sql para usar o urgente.');
    return res.redirect(back);
  }
  const turnOn = req.body.urgent === '1';
  const reason = String(req.body.urgent_reason || '').trim().slice(0, 255);
  if (turnOn && !reason) {
    req.flash('error', 'Informe o motivo da urgência.');
    return res.redirect(back);
  }
  try {
    if (turnOn) {
      await pool.query('UPDATE requests SET urgent_at = NOW(), urgent_reason = ?, urgent_by = ? WHERE id = ?', [reason, req.session.user.id, requestId]);
    } else {
      await pool.query('UPDATE requests SET urgent_at = NULL, urgent_reason = NULL, urgent_by = NULL WHERE id = ?', [requestId]);
    }
    await pool.query(
      `INSERT INTO request_updates (request_id, author_type, author_name, message) VALUES (?, ?, ?, ?)`,
      [requestId, req.session.user.role === 'admin' ? 'admin' : 'revisor', req.session.user.name,
        turnOn ? `Marcado como URGENTE: ${reason}` : 'Urgência removida.']
    );
    await pool.query(
      `INSERT INTO audit_logs (user_id, request_id, action, meta_json) VALUES (?, ?, ?, JSON_OBJECT('reason', ?))`,
      [req.session.user.id, requestId, turnOn ? 'MARK_URGENT' : 'UNMARK_URGENT', reason || null]
    );
    req.flash('success', turnOn ? 'Pedido marcado como urgente.' : 'Urgência removida.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar a urgência.');
  }
  return res.redirect(back);
});

router.get('/admin/dashboard', requireReviewer, async (req, res) => {
  try {
    const u = await urgentSql();
    const [urgent] = u.on ? await pool.query(
      `SELECT r.id, r.public_code, r.protocol, r.church_name, r.city, r.status, r.urgent_at, r.urgent_reason
       FROM requests r
       WHERE ${osKindWhere('r.')} AND r.urgent_at IS NOT NULL AND r.status NOT IN ('CONCLUIDA','RECUSADO')
       ORDER BY r.urgent_at ASC`,
      OS_KIND_VALUES
    ) : [[]];
    const [queue] = await pool.query(
      `SELECT r.id, r.protocol, r.public_code, r.church_name, r.church_code, r.city, r.status,
              r.issue_severity, r.description, r.created_at, ${u.sel},
              TIMESTAMPDIFF(DAY, r.updated_at, NOW()) AS days_stopped,
              TIMESTAMPDIFF(DAY, r.combens_opened_at, NOW()) AS combens_days,
              ${EVIDENCE_COLUMNS}
       FROM requests r
       WHERE ${osKindWhere('r.')} AND r.status IN ('ABERTA','PENDENTE','EM_ANALISE','ORCAMENTANDO')
       ORDER BY ${u.order}FIELD(r.issue_severity, 'Critica', 'Alta', 'Media', 'Baixa'), r.created_at ASC
       LIMIT 8`,
      OS_KIND_VALUES
    );
    const [toOpen] = await pool.query(
      `SELECT r.id, r.protocol, r.public_code, r.church_name, r.city,
              TIMESTAMPDIFF(DAY, COALESCE(r.approved_at, r.updated_at), NOW()) AS days_stopped
       FROM requests r
       WHERE ${osKindWhere('r.')} AND r.status IN ('APROVADA_PARA_COMBENS','PRONTA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','APROVADO')
       ORDER BY COALESCE(r.approved_at, r.updated_at) ASC
       LIMIT 5`,
      OS_KIND_VALUES
    );
    const [monthRows] = await pool.query(
      `SELECT
         SUM(created_at >= DATE_FORMAT(NOW(), '%Y-%m-01')) AS received,
         SUM(approved_at >= DATE_FORMAT(NOW(), '%Y-%m-01')) AS approved
       FROM requests WHERE ${osKindWhere()}`,
      OS_KIND_VALUES
    );
    const [[stalled]] = await pool.query(
      `SELECT COUNT(*) AS total,
              SUM(status IN ('NECESSITA_AJUSTES')) AS waiting_pastor,
              MAX(TIMESTAMPDIFF(DAY, updated_at, NOW())) AS oldest
       FROM requests
       WHERE ${osKindWhere()} AND status NOT IN ('RECUSADO','CONCLUIDA') AND updated_at < NOW() - INTERVAL 7 DAY`,
      OS_KIND_VALUES
    );
    // Caminho dos pedidos (contagem por etapa)
    const [stageRows] = await pool.query(
      `SELECT status, COUNT(*) AS n FROM requests WHERE ${osKindWhere()} GROUP BY status`, OS_KIND_VALUES);
    const byStatus = Object.fromEntries(stageRows.map((s) => [s.status, Number(s.n) || 0]));
    const sum = (keys) => keys.reduce((t, k) => t + (byStatus[k] || 0), 0);
    const stages = [
      { label: 'Recebidos', n: sum(['ABERTA', 'PENDENTE']), href: 'ABERTA', tone: 'new' },
      { label: 'Em análise', n: sum(['EM_ANALISE', 'ORCAMENTANDO']), href: 'EM_ANALISE', tone: 'progress' },
      { label: 'Aguardando pastor', n: sum(['NECESSITA_AJUSTES']), href: 'NECESSITA_AJUSTES', tone: 'waiting' },
      { label: 'Abrir no COMBENS', n: sum(['APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO']), href: 'APROVADA_PARA_COMBENS', tone: 'approved' },
      { label: 'No COMBENS', n: sum(['OS_COMBENS_GERADA']), href: 'OS_COMBENS_GERADA', tone: 'combens' },
      { label: 'Concluídos', n: sum(['CONCLUIDA']), href: 'CONCLUIDA', tone: 'done' }
    ];

    // Pastores que não responderam há 5+ dias
    const [waitingPastor] = await pool.query(
      `SELECT r.id, r.public_code, r.protocol, r.church_name, r.city, TIMESTAMPDIFF(DAY, r.updated_at, NOW()) AS days_stopped
       FROM requests r WHERE ${osKindWhere('r.')} AND r.status = 'NECESSITA_AJUSTES' AND r.updated_at < NOW() - INTERVAL 5 DAY
       ORDER BY r.updated_at ASC LIMIT 5`, OS_KIND_VALUES);

    // Lista única "Fazer agora"
    const urgentIds = new Set(urgent.map((r) => r.id));
    const todo = [
      ...urgent.map((r) => ({ kind: 'urgent', label: 'Urgente', id: r.id, church: r.church_name, code: r.public_code || r.protocol, city: r.city, note: r.urgent_reason || '' })),
      ...queue.filter((r) => !urgentIds.has(r.id)).map((r) => ({ kind: 'review', label: 'Avaliar', id: r.id, church: r.church_name, code: r.public_code || r.protocol, city: r.city, note: r.days_stopped > 0 ? 'há ' + r.days_stopped + ' dia' + (r.days_stopped === 1 ? '' : 's') : 'chegou hoje', sev: r.issue_severity })),
      ...toOpen.filter((r) => !urgentIds.has(r.id)).map((r) => ({ kind: 'combens', label: 'Abrir no COMBENS', id: r.id, church: r.church_name, code: r.public_code || r.protocol, city: r.city, note: 'aprovado há ' + (r.days_stopped || 0) + ' dia' + (r.days_stopped === 1 ? '' : 's') })),
      ...waitingPastor.filter((r) => !urgentIds.has(r.id)).map((r) => ({ kind: 'pastor', label: 'Cobrar pastor', id: r.id, church: r.church_name, code: r.public_code || r.protocol, city: r.city, note: 'sem resposta há ' + r.days_stopped + ' dias' }))
    ];

    // Esta semana + pedidos por dia (14 dias)
    const [[weekRow]] = await pool.query(
      `SELECT SUM(created_at >= NOW() - INTERVAL 7 DAY) AS received,
              SUM(approved_at >= NOW() - INTERVAL 7 DAY) AS approved,
              SUM(status = 'CONCLUIDA' AND updated_at >= NOW() - INTERVAL 7 DAY) AS done,
              AVG(CASE WHEN approved_at IS NOT NULL AND created_at >= NOW() - INTERVAL 90 DAY THEN TIMESTAMPDIFF(HOUR, created_at, approved_at) END) AS avg_hours
       FROM requests WHERE ${osKindWhere()}`, OS_KIND_VALUES);
    const [dayRows] = await pool.query(
      `SELECT DATE(created_at) AS d, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND created_at >= CURDATE() - INTERVAL 13 DAY GROUP BY DATE(created_at)`, OS_KIND_VALUES);
    const dayMap = new Map(dayRows.map((r) => [new Date(r.d).toISOString().slice(0, 10), Number(r.n) || 0]));
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days.push({ key, n: dayMap.get(key) || 0, label: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) });
    }
    const avgHours = Number(weekRow.avg_hours);
    const week = {
      received: Number(weekRow.received) || 0,
      approved: Number(weekRow.approved) || 0,
      done: Number(weekRow.done) || 0,
      avg: Number.isFinite(avgHours) && avgHours > 0 ? (avgHours < 48 ? Math.round(avgHours) + ' h' : Math.round(avgHours / 24) + ' dias') : '—',
      days,
      max: Math.max(1, ...days.map((d) => d.n))
    };

    // Mini mapa
    const [cityRows] = await pool.query(
      `SELECT city, COUNT(*) AS total FROM requests WHERE ${osKindWhere()} AND status NOT IN ('RECUSADO','CONCLUIDA') GROUP BY city`, OS_KIND_VALUES);
    const map = { ...buildMapPoints(cityRows, 460, 180, 14), width: 460, height: 180 };

    // Cidades com mais pedidos (todos os tempos)
    const [topCityRows] = await pool.query(
      `SELECT city, COUNT(*) AS total, SUM(status NOT IN ('RECUSADO','CONCLUIDA')) AS open_n
       FROM requests WHERE ${osKindWhere()} AND city IS NOT NULL AND city <> ''
       GROUP BY city ORDER BY total DESC LIMIT 6`, OS_KIND_VALUES);
    const topCities = topCityRows.map((r) => ({ city: r.city, total: Number(r.total) || 0, open: Number(r.open_n) || 0 }));

    // Pedidos por mês (6 meses): recebidos x aprovados x concluídos
    const [monthSeries] = await pool.query(
      `SELECT DATE_FORMAT(created_at, '%Y-%m') AS m, COUNT(*) AS received FROM requests
       WHERE ${osKindWhere()} AND created_at >= DATE_FORMAT(NOW() - INTERVAL 5 MONTH, '%Y-%m-01') GROUP BY m`, OS_KIND_VALUES);
    const [monthApproved] = await pool.query(
      `SELECT DATE_FORMAT(approved_at, '%Y-%m') AS m, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND approved_at >= DATE_FORMAT(NOW() - INTERVAL 5 MONTH, '%Y-%m-01') GROUP BY m`, OS_KIND_VALUES);
    const [monthDone] = await pool.query(
      `SELECT DATE_FORMAT(updated_at, '%Y-%m') AS m, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND status = 'CONCLUIDA' AND updated_at >= DATE_FORMAT(NOW() - INTERVAL 5 MONTH, '%Y-%m-01') GROUP BY m`, OS_KIND_VALUES);
    const toMap = (rows, key) => new Map(rows.map((r) => [r.m, Number(r[key]) || 0]));
    const recM = toMap(monthSeries, 'received');
    const appM = toMap(monthApproved, 'n');
    const doneM = toMap(monthDone, 'n');
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      months.push({ key, label: d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), received: recM.get(key) || 0, approved: appM.get(key) || 0, done: doneM.get(key) || 0 });
    }
    const monthsMax = Math.max(1, ...months.map((m) => Math.max(m.received, m.approved, m.done)));

    // Indicadores dos últimos 30 dias x 30 dias anteriores
    const [[k]] = await pool.query(
      `SELECT
         SUM(created_at >= NOW() - INTERVAL 30 DAY) AS rec_now,
         SUM(created_at < NOW() - INTERVAL 30 DAY AND created_at >= NOW() - INTERVAL 60 DAY) AS rec_prev,
         SUM(approved_at >= NOW() - INTERVAL 30 DAY) AS app_now,
         SUM(approved_at < NOW() - INTERVAL 30 DAY AND approved_at >= NOW() - INTERVAL 60 DAY) AS app_prev,
         SUM(status = 'RECUSADO' AND updated_at >= NOW() - INTERVAL 90 DAY) AS rej_90,
         SUM(approved_at >= NOW() - INTERVAL 90 DAY) AS app_90,
         AVG(CASE WHEN approved_at >= NOW() - INTERVAL 30 DAY THEN TIMESTAMPDIFF(HOUR, created_at, approved_at) END) AS avg_now,
         AVG(CASE WHEN approved_at < NOW() - INTERVAL 30 DAY AND approved_at >= NOW() - INTERVAL 60 DAY THEN TIMESTAMPDIFF(HOUR, created_at, approved_at) END) AS avg_prev,
         SUM(status NOT IN ('RECUSADO','CONCLUIDA')) AS open_now
       FROM requests WHERE ${osKindWhere()}`, OS_KIND_VALUES);
    const [spark] = await pool.query(
      `SELECT DATE(created_at) AS d, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND created_at >= CURDATE() - INTERVAL 29 DAY GROUP BY DATE(created_at)`, OS_KIND_VALUES);
    const sparkMap = new Map(spark.map((r) => [new Date(r.d).toISOString().slice(0, 10), Number(r.n) || 0]));
    const sparkVals = [];
    for (let i = 29; i >= 0; i--) { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - i); sparkVals.push(sparkMap.get(d.toISOString().slice(0, 10)) || 0); }
    const sparkPath = (vals, w = 120, h = 34) => {
      const max = Math.max(1, ...vals);
      return vals.map((v, i) => (i ? 'L' : 'M') + Math.round((i / (vals.length - 1)) * w) + ' ' + Math.round(h - 2 - (v / max) * (h - 4))).join(' ');
    };
    const delta = (now, prev) => {
      now = Number(now) || 0; prev = Number(prev) || 0;
      if (!prev) return now ? { dir: 'up', text: 'novo' } : { dir: 'flat', text: 'igual' };
      const p = Math.round(((now - prev) / prev) * 100);
      return { dir: p > 0 ? 'up' : p < 0 ? 'down' : 'flat', text: (p > 0 ? '+' : '') + p + '%' };
    };
    const fmtH = (h) => { h = Number(h); if (!Number.isFinite(h) || h <= 0) return '—'; return h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' dias'; };
    const app90 = Number(k.app_90) || 0; const rej90 = Number(k.rej_90) || 0;
    const kpis = [
      { label: 'Recebidos em 30 dias', value: Number(k.rec_now) || 0, delta: delta(k.rec_now, k.rec_prev), spark: sparkPath(sparkVals), tone: 'brand' },
      { label: 'Aprovados em 30 dias', value: Number(k.app_now) || 0, delta: delta(k.app_now, k.app_prev), tone: 'violet' },
      { label: 'Tempo até aprovar', value: fmtH(k.avg_now), delta: (() => { const d = delta(k.avg_now, k.avg_prev); d.dir = d.dir === 'up' ? 'bad' : d.dir === 'down' ? 'good' : d.dir; return d; })(), tone: 'amber' },
      { label: 'Taxa de aprovação (90 dias)', value: app90 + rej90 ? Math.round((app90 / (app90 + rej90)) * 100) + '%' : '—', ring: app90 + rej90 ? Math.round((app90 / (app90 + rej90)) * 100) : 0, tone: 'green' }
    ];

    // Composição dos pedidos em aberto: tipo de necessidade e gravidade
    const [needRows] = await pool.query(
      `SELECT sound_need_type AS t, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND status NOT IN ('RECUSADO','CONCLUIDA') GROUP BY sound_need_type`, OS_KIND_VALUES);
    const needLabels = { Manutencao: 'Manutenção', Aquisicao: 'Aquisição', Instalacao: 'Instalação' };
    const needColors = { Manutencao: '#2147C6', Aquisicao: '#E09A12', Instalacao: '#6D3FD8' };
    const needTotal = needRows.reduce((t, r) => t + (Number(r.n) || 0), 0);
    let acc = 0;
    const needs = needRows.map((r) => {
      const n = Number(r.n) || 0; const start = acc; acc += needTotal ? (n / needTotal) * 100 : 0;
      return { label: needLabels[r.t] || r.t || 'Outro', n, color: needColors[r.t] || '#A9B2C8', start, end: acc };
    }).sort((a, b) => b.n - a.n);
    const donut = needs.length ? 'conic-gradient(' + needs.map((x) => `${x.color} ${x.start.toFixed(1)}% ${x.end.toFixed(1)}%`).join(', ') + ')' : 'conic-gradient(#E4E8F1 0 100%)';
    const [sevRows] = await pool.query(
      `SELECT issue_severity AS s, COUNT(*) AS n FROM requests
       WHERE ${osKindWhere()} AND status NOT IN ('RECUSADO','CONCLUIDA') GROUP BY issue_severity`, OS_KIND_VALUES);
    const sevMap = Object.fromEntries(sevRows.map((r) => [r.s, Number(r.n) || 0]));
    const severity = [
      { key: 'Critica', label: 'Crítica', color: '#D93A3A' }, { key: 'Alta', label: 'Alta', color: '#E09A12' },
      { key: 'Media', label: 'Média', color: '#2147C6' }, { key: 'Baixa', label: 'Baixa', color: '#A9B2C8' }
    ].map((x) => ({ ...x, n: sevMap[x.key] || 0 }));
    const sevTotal = severity.reduce((t, x) => t + x.n, 0);

    // Atividade recente
    let activity = [];
    try {
      [activity] = await pool.query(
        `SELECT u.request_id, u.author_type, u.author_name, u.message, u.created_at, r.church_name, r.public_code, r.protocol
         FROM request_updates u JOIN requests r ON r.id = u.request_id
         WHERE ${osKindWhere('r.')}
         ORDER BY u.created_at DESC LIMIT 7`, OS_KIND_VALUES);
    } catch (err) { console.error(err); }

    const alerts = await operationalAlerts(pool);
    return res.render('admin/dashboard', {
      alerts,
      title: 'Início',
      stages,
      todo,
      week,
      map,
      topCities,
      months,
      monthsMax,
      kpis,
      needs,
      needTotal,
      donut,
      severity,
      sevTotal,
      openNow: Number(k.open_now) || 0,
      activity,
      formatDateTime,
      urgent,
      queueTotal: (await triageQueueIds()).length,
      combensLate: Number((await pool.query(
        `SELECT COUNT(*) AS n FROM requests WHERE ${osKindWhere()} AND status = 'OS_COMBENS_GERADA'
           AND COALESCE(combens_opened_at, updated_at) < NOW() - INTERVAL 30 DAY`, OS_KIND_VALUES))[0][0].n) || 0,
      stalled: { total: Number(stalled.total) || 0, waitingPastor: Number(stalled.waiting_pastor) || 0, oldest: Number(stalled.oldest) || 0 },
      queue,
      toOpen,
      month: { received: Number(monthRows[0].received) || 0, approved: Number(monthRows[0].approved) || 0 },
      formatDate
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o início.');
    return res.redirect('/admin/requests');
  }
});

router.get('/admin/requests', requireReviewer, async (req, res) => {
  const { q, church_code, pastor_name, city, issue_severity, start_date, end_date } = req.query;
  // Sem etapa escolhida: mostra os abertos (ou todos, quando vem de uma busca)
  const status = req.query.status || (q ? 'TODOS' : 'ABERTOS');

  const filters = [osKindWhere('r.')];
  const params = [...OS_KIND_VALUES];

  if (q && q.trim()) {
    const term = `%${q.trim()}%`;
    filters.push('(r.church_name LIKE ? OR r.church_code LIKE ? OR r.pastor_name LIKE ? OR r.public_code LIKE ? OR r.protocol LIKE ? OR r.city LIKE ?)');
    params.push(term, term, term, term, term, term);
  }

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
  if (status === 'TODOS') {
    // sem filtro de etapa
  } else if (status === 'ABERTOS') {
    filters.push("r.status NOT IN ('RECUSADO','CONCLUIDA')");
  } else if (status === 'COMBENS_ATRASADO') {
    filters.push("r.status = 'OS_COMBENS_GERADA' AND COALESCE(r.combens_opened_at, r.updated_at) < NOW() - INTERVAL 30 DAY");
  } else if (status === 'URGENTES') {
    // filtro aplicado abaixo, se a coluna existir
  } else if (status === 'PARADOS') {
    filters.push("r.status NOT IN ('RECUSADO','CONCLUIDA') AND r.updated_at < NOW() - INTERVAL 7 DAY");
  } else if (status) {
    const aliases = FILTER_ALIASES[status] || [status];
    filters.push(`r.status IN (${aliases.map(() => '?').join(',')})`);
    params.push(...aliases);
  }
  if (issue_severity) {
    filters.push('r.issue_severity = ?');
    params.push(issue_severity);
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
    const u = await urgentSql();
    if (status === 'URGENTES' && !u.on) filters.push('1 = 0');
    if (status === 'URGENTES' && u.on) filters.push("r.urgent_at IS NOT NULL AND r.status NOT IN ('RECUSADO','CONCLUIDA')");
    const whereClause2 = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const [requests] = await pool.query(
      `SELECT r.id, r.protocol, r.public_code, r.church_name, r.pastor_name, r.church_code, r.city, ${u.sel},
              r.status, r.issue_severity, r.sound_need_type, r.description, r.created_at, r.updated_at, r.combens_code,
              TIMESTAMPDIFF(DAY, r.updated_at, NOW()) AS days_stopped,
              TIMESTAMPDIFF(DAY, r.combens_opened_at, NOW()) AS combens_days,
              ${EVIDENCE_COLUMNS}
       FROM requests r
       ${whereClause2}
       ORDER BY (r.status IN ('CONCLUIDA','RECUSADO')), ${u.on ? "(r.urgent_at IS NULL OR r.status IN ('CONCLUIDA','RECUSADO'))," : ''}
                CASE WHEN r.status IN ('CONCLUIDA','RECUSADO') THEN r.updated_at END DESC,
                FIELD(r.issue_severity, 'Critica', 'Alta', 'Media', 'Baixa'),
                r.created_at ASC
       LIMIT 500`,
      params
    );

    return res.render('admin/requests', {
      title: 'Pedidos',
      requests,
      filters: { q, church_code, pastor_name, city, status, issue_severity, start_date, end_date },
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao listar OS Sonorização.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/requests/:id', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS approved_by_name, su.name AS requester_user_name
       FROM requests r
       LEFT JOIN (SELECT id, name FROM users) u ON u.id = r.approved_by
       LEFT JOIN users su ON su.id = r.requester_user_id
       WHERE r.id = ?`,
      [requestId]
    );

    if (rows.length === 0) {
      req.flash('error', 'OS Sonorização não encontrada.');
      return res.redirect('/admin/requests');
    }

    const request = rows[0];
    const [files] = await pool.query(
      `SELECT id, original_name, mime_type, size_bytes, created_at
       FROM request_files
       WHERE request_id = ? ${OS_KIND_VALUES.includes(request.os_kind) ? "AND file_type = 'anexo'" : ''}
       ORDER BY id ASC`,
      [requestId]
    );
    const [updates] = await pool.query(
      'SELECT id, author_type, author_name, message, created_at FROM request_updates WHERE request_id = ? ORDER BY created_at ASC, id ASC',
      [requestId]
    );
    const [notifications] = await pool.query(
      `SELECT id, event, channel, recipient, message, status, created_at
       FROM notification_logs
       WHERE request_id = ?
       ORDER BY created_at DESC
       LIMIT 20`,
      [requestId]
    );
    const notesOn = await hasTable('request_notes');
    const [notes] = notesOn ? await pool.query(
      'SELECT id, user_id, author_name, body, created_at FROM request_notes WHERE request_id = ? ORDER BY created_at DESC', [requestId]) : [[]];
    const maintOn = await hasTable('church_maintenance');
    const [linkedMaint] = maintOn ? await pool.query(
      'SELECT id, done_at, kind, equipment FROM church_maintenance WHERE request_id = ? ORDER BY done_at DESC', [requestId]) : [[]];
    let fila = null;
    if (req.query.fila === '1') {
      const ids = await triageQueueIds();
      const idx = ids.indexOf(requestId);
      fila = { total: ids.length, position: idx >= 0 ? idx + 1 : null, nextId: idx >= 0 ? ids[idx + 1] || null : ids[0] || null };
    }
    const replyTemplates = await loadTemplates();
    // Vídeos: link assinado para o pastor assistir sem login e se já existe capa (prévia do relatório).
    const videoCovers = await coversForRequest(requestId).catch(() => new Map());
    const videoShare = {};
    files.filter((file) => file.mime_type && file.mime_type.startsWith('video/')).forEach((file) => {
      const link = videoShareLink(req.app.locals.siteUrl, file.id);
      videoShare[file.id] = { url: link.url, validUntil: link.validUntilLabel, hasCover: videoCovers.has(Number(file.id)) };
    });
    return res.render('admin/request-detail', {
      replyTemplates,
      videoShare,
      reportFilename: pastorReportFilename(request),
      title: `Analisar OS ${request.protocol}`,
      fila,
      planningOn: await hasColumn('requests', 'planning_semester'),
      urgentOn: await hasColumn('requests', 'urgent_at'),
      notesOn,
      notes,
      maintOn,
      linkedMaint,
      request,
      files,
      updates,
      notifications,
      checklist: parseChecklist(request.checklist_json),
      isOs: OS_KIND_VALUES.includes(request.os_kind),
      whatsappUrl,
      formatDate,
      formatDateTime,
      formatCategory,
      formatPriority,
      formatCurrency
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar OS Sonorização.');
    return res.redirect('/admin/requests');
  }
});

router.get('/admin/reports', requireReviewer, async (req, res) => {
  const { where, params, filters } = buildReportFilters(req.query);
  const approvalStatuses = "('APROVADO','PRONTA_PARA_COMBENS','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA')";
  const approvalWhere = where ? `${where} AND status IN ${approvalStatuses}` : `WHERE status IN ${approvalStatuses}`;

  try {
    const [countsRows] = await pool.query(
      `SELECT status, COUNT(*) AS total FROM requests ${where} GROUP BY status`,
      params
    );
    const counts = normalizeWorkflowCounts(countsRows);

    const [recent] = await pool.query(
      `SELECT r.id, r.protocol, r.requester_name, r.church_code, r.city, r.status, r.created_at
       FROM requests r
       ${where}
       ORDER BY r.created_at DESC
       LIMIT 20`,
      params
    );

    const [approvalRows] = await pool.query(
      `SELECT r.id, r.protocol, r.combens_code AS catalog_code, r.approved_at, u.name AS approved_by_name
       FROM requests r
       LEFT JOIN (SELECT id, name FROM users) u ON u.id = r.approved_by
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

    const [byChurch] = await pool.query(
      `SELECT church_name, church_code, city, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY church_name, church_code, city
       ORDER BY total DESC
       LIMIT 10`,
      params
    );

    const [bySeverity] = await pool.query(
      `SELECT issue_severity, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY issue_severity
       ORDER BY FIELD(issue_severity, 'Critica', 'Alta', 'Media', 'Baixa')`,
      params
    );

    const [slaRows] = await pool.query(
      `SELECT protocol, public_code, church_name, status,
              TIMESTAMPDIFF(DAY, updated_at, NOW()) AS days_stopped
       FROM requests
       ${where ? `${where} AND status NOT IN ('RECUSADO','CONCLUIDA')` : "WHERE status NOT IN ('RECUSADO','CONCLUIDA')"}
       ORDER BY days_stopped DESC
       LIMIT 10`,
      params
    );

    const [allCities] = await pool.query(
      `SELECT city, COUNT(*) AS total FROM requests ${where} GROUP BY city`,
      params
    );
    const MAP_W = 900;
    const MAP_H = 340;
    const map = { ...buildMapPoints(allCities, MAP_W, MAP_H), regions: regionLabels(MAP_W), width: MAP_W, height: MAP_H };
    const byRegion = groupByRegion(allCities);

    // Pedidos por polo ou área e evolução mês a mês.
    const groupBy = req.query.agrupar === 'area' ? 'area' : 'district';
    const byGroup = await loadGroupStats(pool, where, params, groupBy);
    const monthly = await loadMonthly(pool, where, params, filters);
    const filterOptions = await loadFilterOptions(pool, osKindWhere(), OS_KIND_VALUES);

    return res.render('admin/reports', {
      title: 'Relatórios',
      map,
      byRegion,
      byGroup,
      groupBy,
      monthly,
      filterOptions,
      counts,
      recent,
      approvals: approvalRows,
      byCategory,
      byCity,
      byChurch,
      bySeverity,
      slaRows,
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

﻿router.get('/admin/reports/pdf', requireReviewer, async (req, res) => {
  const { where, params, filters } = buildReportFilters(req.query);
  const approvalStatuses = "('APROVADO','PRONTA_PARA_COMBENS','APROVADA_PARA_COMBENS','ENVIADA_AO_PRESBITERIO','OS_COMBENS_GERADA','CONCLUIDA')";
  const approvalWhere = where ? `${where} AND status IN ${approvalStatuses}` : `WHERE status IN ${approvalStatuses}`;

  try {
    const [countsRows] = await pool.query(
      `SELECT status, COUNT(*) AS total FROM requests ${where} GROUP BY status`,
      params
    );
    const counts = normalizeWorkflowCounts(countsRows);
    const statusCounts = countsRows.reduce((acc, row) => {
      acc[row.status] = Number(row.total) || 0;
      return acc;
    }, {});
    const total = counts.PENDENTE + counts.APROVADO + counts.RECUSADO;
    const approvalRate = total ? Math.round((counts.APROVADO / total) * 100) : 0;

    const [recent] = await pool.query(
      `SELECT r.protocol, r.public_code, r.requester_name, r.church_name, r.church_code, r.city,
              r.issue_severity, r.status, r.combens_code, r.created_at
       FROM requests r
       ${where}
       ORDER BY r.created_at DESC
       LIMIT 18`,
      params
    );

    const [approvalRows] = await pool.query(
      `SELECT r.protocol, r.public_code, r.church_name, r.city,
              r.combens_code AS catalog_code,
              r.status, r.approved_at, u.name AS approved_by_name
       FROM requests r
       LEFT JOIN (SELECT id, name FROM users) u ON u.id = r.approved_by
       ${approvalWhere}
       ORDER BY r.approved_at DESC, r.updated_at DESC
       LIMIT 12`,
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
       LIMIT 8`,
      params
    );

    const [byChurch] = await pool.query(
      `SELECT church_name, church_code, city, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY church_name, church_code, city
       ORDER BY total DESC
       LIMIT 8`,
      params
    );

    const [bySeverity] = await pool.query(
      `SELECT issue_severity, COUNT(*) AS total
       FROM requests
       ${where}
       GROUP BY issue_severity
       ORDER BY FIELD(issue_severity, 'Critica', 'Alta', 'Media', 'Baixa')`,
      params
    );

    const [slaRows] = await pool.query(
      `SELECT protocol, public_code, church_name, status,
              TIMESTAMPDIFF(DAY, updated_at, NOW()) AS days_stopped
       FROM requests
       ${where ? `${where} AND status NOT IN ('RECUSADO','CONCLUIDA')` : "WHERE status NOT IN ('RECUSADO','CONCLUIDA')"}
       ORDER BY days_stopped DESC
       LIMIT 8`,
      params
    );

    let monthTitle = '';
    let maintenance = [];
    if (req.query.mensal === '1' && req.query.start_date) {
      const d = new Date(req.query.start_date + 'T12:00:00');
      monthTitle = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
      if (await hasTable('church_maintenance')) {
        [maintenance] = await pool.query(
          `SELECT m.*, c.church_name FROM church_maintenance m LEFT JOIN churches c ON c.church_code = m.church_code
           WHERE m.done_at BETWEEN ? AND ? ORDER BY m.done_at ASC`, [req.query.start_date, req.query.end_date || req.query.start_date]);
      }
    }
    const byDistrict = await loadGroupStats(pool, where, params, 'district');
    const byArea = await loadGroupStats(pool, where, params, 'area');
    const monthly = monthTitle ? null : await loadMonthly(pool, where, params, filters);
    const filename = monthTitle ? 'relatorio-mensal-' + String(req.query.start_date).slice(0, 7) + '.pdf' : 'relatorio-pedidos-sonorizacao.pdf';
    const pdfBuffer = await createPdfBuffer((doc) => {
      drawReportsPdf(doc, { statusCounts, bySeverity, byCity, byChurch, slaRows, recent, approvalRows, filters, formatDateTime, monthTitle, maintenance, byDistrict, byArea, monthly });
    }, { margin: 40, size: 'A4', bufferPages: true });

    await saveGeneratedDocument({
      userId: req.session.user.id,
      documentType: 'reports_pdf',
      filename,
      fileBuffer: pdfBuffer
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao gerar PDF.');
    return res.redirect('/admin/reports');
  }
});

router.get('/admin/reports/csv', requireReviewer, async (req, res) => {
  const { where, params } = buildReportFilters(req.query);

  function csvValue(value) {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }

  try {
    if (req.query.resumo === 'polo' || req.query.resumo === 'area') {
      const byArea = req.query.resumo === 'area';
      const groups = await loadGroupStats(pool, where, params, byArea ? 'area' : 'district');
      const out = [
        [byArea ? 'Área' : 'Polo', 'Pedidos', 'Aprovados', 'Indeferidos', 'Aguardando', 'Aprovação (%)', 'Pedidos respondidos', 'Tempo médio até a 1ª resposta (dias)'].map(csvValue).join(';'),
        ...groups.map((g) => [g.name, g.total, g.approved, g.rejected, g.pending, g.rate === null ? '' : g.rate, g.answered,
          g.avgHours === null ? '' : (g.avgHours / 24).toFixed(1).replace('.', ',')].map(csvValue).join(';'))
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="pedidos-por-${byArea ? 'area' : 'polo'}.csv"`);
      return res.send(`\uFEFF${out.join('\n')}`);
    }
    const [rows] = await pool.query(
      `SELECT protocol, public_code, church_name, church_code, pastor_name, contact,
              city, district, area, sound_need_type, issue_severity, status,
              combens_code, created_at, updated_at
       FROM requests
       ${where}
       ORDER BY created_at DESC`,
      params
    );

    const header = [
      'Protocolo',
      'Codigo Publico',
      'Igreja',
      'Codigo Igreja',
      'Pastor',
      'Contato',
      'Cidade',
      'Polo',
      'Área',
      'Tipo',
      'Gravidade',
      'Status',
      'COMBENS',
      'Criada em',
      'Atualizada em'
    ];

    const lines = [
      header.map(csvValue).join(';'),
      ...rows.map((row) => [
        row.protocol,
        row.public_code,
        row.church_name,
        row.church_code,
        row.pastor_name,
        row.contact,
        row.city,
        row.district,
        row.area,
        row.sound_need_type,
        row.issue_severity,
        row.status,
        row.combens_code,
        formatDateTime(row.created_at),
        formatDateTime(row.updated_at)
      ].map(csvValue).join(';'))
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="os-sonorizacao-relatorio.csv"');
    return res.send(`\uFEFF${lines.join('\n')}`);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao gerar CSV.');
    return res.redirect('/admin/reports');
  }
});

router.get('/admin/documents/:id/download', requireReviewer, async (req, res) => {
  const documentId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT id, request_id, document_type, filename, mime_type, file_data
       FROM generated_documents
       WHERE id = ?
       LIMIT 1`,
      [documentId]
    );

    if (!rows.length) {
      req.flash('error', 'Documento não encontrado.');
      return res.redirect('/admin/dashboard');
    }

    const document = rows[0];
    res.setHeader('Content-Type', document.mime_type || 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${document.filename}"`);
    return res.send(document.file_data);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao baixar documento.');
    return res.redirect('/admin/dashboard');
  }
});

// Histórico de uma igreja: todos os pedidos dela
router.get('/admin/churches/:code/history', requireReviewer, async (req, res) => {
  const code = String(req.params.code || '').trim();
  try {
    const [churchRows] = await pool.query('SELECT * FROM churches WHERE church_code = ? LIMIT 1', [code]);
    const official = findIgreja(code);
    const [requests] = await pool.query(
      `SELECT r.id, r.protocol, r.public_code, r.status, r.issue_severity, r.sound_need_type, r.description,
              r.equipment_console, r.equipment_speakers, r.equipment_microphones,
              r.combens_code, r.created_at, r.updated_at, r.approved_at, r.requester_name,
              ${EVIDENCE_COLUMNS}
       FROM requests r
       WHERE r.church_code = ? AND ${osKindWhere('r.')}
       ORDER BY r.created_at DESC`,
      [code, ...OS_KIND_VALUES]
    );
    if (!churchRows.length && !official && !requests.length) {
      req.flash('error', 'Igreja não encontrada.');
      return res.redirect('/admin/churches');
    }
    const saved = churchRows[0] || {};
    const church = {
      id: saved.id,
      church_code: code,
      church_name: saved.church_name || (official && official.church_name) || (requests[0] && requests[0].church_name) || 'Igreja ' + code,
      pastor_name: saved.pastor_name || (official && official.pastor_name) || '',
      city: saved.city || (official && official.city) || '',
      district: saved.district || (official && official.district) || '',
      contact: saved.contact || ''
    };
    const count = (list) => requests.filter((r) => list.includes(r.status)).length;
    const stats = {
      total: requests.length,
      open: requests.filter((r) => !['CONCLUIDA', 'RECUSADO'].includes(r.status)).length,
      approved: count(['APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO', 'OS_COMBENS_GERADA', 'CONCLUIDA']),
      done: count(['CONCLUIDA']),
      rejected: count(['RECUSADO'])
    };
    const maintOn = await hasTable('church_maintenance');
    const [maintenance] = maintOn ? await pool.query(
      `SELECT m.*, r.public_code, r.protocol FROM church_maintenance m LEFT JOIN requests r ON r.id = m.request_id
       WHERE m.church_code = ? ORDER BY m.done_at DESC, m.id DESC`, [code]) : [[]];
    // Equipamentos que já tiveram 2+ manutenções: sinal de que talvez valha trocar
    const eqCount = new Map();
    maintenance.forEach((m) => { const k = String(m.equipment || '').trim().toLowerCase(); if (k) eqCount.set(k, { name: m.equipment, n: ((eqCount.get(k) || {}).n || 0) + 1 }); });
    const repeated = [...eqCount.values()].filter((e) => e.n >= 2).sort((a, b) => b.n - a.n);
    const maintCost = maintenance.reduce((t, m) => t + (Number(m.cost) || 0), 0);
    const fromRequest = req.query.pedido ? requests.find((r) => String(r.id) === String(req.query.pedido)) || null : null;
    const equipOn = await hasTable('church_equipment');
    const [equipment] = equipOn ? await pool.query(
      `SELECT * FROM church_equipment WHERE church_code = ?
       ORDER BY FIELD(category, ${EQUIP_CATEGORIES.map(() => '?').join(',')}), description`, [code, ...EQUIP_CATEGORIES]) : [[]];
    const thisYear = new Date().getFullYear();
    equipment.forEach((e) => {
      e.age = e.acquired_year ? thisYear - e.acquired_year : null;
      e.old = e.age !== null && e.age >= EQUIP_OLD_YEARS;
      // quantas manutenções citam este equipamento
      const key = String(e.description || '').trim().toLowerCase();
      e.repairs = key ? maintenance.filter((m) => String(m.equipment || '').toLowerCase().includes(key) || key.includes(String(m.equipment || '').trim().toLowerCase())).length : 0;
    });
    const equipAttention = equipment.filter((e) => ['Ruim', 'Parado'].includes(e.condition) || e.old || e.repairs >= 2).length;
    const editingEquip = req.query.equip ? equipment.find((e) => String(e.id) === String(req.query.equip)) || null : null;
    return res.render('admin/church-history', {
      title: church.church_name, church, requests, stats, formatDate,
      maintOn, maintenance, repeated, maintCost, fromRequest, showMaintForm: Boolean(fromRequest) || req.query.manutencao === '1',
      equipOn, equipment, equipAttention, editingEquip, showEquipForm: Boolean(editingEquip) || req.query.equip === 'novo',
      equipPrefill: req.query.equip === 'novo' && (req.query.cat || req.query.desc) ? { category: EQUIP_CATEGORIES.includes(req.query.cat) ? req.query.cat : undefined, description: String(req.query.desc || '').slice(0, 150) } : null,
      EQUIP_CATEGORIES, EQUIP_CONDITIONS, EQUIP_OLD_YEARS
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar o histórico da igreja.');
    return res.redirect('/admin/churches');
  }
});

// ---- Anotações internas do pedido (o pastor não vê) ----
router.post('/admin/requests/:id/notes', requireReviewer, async (req, res) => {
  const id = Number(req.params.id);
  const body = String(req.body.body || '').trim().slice(0, 4000);
  const back = '/admin/requests/' + id + (req.body.fila === '1' ? '?fila=1' : '') + '#notas';
  if (!body) { req.flash('error', 'Escreva a anotação.'); return res.redirect(back); }
  try {
    await pool.query('INSERT INTO request_notes (request_id, user_id, author_name, body) VALUES (?, ?, ?, ?)',
      [id, req.session.user.id, req.session.user.name || null, body]);
    req.flash('success', 'Anotação salva.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível salvar a anotação.');
  }
  return res.redirect(back);
});

router.post('/admin/notes/:id/delete', requireReviewer, async (req, res) => {
  const [rows] = await pool.query('SELECT request_id, user_id FROM request_notes WHERE id = ? LIMIT 1', [req.params.id]).catch(() => [[]]);
  const note = rows[0];
  if (!note) return res.redirect('/admin/requests');
  // só quem escreveu (ou um admin) pode apagar
  if (note.user_id !== req.session.user.id && req.session.user.role !== 'admin') {
    req.flash('error', 'Só quem escreveu pode apagar esta anotação.');
  } else {
    await pool.query('DELETE FROM request_notes WHERE id = ?', [req.params.id]);
    req.flash('success', 'Anotação apagada.');
  }
  return res.redirect('/admin/requests/' + note.request_id + '#notas');
});

// ---- Histórico de manutenção da igreja ----
const MAINT_KINDS = ['Manutenção', 'Troca', 'Compra', 'Instalação', 'Visita técnica'];

// ---- Backup: cópia do banco para guardar fora do servidor ----
router.get('/admin/backup', requireAdmin, async (req, res) => {
  let last = null;
  try {
    const [rows] = await pool.query("SELECT a.created_at, u.name FROM audit_logs a LEFT JOIN (SELECT id, name FROM users) u ON u.id = a.user_id WHERE a.action = 'BACKUP_DOWNLOAD' ORDER BY a.created_at DESC LIMIT 1");
    last = rows[0] || null;
  } catch (err) { console.error(err); }
  return res.render('admin/backup', { title: 'Backup', last, formatDateTime });
});

router.get('/admin/backup/download', requireAdmin, async (req, res) => {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  try {
    await pool.query('INSERT INTO audit_logs (user_id, action, meta_json) VALUES (?, ?, ?)', [req.session.user.id, 'BACKUP_DOWNLOAD', JSON.stringify({ at: new Date().toISOString() })]);
  } catch (err) { console.error(err); }
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Content-Disposition', 'attachment; filename="backup-sonorizacao-' + stamp + '.sql.gz"');
  res.setHeader('Cache-Control', 'no-store');
  try {
    await require('../utils/dbBackup').streamBackup(res);
  } catch (err) {
    console.error('Falha no backup:', err);
    if (!res.headersSent) return res.status(500).send('Não foi possível gerar o backup.');
    res.destroy(err);
  }
});

// ---- Respostas prontas (a equipe edita os textos) ----
router.get('/admin/respostas', requireReviewer, async (req, res) => {
  const on = await hasTable('reply_templates');
  let templates = [];
  if (on) {
    try {
      await seedReplyTemplates();
      [templates] = await pool.query('SELECT * FROM reply_templates ORDER BY kind, sort_order, id');
    } catch (err) { console.error(err); }
  }
  const editing = req.query.editar ? templates.find((t) => String(t.id) === String(req.query.editar)) || null : null;
  const newKind = REPLY_KINDS[req.query.novo] ? req.query.novo : null;
  return res.render('admin/reply-templates', { title: 'Respostas prontas', on, templates, kinds: REPLY_KINDS, editing, newKind });
});

router.post('/admin/respostas', requireReviewer, async (req, res) => {
  const id = Number(req.body.id) || null;
  const kind = REPLY_KINDS[req.body.kind] ? req.body.kind : null;
  const label = String(req.body.label || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const body = String(req.body.body || '').trim().slice(0, 2000);
  if (!kind || !label || !body) {
    req.flash('error', 'Preencha o nome do botão e o texto.');
    return res.redirect('/admin/respostas' + (id ? '?editar=' + id : '?novo=' + (kind || 'adjust')));
  }
  try {
    if (id) {
      await pool.query('UPDATE reply_templates SET kind = ?, label = ?, body = ?, updated_by = ? WHERE id = ?', [kind, label, body, req.session.user.id, id]);
      req.flash('success', 'Resposta atualizada.');
    } else {
      const [[{ next }]] = await pool.query('SELECT COALESCE(MAX(sort_order), 0) + 10 AS next FROM reply_templates WHERE kind = ?', [kind]);
      await pool.query('INSERT INTO reply_templates (kind, label, body, sort_order, updated_by) VALUES (?, ?, ?, ?, ?)', [kind, label, body, next, req.session.user.id]);
      req.flash('success', 'Resposta criada. Ela já aparece no pedido.');
    }
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível salvar a resposta.');
  }
  return res.redirect('/admin/respostas#' + kind);
});

router.post('/admin/respostas/:id/delete', requireReviewer, async (req, res) => {
  try {
    await pool.query('DELETE FROM reply_templates WHERE id = ?', [req.params.id]);
    req.flash('success', 'Resposta removida.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível remover.');
  }
  return res.redirect('/admin/respostas');
});

router.post('/admin/respostas/:id/move', requireReviewer, async (req, res) => {
  // Sobe ou desce a resposta na ordem dos botões
  try {
    const [[cur]] = await pool.query('SELECT id, kind, sort_order FROM reply_templates WHERE id = ?', [req.params.id]);
    if (cur) {
      const up = req.body.dir === 'up';
      const [[other]] = await pool.query(
        `SELECT id, sort_order FROM reply_templates WHERE kind = ? AND sort_order ${up ? '<' : '>'} ? ORDER BY sort_order ${up ? 'DESC' : 'ASC'} LIMIT 1`,
        [cur.kind, cur.sort_order]);
      if (other) {
        await pool.query('UPDATE reply_templates SET sort_order = ? WHERE id = ?', [other.sort_order, cur.id]);
        await pool.query('UPDATE reply_templates SET sort_order = ? WHERE id = ?', [cur.sort_order, other.id]);
      }
    }
  } catch (err) { console.error(err); }
  return res.redirect('/admin/respostas');
});

// ---- Planilha do inventário de todas as igrejas ----
router.get('/admin/equipment.csv', requireReviewer, async (req, res) => {
  if (!(await hasTable('church_equipment'))) {
    req.flash('error', 'O inventário ainda não está disponível.');
    return res.redirect('/admin/churches');
  }
  // Aspas e proteção contra fórmulas (texto começando com = + - @ vira texto no Excel)
  const cell = (v) => {
    let t = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  try {
    const [rows] = await pool.query(
      `SELECT e.*, c.church_name, c.city, c.district
       FROM church_equipment e LEFT JOIN churches c ON c.church_code = e.church_code
       ORDER BY c.church_name, e.category, e.description`);
    const year = new Date().getFullYear();
    const header = ['Igreja', 'Código', 'Cidade', 'Polo', 'Tipo', 'Marca e modelo', 'Quantidade', 'Ano de compra', 'Anos de uso', 'Estado', 'Precisa de atenção', 'Observação', 'Atualizado em'];
    const lines = [header.map(cell).join(';')].concat(rows.map((e) => {
      const age = e.acquired_year ? year - e.acquired_year : '';
      const attention = ['Ruim', 'Parado'].includes(e.condition) || (age !== '' && age >= EQUIP_OLD_YEARS) ? 'Sim' : 'Não';
      return [e.church_name || '', e.church_code, e.city || '', e.district || '', e.category, e.description, e.quantity,
        e.acquired_year || '', age, e.condition, attention, e.notes || '', formatDateTime(e.updated_at)].map(cell).join(';');
    }));
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="inventario-equipamentos-' + stamp + '.csv"');
    return res.send('\uFEFF' + lines.join('\r\n'));
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível gerar a planilha.');
    return res.redirect('/admin/churches');
  }
});

// ---- Equipamentos da igreja (inventário) ----
router.post('/admin/churches/:code/equipment', requireReviewer, async (req, res) => {
  const code = String(req.params.code || '').trim();
  const back = '/admin/churches/' + encodeURIComponent(code) + '/history';
  const id = Number(req.body.id) || null;
  const category = EQUIP_CATEGORIES.includes(req.body.category) ? req.body.category : 'Outros';
  const description = String(req.body.description || '').trim().slice(0, 150);
  const quantity = Math.min(999, Math.max(1, parseInt(req.body.quantity, 10) || 1));
  const yearNum = parseInt(req.body.acquired_year, 10);
  const year = yearNum >= 1970 && yearNum <= new Date().getFullYear() ? yearNum : null;
  const condition = EQUIP_CONDITIONS.includes(req.body.condition) ? req.body.condition : 'Bom';
  const notes = String(req.body.notes || '').trim().slice(0, 255) || null;
  if (!description) { req.flash('error', 'Informe o equipamento (marca e modelo).'); return res.redirect(back + '?equip=' + (id || 'novo') + '#equipamentos'); }
  try {
    if (id) {
      await pool.query(
        'UPDATE church_equipment SET category = ?, description = ?, quantity = ?, acquired_year = ?, `condition` = ?, notes = ?, updated_by = ? WHERE id = ? AND church_code = ?',
        [category, description, quantity, year, condition, notes, req.session.user.id, id, code]);
      req.flash('success', 'Equipamento atualizado.');
    } else {
      await pool.query(
        'INSERT INTO church_equipment (church_code, category, description, quantity, acquired_year, `condition`, notes, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [code, category, description, quantity, year, condition, notes, req.session.user.id]);
      req.flash('success', 'Equipamento cadastrado.');
    }
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível salvar o equipamento.');
  }
  return res.redirect(back + '#equipamentos');
});

router.post('/admin/equipment/:id/delete', requireReviewer, async (req, res) => {
  const [rows] = await pool.query('SELECT church_code FROM church_equipment WHERE id = ? LIMIT 1', [req.params.id]).catch(() => [[]]);
  if (!rows[0]) return res.redirect('/admin/churches');
  await pool.query('DELETE FROM church_equipment WHERE id = ?', [req.params.id]);
  req.flash('success', 'Equipamento removido do inventário.');
  return res.redirect('/admin/churches/' + encodeURIComponent(rows[0].church_code) + '/history#equipamentos');
});
router.post('/admin/churches/:code/maintenance', requireReviewer, async (req, res) => {
  const code = String(req.params.code || '').trim();
  const back = '/admin/churches/' + encodeURIComponent(code) + '/history';
  const kind = MAINT_KINDS.includes(req.body.kind) ? req.body.kind : 'Manutenção';
  const equipment = String(req.body.equipment || '').trim().slice(0, 150);
  const description = String(req.body.description || '').trim().slice(0, 4000) || null;
  const doneAt = /^\d{4}-\d{2}-\d{2}$/.test(req.body.done_at || '') ? req.body.done_at : new Date().toISOString().slice(0, 10);
  const costRaw = String(req.body.cost || '').replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  const cost = costRaw && Number.isFinite(Number(costRaw)) ? Number(costRaw) : null;
  const requestId = Number(req.body.request_id) || null;
  if (!equipment) { req.flash('error', 'Informe o equipamento.'); return res.redirect(back + '?manutencao=1#manutencao'); }
  try {
    await pool.query(
      `INSERT INTO church_maintenance (church_code, request_id, done_at, kind, equipment, description, cost, user_id, author_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code, requestId, doneAt, kind, equipment, description, cost, req.session.user.id, req.session.user.name || null]);
    req.flash('success', 'Manutenção registrada.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Não foi possível registrar a manutenção.');
  }
  return res.redirect(back + '#manutencao');
});

router.post('/admin/maintenance/:id/delete', requireReviewer, async (req, res) => {
  const [rows] = await pool.query('SELECT church_code FROM church_maintenance WHERE id = ? LIMIT 1', [req.params.id]).catch(() => [[]]);
  if (!rows[0]) return res.redirect('/admin/churches');
  await pool.query('DELETE FROM church_maintenance WHERE id = ?', [req.params.id]);
  req.flash('success', 'Registro removido.');
  return res.redirect('/admin/churches/' + encodeURIComponent(rows[0].church_code) + '/history#manutencao');
});

// ---- Relatório mensal em PDF ----
router.get('/admin/reports/mensal', requireReviewer, (req, res) => {
  const m = /^(\d{4})-(\d{2})$/.exec(String(req.query.mes || ''));
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
  return res.redirect('/admin/reports/pdf?start_date=' + iso(d) + '&end_date=' + iso(last) + '&mensal=1');
});

router.get('/admin/churches', requireReviewer, async (req, res) => {
  try { await syncOfficialChurches(); } catch (err) { console.error(err); }
  const { q, edit } = req.query;
  const filters = [];
  const params = [];

  if (q) {
    filters.push('(church_code LIKE ? OR church_name LIKE ? OR city LIKE ? OR pastor_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  try {
    const [churches] = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM requests r WHERE r.church_code = c.church_code AND ${osKindWhere('r.')}) AS requests_count,
              (SELECT COUNT(*) FROM requests r WHERE r.church_code = c.church_code AND ${osKindWhere('r.')} AND r.status NOT IN ('RECUSADO','CONCLUIDA')) AS open_count
       FROM churches c
       ${where}
       ORDER BY c.church_name ASC
       LIMIT 200`,
      [...OS_KIND_VALUES, ...OS_KIND_VALUES, ...params]
    );

    let editing = null;
    if (edit) {
      const [editRows] = await pool.query(
        'SELECT * FROM churches WHERE id = ? LIMIT 1',
        [Number(edit)]
      );
      editing = editRows[0] || null;
    }

    return res.render('admin/churches', {
      title: 'Igrejas',
      churches,
      editing,
      filters: { q, view: req.query.view || 'todas' },
      showForm: Boolean(editing) || req.query.novo === '1',
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar igrejas.');
    return res.redirect('/admin/dashboard');
  }
});

router.post('/admin/churches', requireReviewer, async (req, res) => {
  const {
    id,
    church_code,
    church_name,
    city,
    district,
    area,
    pastor_name,
    contact,
    is_active
  } = req.body;

  if (!church_code || !church_name) {
    req.flash('error', 'Informe código e nome da igreja.');
    return res.redirect('/admin/churches');
  }

  try {
    if (id) {
      await pool.query(
        `UPDATE churches
         SET church_code = ?, church_name = ?, city = ?, district = ?, area = ?, pastor_name = ?, contact = ?, is_active = ?
         WHERE id = ?`,
        [
          church_code.trim(),
          church_name.trim(),
          city || null,
          district || null,
          area || null,
          pastor_name || null,
          contact || null,
          is_active === 'on' ? 1 : 0,
          Number(id)
        ]
      );
      req.flash('success', 'Igreja atualizada.');
    } else {
      await pool.query(
        `INSERT INTO churches (church_code, church_name, city, district, area, pastor_name, contact, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          church_code.trim(),
          church_name.trim(),
          city || null,
          district || null,
          area || null,
          pastor_name || null,
          contact || null,
          is_active === 'on' ? 1 : 0
        ]
      );
      req.flash('success', 'Igreja cadastrada.');
    }

    await pool.query(
      `INSERT INTO audit_logs (user_id, action, meta_json)
       VALUES (?, 'UPSERT_CHURCH', JSON_OBJECT('church_code', ?))`,
      [req.session.user.id, church_code.trim()]
    );
    return res.redirect('/admin/churches');
  } catch (err) {
    console.error(err);
    req.flash('error', `Erro ao salvar igreja: ${err.sqlMessage || err.message}`);
    return res.redirect('/admin/churches');
  }
});

router.post('/admin/churches/:id/toggle', requireReviewer, async (req, res) => {
  const churchId = Number(req.params.id);
  try {
    await pool.query(
      'UPDATE churches SET is_active = IF(is_active = 1, 0, 1) WHERE id = ?',
      [churchId]
    );
    req.flash('success', 'Status da igreja atualizado.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar igreja.');
  }
  return res.redirect('/admin/churches');
});

router.get('/admin/notifications', requireReviewer, async (req, res) => {
  const { status, event, q } = req.query;
  const filters = [osKindWhere('r.')];
  const params = [...OS_KIND_VALUES];

  if (status) {
    filters.push('nl.status = ?');
    params.push(status);
  }
  if (event) {
    filters.push('nl.event LIKE ?');
    params.push(`%${event}%`);
  }
  if (q) {
    filters.push('(r.protocol LIKE ? OR r.public_code LIKE ? OR r.church_name LIKE ? OR nl.recipient LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  try {
    const [notifications] = await pool.query(
      `SELECT nl.*, r.protocol, r.public_code, r.church_name, r.church_code, r.contact, r.status AS request_status
       FROM notification_logs nl
       INNER JOIN requests r ON r.id = nl.request_id
       WHERE ${filters.join(' AND ')}
       ORDER BY nl.created_at DESC
       LIMIT 150`,
      params
    );

    const [summaryRows] = await pool.query(
      `SELECT nl.status, COUNT(*) AS total
       FROM notification_logs nl
       INNER JOIN requests r ON r.id = nl.request_id
       WHERE ${osKindWhere('r.')}
       GROUP BY nl.status`,
      OS_KIND_VALUES
    );
    const summary = summaryRows.reduce((acc, row) => {
      acc[row.status] = Number(row.total) || 0;
      return acc;
    }, {});

    return res.render('admin/notifications', {
      title: 'Notificações',
      notifications,
      summary,
      filters: { status, event, q },
      whatsappUrl,
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar notificações.');
    return res.redirect('/admin/dashboard');
  }
});

router.post('/admin/requests/:id/notifications/clear-old', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  try {
    await pool.query(
      `UPDATE notification_logs
       SET status = 'manual', provider_response = 'Descartado no painel (aviso antigo)'
       WHERE request_id = ? AND status = 'queued'
         AND id <> (SELECT id FROM (SELECT MAX(id) AS id FROM notification_logs WHERE request_id = ? AND status = 'queued') AS last)`,
      [requestId, requestId]
    );
    req.flash('success', 'Avisos antigos descartados.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao descartar avisos.');
  }
  return res.redirect(`/admin/requests/${requestId}`);
});

router.post('/admin/notifications/:id/mark-sent', requireReviewer, async (req, res) => {
  const notificationId = Number(req.params.id);
  try {
    await pool.query(
      `UPDATE notification_logs
       SET status = 'manual', sent_at = NOW(), provider_response = 'Marcado manualmente no painel'
       WHERE id = ?`,
      [notificationId]
    );
    req.flash('success', 'Notificação marcada como enviada manualmente.');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar notificação.');
  }
  return res.redirect(safeBack(req, '/admin/notifications'));
});

router.get('/admin/audit', requireAdmin, async (req, res) => {
  const { action, q } = req.query;
  const filters = [];
  const params = [];

  if (action) {
    filters.push('al.action LIKE ?');
    params.push(`%${action}%`);
  }
  if (q) {
    filters.push('(u.name LIKE ? OR r.protocol LIKE ? OR r.public_code LIKE ? OR r.church_name LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

  try {
    const [logs] = await pool.query(
      `SELECT al.id, al.action, al.meta_json, al.created_at,
              u.name AS user_name,
              r.id AS request_id, r.protocol, r.public_code, r.church_name
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       LEFT JOIN requests r ON r.id = al.request_id
       ${where}
       ORDER BY al.created_at DESC
       LIMIT 200`,
      params
    );

    return res.render('admin/audit', {
      title: 'Auditoria',
      logs,
      filters: { action, q },
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar auditoria.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/users', requireAdmin, async (req, res) => {
  try {
    const [users] = await pool.query(
      `SELECT id, username, name, phone, role, is_active, created_at
       FROM users
       WHERE role IN ('admin', 'revisor')
       ORDER BY is_active DESC, name ASC`
    );
    return res.render('admin/users', { title: 'Equipe', users, formatDateTime });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar a equipe.');
    return res.redirect('/admin/dashboard');
  }
});

router.get('/admin/users/:id/edit', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).send('Usuário inválido.');
  try {
    const [rows] = await pool.query("SELECT id, name, username, phone, role FROM users WHERE id = ? AND role IN ('admin','revisor')", [id]);
    if (!rows.length) return res.status(404).send('Usuário não encontrado.');
    return res.render('admin/user-edit', { title: 'Editar usuário', account: rows[0] });
  } catch (error) {
    console.error(error);
    req.flash('error', 'Não foi possível carregar o usuário.');
    return res.redirect('/admin/users');
  }
});

router.post('/admin/users/:id/edit', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).send('Usuário inválido.');
  const name = String(req.body.name || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  const role = String(req.body.role || '');
  const back = '/admin/users/' + id + '/edit';
  if (!name || name.length > 120 || !/^[a-z0-9._-]{3,50}$/.test(username) || phone.length > 40 || !['admin', 'revisor'].includes(role)) {
    req.flash('error', 'Informe nome de até 120 caracteres, login válido, telefone de até 40 caracteres e um papel válido.');
    return res.redirect(back);
  }
  if (id === Number(req.session.user.id) && role !== 'admin') {
    req.flash('error', 'Você não pode remover sua própria permissão de administrador.');
    return res.redirect(back);
  }
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT id, name, username, phone, role FROM users WHERE id = ? AND role IN ('admin','revisor') FOR UPDATE", [id]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).send('Usuário não encontrado.');
    }
    await connection.query('UPDATE users SET name = ?, username = ?, phone = ?, role = ? WHERE id = ?', [name, username, phone || null, role, id]);
    await connection.query('INSERT INTO audit_logs (user_id, action, meta_json) VALUES (?, ?, ?)',
      [req.session.user.id, 'EDIT_USER', JSON.stringify({ user_id: id, before: rows[0], after: { name, username, phone: phone || null, role } })]);
    await connection.commit();
    if (id === Number(req.session.user.id)) Object.assign(req.session.user, { name, username, role });
    req.flash('success', 'Usuário atualizado. O próximo login deve usar "' + username + '".');
    return res.redirect('/admin/users');
  } catch (error) {
    if (connection) await connection.rollback();
    if (error.code !== 'ER_DUP_ENTRY') console.error(error);
    req.flash('error', error.code === 'ER_DUP_ENTRY' ? 'Este login já está sendo usado por outra pessoa.' : 'Não foi possível atualizar o usuário.');
    return res.redirect(back);
  } finally {
    if (connection) connection.release();
  }
});

router.post('/admin/users', requireAdmin, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const role = req.body.role === 'admin' ? 'admin' : 'revisor';

  if (!name || !username || !password) {
    req.flash('error', 'Preencha nome, usuário e senha inicial.');
    return res.redirect('/admin/users');
  }
  if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
    req.flash('error', 'O usuário deve ter de 3 a 50 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.');
    return res.redirect('/admin/users');
  }
  if (password.length < 8) {
    req.flash('error', 'A senha inicial deve ter no mínimo 8 caracteres.');
    return res.redirect('/admin/users');
  }

  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (username, name, password_hash, role, is_active, approved_by, approved_at)
       VALUES (?, ?, ?, ?, 1, ?, NOW())`,
      [username, name, passwordHash, role, req.session.user.id]
    );
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, meta_json)
       VALUES (?, 'CREATE_USER', JSON_OBJECT('user_id', ?, 'role', ?))`,
      [req.session.user.id, result.insertId, role]
    );
    req.flash('success', `Acesso criado para ${name}. Passe o usuário "${username}" e a senha inicial para a pessoa.`);
    return res.redirect('/admin/users');
  } catch (err) {
    if (err && err.code === 'ER_DUP_ENTRY') {
      req.flash('error', 'Já existe alguém com esse usuário.');
      return res.redirect('/admin/users');
    }
    console.error(err);
    req.flash('error', 'Erro ao criar o acesso.');
    return res.redirect('/admin/users');
  }
});

router.post('/admin/users/:id/toggle', requireAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  if (!userId || userId === req.session.user.id) {
    req.flash('error', 'Você não pode desativar o seu próprio acesso.');
    return res.redirect('/admin/users');
  }
  try {
    await pool.query(
      `UPDATE users SET is_active = 1 - is_active,
         approved_by = COALESCE(approved_by, ?), approved_at = COALESCE(approved_at, NOW())
       WHERE id = ? AND role IN ('admin', 'revisor')`,
      [req.session.user.id, userId]
    );
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, meta_json)
       VALUES (?, 'TOGGLE_USER', JSON_OBJECT('user_id', ?))`,
      [req.session.user.id, userId]
    );
    req.flash('success', 'Acesso atualizado.');
    return res.redirect('/admin/users');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar o acesso.');
    return res.redirect('/admin/users');
  }
});

router.post('/admin/requests/:id/os-action', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  const {
    action,
    technical_opinion,
    adjustment_request,
    combens_code,
    admin_notes,
    rejected_reason
  } = req.body;

  const actionConfig = {
    start_analysis: { status: 'EM_ANALISE', audit: 'START_OS_ANALYSIS' },
    request_adjustments: { status: 'NECESSITA_AJUSTES', audit: 'REQUEST_OS_ADJUSTMENTS' },
    approve_combens: { status: 'APROVADA_PARA_COMBENS', audit: 'APPROVE_OS_FOR_COMBENS' },
    register_combens: { status: 'OS_COMBENS_GERADA', audit: 'REGISTER_COMBENS_CODE' },
    complete: { status: 'CONCLUIDA', audit: 'COMPLETE_OS' },
    reject: { status: 'RECUSADO', audit: 'REJECT_OS' }
  };

  if (action === 'save_checklist') {
    const checklist = {
      photos_ok: req.body.photos_ok === 'on',
      church_ok: req.body.church_ok === 'on',
      problem_ok: req.body.problem_ok === 'on',
      updated_by: req.session.user.name,
      updated_at: new Date().toISOString()
    };

    try {
      const [rows] = await pool.query(
        'SELECT id, os_kind FROM requests WHERE id = ? LIMIT 1',
        [requestId]
      );
      if (!rows.length || !OS_KIND_VALUES.includes(rows[0].os_kind)) {
        req.flash('error', 'Checklist disponível apenas para OS Sonorização.');
        return res.redirect(`/admin/requests/${requestId}`);
      }

      await pool.query(
        'UPDATE requests SET checklist_json = ? WHERE id = ?',
        [JSON.stringify(checklist), requestId]
      );
      await pool.query(
        `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
         VALUES (?, ?, 'SAVE_OS_CHECKLIST', ?)`,
        [req.session.user.id, requestId, JSON.stringify(checklist)]
      );
      req.flash('success', 'Checklist técnico salvo.');
      return res.redirect(`/admin/requests/${requestId}`);
    } catch (err) {
      console.error(err);
      req.flash('error', 'Erro ao salvar checklist técnico.');
      return res.redirect(`/admin/requests/${requestId}`);
    }
  }

  const config = actionConfig[action];
  if (!requestId || !config) {
    req.flash('error', 'Acao invalida.');
    return res.redirect(`/admin/requests/${requestId}`);
  }

  if (action === 'request_adjustments' && !adjustment_request) {
    req.flash('error', 'Informe quais ajustes ou fotos adicionais sao necessarios.');
    return res.redirect(`/admin/requests/${requestId}`);
  }

  if (action === 'register_combens' && !combens_code) {
    req.flash('error', 'Informe o codigo OS/COMBENS.');
    return res.redirect(`/admin/requests/${requestId}`);
  }

  if (action === 'reject' && !rejected_reason) {
    req.flash('error', 'Informe o motivo do indeferimento.');
    return res.redirect(`/admin/requests/${requestId}`);
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, os_kind, protocol, public_code, contact, combens_code, checklist_json
       FROM requests
       WHERE id = ? LIMIT 1`,
      [requestId]
    );

    if (rows.length === 0) {
      req.flash('error', 'OS Sonorização não encontrada.');
      return res.redirect('/admin/requests');
    }

    if (!OS_KIND_VALUES.includes(rows[0].os_kind)) {
      req.flash('error', 'Esta ação está disponível apenas para OS Sonorização.');
      return res.redirect(`/admin/requests/${requestId}`);
    }
    const currentRequest = rows[0];

    if (action === 'approve_combens') {
      const checklist = {
        photos_ok: req.body.photos_ok === 'on',
        church_ok: req.body.church_ok === 'on',
        problem_ok: req.body.problem_ok === 'on',
        updated_by: req.session.user.name,
        updated_at: new Date().toISOString()
      };
      await pool.query('UPDATE requests SET checklist_json = ? WHERE id = ?', [JSON.stringify(checklist), requestId]);
      if (!isChecklistComplete(checklist)) {
        req.flash('error', 'Para aprovar, confirme os três itens da conferência.');
        return res.redirect(`/admin/requests/${requestId}`);
      }
    }

    const updates = [
      'status = ?',
      'technical_opinion = COALESCE(?, technical_opinion)',
      'admin_notes = COALESCE(?, admin_notes)'
    ];
    const params = [
      config.status,
      technical_opinion || null,
      admin_notes || null
    ];

    if (action === 'request_adjustments') {
      updates.push('adjustment_request = ?');
      params.push(adjustment_request);
    }

    if (action === 'reject') {
      updates.push('rejected_reason = ?');
      params.push(rejected_reason);
    }

    if (action === 'register_combens') {
      updates.push('combens_code = ?', 'combens_opened_by = ?', 'combens_opened_at = NOW()');
      params.push(combens_code.trim(), req.session.user.id);
      currentRequest.combens_code = combens_code.trim();
    }

    if (action === 'approve_combens') {
      updates.push('approved_by = ?', 'approved_at = COALESCE(approved_at, NOW())');
      params.push(req.session.user.id);
    }

    params.push(requestId);

    await pool.query(
      `UPDATE requests SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    await pool.query(
      `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
       VALUES (?, ?, ?, JSON_OBJECT('status', ?, 'combens_code', ?))`,
      [req.session.user.id, requestId, config.audit, config.status, combens_code || null]
    );

    await pool.query(
      `INSERT INTO request_updates (request_id, author_type, author_name, message)
       VALUES (?, ?, ?, ?)`,
      [
        requestId,
        req.session.user.role === 'admin' ? 'admin' : 'revisor',
        req.session.user.name,
        `Status alterado para "${statusLabel(config.status)}".`
      ]
    );

    let pastorMessage = statusNotificationMessage(config.status, currentRequest);
    if (action === 'request_adjustments') pastorMessage += `

O que precisamos: ${adjustment_request.trim()}`;
    if (action === 'reject') pastorMessage += `

Motivo: ${rejected_reason.trim()}`;

    await pool.query(
      `UPDATE notification_logs
       SET status = 'manual', provider_response = 'Substituído por aviso mais recente'
       WHERE request_id = ? AND status = 'queued'`,
      [requestId]
    );

    await logNotification({
      requestId,
      event: config.audit,
      recipient: currentRequest.contact,
      message: pastorMessage,
      status: 'queued'
    });

    req.flash('success', 'Pedido atualizado.');
    if (req.body.fila === '1' && ['approve_combens', 'request_adjustments', 'reject'].includes(action)) {
      return res.redirect(`/admin/fila/proximo?depois=${requestId}`);
    }
    return res.redirect(`/admin/requests/${requestId}${req.body.fila === '1' ? '?fila=1' : ''}`);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao atualizar a OS Sonorização.');
    return res.redirect(`/admin/requests/${requestId}`);
  }
});

router.get('/admin/requests/:id/pdf', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.name AS approved_by_name, cb.name AS combens_by_name
       FROM requests r
       LEFT JOIN (SELECT id, name FROM users) u ON u.id = r.approved_by
       LEFT JOIN users cb ON cb.id = r.combens_opened_by
       WHERE r.id = ? AND ${osKindWhere('r.')}
       LIMIT 1`,
      [requestId, ...OS_KIND_VALUES]
    );

    if (!rows.length) {
      req.flash('error', 'OS Sonorização não encontrada.');
      return res.redirect('/admin/requests');
    }

    const request = rows[0];
    const checklist = parseChecklist(request.checklist_json);
    const [files] = await pool.query(
      'SELECT original_name, stored_name, mime_type, size_bytes, file_data, created_at FROM request_files WHERE request_id = ? ORDER BY id ASC',
      [requestId]
    );
    const [updates] = await pool.query(
      'SELECT author_type, author_name, message, created_at FROM request_updates WHERE request_id = ? ORDER BY created_at ASC',
      [requestId]
    );

    const filename = `os-sonorizacao-${request.public_code || request.protocol}.pdf`;
    const pdfBuffer = await createPdfBuffer((doc) => {
      drawOsPdf(doc, { request, checklist, files, updates, uploadDir, formatDateTime });
    }, { margin: 42, size: 'A4' });

    await saveGeneratedDocument({
      requestId,
      userId: req.session.user.id,
      documentType: 'os_pdf',
      filename,
      fileBuffer: pdfBuffer
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao gerar PDF da OS.');
    return res.redirect(`/admin/requests/${requestId}`);
  }
});

// ---------- Relatório do pedido para o pastor (PDF para mandar pelo WhatsApp) ----------
// Só o que o pastor já vê no acompanhamento, mais todas as fotos e o link do vídeo.
router.get('/admin/requests/:id/relatorio', requireReviewer, async (req, res) => {
  const requestId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT r.* FROM requests r WHERE r.id = ? AND ${osKindWhere('r.')} LIMIT 1`,
      [requestId, ...OS_KIND_VALUES]
    );
    if (!rows.length) {
      req.flash('error', 'OS Sonorização não encontrada.');
      return res.redirect('/admin/requests');
    }
    const request = rows[0];
    const [files] = await pool.query(
      `SELECT id, original_name, stored_name, mime_type, size_bytes, file_data, created_at
       FROM request_files WHERE request_id = ? AND file_type = 'anexo' ORDER BY id ASC`,
      [requestId]
    );
    const covers = await coversForRequest(requestId, { withData: true }).catch(() => new Map());
    const siteUrl = req.app.locals.siteUrl;
    const photos = files.filter((file) => file.mime_type && file.mime_type.startsWith('image/'));
    const videos = files.filter((file) => file.mime_type && file.mime_type.startsWith('video/')).map((file) => {
      const available = !!file.stored_name && fs.existsSync(path.join(uploadDir, path.basename(String(file.stored_name))));
      const link = available ? videoShareLink(siteUrl, file.id) : null;
      return {
        id: file.id,
        available,
        url: link ? link.url : null,
        validUntilLabel: link ? link.validUntilLabel : '',
        cover: covers.get(Number(file.id)) || null
      };
    });
    const code = request.public_code || request.protocol;
    const filename = pastorReportFilename(request);
    const pdfBuffer = await createPdfBuffer((doc) => {
      drawPastorReportPdf(doc, { request, photos, videos, siteUrl, uploadDir });
    }, {
      size: 'A5',
      margin: 0,
      bufferPages: true,
      info: {
        Title: `Relatório do pedido ${code}${request.church_name ? ' · ' + request.church_name : ''}`,
        Author: 'Equipe técnica de sonorização · ICM Pernambuco',
        Subject: 'Pedido de sonorização'
      }
    });

    pool.query(
      `INSERT INTO audit_logs (user_id, request_id, action, meta_json)
       VALUES (?, ?, 'PASTOR_REPORT_PDF', JSON_OBJECT('photos', ?, 'videos', ?))`,
      [req.session.user.id, requestId, photos.length, videos.length]
    ).catch(() => {});

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${req.query.baixar === '1' ? 'attachment' : 'inline'}; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.send(pdfBuffer);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao gerar o relatório do pedido.');
    return res.redirect(`/admin/requests/${requestId}`);
  }
});

// Capa do vídeo tirada no navegador da equipe (pedidos antigos, ou quando o aparelho do pastor não gerou).
const rawCover = express.raw({ type: 'image/jpeg', limit: COVER_MAX_BYTES });
router.post('/admin/requests/:id/videos/:fileId/capa', requireReviewer, (req, res, next) => rawCover(req, res, (err) => {
  if (err) return res.status(err.status === 413 ? 413 : 400).json({ ok: false, error: 'A imagem da capa é grande demais.' });
  return next();
}), async (req, res) => {
  const requestId = Number(req.params.id);
  const fileId = Number(req.params.fileId);
  try {
    if (!isJpeg(req.body)) return res.status(400).json({ ok: false, error: 'Envie a capa em JPEG.' });
    const [rows] = await pool.query(
      `SELECT id FROM request_files
       WHERE id = ? AND request_id = ? AND file_type = 'anexo' AND mime_type LIKE 'video/%'
       LIMIT 1`,
      [fileId, requestId]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Vídeo não encontrado neste pedido.' });
    const saved = await saveVideoCover({ requestId, videoFileId: fileId, buffer: req.body, durationSeconds: req.query.duracao, source: 'painel' });
    if (!saved) return res.status(503).json({ ok: false, error: 'A capa não pôde ser guardada agora.' });
    return res.json({ ok: true });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ ok: false, error: 'Erro ao guardar a capa do vídeo.' });
  }
});

router.get('/admin/videos/:fileId/capa', requireReviewer, async (req, res) => {
  try {
    const cover = await coverForVideo(Number(req.params.fileId));
    if (!cover || !cover.image_data) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(cover.image_data);
  } catch (err) {
    console.error(err);
    return res.status(500).end();
  }
});
module.exports = router;





