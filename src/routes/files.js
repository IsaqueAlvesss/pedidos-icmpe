const express = require('express');
const path = require('path');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const orcamentosDir = path.join(__dirname, '..', '..', 'uploads', 'orcamentos');
const anexosDir = path.join(__dirname, '..', '..', 'uploads', 'anexos');

router.get('/files/:id/download', requireAuth, async (req, res) => {
  const fileId = Number(req.params.id);
  try {
    const [rows] = await pool.query(
      `SELECT rf.id, rf.original_name, rf.stored_name, rf.file_type, r.requester_user_id
       FROM request_files rf
       INNER JOIN requests r ON r.id = rf.request_id
       WHERE rf.id = ?`,
      [fileId]
    );

    if (rows.length === 0) {
      req.flash('error', 'Arquivo não encontrado.');
      return res.redirect('back');
    }

    const file = rows[0];
    const canReview = req.session.user.role === 'admin' || req.session.user.role === 'revisor';
    if (!canReview && file.requester_user_id !== req.session.user.id) {
      return res.status(403).send('Acesso negado');
    }

    const baseDir = file.file_type === 'anexo' ? anexosDir : orcamentosDir;
    const filePath = path.join(baseDir, file.stored_name);
    return res.download(filePath, file.original_name);
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao baixar arquivo.');
    return res.redirect('back');
  }
});

module.exports = router;
