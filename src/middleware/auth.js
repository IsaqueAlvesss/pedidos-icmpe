const pool = require('../db');

function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  if (req.session.user.is_active === false || req.session.user.is_active === 0) {
    req.flash('error', 'Sua conta ainda não foi aprovada pela administração.');
    req.session.destroy(() => {
      res.redirect('/login');
    });
    return;
  }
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
  return async (req, res, next) => {
    if (!req.session.user) {
      return res.redirect('/login');
    }

    let role = req.session.user.role;
    let isActive = req.session.user.is_active;
    if (!hasRole(roles, role) || isActive === false || isActive === 0 || typeof isActive === 'undefined') {
      try {
        const [rows] = await pool.query('SELECT role, is_active FROM users WHERE id = ? LIMIT 1', [req.session.user.id]);
        if (rows.length) {
          role = rows[0].role;
          req.session.user.role = role;
          req.session.user.is_active = !!rows[0].is_active;
          isActive = req.session.user.is_active;
        }
      } catch (err) {
        console.error(err);
      }

      if (!isActive) {
        req.flash('error', 'Sua conta ainda não foi aprovada pela administração.');
        req.session.destroy(() => {
          res.redirect('/login');
        });
        return;
      }
      if (!hasRole(roles, role)) {
        return res.status(403).send('Acesso negado');
      }
    }

    return next();
  };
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
