const crypto = require('crypto');
const { promisify } = require('util');
const passport = require('passport');
const { get, run } = require('./db');
const poems = require('./poems');

const scrypt = promisify(crypto.scrypt);

const MIN_PASSWORD_LENGTH = 8;
const USERNAME_MIN = 3;
const USERNAME_MAX = 20;
const USERNAME_PATTERN = /^[a-z0-9_]+$/;
const AVATAR_IDS = Object.freeze(['water', 'earth', 'wind', 'fire']);
const AVATAR_ID_SET = new Set(AVATAR_IDS);

function isValidAvatar(avatar) {
  return AVATAR_ID_SET.has(avatar);
}

function randomAvatar() {
  return AVATAR_IDS[Math.floor(Math.random() * AVATAR_IDS.length)];
}

async function ensureUserAvatar(user) {
  if (!user || isValidAvatar(user.avatar)) {
    return user?.avatar || null;
  }
  const avatar = randomAvatar();
  await run('UPDATE users SET avatar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [
    avatar,
    user.id
  ]);
  user.avatar = avatar;
  return avatar;
}

const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60 * 1000;
const loginAttempts = new Map();

const STATIC_RESERVED_USERNAMES = new Set([
  'admin',
  'api',
  'auth',
  'basecamp',
  'favorites',
  'feed',
  'help',
  'login',
  'logout',
  'me',
  'null',
  'poet',
  'poets',
  'profile',
  'register',
  'robots',
  'root',
  'search',
  'settings',
  'signup',
  'sitemap',
  'static',
  'support',
  'undefined',
  'user',
  'users',
  'www'
]);

for (const poet of poems.data.poets) {
  STATIC_RESERVED_USERNAMES.add(poet.id.toLowerCase());
}
for (const alias of Object.keys(poems.POET_ALIASES || {})) {
  STATIC_RESERVED_USERNAMES.add(alias.toLowerCase());
}

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await get('SELECT * FROM users WHERE id = ?', [id]);
    if (user) {
      await ensureUserAvatar(user);
    }
    done(null, user || false);
  } catch (err) {
    done(err);
  }
});

