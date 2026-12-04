const pool = require('../db');

async function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  let user;
  try {
    const [rows] = await pool.query(
      'SELECT id, name, role, is_active FROM users WHERE id = ? LIMIT 1',
      [req.session.user.id]
    );
    user = rows[0];
  } catch (err) {
    console.error('Erro ao validar acesso do usuário:', err);
    return res.status(503).send('Não foi possível validar seu acesso. Tente novamente em instantes.');
  }

  // A sessão antiga nunca substitui o estado atual da conta no banco.
  if (!user || Number(user.is_active) !== 1) {
    req.session.destroy(() => {
      res.clearCookie('icmpe.sid', { path: '/' });
      res.redirect('/login');
    });
    return;
  }
  req.session.user.name = user.name;
  req.session.user.role = user.role;
  req.session.user.is_active = true;
  setUserLocals(req, res, () => {});
  return next();
}

function isReviewerRole(role) {
  return role === 'revisor' || role === 'moderador';
}

function hasRole(roles, role) {
  if (!role) return false;
  if (roles.includes(role)) return true;
  if (roles.includes('revisor') && isReviewerRole(role)) return true;
  if (roles.includes('moderador') && isReviewerRole(role)) return true;
  return false;
}

function requireRoles(roles) {
  return (req, res, next) => requireAuth(req, res, () => {
    if (!hasRole(roles, req.session.user.role)) {
      return res.status(403).send('Acesso negado');
    }
    return next();
  });
}

function requireAdmin(req, res, next) {
  return requireRoles(['admin'])(req, res, next);
}

function requireReviewer(req, res, next) {
  return requireRoles(['admin', 'revisor'])(req, res, next);
}

function setUserLocals(req, res, next) {
  res.locals.currentUser = req.session.user || null;
  res.locals.isAdmin = req.session.user && req.session.user.role === 'admin';
  res.locals.isReviewer = req.session.user && isReviewerRole(req.session.user.role);
  return next();
}

module.exports = {
  requireAuth,
  requireAdmin,
  requireReviewer,
  requireRoles,
  setUserLocals
};
