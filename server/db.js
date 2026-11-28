// SQLite storage (Node's built-in node:sqlite — no native modules to compile) plus an
// append-only, hash-chained event log so any later edit to the record is detectable.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS workers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_hi TEXT, home TEXT, home_hi TEXT,
  languages TEXT, trade TEXT, phone TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contractors (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_hi TEXT, aliases TEXT NOT NULL DEFAULT '[]',
  phone TEXT, created_by TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sites (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_hi TEXT, aliases TEXT NOT NULL DEFAULT '[]',
  area TEXT, created_by TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL REFERENCES workers(id),
  date TEXT NOT NULL,
  site_id TEXT REFERENCES sites(id),
  contractor_id TEXT REFERENCES contractors(id),
  work_type TEXT, work_label TEXT,
  hours REAL, wage_agreed INTEGER, wage_paid INTEGER,
  status TEXT NOT NULL DEFAULT 'kaccha',
  status_reason TEXT,
  corroborated_by TEXT NOT NULL DEFAULT '[]',
  contractor_confirmed INTEGER,
  confirm_token TEXT UNIQUE,
  transcript TEXT, lang TEXT, engine TEXT, confidences TEXT,
  source TEXT NOT NULL DEFAULT 'voice',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS logs_group ON logs(date, site_id, contractor_id);
CREATE INDEX IF NOT EXISTS logs_worker ON logs(worker_id, date);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, type TEXT NOT NULL,
  worker_id TEXT, log_id TEXT, actor TEXT, payload TEXT NOT NULL,
  prev_hash TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY, code TEXT UNIQUE NOT NULL, worker_id TEXT NOT NULL,
  from_date TEXT NOT NULL, to_date TEXT NOT NULL, days INTEGER NOT NULL, log_ids TEXT NOT NULL,
  chain_seq INTEGER NOT NULL, chain_hash TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY, ref TEXT UNIQUE NOT NULL, worker_id TEXT NOT NULL, contractor_id TEXT NOT NULL,
  amount INTEGER NOT NULL, log_ids TEXT NOT NULL, created_at TEXT NOT NULL
);
`;

const GENESIS = '0'.repeat(64);

export function newId(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`;
}

export function nowISO() {
  return new Date().toISOString();
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// Deterministic JSON (sorted keys) so the same payload always hashes the same.
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  db.exec(SCHEMA);

  const stmtCache = new Map();
  const prep = (sql) => {
    if (!stmtCache.has(sql)) stmtCache.set(sql, db.prepare(sql));
    return stmtCache.get(sql);
  };

  const api = {
    raw: db,
    all: (sql, ...p) => prep(sql).all(...p),
    get: (sql, ...p) => prep(sql).get(...p),
    run: (sql, ...p) => prep(sql).run(...p),
    exec: (sql) => db.exec(sql),
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    meta(key, value) {
      if (value === undefined) return api.get('SELECT value FROM meta WHERE key = ?', key)?.value ?? null;
      api.run('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, String(value));
      return value;
    },
    // Append to the hash chain. Each event's hash covers the previous hash, so rewriting
    // history anywhere breaks every hash after it.
    event(type, { workerId = null, logId = null, actor = 'system', payload = {}, at = nowISO() } = {}) {
      const last = api.get('SELECT seq, hash FROM events ORDER BY seq DESC LIMIT 1');
      const prev = last?.hash ?? GENESIS;
      const seq = (last?.seq ?? 0) + 1;
      const body = stable({ seq, at, type, workerId, logId, actor, payload });
      const hash = sha256(`${prev}|${body}`);
      api.run('INSERT INTO events (seq, at, type, worker_id, log_id, actor, payload, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        seq, at, type, workerId, logId, actor, stable(payload), prev, hash);
      return { seq, hash };
    },
    verifyChain() {
      let prev = GENESIS;
      let count = 0;
      for (const e of api.all('SELECT * FROM events ORDER BY seq')) {
        const body = stable({ seq: e.seq, at: e.at, type: e.type, workerId: e.worker_id, logId: e.log_id, actor: e.actor, payload: JSON.parse(e.payload) });
        const hash = sha256(`${prev}|${body}`);
        if (e.prev_hash !== prev || e.hash !== hash) return { ok: false, brokenAt: e.seq, count };
        prev = hash;
        count++;
      }
      return { ok: true, count, head: prev };
    },
    close: () => db.close(),
  };
  return api;
}

export function resetAll(db) {
  db.exec('DELETE FROM complaints; DELETE FROM certificates; DELETE FROM events; DELETE FROM logs; DELETE FROM sites; DELETE FROM contractors; DELETE FROM workers; DELETE FROM meta; DELETE FROM sqlite_sequence;');
}