function clientKey(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function isLoginLocked(req) {
  const row = loginAttempts.get(clientKey(req));
  if (!row) return false;
  if (row.until && Date.now() < row.until) return true;
  if (row.until && Date.now() >= row.until) {
    loginAttempts.delete(clientKey(req));
  }
  return false;
}

function noteLoginFailure(req) {
  const key = clientKey(req);
  const row = loginAttempts.get(key) || { count: 0, until: 0 };
  row.count += 1;
  if (row.count >= LOCK_AFTER) {
    row.until = Date.now() + LOCK_MS;
  }
  loginAttempts.set(key, row);
}

function clearLoginFailures(req) {
  loginAttempts.delete(clientKey(req));
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  if (typeof stored !== 'string' || !stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  if (!salt.length || !expected.length) return false;

  const derived = await scrypt(password, salt, expected.length);
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function normalizeEmail(emailRaw) {
  return String(emailRaw || '')
    .trim()
    .toLowerCase();
}

function isValidEmail(email) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function normalizeUsername(usernameRaw) {
  return String(usernameRaw || '')
    .trim()
    .toLowerCase();
}

function validatePassword(password) {
  if (typeof password !== 'string' || !password) {
    return 'لطفاً رمز عبور را وارد کنید.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `رمز عبور باید حداقل ${MIN_PASSWORD_LENGTH} کاراکتر باشد.`;
  }
  if (password.length > 200) {
    return 'رمز عبور بیش از حد طولانی است.';
  }
  return null;
}

function validateUsername(username) {
  if (!username) {
    return 'نام کاربری نمی‌تواند خالی باشد.';
  }
  if (username.length < USERNAME_MIN) {
    return `نام کاربری باید حداقل ${USERNAME_MIN} کاراکتر باشد.`;
  }
  if (username.length > USERNAME_MAX) {
    return `نام کاربری حداکثر می‌تواند ${USERNAME_MAX} کاراکتر باشد.`;
  }
  if (!USERNAME_PATTERN.test(username)) {
    return 'نام کاربری فقط می‌تواند شامل حروف انگلیسی کوچک، عدد و _ باشد.';
  }
  if (STATIC_RESERVED_USERNAMES.has(username)) {
    return 'این نام کاربری قابل استفاده نیست.';
  }
  return null;
}

const DISPLAY_NAME_MIN = 2;
const DISPLAY_NAME_MAX = 40;

function validateDisplayName(displayName) {
  if (!displayName) {
    return 'نام نمی‌تواند خالی باشد.';
  }
  if (displayName.length < DISPLAY_NAME_MIN) {
    return `نام باید حداقل ${DISPLAY_NAME_MIN} حرف باشد.`;
  }
  if (displayName.length > DISPLAY_NAME_MAX) {
    return `نام حداکثر می‌تواند ${DISPLAY_NAME_MAX} حرف باشد.`;
  }
  if (!/[\u0600-\u06FF]/.test(displayName) || /[A-Za-z]/.test(displayName)) {
    return 'نام باید فارسی باشد.';
  }
  return null;
}

async function isUsernameTaken(username, excludeUserId = null) {
  const existing = await get(
    'SELECT id FROM users WHERE username = ? COLLATE NOCASE',
    [username]
  );
  if (!existing) return false;
  if (excludeUserId && existing.id === excludeUserId) return false;
  return true;
}

function rememberReturnTo(req) {
  if (req.session && !req.session.returnTo) {
    if (req.method === 'GET' && req.originalUrl && req.originalUrl.startsWith('/')) {
      req.session.returnTo = req.originalUrl;
    } else if (req.headers.referer) {
      try {
        const refererUrl = new URL(req.headers.referer);
        req.session.returnTo = refererUrl.pathname + refererUrl.search;
      } catch (err) {
        req.session.returnTo = '/';
      }
    } else {
      req.session.returnTo = '/';
    }
  }
}

function profilePath(user) {
  if (!user?.username) return '/auth/username';
  return `/${user.username}`;
}

function redirectAfterAuth(req, res) {
  if (!req.user?.username) {
    console.log('[auth] redirect after auth', {
      userId: req.user?.id,
      sessionID: req.sessionID,
      to: '/auth/username'
    });
    res.redirect('/auth/username');
    return;
  }

  const redirectTo = req.session.returnTo || profilePath(req.user);
  delete req.session.returnTo;
  console.log('[auth] redirect after auth', {
    userId: req.user?.id,
    sessionID: req.sessionID,
    to: redirectTo
  });
  res.redirect(redirectTo);
}

function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated && req.isAuthenticated()) {
    if (
      !req.user.username &&
      !req.originalUrl.startsWith('/auth/username') &&
      !req.originalUrl.startsWith('/auth/logout')
    ) {
      if (req.originalUrl && req.originalUrl.startsWith('/api/')) {
        res.status(403).json({
          error: 'برای ادامه ابتدا نام کاربری خود را انتخاب کنید.',
          redirect: '/auth/username'
        });
        return;
      }
      rememberReturnTo(req);
      res.redirect('/auth/username');
      return;
    }
    return next();
  }

  console.warn('[auth] not authenticated', {
    path: req.originalUrl,
    method: req.method,
    sessionID: req.sessionID,
    hasCookie: Boolean(req.headers.cookie)
  });

  if (req.originalUrl && req.originalUrl.startsWith('/api/')) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  rememberReturnTo(req);
  res.redirect('/auth/login');
}

module.exports = {
  passport,
  ensureAuthenticated,
  hashPassword,
  verifyPassword,
  normalizeEmail,
  isValidEmail,
  normalizeUsername,
  validatePassword,
  validateUsername,
  isUsernameTaken,
  validateDisplayName,
  redirectAfterAuth,
  profilePath,
  isLoginLocked,
  noteLoginFailure,
  clearLoginFailures,
  AVATAR_IDS,
  isValidAvatar,
  randomAvatar,
  ensureUserAvatar,
  MIN_PASSWORD_LENGTH,
  USERNAME_MIN,
  USERNAME_MAX
};
