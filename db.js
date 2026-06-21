const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'japanese.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,
    completed INTEGER DEFAULT 0,
    duration INTEGER DEFAULT 0,
    focus_note TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    text TEXT NOT NULL,
    detail TEXT,
    track TEXT NOT NULL,
    checked INTEGER DEFAULT 0,
    FOREIGN KEY (session_id) REFERENCES sessions(id)
  );

  CREATE TABLE IF NOT EXISTS progress_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    area TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'weak'
  );

  CREATE TABLE IF NOT EXISTS vocab (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    jp TEXT NOT NULL UNIQUE,
    ro TEXT,
    en TEXT,
    session_date TEXT
  );
`);

module.exports = db;
