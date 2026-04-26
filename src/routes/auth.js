const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db');
const { isValidPhone, normalizePhone } = require('../utils/validation');

const router = express.Router();

function redirectByRole(role) {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'revisor') return '/admin/requests';
  return '/dashboard';
}

router.get('/login', (req, res) => {
  if (req.session.user) {
    return res.redirect(redirectByRole(req.session.user.role));
  }
  return res.render('auth/login', { title: 'Entrar' });
});

router.get('/register', (req, res) => {
  if (req.session.user) {
    return res.redirect(redirectByRole(req.session.user.role));
  }
  return res.render('auth/register', { title: 'Criar conta' });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    req.flash('error', 'Informe usuário e senha.');
    return res.redirect('/login');
  }

  try {
    const [rows] = await pool.query(
      'SELECT id, username, name, password_hash, role, church_name, pastor_name, phone, is_active FROM users WHERE username = ? LIMIT 1',
      [username]
    );
    if (rows.length === 0) {
      req.flash('error', 'Usuário ou senha inválidos.');
      return res.redirect('/login');
    }

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      req.flash('error', 'Usuário ou senha inválidos.');
      return res.redirect('/login');
    }

    if (!user.is_active) {
      req.flash('error', 'Sua conta ainda não foi aprovada pela administração.');
      return res.redirect('/login');
    }

    const profileComplete = !!(user.church_name && user.pastor_name && user.phone);

    req.session.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      profileComplete,
      is_active: !!user.is_active
    };
    req.session.justLoggedIn = true;

    return res.redirect(redirectByRole(user.role));
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao autenticar.');
    return res.redirect('/login');
  }
});

router.post('/register', async (req, res) => {
  const { name, username, password, password_confirm, church_name, pastor_name, phone } = req.body;
  const cleanedName = name ? name.trim() : '';
  const cleanedUsername = username ? username.trim() : '';
  const cleanedChurch = church_name ? church_name.trim() : '';
  const cleanedPastor = pastor_name ? pastor_name.trim() : '';
  const cleanedPhone = normalizePhone(phone);

  if (!cleanedName || !cleanedUsername || !password || !password_confirm || !cleanedChurch || !cleanedPastor || !cleanedPhone) {
    req.flash('error', 'Preencha todos os campos.');
    return res.redirect('/register');
  }

  if (!isValidPhone(cleanedPhone)) {
    req.flash('error', 'Informe um telefone válido.');
    return res.redirect('/register');
  }

  if (password !== password_confirm) {
    req.flash('error', 'As senhas não conferem.');
    return res.redirect('/register');
  }

  if (password.length < 6) {
    req.flash('error', 'A senha deve ter no mínimo 6 caracteres.');
    return res.redirect('/register');
  }

  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE username = ? LIMIT 1', [cleanedUsername]);
    if (existing.length > 0) {
      req.flash('error', 'Usuário já existe.');
      return res.redirect('/register');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (username, name, church_name, pastor_name, phone, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [cleanedUsername, cleanedName, cleanedChurch, cleanedPastor, cleanedPhone, passwordHash, 'membro', 0]
    );

    req.flash('success', 'Conta criada com sucesso. Aguarde aprovação da administração para acessar.');
    return res.redirect('/login');
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao criar conta.');
    return res.redirect('/register');
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
