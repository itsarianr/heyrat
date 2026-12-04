require('dotenv').config();

const express = require('express');
const path = require('path');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const database = require('./db');
const poems = require('./poems');
const {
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
  ensureUserAvatar
} = require('./auth');
const { trackVisit, basecampRouter } = require('./basecamp');
const { run, get, all } = database;

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

function toPersianDigits(num) {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(num).replace(/\d/g, digit => persianDigits[Number.parseInt(digit, 10)]);
}

function formatRelativeTime(date) {
  const now = new Date();
  let postDate;

  // Handle SQLite datetime string format (YYYY-MM-DD HH:MM:SS)
  if (typeof date === 'string') {
    postDate = new Date(date.replace(' ', 'T'));
  } else {
    postDate = new Date(date);
  }

  if (Number.isNaN(postDate.getTime())) {
    return 'تاریخ نامعتبر';
  }

  const diffMs = now - postDate;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) {
    return 'همین الان';
  }
  if (diffMins < 60) {
    return `${toPersianDigits(diffMins)} دقیقه قبل`;
  }
  if (diffHours < 24) {
    return `${toPersianDigits(diffHours)} ساعت قبل`;
  }
  if (diffDays === 1) {
    return 'دیروز';
  }
  if (diffDays < 7) {
    return `${toPersianDigits(diffDays)} روز قبل`;
  }

  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(postDate);
}

if (isProduction && !process.env.SESSION_SECRET) {
  console.error('SESSION_SECRET is required in production');
  process.exit(1);
}
if (isProduction && !process.env.BASECAMP_PASSWORD) {
  console.error('BASECAMP_PASSWORD is required in production');
  process.exit(1);
}

app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const SESSION_SECRET = process.env.SESSION_SECRET || 'heyrat-dev-secret';
// Browsers often cap cookies around 400 days; refresh on each active request.
const SESSION_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 400;

const sessionStore = new SQLiteStore({
  db: 'sessions.sqlite',
  dir: path.join(__dirname, 'data'),
  table: 'sessions'
});
sessionStore.on('error', err => {
  console.error('[auth] session store error', err);
});

app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    store: sessionStore,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      maxAge: SESSION_MAX_AGE_MS
    }
  })
);

app.use(passport.initialize());
app.use(passport.session());

app.use((req, res, next) => {
  res.locals.currentUser = req.user || null;
  res.locals.accountPath = req.user
    ? profilePath(req.user)
    : '/auth/login';
  next();
});

app.use(trackVisit);
app.use('/basecamp', basecampRouter);

function maybeRedirectPoetry(req, res, poetId, bookId, sectionId) {
  if (poems.isCanonicalPath(poetId, sectionId)) {
    return false;
  }

  const location = poems.canonicalPath(poetId, bookId, sectionId);
  const queryIndex = req.url.indexOf('?');
  const query = queryIndex >= 0 ? req.url.slice(queryIndex) : '';
  res.redirect(301, location + query);
  return true;
}

app.get('/', (req, res) => {
  res.render('index', { data: poems.data, currentPath: '/' });
});

function safeReturnPath(raw) {
  if (typeof raw !== 'string') return null;
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  if (raw.startsWith('/auth/')) return null;
  return raw;
}

function applyReturnPath(req, raw) {
  const nextPath = safeReturnPath(raw);
  if (nextPath && req.session) {
    req.session.returnTo = nextPath;
  }
  return nextPath;
}

function loginAndRedirect(req, res, next, user) {
  const returnTo = req.session?.returnTo;
  req.login(user, { keepSessionInfo: true }, err => {
    if (err) {
      console.error('[auth] req.login failed', {
        userId: user?.id,
        email: user?.email,
        err: err.message || err
      });
      next(err);
      return;
    }

    if (returnTo && req.session) {
      req.session.returnTo = returnTo;
    }

    const nextPath = !user?.username
      ? '/auth/username'
      : returnTo || profilePath(user);

    console.log('[auth] login ok', {
      userId: user?.id,
      email: user?.email,
      hasUsername: Boolean(user?.username),
      sessionID: req.sessionID,
      secureCookie: isProduction,
      nextPath
    });

    // Confirm the session row is writable before redirecting.
    req.session.save(saveErr => {
      if (saveErr) {
        console.error('[auth] session save failed', {
          userId: user?.id,
          sessionID: req.sessionID,
          err: saveErr.message || saveErr
        });
        next(saveErr);
        return;
      }
      console.log('[auth] session saved', { sessionID: req.sessionID });
      redirectAfterAuth(req, res);
    });
  });
}

function renderLogin(res, status, { fieldErrors = {}, values = {}, step = '' } = {}) {
  res.status(status).render('auth/login', {
    fieldErrors: {
      identifier: fieldErrors.identifier || '',
      password: fieldErrors.password || '',
      passwordConfirm: fieldErrors.passwordConfirm || ''
    },
    values: {
      identifier: values.identifier || '',
      next: values.next || '',
      mode: values.mode || step || ''
    },
    step: step || values.mode || '',
    currentPath: '/auth/login'
  });
}

