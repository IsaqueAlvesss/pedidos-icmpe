const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { isValidPhone, normalizePhone } = require('../utils/validation');
const { formatDateTime } = require('../utils/format');

// Apenas o perfil da equipe (nome, telefone e senha).
// A antiga área de membros foi removida: o pastor usa o formulário público sem login.
const router = express.Router();

router.get('/profile', requireAuth, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const [rows] = await pool.query(
      'SELECT id, username, name, phone, role, created_at FROM users WHERE id = ? LIMIT 1',
      [userId]
    );
    if (rows.length === 0) {
      req.flash('error', 'Usuário não encontrado.');
      return res.redirect('/');
    }

    const [actionRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM audit_logs
       WHERE user_id = ? AND action IN ('APPROVE_OS_FOR_COMBENS', 'REJECT_OS', 'REGISTER_COMBENS_CODE', 'REQUEST_OS_ADJUSTMENTS')`,
      [userId]
    );

    return res.render('user/profile', {
      title: 'Meu perfil',
      profile: rows[0],
      decisions: actionRows[0] ? Number(actionRows[0].total) || 0 : 0,
      formatDateTime
    });
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao carregar perfil.');
    return res.redirect('/');
  }
});

router.post('/profile', requireAuth, async (req, res) => {
  const cleanedName = req.body.name ? req.body.name.trim() : '';
  const cleanedPhone = normalizePhone(req.body.phone);

  if (!cleanedName) {
    req.flash('error', 'Informe seu nome.');
    return res.redirect('/profile');
  }
  if (cleanedPhone && !isValidPhone(cleanedPhone)) {
    req.flash('error', 'Informe um telefone válido.');
    return res.redirect('/profile');
  }

  try {
    await pool.query(
      'UPDATE users SET name = ?, phone = ? WHERE id = ?',
      [cleanedName, cleanedPhone || null, req.session.user.id]
    );
    req.session.user.name = cleanedName;
    req.flash('success', 'Perfil atualizado.');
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
    req.flash('error', 'A confirmação não é igual à nova senha.');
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

    const match = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!match) {
      req.flash('error', 'Senha atual incorreta.');
      return res.redirect('/profile');
    }

    const passwordHash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, rows[0].id]);
    req.flash('success', 'Senha alterada.');
    return res.redirect('/profile');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao alterar a senha.');
    return res.redirect('/profile');
  }
});

module.exports = router;
