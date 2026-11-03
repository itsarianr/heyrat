const crypto = require('crypto');
const express = require('express');
const jalaali = require('jalaali-js');
const { get, all, run } = require('./db');
const poems = require('./poems');

const TEHRAN_MS = 3.5 * 60 * 60 * 1000;
const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60 * 1000;
const attempts = new Map();

const router = express.Router();

router.use((req, res, next) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.set('X-Frame-Options', 'DENY');
  res.set('Cache-Control', 'no-store');
  next();
});

function fa(value) {
  if (typeof value === 'number') {
    return value.toLocaleString('fa-IR');
  }
  const persian = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(value).replace(/\d/g, digit => persian[Number(digit)]);
}

function sqliteUtc(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

function tehranDayStartUtc(daysAgo) {
  const shifted = new Date(Date.now() + TEHRAN_MS);
  const startShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() - daysAgo
  );
  return sqliteUtc(startShifted - TEHRAN_MS);
}

function when(sqliteUtcValue) {
  if (!sqliteUtcValue) return '—';
  const parsed = new Date(String(sqliteUtcValue).replace(' ', 'T') + 'Z');
  if (Number.isNaN(parsed.getTime())) return '—';
  const shifted = new Date(parsed.getTime() + TEHRAN_MS);
  const j = jalaali.toJalaali(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const date = `${fa(j.jd)} ${JALALI_MONTHS[j.jm - 1]} ${fa(j.jy)}`;
  const time = fa(`${hh}:${mm}`);
  return `${date}، \u200E${time}`;
}

function passwordConfigured() {
  return Boolean(process.env.BASECAMP_PASSWORD);
}

function passwordMatches(input) {
  const expected = process.env.BASECAMP_PASSWORD || '';
  const given = Buffer.from(String(input));
  const wanted = Buffer.from(expected);
  if (!expected || given.length !== wanted.length) {
    crypto.timingSafeEqual(given, given);
    return false;
  }
  return crypto.timingSafeEqual(given, wanted);
}

function clientKey(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function locked(req) {
  const row = attempts.get(clientKey(req));
  if (!row) return false;
  if (row.until && Date.now() < row.until) return true;
  if (row.until && Date.now() >= row.until) {
    attempts.delete(clientKey(req));
  }
  return false;
}

function noteFailure(req) {
  const key = clientKey(req);
  const row = attempts.get(key) || { count: 0, until: 0 };
  row.count += 1;
  if (row.count >= LOCK_AFTER) {
    row.until = Date.now() + LOCK_MS;
  }
  attempts.set(key, row);
}

function safeNext(value) {
  if (typeof value !== 'string') return '/basecamp';
  if (!value.startsWith('/basecamp') || value.startsWith('//') || value.includes('\\')) {
    return '/basecamp';
  }
  return value;
}

function gateSecret() {
  return process.env.SESSION_SECRET || 'heyrat-dev-secret';
}

function signGate(value) {
  const mac = crypto.createHmac('sha256', gateSecret()).update(value).digest('hex');
  return `${value}.${mac}`;
}

function gateOpen(req) {
  const raw = readCookie(req, 'heyrat_basecamp');
  const dot = raw.lastIndexOf('.');
  if (dot <= 0) return false;
  const value = raw.slice(0, dot);
  const mac = raw.slice(dot + 1);
  const expected = crypto.createHmac('sha256', gateSecret()).update(value).digest('hex');
  const given = Buffer.from(mac);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    return false;
  }
  return value === 'ok';
}

function cookieFlags(req) {
  const secure =
    process.env.NODE_ENV === 'production' || req.secure ? '; Secure' : '';
  return `; Path=/basecamp; HttpOnly; SameSite=Lax${secure}`;
}

function setGate(res, req) {
  res.append('Set-Cookie', `heyrat_basecamp=${signGate('ok')}; Max-Age=1209600${cookieFlags(req)}`);
}

function clearGate(res, req) {
  res.append('Set-Cookie', `heyrat_basecamp=; Max-Age=0${cookieFlags(req || { secure: false })}`);
}

function ensureBasecamp(req, res, next) {
  if (gateOpen(req)) {
    next();
    return;
  }
  const nextUrl = safeNext(req.originalUrl);
  res.redirect(`/basecamp/login?next=${encodeURIComponent(nextUrl)}`);
}

function renderLogin(res, { error, nextUrl, status }) {
  if (status) res.status(status);
  res.render('basecamp/login', {
    error: error || '',
    nextUrl: safeNext(nextUrl),
    configured: passwordConfigured()
  });
}

router.get('/login', (req, res) => {
  if (gateOpen(req)) {
    res.redirect(safeNext(req.query.next));
    return;
  }
  renderLogin(res, { nextUrl: req.query.next });
});

router.post('/login', (req, res) => {
  const nextUrl = safeNext(req.body.next);
  if (!passwordConfigured()) {
    renderLogin(res, { nextUrl, status: 503, error: 'رمز قرارگاه هنوز تنظیم نشده.' });
    return;
  }
  if (locked(req)) {
    renderLogin(res, {
      nextUrl,
      status: 429,
      error: 'چند بار رمز نادرست وارد شده. کمی بعد دوباره تلاش کنید.'
    });
    return;
  }
  const password = String(req.body.password || '');
  if (!password) {
    renderLogin(res, { nextUrl, status: 422, error: 'رمز را وارد کنید.' });
    return;
  }
  if (!passwordMatches(password)) {
    noteFailure(req);
    const error = locked(req)
      ? 'چند بار رمز نادرست وارد شده. کمی بعد دوباره تلاش کنید.'
      : 'رمز درست نیست.';
    renderLogin(res, { nextUrl, status: 401, error });
    return;
  }
  attempts.delete(clientKey(req));
  setGate(res, req);
  res.redirect(nextUrl);
});

router.post('/logout', (req, res) => {
  clearGate(res, req);
  res.redirect('/basecamp/login');
});

async function count(sql, params) {
  const row = await get(sql, params);
  return row ? row.n : 0;
}

function tehranDayKey(ms) {
  const shifted = new Date(ms + TEHRAN_MS);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${month}-${day}`;
}

function dailyVisits(rows, dayCount) {
  const counts = new Map();
  for (const row of rows) {
    const parsed = new Date(String(row.visited_at).replace(' ', 'T') + 'Z');
    if (Number.isNaN(parsed.getTime())) continue;
    const key = tehranDayKey(parsed.getTime());
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const span = Math.max(1, dayCount);
  const tickEvery = span <= 7 ? 1 : span <= 14 ? 2 : 5;
  const days = [];
  for (let ago = span - 1; ago >= 0; ago -= 1) {
    const shifted = new Date(Date.now() + TEHRAN_MS);
    const stamp = Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() - ago
    );
    const point = new Date(stamp);
    const key = tehranDayKey(stamp - TEHRAN_MS);
    const j = jalaali.toJalaali(
      point.getUTCFullYear(),
      point.getUTCMonth() + 1,
      point.getUTCDate()
    );
    days.push({
      n: counts.get(key) || 0,
      tick: fa(j.jd),
      label: `${fa(j.jd)} ${JALALI_MONTHS[j.jm - 1]}`,
      showTick: ago === span - 1 || ago === 0 || ago % tickEvery === 0
    });
  }

  const max = Math.max(1, ...days.map(day => day.n));
  return days.map(day => ({
    ...day,
    height: day.n === 0 ? 0 : Math.max(8, Math.round((day.n / max) * 100))
  }));
}

function readingRange(raw) {
  if (raw === 'today') {
    return { key: 'today', days: 1, label: 'امروز' };
  }
  if (raw === '30') {
    return { key: '30', days: 30, label: '۳۰ روز' };
  }
  return { key: '7', days: 7, label: '۷ روز' };
}

router.get('/', ensureBasecamp, async (req, res, next) => {
  try {
    const range = readingRange(req.query.range);
    const since = tehranDayStartUtc(range.days - 1);

    const [visits, visitors, accounts, notes, likes, visitRows, poemRows] = await Promise.all([
      count('SELECT COUNT(*) AS n FROM visits WHERE visited_at >= ?', [since]),
      count('SELECT COUNT(DISTINCT visitor_id) AS n FROM visits WHERE visited_at >= ?', [since]),
      count('SELECT COUNT(*) AS n FROM users WHERE created_at >= ?', [since]),
      count('SELECT COUNT(*) AS n FROM posts WHERE created_at >= ?', [since]),
      count('SELECT COUNT(*) AS n FROM likes WHERE created_at >= ?', [since]),
      all('SELECT visited_at FROM visits WHERE visited_at >= ?', [since]),
      all(
        `
          SELECT
            poet_id,
            book_id,
            section_id,
            poet_name,
            book_title,
            section_title,
            COUNT(*) AS notes
          FROM posts
          WHERE created_at >= ?
          GROUP BY poet_id, book_id, section_id
          ORDER BY notes DESC, section_title
          LIMIT 20
        `,
        [since]
      )
    ]);

    const poemList = poemRows.map(row => ({
      ...row,
      href: poems.canonicalPath(row.poet_id, row.book_id, row.section_id)
    }));

    res.render('basecamp/reading', {
      fa,
      when,
      section: 'reading',
      range,
      stats: { visits, visitors, accounts, notes, likes },
      days: dailyVisits(visitRows, range.days),
      poems: poemList
    });
  } catch (err) {
    next(err);
  }
});

router.get('/people', ensureBasecamp, async (req, res, next) => {
  try {
    const rows = await all(
      `
        SELECT
          users.id,
          users.email,
          users.display_name,
          users.created_at,
          (SELECT COUNT(*) FROM posts WHERE posts.user_id = users.id) AS notes,
          (SELECT COUNT(*) FROM likes WHERE likes.user_id = users.id) AS likes,
          (SELECT MAX(visited_at) FROM visits WHERE visits.user_id = users.id) AS last_seen
        FROM users
        ORDER BY users.created_at DESC
        LIMIT 201
      `
    );
    res.render('basecamp/people', {
      fa,
      when,
      section: 'people',
      people: rows.slice(0, 200),
      truncated: rows.length > 200
    });
  } catch (err) {
    next(err);
  }
});

router.get('/people/:id', ensureBasecamp, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      res.status(404).render('basecamp/person', {
        fa,
        when,
        section: 'people',
        person: null,
        notes: []
      });
      return;
    }

    const person = await get(
      `
        SELECT
          users.id,
          users.email,
          users.display_name,
          users.created_at,
          (SELECT COUNT(*) FROM posts WHERE posts.user_id = users.id) AS notes,
          (SELECT COUNT(*) FROM likes WHERE likes.user_id = users.id) AS likes,
          (SELECT MAX(visited_at) FROM visits WHERE visits.user_id = users.id) AS last_seen
        FROM users
        WHERE users.id = ?
      `,
      [id]
    );

    if (!person) {
      res.status(404).render('basecamp/person', {
        fa,
        when,
        section: 'people',
        person: null,
        notes: []
      });
      return;
    }

    const notes = await all(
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
          (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id) AS like_count
        FROM posts
        WHERE posts.user_id = ?
        ORDER BY posts.created_at DESC
      `,
      [id]
    );

    res.render('basecamp/person', {
      fa,
      when,
      section: 'people',
      person,
      notes: notes.map(note => ({
        ...note,
        href: poems.canonicalPath(note.poet_id, note.book_id, note.section_id)
      }))
    });
  } catch (err) {
    next(err);
  }
});