async function resolveAuthIdentifier(identifierRaw) {
  const trimmed = String(identifierRaw || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'ایمیل یا نام کاربری را وارد کنید.' };
  }

  const looksLikeEmail = trimmed.includes('@');
  if (looksLikeEmail) {
    const email = normalizeEmail(trimmed);
    if (!isValidEmail(email)) {
      return { ok: false, error: 'فرمت ایمیل معتبر نیست.' };
    }

    const user = await get('SELECT * FROM users WHERE email = ?', [email]);
    if (!user) {
      return { ok: true, mode: 'signup', email, identifier: trimmed };
    }
    if (!user.password_hash) {
      return {
        ok: true,
        mode: 'set_password',
        email: user.email,
        user,
        identifier: trimmed
      };
    }
    return {
      ok: true,
      mode: 'login',
      email: user.email,
      user,
      identifier: trimmed
    };
  }

  const username = normalizeUsername(trimmed);
  const usernameError = validateUsername(username);
  if (usernameError) {
    return { ok: false, error: usernameError };
  }

  const user = await get(
    'SELECT * FROM users WHERE username = ? COLLATE NOCASE',
    [username]
  );
  if (!user) {
    return { ok: false, error: 'کاربری با این نام کاربری پیدا نشد.' };
  }
  if (!user.password_hash) {
    return {
      ok: true,
      mode: 'set_password',
      email: user.email,
      user,
      identifier: trimmed
    };
  }
  return {
    ok: true,
    mode: 'login',
    email: user.email,
    user,
    identifier: trimmed
  };
}

app.get('/auth/login', (req, res) => {
  if (req.isAuthenticated && req.isAuthenticated()) {
    redirectAfterAuth(req, res);
    return;
  }

  const nextPath = applyReturnPath(req, req.query.next);
  renderLogin(res, 200, { values: { next: nextPath || '' } });
});

app.post('/auth/login/lookup', async (req, res, next) => {
  try {
    const identifierRaw = String(
      (req.body && (req.body.identifier || req.body.email)) || ''
    ).trim();
    applyReturnPath(req, (req.body && req.body.next) || req.query.next);

    if (isLoginLocked(req)) {
      res.status(429).json({
        error: 'تعداد تلاش‌ها زیاد بود. چند دقیقه دیگر دوباره امتحان کنید.'
      });
      return;
    }

    const resolved = await resolveAuthIdentifier(identifierRaw);
    if (!resolved.ok) {
      res.status(422).json({ error: resolved.error });
      return;
    }

    res.json({
      mode: resolved.mode,
      identifier: resolved.identifier
    });
  } catch (err) {
    next(err);
  }
});

app.post('/auth/login', async (req, res, next) => {
  try {
    const identifierRaw = String(req.body.identifier || req.body.email || '').trim();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const passwordConfirm =
      typeof req.body.passwordConfirm === 'string' ? req.body.passwordConfirm : '';
    const requestedMode = String(req.body.mode || '').trim();
    const nextPath = applyReturnPath(req, req.body.next || req.query.next);
    const values = {
      identifier: identifierRaw,
      next: nextPath || '',
      mode: requestedMode
    };

    if (isLoginLocked(req)) {
      renderLogin(res, 429, {
        values,
        step: requestedMode,
        fieldErrors: {
          identifier: 'تعداد تلاش‌ها زیاد بود. چند دقیقه دیگر دوباره امتحان کنید.'
        }
      });
      return;
    }

    const resolved = await resolveAuthIdentifier(identifierRaw);
    if (!resolved.ok) {
      renderLogin(res, 422, {
        values: { ...values, mode: '' },
        step: '',
        fieldErrors: { identifier: resolved.error }
      });
      return;
    }

    // No-JS step 1: identifier only → reveal the right password fields.
    if (!requestedMode && !password) {
      renderLogin(res, 200, {
        values: {
          identifier: resolved.identifier,
          next: nextPath || '',
          mode: resolved.mode
        },
        step: resolved.mode
      });
      return;
    }

    const mode = requestedMode || resolved.mode;
    if (mode !== resolved.mode) {
      renderLogin(res, 409, {
        values: {
          identifier: resolved.identifier,
          next: nextPath || '',
          mode: resolved.mode
        },
        step: resolved.mode,
        fieldErrors: {
          identifier: 'وضعیت حساب تغییر کرده. دوباره ادامه دهید.'
        }
      });
      return;
    }

    values.mode = mode;

    if (mode === 'login') {
      const passwordError = validatePassword(password);
      if (passwordError) {
        renderLogin(res, 422, {
          values,
          step: mode,
          fieldErrors: { password: passwordError }
        });
        return;
      }

      const matches = await verifyPassword(password, resolved.user.password_hash);
      if (!matches) {
        console.warn('[auth] login password mismatch', {
          identifier: identifierRaw,
          userId: resolved.user?.id
        });
        noteLoginFailure(req);
        renderLogin(res, 401, {
          values,
          step: mode,
          fieldErrors: {
            password: 'ایمیل، نام کاربری یا رمز عبور نادرست است.'
          }
        });
        return;
      }

      clearLoginFailures(req);
      console.log('[auth] password verified', {
        mode,
        userId: resolved.user?.id,
        email: resolved.user?.email
      });
      loginAndRedirect(req, res, next, resolved.user);
      return;
    }

    // signup + set_password share the same password + confirm fields
    const passwordError = validatePassword(password);
    if (passwordError) {
      renderLogin(res, 422, {
        values,
        step: mode,
        fieldErrors: { password: passwordError }
      });
      return;
    }
    if (password !== passwordConfirm) {
      renderLogin(res, 422, {
        values,
        step: mode,
        fieldErrors: { passwordConfirm: 'تکرار رمز عبور با رمز عبور یکسان نیست.' }
      });
      return;
    }

    if (mode === 'signup') {
      const passwordHash = await hashPassword(password);
      const avatar = randomAvatar();
      const insert = await run(
        'INSERT INTO users (email, password_hash, avatar) VALUES (?, ?, ?)',
        [resolved.email, passwordHash, avatar]
      );
      const created = await get('SELECT * FROM users WHERE id = ?', [insert.lastID]);
      clearLoginFailures(req);
      console.log('[auth] signup created', { userId: created?.id, email: created?.email });
      loginAndRedirect(req, res, next, created);
      return;
    }

    // set_password
    const user = resolved.user;
    if (!user || user.password_hash) {
      console.warn('[auth] set_password rejected', {
        identifier: resolved.identifier,
        userId: user?.id,
        alreadyHasPassword: Boolean(user?.password_hash)
      });
      renderLogin(res, 409, {
        values: { identifier: resolved.identifier, next: nextPath || '', mode: '' },
        step: '',
        fieldErrors: {
          identifier: 'وضعیت حساب تغییر کرده. دوباره ادامه دهید.'
        }
      });
      return;
    }

    const passwordHash = await hashPassword(password);
    await run(
      'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [passwordHash, user.id]
    );
    user.password_hash = passwordHash;

    clearLoginFailures(req);
    console.log('[auth] password set', { userId: user.id, email: user.email });
    loginAndRedirect(req, res, next, user);
  } catch (err) {
    next(err);
  }
});

