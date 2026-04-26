require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const flash = require('connect-flash');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const csrf = require('csurf');
const { ensureDir } = require('./utils/files');
const { setUserLocals } = require('./middleware/auth');
const pool = require('./db');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const adminRoutes = require('./routes/admin');
const fileRoutes = require('./routes/files');

const app = express();

const uploadsRoot = path.join(__dirname, '..', 'uploads');
ensureDir(uploadsRoot);
ensureDir(path.join(uploadsRoot, 'orcamentos'));
ensureDir(path.join(uploadsRoot, 'anexos'));

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
      styleSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com', "'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"]
    }
  },
  referrerPolicy: { policy: 'no-referrer' }
}));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use('/assets', express.static(path.join(__dirname, 'public')));

const sessionStore = new MySQLStore({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  charset: process.env.DB_CHARSET || 'utf8mb4'
});

app.use(session({
  key: 'icmpe.sid',
  secret: process.env.SESSION_SECRET || 'troque-esta-chave',
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

app.use(flash());
const csrfProtection = csrf();
app.locals.csrfProtection = csrfProtection;
app.use((req, res, next) => {
  if (req.method === 'POST' && req.is('multipart/form-data')) {
    return next();
  }
  return csrfProtection(req, res, next);
});
app.use(setUserLocals);

app.use(async (req, res, next) => {
  if (!req.session.user) return next();
  if (req.session.user.role !== 'membro') return next();

  const allowPaths = ['/profile', '/logout'];
  const allowPrefixes = ['/assets', '/login', '/register'];
  if (allowPaths.includes(req.path) || allowPrefixes.some((prefix) => req.path.startsWith(prefix))) {
    return next();
  }

  if (req.session.user.profileComplete) return next();

  try {
    const [rows] = await pool.query(
      'SELECT church_name, pastor_name, phone FROM users WHERE id = ? LIMIT 1',
      [req.session.user.id]
    );
    const row = rows[0];
    const complete = !!(row && row.church_name && row.pastor_name && row.phone);
    req.session.user.profileComplete = complete;
    if (!complete) {
      req.flash('error', 'Complete seu cadastro (igreja, pastor e telefone).');
      return res.redirect('/profile');
    }
  } catch (err) {
    console.error(err);
  }

  return next();
});

app.use((req, res, next) => {
  if (!req.session.user || !req.session.justLoggedIn) return next();
  if (req.path.startsWith('/assets')) return next();

  req.session.justLoggedIn = false;

  const role = req.session.user.role;
  if (role === 'admin' && req.path !== '/admin/dashboard') {
    return res.redirect('/admin/dashboard');
  }
  if (role === 'revisor' && req.path !== '/admin/dashboard') {
    return res.redirect('/admin/dashboard');
  }
  if (role === 'membro' && req.path !== '/dashboard') {
    return res.redirect('/dashboard');
  }
  return next();
});

app.use((req, res, next) => {
  if (typeof req.csrfToken === 'function') {
    res.locals.csrfToken = req.csrfToken();
  } else {
    res.locals.csrfToken = '';
  }
  res.locals.flash = req.flash();
  return next();
});

app.get('/', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/login');
  }
  if (req.session.user.role === 'admin') {
    return res.redirect('/admin/dashboard');
  }
  if (req.session.user.role === 'revisor') {
    return res.redirect('/admin/dashboard');
  }
  return res.redirect('/dashboard');
});

app.use(authRoutes);
app.use(userRoutes);
app.use(adminRoutes);
app.use(fileRoutes);

app.use((err, req, res, next) => {
  if (err && err.code === 'EBADCSRFTOKEN') {
    req.flash('error', 'Token inválido. Atualize a página e tente novamente.');
    return res.redirect(req.headers.referer || '/');
  }
  return next(err);
});

app.use((req, res) => {
  res.status(404).render('partials/404', { title: 'Página não encontrada' });
});

const port = Number(process.env.APP_PORT || 3000);
app.listen(port, () => {
  console.log(`Servidor iniciado em http://localhost:${port}`);
});
