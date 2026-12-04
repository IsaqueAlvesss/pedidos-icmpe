const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const pool = require('../db');

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    req.flash('error', 'Muitas tentativas. Aguarde 15 minutos e tente novamente.');
    return res.redirect('/login');
  }
});

const router = express.Router();

function redirectByRole() {
  return '/admin/dashboard';
}

router.get('/login', (req, res) => {
  if (req.session.user) {
    return res.redirect(redirectByRole(req.session.user.role));
  }
  return res.render('auth/login', { title: 'Entrar' });
});

router.post('/login', authLimiter, async (req, res) => {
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

    // Contas antigas de membro não têm mais área no sistema.
    if (user.role === 'membro') {
      req.flash('error', 'Este acesso é só para a equipe técnica. Para abrir um pedido, use o formulário público.');
      return res.redirect('/os/nova');
    }

    if (!user.is_active) {
      req.flash('error', 'Sua conta ainda não foi aprovada pela administração.');
      return res.redirect('/login');
    }

    await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
    req.session.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      is_active: !!user.is_active
    };
    req.session.justLoggedIn = true;
    await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));

    return res.redirect(redirectByRole(user.role));
  } catch (err) {
    console.error(err);
    req.flash('error', 'Erro ao autenticar.');
    return res.redirect('/login');
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});

module.exports = router;
