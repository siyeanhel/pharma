(function () {
  'use strict';

  var LOGIN_PAGE = 'user_login.html';
  var ADMIN_PAGE = 'admin_console.html';
  var USERS_KEY = 'pharma_auth_users_v1';
  var SESSION_KEY = 'pharma_auth_session_v1';
  var mode = '';
  var bootstrapCache = null;

  function currentPath() {
    var path = String(window.location.pathname || '');
    return path.split('/').pop() || 'index.html';
  }

  function isLoginPage() {
    return currentPath().toLowerCase() === LOGIN_PAGE;
  }

  function isAdminPage() {
    return currentPath().toLowerCase() === ADMIN_PAGE;
  }

  function loadJson(key, fallback) {
    try {
      var raw = window.PharmaStore.getItem(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch (err) {
      return fallback;
    }
  }

  function saveJson(key, value) {
    window.PharmaStore.setItem(key, JSON.stringify(value));
  }

  function cleanUsername(value) {
    return String(value || '').trim();
  }

  function normalizeRole(role) {
    return String(role || '').toLowerCase() === 'admin' ? 'admin' : 'user';
  }

  function inferRoleFromUser(username, index) {
    var name = cleanUsername(username).toLowerCase();
    if (name === 'admin') return 'admin';
    return index === 0 ? 'admin' : 'user';
  }

  function sessionRoleFromUser(username, role) {
    var normalized = normalizeRole(role);
    if (normalized === 'admin') return 'admin';
    return cleanUsername(username).toLowerCase() === 'admin' ? 'admin' : 'user';
  }

  function isAdminSession(session) {
    if (!session || !session.username) return false;
    return sessionRoleFromUser(session.username, session.role) === 'admin';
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

  function localUsers() {
    var users = loadJson(USERS_KEY, []);
    if (!Array.isArray(users)) users = [];
    var changed = false;
    var normalized = users.map(function (u, index) {
      var username = cleanUsername(u && u.username);
      var password = String((u && u.password) || '');
      var createdAt = String((u && u.createdAt) || new Date().toISOString());
      var role = normalizeRole((u && u.role) || inferRoleFromUser(username, index));
      var next = {
        username: username,
        password: password,
        createdAt: createdAt,
        role: role
      };
      if (!u || u.username !== next.username || u.password !== next.password || u.createdAt !== next.createdAt || u.role !== next.role) {
        changed = true;
      }
      return next;
    }).filter(function (u) {
      return u.username && u.password;
    });
    if (changed) {
      saveJson(USERS_KEY, normalized);
    }
    return normalized;
  }

  function localSession() {
    var s = loadJson(SESSION_KEY, null);
    if (!s || typeof s !== 'object') return null;
    var username = cleanUsername(s.username);
    if (!username) return null;
    var role = sessionRoleFromUser(username, s.role);
    return { username: username, role: role };
  }

  async function request(url, options) {
    var res;
    try {
      res = await fetch(url, Object.assign({
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }
      }, options || {}));
    } catch (err) {
      return { ok: false, message: 'Network error.', _network: true };
    }

    var text = '';
    try {
      text = await res.text();
    } catch (err2) {
      text = '';
    }

    var data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch (err) {
      data = { ok: false, message: 'Invalid server response.', _invalid: true };
    }
    if (!res.ok) {
      return { ok: false, message: data.message || 'Request failed.', status: res.status };
    }
    return data;
  }

  async function ensureMode() {
    if (mode) return mode;
    if (window.location.protocol === 'file:') {
      mode = 'local';
      return mode;
    }
    var probe = await request('/api/bootstrap', { method: 'GET', headers: {} });
    if (probe && probe.ok && typeof probe.allowRegistration === 'boolean') {
      mode = 'server';
      bootstrapCache = probe;
      return mode;
    }
    mode = 'local';
    return mode;
  }

  async function getSessionServer() {
    var res = await request('/api/session', { method: 'GET', headers: {} });
    if (!res || !res.authenticated) return null;
    var username = cleanUsername(res.username || '');
    if (!username) return null;
    return {
      username: username,
      role: sessionRoleFromUser(username, res.role)
    };
  }

  async function getSessionLocal() {
    return localSession();
  }

  async function getSession() {
    var activeMode = await ensureMode();
    if (activeMode === 'server') {
      return getSessionServer();
    }
    return getSessionLocal();
  }

  async function registerServer(username, password) {
    return request('/api/register', {
      method: 'POST',
      body: JSON.stringify({ username: username, password: password })
    });
  }

  async function registerLocal(username, password) {
    username = cleanUsername(username);
    password = String(password || '');
    var error = validateCredentials(username, password);
    if (error) {
      return { ok: false, message: error };
    }

    var users = localUsers();
    var exists = users.some(function (u) {
      return cleanUsername(u.username).toLowerCase() === username.toLowerCase();
    });
    if (exists) {
      return { ok: false, message: 'Username already exists.' };
    }

    users.push({
      username: username,
      password: password,
      createdAt: new Date().toISOString(),
      role: 'user'
    });
    saveJson(USERS_KEY, users);
    return {
      ok: true,
      message: 'Account created successfully. Your role is user.'
    };
  }

  async function register(username, password) {
    var activeMode = await ensureMode();
    if (activeMode === 'server') {
      return registerServer(username, password);
    }
    return registerLocal(username, password);
  }

  async function loginServer(username, password) {
    return request('/api/login', {
      method: 'POST',
      body: JSON.stringify({ username: username, password: password })
    });
  }

  async function loginLocal(username, password) {
    username = cleanUsername(username);
    password = String(password || '');
    var error = validateCredentials(username, password);
    if (error) {
      return { ok: false, message: error };
    }

    var users = localUsers();
    var found = users.find(function (u) {
      return cleanUsername(u && u.username).toLowerCase() === username.toLowerCase();
    });
    if (!found || String(found.password || '') !== password) {
      return { ok: false, message: 'Invalid username or password.' };
    }
    var role = sessionRoleFromUser(found.username, found.role);
    saveJson(SESSION_KEY, { username: found.username, role: role, loginAt: new Date().toISOString() });
    return { ok: true, message: 'Login successful.', username: found.username, role: role };
  }

  async function login(username, password) {
    var activeMode = await ensureMode();
    if (activeMode === 'server') {
      return loginServer(username, password);
    }
    return loginLocal(username, password);
  }

  async function getBootstrapServer() {
    if (bootstrapCache) return bootstrapCache;
    return request('/api/bootstrap', { method: 'GET', headers: {} });
  }

  async function getBootstrapLocal() {
    var users = localUsers();
    return {
      ok: true,
      hasUsers: users.length > 0,
      allowRegistration: true
    };
  }

  async function getBootstrap() {
    var activeMode = await ensureMode();
    if (activeMode === 'server') {
      return getBootstrapServer();
    }
    return getBootstrapLocal();
  }

  async function logoutServer() {
    return request('/api/logout', { method: 'POST' });
  }

  async function logoutLocal() {
    window.PharmaStore.removeItem(SESSION_KEY);
    return { ok: true, message: 'Logged out.' };
  }

  async function logout() {
    var activeMode = await ensureMode();
    if (activeMode === 'server') {
      return logoutServer();
    }
    return logoutLocal();
  }

  async function requireAuth() {
    if (isLoginPage()) return true;
    var session = await getSession();
    if (!session || !session.username) {
      var next = encodeURIComponent(currentPath());
      window.location.href = LOGIN_PAGE + '?next=' + next;
      return false;
    }
    return true;
  }

  async function requireAdmin() {
    if (isLoginPage()) return true;
    var session = await getSession();
    if (!session || !session.username) {
      var next = encodeURIComponent(currentPath());
      window.location.href = LOGIN_PAGE + '?next=' + next;
      return false;
    }
    if (!isAdminSession(session)) {
      window.location.href = 'index.html';
      return false;
    }
    return true;
  }

  async function getUsersServer() {
    return {
      ok: false,
      message: 'User management requires backend role APIs. In static mode this works locally.'
    };
  }

  async function getUsersLocal() {
    var session = localSession();
    if (!isAdminSession(session)) {
      return { ok: false, message: 'Admin access required.' };
    }
    var users = localUsers().map(function (u) {
      return {
        username: u.username,
        role: normalizeRole(u.role),
        createdAt: u.createdAt || ''
      };
    });
    return { ok: true, users: users };
  }

  async function getUsers() {
    var activeMode = await ensureMode();
    if (activeMode === 'server') return getUsersServer();
    return getUsersLocal();
  }

  async function createUserServer() {
    return {
      ok: false,
      message: 'User creation requires backend role APIs. In static mode this works locally.'
    };
  }

  async function createUserLocal(username, password, role) {
    var session = localSession();
    if (!isAdminSession(session)) {
      return { ok: false, message: 'Admin access required.' };
    }
    username = cleanUsername(username);
    password = String(password || '');
    role = normalizeRole(role || 'user');
    var error = validateCredentials(username, password);
    if (error) return { ok: false, message: error };

    var users = localUsers();
    var exists = users.some(function (u) {
      return cleanUsername(u.username).toLowerCase() === username.toLowerCase();
    });
    if (exists) {
      return { ok: false, message: 'Username already exists.' };
    }

    users.push({
      username: username,
      password: password,
      role: role,
      createdAt: new Date().toISOString()
    });
    saveJson(USERS_KEY, users);
    return { ok: true, message: 'User account created.', username: username, role: role };
  }

  async function createUser(username, password, role) {
    var activeMode = await ensureMode();
    if (activeMode === 'server') return createUserServer(username, password, role);
    return createUserLocal(username, password, role);
  }

  function addAdminLink(nav) {
    if (nav.querySelector('[data-auth-admin-link]')) return;
    var link = document.createElement('a');
    link.href = ADMIN_PAGE;
    link.textContent = 'Admin';
    link.setAttribute('data-auth-admin-link', '1');
    if (isAdminPage()) {
      link.setAttribute('aria-current', 'page');
    }
    nav.appendChild(link);
  }

  async function addLogoutUi() {
    if (isLoginPage()) return;
    var nav = document.querySelector('.nav');
    if (!nav) return;
    if (nav.querySelector('[data-auth-logout]')) return;

    var session = await getSession();
    if (!session || !session.username) return;
    if (isAdminSession(session)) {
      addAdminLink(nav);
    }

    var usernameBadge = document.createElement('span');
    usernameBadge.textContent = 'User: ' + session.username + ' (' + sessionRoleFromUser(session.username, session.role) + ')';
    usernameBadge.style.fontSize = '13px';
    usernameBadge.style.padding = '6px 8px';
    usernameBadge.style.border = '1px solid #d8e0ea';
    usernameBadge.style.borderRadius = '8px';
    usernameBadge.style.background = '#fff';
    usernameBadge.style.color = '#1d2735';

    var logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.textContent = 'Logout';
    logoutBtn.setAttribute('data-auth-logout', '1');
    logoutBtn.style.border = '1px solid #d8e0ea';
    logoutBtn.style.borderRadius = '8px';
    logoutBtn.style.padding = '6px 10px';
    logoutBtn.style.background = '#fff';
    logoutBtn.style.cursor = 'pointer';
    logoutBtn.style.color = '#b92c2c';
    logoutBtn.addEventListener('click', async function () {
      await logout();
      window.location.href = LOGIN_PAGE;
    });

    nav.appendChild(usernameBadge);
    nav.appendChild(logoutBtn);
  }

  window.PharmaAuth = {
    register: register,
    login: login,
    createUser: createUser,
    getUsers: getUsers,
    getBootstrap: getBootstrap,
    logout: logout,
    getSession: getSession,
    requireAuth: requireAuth,
    requireAdmin: requireAdmin,
    isAdmin: isAdminSession,
    addLogoutUi: addLogoutUi
  };

  if (!isLoginPage()) {
    document.documentElement.style.visibility = 'hidden';
  }

  (async function () {
    try {
      if (isAdminPage()) {
        await requireAdmin();
      } else {
        await requireAuth();
      }
      await addLogoutUi();
    } finally {
      document.documentElement.style.visibility = '';
    }
  })();
})();