function skipVisit(pathname) {
  if (!pathname || pathname.startsWith('/basecamp')) return true;
  if (pathname.startsWith('/api/') || pathname.startsWith('/auth')) return true;
  if (pathname === '/sitemap.xml' || pathname.includes('.')) return true;
  return false;
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return '';
  for (const part of header.split(';')) {
    const text = part.trim();
    const eq = text.indexOf('=');
    if (eq === -1) continue;
    if (text.slice(0, eq) === name) {
      try {
        return decodeURIComponent(text.slice(eq + 1));
      } catch (err) {
        return '';
      }
    }
  }
  return '';
}

async function trackVisit(req, res, next) {
  try {
    if (req.method !== 'GET' || skipVisit(req.path)) {
      next();
      return;
    }
    const purpose = `${req.get('Sec-Purpose') || ''} ${req.get('Purpose') || ''}`;
    if (purpose.includes('prefetch')) {
      next();
      return;
    }

    let visitorId = readCookie(req, 'heyrat_vid');
    if (!/^[a-f0-9]{32}$/.test(visitorId)) {
      visitorId = crypto.randomBytes(16).toString('hex');
      const secure =
        process.env.NODE_ENV === 'production' || req.secure ? '; Secure' : '';
      res.append(
        'Set-Cookie',
        `heyrat_vid=${visitorId}; Max-Age=34560000; Path=/; HttpOnly; SameSite=Lax${secure}`
      );
    }

    const userId = req.user && req.user.id ? req.user.id : null;
    await run(
      'INSERT INTO visits (path, user_id, visitor_id) VALUES (?, ?, ?)',
      [String(req.path).slice(0, 200), userId, visitorId]
    );
  } catch (err) {
    console.error('Failed to record visit', err);
  }
  next();
}

module.exports = {
  trackVisit,
  basecampRouter: router
};