app.post('/auth/logout', (req, res, next) => {
  req.logout(err => {
    if (err) {
      next(err);
      return;
    }
    res.redirect('/');
  });
});

function renderUsernameSetup(res, status, { fieldErrors = {}, values = {}, isEdit = false } = {}) {
  res.status(status).render('auth/username', {
    isEdit: Boolean(isEdit),
    avatarIds: AVATAR_IDS,
    fieldErrors: {
      displayName: fieldErrors.displayName || '',
      username: fieldErrors.username || '',
      avatar: fieldErrors.avatar || ''
    },
    values: {
      displayName: values.displayName || '',
      username: values.username || '',
      avatar: isValidAvatar(values.avatar) ? values.avatar : AVATAR_IDS[0]
    },
    currentPath: '/auth/username'
  });
}

app.get('/auth/username', ensureAuthenticated, (req, res) => {
  const isEdit = Boolean(req.user.username);
  renderUsernameSetup(res, 200, {
    isEdit,
    values: {
      displayName: req.user.display_name || '',
      username: req.user.username || '',
      avatar: req.user.avatar
    }
  });
});

app.post('/auth/username', ensureAuthenticated, async (req, res, next) => {
  try {
    const isEdit = Boolean(req.user.username);
    const displayName = String(req.body.displayName || '').trim();
    const usernameRaw = String(req.body.username || '').trim();
    const username = normalizeUsername(usernameRaw);
    const avatar = String(req.body.avatar || '').trim();
    const values = { displayName, username: usernameRaw, avatar };
    const fieldErrors = {};

    const displayNameError = validateDisplayName(displayName);
    if (displayNameError) {
      fieldErrors.displayName = displayNameError;
    }

    const usernameError = validateUsername(username);
    if (usernameError) {
      fieldErrors.username = usernameError;
    } else if (await isUsernameTaken(username, req.user.id)) {
      fieldErrors.username = 'این نام کاربری قبلاً استفاده شده است.';
    }

    if (!isValidAvatar(avatar)) {
      fieldErrors.avatar = 'یک تصویر پروفایل انتخاب کنید.';
    }

    if (fieldErrors.displayName || fieldErrors.username || fieldErrors.avatar) {
      renderUsernameSetup(res, 422, { fieldErrors, values, isEdit });
      return;
    }

    await run(
      `
        UPDATE users
        SET username = ?,
            display_name = ?,
            avatar = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `,
      [username, displayName, avatar, req.user.id]
    );

    req.user.username = username;
    req.user.display_name = displayName;
    req.user.avatar = avatar;

    if (isEdit) {
      delete req.session.returnTo;
      res.redirect(profilePath(req.user));
      return;
    }

    const redirectTo = req.session.returnTo || profilePath(req.user);
    delete req.session.returnTo;
    res.redirect(redirectTo);
  } catch (err) {
    next(err);
  }
});

app.get('/profile/display-name', ensureAuthenticated, (req, res) => {
  res.render('auth/display-name', {
    errors: [],
    values: { displayName: '' },
    hasDisplayName: Boolean(req.user.display_name),
    currentPath: '/profile/display-name'
  });
});

