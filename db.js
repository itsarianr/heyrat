const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const dbPath = path.join(__dirname, 'data', 'heyrat.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run('PRAGMA foreign_keys = ON');

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      display_name TEXT,
      password_hash TEXT,
      username TEXT,
      avatar TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run('ALTER TABLE users ADD COLUMN password_hash TEXT', err => {
    if (err && !/duplicate column/i.test(err.message)) {
      console.error('Failed to add password_hash column:', err);
    }
  });
  db.run('ALTER TABLE users ADD COLUMN username TEXT', err => {
    if (err && !/duplicate column/i.test(err.message)) {
      console.error('Failed to add username column:', err);
    }
  });
  db.run('ALTER TABLE users ADD COLUMN avatar TEXT', err => {
    if (err && !/duplicate column/i.test(err.message)) {
      console.error('Failed to add avatar column:', err);
    }
  });
  db.run(
    'CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users (username) WHERE username IS NOT NULL'
  );

  db.run(`
    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      poet_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      section_id TEXT NOT NULL,
      poet_name TEXT NOT NULL,
      book_title TEXT NOT NULL,
      section_title TEXT NOT NULL,
      body TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS post_couplets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      couplet_index INTEGER NOT NULL,
      verse_first TEXT NOT NULL,
      verse_second TEXT NOT NULL,
      FOREIGN KEY (post_id) REFERENCES posts (id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (post_id, user_id),
      FOREIGN KEY (post_id) REFERENCES posts (id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS couplet_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      poet_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      section_id TEXT NOT NULL,
      couplet_index INTEGER NOT NULL,
      poet_name TEXT NOT NULL,
      book_title TEXT NOT NULL,
      section_title TEXT,
      verse_first TEXT NOT NULL,
      verse_second TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, poet_id, book_id, section_id, couplet_index),
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);
  db.run('CREATE INDEX IF NOT EXISTS idx_couplet_likes_user_id ON couplet_likes (user_id)');
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_couplet_likes_user_created ON couplet_likes (user_id, created_at DESC)'
  );

  db.run(`
    CREATE TABLE IF NOT EXISTS mind_couplets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      poet_id TEXT NOT NULL,
      book_id TEXT NOT NULL,
      section_id TEXT NOT NULL,
      couplet_index INTEGER NOT NULL,
      poet_name TEXT NOT NULL,
      book_title TEXT NOT NULL,
      section_title TEXT,
      verse_first TEXT NOT NULL,
      verse_second TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    )
  `);
  db.run('CREATE INDEX IF NOT EXISTS idx_mind_couplets_user_id ON mind_couplets (user_id)');
  db.run(
    'CREATE INDEX IF NOT EXISTS idx_mind_couplets_user_created ON mind_couplets (user_id, created_at DESC)'
  );

  db.run(`
    CREATE TABLE IF NOT EXISTS visits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      visited_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      path TEXT NOT NULL,
      user_id INTEGER,
      visitor_id TEXT
    )
  `);
  db.run('CREATE INDEX IF NOT EXISTS idx_visits_visited_at ON visits (visited_at)');
  db.run('CREATE INDEX IF NOT EXISTS idx_visits_user_id ON visits (user_id)');
});

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });
}

module.exports = {
  db,
  run,
  get,
  all
};
