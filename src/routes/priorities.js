const express = require('express');
const pool = require('../db');
const { requireReviewer } = require('../middleware/auth');
const { hasColumn } = require('../utils/schemaFeatures');
const { createPdfBuffer } = require('../utils/dbFiles');
const { statusLabel } = require('../utils/status');
const { ACTIVE_APPROVED, parsePlanning, attentionReason, groupPlanning } = require('../utils/planning');
const router = express.Router();

router.post('/admin/requests/:id/planning', requireReviewer, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).send('Pedido inválido.');
  let connection;
  try {
    const planning = parsePlanning(req.body);
    if (!await hasColumn('requests', 'planning_semester')) throw new Error('A atualização do banco para planejamento ainda não foi aplicada.');
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.query('SELECT id FROM requests WHERE id = ? AND os_kind IN (?, ?) FOR UPDATE', [id, 'OS_SONORIZACAO', 'PRE_OS_SONORIZACAO']);
    if (!rows.length) throw new Error('OS de sonorização não encontrada.');
    await connection.query('UPDATE requests SET planning_year = ?, planning_semester = ?, public_technical_note = ? WHERE id = ?', [planning.year, planning.semester, planning.note, id]);
    await connection.query('INSERT INTO audit_logs (user_id, request_id, action, meta_json) VALUES (?, ?, ?, ?)', [req.session.user.id, id, 'SAVE_OS_PLANNING', JSON.stringify(planning)]);
    await connection.commit();
    req.flash('success', 'Planejamento salvo e disponível no acompanhamento do pastor.');
  } catch (err) {
    if (connection) await connection.rollback();
    console.error(err);
    req.flash('error', err.code ? 'Não foi possível salvar o planejamento.' : err.message);
  } finally {
    if (connection) connection.release();
  }
  return res.redirect(`/admin/requests/${id}#planejamento`);
});

router.get(['/admin/priorities', '/admin/priorities/pdf'], requireReviewer, async (req, res) => {
  const year = req.query.year === undefined ? 2027 : Number(req.query.year);
  if (!Number.isInteger(year) || year < 2020 || year > 2100) return res.status(400).send('Ano inválido.');
  try {
    const planningOn = await hasColumn('requests', 'planning_semester');
    const urgentOn = await hasColumn('requests', 'urgent_at');
    let rows = [];
    if (planningOn) {
      [rows] = await pool.query(`SELECT r.*, ${urgentOn ? '' : 'NULL AS urgent_at, NULL AS urgent_reason,'}
        TIMESTAMPDIFF(DAY, r.updated_at, NOW()) AS days_waiting
        FROM requests r WHERE r.os_kind IN (?, ?) AND r.status IN (?)
        AND (r.planning_year = ? OR r.planning_year IS NULL ${urgentOn ? 'OR r.urgent_at IS NOT NULL' : ''})
        ORDER BY ${urgentOn ? '(r.urgent_at IS NULL),' : ''}
        FIELD(r.issue_severity, 'Critica', 'Alta', 'Media', 'Baixa'), r.created_at, r.id`,
      ['OS_SONORIZACAO', 'PRE_OS_SONORIZACAO', ACTIVE_APPROVED, year]);
    }
    const groups = groupPlanning(rows, year);
    if (req.path.endsWith('/pdf')) {
      if (!planningOn) return res.status(409).send('Aplique a atualização do banco para gerar o relatório.');
      const buffer = await createPdfBuffer(doc => {
        doc.font('Helvetica-Bold').fontSize(20).fillColor('#2147C6').text('Prioridades de sonorização · ' + year);
        doc.font('Helvetica').fontSize(10).fillColor('#333333').text('ICM Pernambuco · Aprovados em aberto · ' + rows.length + ' pedidos / ' + new Set(rows.map(r => r.church_code)).size + ' igrejas');
        doc.text('Urgências de qualquer ano incluídas. Planejamento é previsão de atendimento.');
        doc.text('Ordem: urgência, gravidade e pedidos mais antigos. Atenção: gravidade alta/crítica, período indefinido ou 30 dias sem atualização.');
        for (const group of groups) {
          if (doc.y > 680) doc.addPage();
          doc.moveDown().font('Helvetica-Bold').fontSize(14).fillColor('#2147C6').text(group.title + ' (' + group.rows.length + ')');
          if (!group.rows.length) doc.font('Helvetica').fontSize(10).fillColor('#333333').text('Nenhum pedido neste grupo.');
          for (const row of group.rows) {
            if (doc.y > 620) doc.addPage();
            doc.moveDown(0.6).font('Helvetica-Bold').fontSize(11).fillColor('#111111').text(`${row.church_name} · ${row.church_code} · ${row.public_code || row.protocol}`);
            doc.font('Helvetica').fontSize(10).fillColor('#333333');
            doc.text(`${row.city} · Polo ${row.district || '-'} · ${statusLabel(row.status)}`);
            doc.text(`Período: ${row.planning_year || 'Ano a definir'} / ${row.planning_semester ? row.planning_semester + 'º semestre' : 'semestre a definir'}`);
            doc.text('Atenção: ' + attentionReason(row));
            if (row.church_needs) doc.text('Necessidade: ' + row.church_needs);
            if (row.public_technical_note) doc.text('Equipe: ' + row.public_technical_note);
          }
        }
      }, { margin: 42, size: 'A4' });
      res.attachment(`prioridades-sonorizacao-${year}.pdf`);
      return res.send(buffer);
    }
    return res.render('admin/priorities', { title: 'Prioridades dos pedidos aprovados', year, planningOn, groups, rows, attentionReason });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar as prioridades.');
    return res.redirect('/admin/dashboard');
  }
});

module.exports = router;