app.post('/profile/display-name', ensureAuthenticated, async (req, res, next) => {
  try {
    const displayName = (req.body.displayName || '').trim();
    const errors = [];

    const displayNameError = validateDisplayName(displayName);
    if (displayNameError) {
      errors.push(displayNameError);
    }

    if (errors.length > 0) {
      res.status(422).render('auth/display-name', {
        errors,
        values: { displayName },
        hasDisplayName: Boolean(req.user.display_name),
        currentPath: '/profile/display-name'
      });
      return;
    }

    await run(
      'UPDATE users SET display_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [displayName, req.user.id]
    );

    req.user.display_name = displayName;

    const redirectTo = req.session.returnTo || '/';
    delete req.session.returnTo;

    res.redirect(redirectTo);
  } catch (err) {
    next(err);
  }
});

app.post('/api/posts', ensureAuthenticated, async (req, res, next) => {
  try {
    if (!req.user.display_name) {
      res.status(409).json({
        error: 'برای ساخت نوشته ابتدا نام نمایشی خود را کامل کنید.',
        redirect: '/profile/display-name'
      });
      return;
    }

    const { poetId, bookId, sectionId, body = '', couplets } = req.body || {};

    if (!poetId || !bookId || !sectionId) {
      res.status(400).json({ error: 'شناسهٔ شعر نامعتبر است.' });
      return;
    }

    if (!Array.isArray(couplets) || couplets.length === 0) {
      res.status(400).json({ error: 'حداقل یک بیت باید انتخاب شود.' });
      return;
    }

    const sectionData = poems.getSection(poetId, bookId, sectionId);
    if (!sectionData || !sectionData.section) {
      res.status(404).json({ error: 'شعر انتخاب‌شده در سایت یافت نشد.' });
      return;
    }

    const { poet, book, section } = sectionData;
    const seenIndexes = new Set();
    const validCouplets = [];

    couplets.forEach(item => {
      const rawIndex = item?.coupletIndex;
      const parsedIndex = Number.isInteger(rawIndex) ? rawIndex : parseInt(rawIndex, 10);
      if (Number.isNaN(parsedIndex) || parsedIndex < 0 || parsedIndex >= section.couplets.length) {
        return;
      }
      if (seenIndexes.has(parsedIndex)) {
        return;
      }
      seenIndexes.add(parsedIndex);

      const verses = section.couplets[parsedIndex] || [];
      validCouplets.push({
        coupletIndex: parsedIndex,
        verseFirst: Array.isArray(verses) && verses[0] ? String(verses[0]) : '',
        verseSecond: Array.isArray(verses) && verses[1] ? String(verses[1]) : ''
      });
    });

    if (validCouplets.length === 0) {
      res.status(400).json({ error: 'انتخاب ابیات معتبر نبود.' });
      return;
    }

    const cleanedBody = typeof body === 'string' ? body.trim() : '';
    const truncatedBody = cleanedBody.slice(0, 280);
    const postBody = truncatedBody.length > 0 ? truncatedBody : null;

    await run('BEGIN');
    try {
      const insertResult = await run(
        `
          INSERT INTO posts (
            user_id,
            poet_id,
            book_id,
            section_id,
            poet_name,
            book_title,
            section_title,
            body
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          req.user.id,
          poetId,
          bookId,
          sectionId,
          poet.name,
          book.title,
          section.title,
          postBody
        ]
      );

      const postId = insertResult.lastID;

      for (const couplet of validCouplets) {
        await run(
          `
            INSERT INTO post_couplets (
              post_id,
              couplet_index,
              verse_first,
              verse_second
            )
            VALUES (?, ?, ?, ?)
          `,
          [postId, couplet.coupletIndex, couplet.verseFirst, couplet.verseSecond]
        );
      }

      await run('COMMIT');

      res.status(201).json({
        id: postId,
        feedUrl: '/feed'
      });
    } catch (innerErr) {
      await run('ROLLBACK');
      throw innerErr;
    }
  } catch (err) {
    next(err);
  }
});

app.get('/feed', async (req, res, next) => {
  try {
    const currentUserId = req.user ? req.user.id : -1;

    const posts = await all(
      `
        SELECT
          posts.id,
          posts.body,
          posts.created_at,
          posts.poet_id,
          posts.book_id,
          posts.section_id,
          posts.poet_name,
          posts.book_title,
          posts.section_title,
          users.display_name,
          users.email,
          (
            SELECT COUNT(*)
            FROM likes
            WHERE likes.post_id = posts.id
          ) AS like_count,
          EXISTS(
            SELECT 1
            FROM likes
            WHERE likes.post_id = posts.id AND likes.user_id = ?
          ) AS is_liked
        FROM posts
        INNER JOIN users ON users.id = posts.user_id
        ORDER BY posts.created_at DESC
        LIMIT 100
      `,
      [currentUserId]
    );

    const postIds = posts.map(post => post.id);
    const coupletsByPost = {};

    if (postIds.length > 0) {
      const placeholders = postIds.map(() => '?').join(',');
      const coupletRows = await all(
        `
          SELECT
            post_id,
            couplet_index,
            verse_first,
            verse_second
          FROM post_couplets
          WHERE post_id IN (${placeholders})
          ORDER BY couplet_index ASC
        `,
        postIds
      );

      coupletRows.forEach(row => {
        if (!coupletsByPost[row.post_id]) {
          coupletsByPost[row.post_id] = [];
        }
        coupletsByPost[row.post_id].push({
          verse_first: row.verse_first,
          verse_second: row.verse_second,
          couplet_index: row.couplet_index
        });
      });
    }

    const feedPosts = posts.map(post => ({
      ...post,
      like_count: Number(post.like_count) || 0,
      is_liked: Boolean(post.is_liked),
      couplets: coupletsByPost[post.id] || [],
      createdAtFormatted: formatRelativeTime(post.created_at)
    }));

    res.render('feed', { posts: feedPosts, currentPath: '/feed' });
  } catch (err) {
    next(err);
  }
});

app.post('/api/posts/:postId/likes', ensureAuthenticated, async (req, res, next) => {
  try {
    const postId = Number.parseInt(req.params.postId, 10);
    if (Number.isNaN(postId)) {
      res.status(400).json({ error: 'شناسهٔ نوشته نامعتبر است.' });
      return;
    }

    const post = await get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      res.status(404).json({ error: 'نوشته یافت نشد.' });
      return;
    }

    await run('INSERT OR IGNORE INTO likes (post_id, user_id) VALUES (?, ?)', [
      postId,
      req.user.id
    ]);

    const count = await get('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?', [postId]);

    res.json({
      likeCount: Number(count?.count || 0),
      liked: true
    });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/posts/:postId/likes', ensureAuthenticated, async (req, res, next) => {
  try {
    const postId = Number.parseInt(req.params.postId, 10);
    if (Number.isNaN(postId)) {
      res.status(400).json({ error: 'شناسهٔ نوشته نامعتبر است.' });
      return;
    }

    const post = await get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      res.status(404).json({ error: 'نوشته یافت نشد.' });
      return;
    }

    await run('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [postId, req.user.id]);

    const count = await get('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?', [postId]);

    res.json({
      likeCount: Number(count?.count || 0),
      liked: false
    });
  } catch (err) {
    next(err);
  }
});

function serializeCoupletLike(row) {
  return {
    id: `${row.poet_id}-${row.book_id}-${row.section_id}-${row.couplet_index}`,
    poetId: row.poet_id,
    bookId: row.book_id,
    sectionId: row.section_id,
    coupletIndex: row.couplet_index,
    poetName: row.poet_name,
    bookTitle: row.book_title,
    sectionTitle: row.section_title || '',
    verses: [row.verse_first, row.verse_second],
    createdAt: row.created_at
  };
}

function resolveCoupletLikeInput(raw = {}) {
  const poetId = poems.canonicalPoetId(String(raw.poetId || '').trim());
  const bookId = String(raw.bookId || '').trim();
  const sectionId = poems.canonicalSectionId(String(raw.sectionId || '').trim());
  const coupletIndex = Number.parseInt(raw.coupletIndex, 10);

  if (!poetId || !bookId || !sectionId || Number.isNaN(coupletIndex) || coupletIndex < 0) {
    return { error: 'شناسهٔ بیت نامعتبر است.' };
  }

  const found = poems.getSection(poetId, bookId, sectionId);
  if (!found || !found.section) {
    return { error: 'شعر مورد نظر یافت نشد.' };
  }

  const couplets = found.section.couplets || [];
  if (coupletIndex >= couplets.length) {
    return { error: 'شمارهٔ بیت نامعتبر است.' };
  }

  const verses = couplets[coupletIndex] || [];
  const verseFirst =
    Array.isArray(verses) && verses[0]
      ? String(verses[0])
      : String((raw.verses && raw.verses[0]) || raw.verseFirst || '');
  const verseSecond =
    Array.isArray(verses) && verses[1]
      ? String(verses[1])
      : String((raw.verses && raw.verses[1]) || raw.verseSecond || '');

  if (!verseFirst) {
    return { error: 'متن بیت نامعتبر است.' };
  }

  return {
    poetId,
    bookId,
    sectionId,
    coupletIndex,
    poetName: found.poet.name,
    bookTitle: found.book.title,
    sectionTitle: found.section.title || '',
    verseFirst,
    verseSecond
  };
}

async function listCoupletLikesForUser(userId) {
  const rows = await all(
    `
      SELECT *
      FROM couplet_likes
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
    `,
    [userId]
  );
  return rows.map(serializeCoupletLike);
}

app.get('/api/couplet-likes', ensureAuthenticated, async (req, res, next) => {
  try {
    const poetId = req.query.poetId ? poems.canonicalPoetId(String(req.query.poetId)) : null;
    const bookId = req.query.bookId ? String(req.query.bookId) : null;
    const sectionId = req.query.sectionId
      ? poems.canonicalSectionId(String(req.query.sectionId))
      : null;

    if (poetId && bookId && sectionId) {
      const rows = await all(
        `
          SELECT couplet_index
          FROM couplet_likes
          WHERE user_id = ?
            AND poet_id = ?
            AND book_id = ?
            AND section_id = ?
        `,
        [req.user.id, poetId, bookId, sectionId]
      );
      res.json({
        likes: rows.map(row => ({ coupletIndex: row.couplet_index }))
      });
      return;
    }

    const likes = await listCoupletLikesForUser(req.user.id);
    res.json({ likes });
  } catch (err) {
    next(err);
  }
});

app.post('/api/couplet-likes', ensureAuthenticated, async (req, res, next) => {
  try {
    const resolved = resolveCoupletLikeInput(req.body || {});
    if (resolved.error) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    await run(
      `
        INSERT INTO couplet_likes (
          user_id,
          poet_id,
          book_id,
          section_id,
          couplet_index,
          poet_name,
          book_title,
          section_title,
          verse_first,
          verse_second
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, poet_id, book_id, section_id, couplet_index)
        DO UPDATE SET
          poet_name = excluded.poet_name,
          book_title = excluded.book_title,
          section_title = excluded.section_title,
          verse_first = excluded.verse_first,
          verse_second = excluded.verse_second
      `,
      [
        req.user.id,
        resolved.poetId,
        resolved.bookId,
        resolved.sectionId,
        resolved.coupletIndex,
        resolved.poetName,
        resolved.bookTitle,
        resolved.sectionTitle,
        resolved.verseFirst,
        resolved.verseSecond
      ]
    );

    res.status(201).json({
      liked: true,
      like: serializeCoupletLike({
        poet_id: resolved.poetId,
        book_id: resolved.bookId,
        section_id: resolved.sectionId,
        couplet_index: resolved.coupletIndex,
        poet_name: resolved.poetName,
        book_title: resolved.bookTitle,
        section_title: resolved.sectionTitle,
        verse_first: resolved.verseFirst,
        verse_second: resolved.verseSecond,
        created_at: new Date().toISOString()
      })
    });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/couplet-likes', ensureAuthenticated, async (req, res, next) => {
  try {
    const raw = req.body || {};
    const poetId = poems.canonicalPoetId(String(raw.poetId || '').trim());
    const bookId = String(raw.bookId || '').trim();
    const sectionId = poems.canonicalSectionId(String(raw.sectionId || '').trim());
    const coupletIndex = Number.parseInt(raw.coupletIndex, 10);

    if (!poetId || !bookId || !sectionId || Number.isNaN(coupletIndex) || coupletIndex < 0) {
      res.status(400).json({ error: 'شناسهٔ بیت نامعتبر است.' });
      return;
    }

    await run(
      `
        DELETE FROM couplet_likes
        WHERE user_id = ?
          AND poet_id = ?
          AND book_id = ?
          AND section_id = ?
          AND couplet_index = ?
      `,
      [req.user.id, poetId, bookId, sectionId, coupletIndex]
    );

    res.json({ liked: false });
  } catch (err) {
    next(err);
  }
});

function serializeMindCouplet(row) {
  if (!row) return null;
  return {
    id: row.id,
    poetId: row.poet_id,
    bookId: row.book_id,
    sectionId: row.section_id,
    coupletIndex: row.couplet_index,
    poetName: row.poet_name,
    bookTitle: row.book_title,
    sectionTitle: row.section_title || '',
    verses: [row.verse_first, row.verse_second],
    createdAt: row.created_at
  };
}

async function getCurrentMindCouplet(userId) {
  const row = await get(
    `
      SELECT *
      FROM mind_couplets
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `,
    [userId]
  );
  return serializeMindCouplet(row);
}

async function listMindCoupletHistory(userId, { includeCurrent = true, limit = 50 } = {}) {
  const rows = await all(
    `
      SELECT *
      FROM mind_couplets
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ?
    `,
    [userId, Math.max(limit, 1)]
  );
  const items = rows.map(serializeMindCouplet);
  if (includeCurrent || items.length === 0) return items;
  return items.slice(1);
}

app.get('/api/mind-couplet', ensureAuthenticated, async (req, res, next) => {
  try {
    const current = await getCurrentMindCouplet(req.user.id);
    res.json({ current });
  } catch (err) {
    next(err);
  }
});

app.post('/api/mind-couplet', ensureAuthenticated, async (req, res, next) => {
  try {
    const resolved = resolveCoupletLikeInput(req.body || {});
    if (resolved.error) {
      res.status(400).json({ error: resolved.error });
      return;
    }

    const liked = await get(
      `
        SELECT id
        FROM couplet_likes
        WHERE user_id = ?
          AND poet_id = ?
          AND book_id = ?
          AND section_id = ?
          AND couplet_index = ?
        LIMIT 1
      `,
      [
        req.user.id,
        resolved.poetId,
        resolved.bookId,
        resolved.sectionId,
        resolved.coupletIndex
      ]
    );
    if (!liked) {
      res.status(400).json({ error: 'ابتدا این بیت را به گنجینه اضافه کنید.' });
      return;
    }

    const current = await getCurrentMindCouplet(req.user.id);
    if (
      current &&
      current.poetId === resolved.poetId &&
      current.bookId === resolved.bookId &&
      current.sectionId === resolved.sectionId &&
      current.coupletIndex === resolved.coupletIndex
    ) {
      res.json({ current, unchanged: true });
      return;
    }

    const insert = await run(
      `
        INSERT INTO mind_couplets (
          user_id,
          poet_id,
          book_id,
          section_id,
          couplet_index,
          poet_name,
          book_title,
          section_title,
          verse_first,
          verse_second
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        req.user.id,
        resolved.poetId,
        resolved.bookId,
        resolved.sectionId,
        resolved.coupletIndex,
        resolved.poetName,
        resolved.bookTitle,
        resolved.sectionTitle,
        resolved.verseFirst,
        resolved.verseSecond
      ]
    );

    const created = await get('SELECT * FROM mind_couplets WHERE id = ?', [insert.lastID]);
    res.status(201).json({ current: serializeMindCouplet(created), unchanged: false });
  } catch (err) {
    next(err);
  }
});

app.post('/api/couplet-likes/import', ensureAuthenticated, async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.couplets) ? req.body.couplets : [];
    let imported = 0;
    let skipped = 0;

    for (const item of items) {
      const resolved = resolveCoupletLikeInput({
        poetId: item.poetId,
        bookId: item.bookId,
        sectionId: item.sectionId,
        coupletIndex: item.coupletIndex,
        verses: item.verses
      });

      if (resolved.error) {
        skipped += 1;
        continue;
      }

      const result = await run(
        `
          INSERT OR IGNORE INTO couplet_likes (
            user_id,
            poet_id,
            book_id,
            section_id,
            couplet_index,
            poet_name,
            book_title,
            section_title,
            verse_first,
            verse_second
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          req.user.id,
          resolved.poetId,
          resolved.bookId,
          resolved.sectionId,
          resolved.coupletIndex,
          resolved.poetName,
          resolved.bookTitle,
          resolved.sectionTitle,
          resolved.verseFirst,
          resolved.verseSecond
        ]
      );

      if (result.changes > 0) imported += 1;
      else skipped += 1;
    }

    const likes = await listCoupletLikesForUser(req.user.id);
    res.json({ imported, skipped, likes });
  } catch (err) {
    next(err);
  }
});

app.get('/favorites', async (req, res, next) => {
  try {
    if (req.isAuthenticated && req.isAuthenticated()) {
      if (!req.user.username) {
        res.redirect('/auth/username');
        return;
      }
      const serverFavorites = await listCoupletLikesForUser(req.user.id);
      res.render('favorites', {
        currentPath: '/favorites',
        serverFavorites
      });
      return;
    }

    res.render('favorites', {
      currentPath: '/favorites',
      serverFavorites: null
    });
  } catch (err) {
    next(err);
  }
});

app.get('/search', (req, res) => {
  res.render('search', { currentPath: '/search' });
});

app.get('/sitemap.xml', (req, res) => {
  // Sitemap should always point to the canonical production domain
  const baseUrl = 'https://heyraan.com';

  const urls = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/feed', changefreq: 'hourly', priority: '0.8' },
    { path: '/search', changefreq: 'weekly', priority: '0.7' },
    { path: '/favorites', changefreq: 'weekly', priority: '0.6' },
    { path: '/auth/login', changefreq: 'monthly', priority: '0.4' }
  ];

  poems.data.poets.forEach(poet => {
    poet.books.forEach(book => {
      urls.push({
        path: `/${poet.id}/${book.id}`,
        changefreq: 'weekly',
        priority: '0.7'
      });

      book.sections.forEach(section => {
        urls.push({
          path: `/${poet.id}/${book.id}/${section.id}`,
          changefreq: 'weekly',
          priority: '0.6'
        });
      });
    });
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(
      url => `  <url>
    <loc>${baseUrl}${url.path}</loc>
    <changefreq>${url.changefreq}</changefreq>
    <priority>${url.priority}</priority>
  </url>`
    )
    .join('\n')}\n</urlset>\n`;

  res.header('Content-Type', 'application/xml');
  res.send(xml);
});

// Search API routes
app.get('/api/search/poets', (req, res) => {
  const data = poems.data;
  const poets = data.poets.map(p => ({
    id: p.id,
    name: p.name
  }));
  res.json({ poets });
});

app.get('/api/search/:poetId/books', (req, res) => {
  const { poetId } = req.params;
  const data = poems.data;
  const poet = data.poets.find(p => p.id === poetId);
  if (!poet) {
    return res.json({ books: [] });
  }
  const books = poet.books.map(b => ({
    id: b.id,
    title: b.title
  }));
  res.json({ books });
});

app.get('/api/search', (req, res) => {
  const query = req.query.q || '';
  const poetId = req.query.poetId;
  const bookId = req.query.bookId;
  const page = parseInt(req.query.page, 10) || 1;
  const pageSize = 20;

  if (!query.trim()) {
    return res.json({ results: [], total: 0, page: 1, hasMore: false });
  }

  const normalizedQuery = poems.normalizePersian(query);
  if (!normalizedQuery) {
    return res.json({ results: [], total: 0, page: 1, hasMore: false });
  }

  const data = poems.data;
  let poets = data.poets;

  if (poetId) {
    poets = poets.filter(p => p.id === poetId);
  }

  const searchItems = [];
  poets.forEach(poet => {
    let books = poet.books;
    if (bookId) {
      books = books.filter(b => b.id === bookId);
    }

    books.forEach(book => {
      book.sections.forEach(section => {
        section.couplets.forEach((couplet, coupletIndex) => {
          const matchesVerse = couplet.some(verse =>
            poems.normalizePersian(verse).includes(normalizedQuery)
          );
          if (matchesVerse) {
            searchItems.push({
              poetId: poet.id,
              poetName: poet.name,
              bookId: book.id,
              bookTitle: book.title,
              sectionId: section.id,
              sectionTitle: section.title,
              verses: couplet,
              coupletIndex
            });
          }
        });
      });
    });
  });

  const total = searchItems.length;
  const startIndex = (page - 1) * pageSize;
  const paginatedResults = searchItems.slice(startIndex, startIndex + pageSize);
  const hasMore = startIndex + pageSize < total;

  res.json({
    results: paginatedResults,
    total,
    page,
    hasMore,
    query
  });
});

app.get('/:poetId/:bookId', (req, res) => {
  const { poetId, bookId } = req.params;
  const found = poems.getBook(poetId, bookId);
  if (!found) {
    return res.status(404).render('404', { currentPath: null });
  }

  if (maybeRedirectPoetry(req, res, poetId, bookId)) {
    return;
  }

  const { poet, book } = found;
  const pageSize = 30;
  const sections = poems.summarizeSections(book.sections.slice(0, pageSize));
  const totalSections = book.sections.length;
  const sectionIds = book.sections.map(section => section.id);

  res.render('book', { poet, book, sections, totalSections, sectionIds });
});

// API endpoint for paginated book sections
app.get('/api/books/:poetId/:bookId/sections', (req, res) => {
  const { poetId, bookId } = req.params;
  const page = parseInt(req.query.page, 10) || 1;
  const pageSize = 30;
  const found = poems.getBook(poetId, bookId);
  if (!found) {
    return res.status(404).json({ error: 'Poet not found' });
  }

  const { book } = found;
  const startIndex = (page - 1) * pageSize;
  const pageSections = book.sections.slice(startIndex, startIndex + pageSize);
  const hasMore = startIndex + pageSize < book.sections.length;

  res.json({
    sections: poems.summarizeSections(pageSections),
    page,
    hasMore,
    total: book.sections.length
  });
});

app.get('/:poetId/:bookId/:sectionId', (req, res) => {
  const { poetId, bookId, sectionId } = req.params;
  const found = poems.getSection(poetId, bookId, sectionId);
  if (!found || !found.section) {
    return res.status(404).render('404', { currentPath: null });
  }

  if (maybeRedirectPoetry(req, res, poetId, bookId, sectionId)) {
    return;
  }

  res.render('poem', { poet: found.poet, book: found.book, section: found.section });
});

app.get('/:username', async (req, res, next) => {
  try {
    const username = normalizeUsername(req.params.username);
    if (validateUsername(username)) {
      res.status(404).render('404', { currentPath: null });
      return;
    }

    const profileUser = await get(
      `
        SELECT id, username, display_name, avatar, created_at
        FROM users
        WHERE username = ? COLLATE NOCASE
      `,
      [username]
    );

    if (!profileUser) {
      res.status(404).render('404', { currentPath: null });
      return;
    }

    await ensureUserAvatar(profileUser);

    const isOwner = Boolean(req.user && req.user.id === profileUser.id);
    const mindHistory = await listMindCoupletHistory(profileUser.id, {
      includeCurrent: true,
      limit: 30
    });
    const mindCurrent = mindHistory[0]
      ? {
          ...mindHistory[0],
          createdAtFormatted: formatRelativeTime(mindHistory[0].createdAt)
        }
      : null;
    const mindPrevious = mindHistory.slice(1).map(item => ({
      ...item,
      createdAtFormatted: formatRelativeTime(item.createdAt)
    }));

    // Top 3 poets by number of liked couplets (public on profiles).
    const poetRows = await all(
      `
        SELECT poet_id, MAX(poet_name) AS poet_name, COUNT(*) AS like_count
        FROM couplet_likes
        WHERE user_id = ?
        GROUP BY poet_id
        ORDER BY like_count DESC, MAX(created_at) DESC, poet_id ASC
        LIMIT 3
      `,
      [profileUser.id]
    );
    const topPoets = poetRows.map(row => {
      const poet = poems.getPoet(row.poet_id);
      return {
        id: row.poet_id,
        name: (poet && poet.name) || row.poet_name,
        count: row.like_count
      };
    });

    res.render('profile', {
      profileUser,
      isOwner,
      mindCurrent,
      mindPrevious,
      topPoets,
      currentPath: `/${profileUser.username}`
    });
  } catch (err) {
    next(err);
  }
});

// 404 handler - keep last, after all routes
app.use((req, res) => {
  res.status(404).render('404', { currentPath: null });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Heyran server running on port ${PORT}`);
});
