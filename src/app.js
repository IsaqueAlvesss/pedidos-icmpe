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
const statusUtils = require('./utils/status');

const authRoutes = require('./routes/auth');
const osRoutes = require('./routes/os');
const userRoutes = require('./routes/user');
const adminRoutes = require('./routes/admin');
const fileRoutes = require('./routes/files');
const videoLinkRoutes = require('./routes/videoLinks');

if (process.env.NODE_ENV === 'production' && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET === 'troque-esta-chave')) {
  console.error('SESSION_SECRET ausente ou padrão. Defina uma chave forte no .env antes de iniciar em produção.');
  process.exit(1);
}

const app = express();
// Atrás do proxy da hospedagem, o IP real do visitante vem no X-Forwarded-For (usado pelo limite de tentativas).
app.set('trust proxy', 1);

const uploadsRoot = path.join(__dirname, '..', 'uploads');
ensureDir(uploadsRoot);
ensureDir(path.join(uploadsRoot, 'orcamentos'));
ensureDir(path.join(uploadsRoot, 'anexos'));

app.set('view engine', 'ejs');
Object.assign(app.locals, statusUtils);
// Muda a cada reinício: força o navegador a baixar CSS/JS novos
app.locals.assetVersion = Date.now().toString(36);
app.locals.siteUrl = String(process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '');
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
      mediaSrc: ["'self'", 'blob:'],
      frameSrc: ['https://www.youtube-nocookie.com', 'https://drive.google.com'],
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

// Usa o mesmo pool autenticado da aplicação, inclusive a chave pública fixada do MySQL.
const sessionStore = new MySQLStore({ endConnectionOnClose: false }, pool);

app.use(session({
  key: 'icmpe.sid',
  secret: process.env.SESSION_SECRET || 'troque-esta-chave',
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000,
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

app.use((req, res, next) => {
  if (typeof req.csrfToken === 'function') {
    res.locals.csrfToken = req.csrfToken();
  } else {
    res.locals.csrfToken = '';
  }
  res.locals.flash = req.flash();
  res.locals.currentPath = req.path;
  return next();
});

// Contagem por etapa para as "pastas" do menu do painel
app.use(async (req, res, next) => {
  res.locals.navCounts = null;
  const user = req.session.user;
  if (!user || !['admin', 'revisor'].includes(user.role) || req.path.startsWith('/assets') || req.path.startsWith('/files') || req.path.startsWith('/v/')) return next();
  try {
    const [rows] = await pool.query(
      "SELECT status, COUNT(*) AS total FROM requests WHERE os_kind IN ('OS_SONORIZACAO', 'PRE_OS_SONORIZACAO') GROUP BY status"
    );
    const raw = {};
    rows.forEach((row) => { raw[row.status] = Number(row.total) || 0; });
    const sum = (...keys) => keys.reduce((total, key) => total + (raw[key] || 0), 0);
    res.locals.navCounts = {
      ABERTA: sum('ABERTA', 'PENDENTE'),
      EM_ANALISE: sum('EM_ANALISE', 'ORCAMENTANDO'),
      NECESSITA_AJUSTES: sum('NECESSITA_AJUSTES'),
      APROVADA_PARA_COMBENS: sum('APROVADA_PARA_COMBENS', 'PRONTA_PARA_COMBENS', 'ENVIADA_AO_PRESBITERIO', 'APROVADO'),
      OS_COMBENS_GERADA: sum('OS_COMBENS_GERADA'),
      CONCLUIDA: sum('CONCLUIDA'),
      RECUSADO: sum('RECUSADO')
    };
  } catch (err) {
    console.error(err);
  }
  return next();
});

app.get('/', (req, res, next) => {
  if (!req.session.user) return next();
  return res.redirect('/admin/dashboard');
});

app.use(osRoutes);
app.use(videoLinkRoutes);
app.use(authRoutes);
app.use(userRoutes);
app.use(adminRoutes);
app.use(require('./routes/priorities'));
app.use(fileRoutes);

app.use((err, req, res, next) => {
  if (err && err.code === 'EBADCSRFTOKEN') {
    // O formulário que envia em partes pede um token novo e tenta de novo sozinho.
    if (req.xhr) return res.status(403).json({ ok: false, code: 'csrf', error: 'A página ficou aberta por muito tempo. Toque em Enviar de novo.' });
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
  // Acrescenta colunas/tabelas novas que ainda faltem no banco (nunca apaga dados)
  if (process.env.AUTO_MIGRATE !== '0') require('./utils/autoMigrate').runAutoMigrations().catch((err) => console.error(err));
});
