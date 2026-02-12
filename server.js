const express = require('express');
const path = require('path');
const fs = require('fs');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const session = require('express-session');
const SQLiteStoreFactory = require('connect-sqlite3');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DB_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DB_DIR, 'pharma_auth.db');
const DEFAULT_ADMIN_USERNAME = process.env.DEFAULT_ADMIN_USERNAME || 'Admin';
const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || 'Siyean123456@';

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

const db = new sqlite3.Database(DB_PATH);
const dbReady = new Promise((resolve, reject) => {
  db.serialize(() => {
    db.run(
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      (err) => {
        if (err) return reject(err);
        resolve();
      }
    );
  });
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

async function getUserCount() {
  const row = await get('SELECT COUNT(*) AS count FROM users');
  return Number((row && row.count) || 0);
}

async function ensureDefaultAdmin() {
  const userCount = await getUserCount();
  if (userCount > 0) return;

  const hash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 12);
  await run(
    'INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)',
    [DEFAULT_ADMIN_USERNAME, hash, new Date().toISOString()]
  );
  console.log(`Default admin created: ${DEFAULT_ADMIN_USERNAME}`);
}

const SQLiteStore = SQLiteStoreFactory(session);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));

app.use(
  session({
    store: new SQLiteStore({
      db: 'sessions.sqlite',
      dir: DB_DIR
    }),
    secret: process.env.SESSION_SECRET || 'pharma-system-change-this-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      maxAge: 1000 * 60 * 60 * 12
    }
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, message: 'Too many attempts. Try again later.' }
});

function cleanUsername(v) {
  return String(v || '').trim();
}

function validateCredentials(username, password) {
  if (!username || !password) {
    return 'Username and password are required.';
  }
  if (username.length < 3 || username.length > 40) {
    return 'Username must be 3-40 characters.';
  }
  if (password.length < 6 || password.length > 200) {
    return 'Password must be 6-200 characters.';
  }
  return '';
}

function isAuthenticated(req) {
  return Boolean(req.session && req.session.user && req.session.user.username);
}

app.get('/api/session', (req, res) => {
  if (req.session && req.session.user && req.session.user.username) {
    return res.json({
      authenticated: true,
      username: req.session.user.username
    });
  }
  return res.json({ authenticated: false });
});

app.get('/api/bootstrap', async (req, res) => {
  try {
    const userCount = await getUserCount();
    return res.json({
      ok: true,
      hasUsers: userCount > 0,
      allowRegistration: userCount === 0
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      message: 'Server error while checking setup state.'
    });
  }
});

app.post('/api/register', authLimiter, async (req, res) => {
  try {
    const username = cleanUsername(req.body && req.body.username);
    const password = String((req.body && req.body.password) || '');
    const error = validateCredentials(username, password);
    if (error) {
      return res.status(400).json({ ok: false, message: error });
    }

    const hash = await bcrypt.hash(password, 12);
    const createdAt = new Date().toISOString();
    const result = await run(
      `INSERT INTO users (username, password_hash, created_at)
       SELECT ?, ?, ?
       WHERE NOT EXISTS (SELECT 1 FROM users)`,
      [username, hash, createdAt]
    );

    if (!result || result.changes !== 1) {
      return res.status(403).json({
        ok: false,
        message: 'Registration is closed. First admin account was already created.'
      });
    }

    return res.json({
      ok: true,
      message: 'Admin account created successfully. Registration is now closed.'
    });
  } catch (err) {
    if (String(err && err.message).toLowerCase().includes('unique')) {
      return res.status(409).json({ ok: false, message: 'Username already exists.' });
    }
    return res.status(500).json({ ok: false, message: 'Server error while creating account.' });
  }
});

app.post('/api/login', authLimiter, async (req, res) => {
  try {
    const username = cleanUsername(req.body && req.body.username);
    const password = String((req.body && req.body.password) || '');
    const error = validateCredentials(username, password);
    if (error) {
      return res.status(400).json({ ok: false, message: error });
    }

    const user = await get(
      'SELECT id, username, password_hash FROM users WHERE username = ? COLLATE NOCASE',
      [username]
    );
    if (!user) {
      return res.status(401).json({ ok: false, message: 'Invalid username or password.' });
    }

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) {
      return res.status(401).json({ ok: false, message: 'Invalid username or password.' });
    }

    req.session.user = { id: user.id, username: user.username };
    return res.json({ ok: true, message: 'Login successful.', username: user.username });
  } catch (err) {
    return res.status(500).json({ ok: false, message: 'Server error while logging in.' });
  }
});

app.post('/api/logout', (req, res) => {
  if (!req.session) return res.json({ ok: true });
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ ok: true, message: 'Logged out.' });
  });
});

app.use((req, res, next) => {
  const publicPaths = new Set([
    '/user_login.html',
    '/auth.js',
    '/api/session',
    '/api/bootstrap',
    '/api/register',
    '/api/login',
    '/api/logout'
  ]);

  if (publicPaths.has(req.path)) return next();
  if (req.path === '/') {
    if (isAuthenticated(req)) return res.redirect('/index.html');
    return res.redirect('/user_login.html');
  }
  if (isAuthenticated(req)) return next();

  const wantsHtml = (req.headers.accept || '').includes('text/html');
  if (wantsHtml || req.path.endsWith('.html')) {
    const target = encodeURIComponent(path.basename(req.path || 'index.html'));
    return res.redirect('/user_login.html?next=' + target);
  }
  return res.status(401).json({ ok: false, message: 'Authentication required.' });
});

app.use(express.static(__dirname));

async function startServer() {
  try {
    await dbReady;
    await ensureDefaultAdmin();
    app.listen(PORT, () => {
      console.log(`Pharma System running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
