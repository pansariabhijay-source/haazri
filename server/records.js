// Domain logic: work logs, verification status, dues, certificates, complaints, contractor confirmation.
import { randomBytes } from 'node:crypto';
import { newId, nowISO } from './db.js';
import { addDays, daysBetween } from '../shared/hindi.js';
import { tokenize, similarity } from './understand/normalize.js';

export const WINDOW_DAYS = 365; // "ninety days during the preceding twelve months" (SS Code 2020 s.106)
export const REQUIRED_DAYS = 90;

const parseJSON = (s, fallback) => { try { return JSON.parse(s); } catch { return fallback; } };
const canonName = (s) => tokenize(s || '').map((t) => t.canon).filter((w) => !['ji', 'sahab', 'saab', ','].includes(w)).join(' ');

export function listContractors(db) {
  return db.all('SELECT * FROM contractors ORDER BY name').map((c) => ({ ...c, aliases: parseJSON(c.aliases, []) }));
}
export function listSites(db) {
  return db.all('SELECT * FROM sites ORDER BY name').map((s) => ({ ...s, aliases: parseJSON(s.aliases, []) }));
}
export function listWorkers(db) {
  return db.all('SELECT * FROM workers ORDER BY rowid');
}
export const getWorker = (db, id) => db.get('SELECT * FROM workers WHERE id = ?', id);

// A spoken name becomes an existing contractor/site if it is clearly the same, otherwise a new one.
export function resolveEntity(db, kind, slot, actor) {
  if (!slot) return null;
  const table = kind === 'contractor' ? 'contractors' : 'sites';
  if (slot.id && db.get(`SELECT id FROM ${table} WHERE id = ?`, slot.id)) return slot.id;
  const want = canonName(slot.value);
  if (!want) return null;
  const list = kind === 'contractor' ? listContractors(db) : listSites(db);
  for (const e of list) {
    const names = [e.name, e.name_hi, ...e.aliases].map(canonName);
    if (names.some((n) => n === want || similarity(n, want) >= 0.93)) return e.id;
  }
  const id = newId(kind === 'contractor' ? 'c' : 's');
  const bare = String(slot.value).replace(/\s+(ji|sahab|saab)$/i, '');
  const aliases = [...new Set([bare, slot.hi].filter(Boolean))];
  db.run(`INSERT INTO ${table} (id, name, name_hi, aliases, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    id, slot.value, slot.hi || null, JSON.stringify(aliases), actor, nowISO());
  db.event(`${kind}.create`, { actor, payload: { id, name: slot.value, name_hi: slot.hi || null } });
  return id;
}

function snapshot(log) {
  const { id, worker_id, date, site_id, contractor_id, work_type, work_label, hours, wage_agreed, wage_paid, transcript, source } = log;
  return { id, worker_id, date, site_id, contractor_id, work_type, work_label, hours, wage_agreed, wage_paid, transcript, source };
}

function computeStatus(log, corroborators) {
  if (log.contractor_confirmed === 0) return ['vivaad', 'contractor_denied'];
  if (!log.site_id || !log.contractor_id || log.hours == null) return ['adhoora', 'incomplete'];
  if (log.contractor_confirmed === 1) return ['pakka', 'contractor_confirmed'];
  if (corroborators.length >= 2) return ['pakka', 'coworkers'];
  return ['kaccha', corroborators.length === 1 ? 'one_coworker' : 'no_coworkers'];
}

// Everyone who logged the same contractor + site + date vouches for everyone else in that group.
export function recomputeGroup(db, date, siteId, contractorId, at = nowISO()) {
  if (!date) return [];
  const logs = db.all('SELECT * FROM logs WHERE date = ? AND site_id IS ? AND contractor_id IS ? AND deleted = 0', date, siteId, contractorId);
  const changes = [];
  for (const log of logs) {
    const others = siteId && contractorId
      ? [...new Set(logs.filter((l) => l.worker_id !== log.worker_id && l.status !== 'adhoora' && l.hours != null).map((l) => l.worker_id))]
      : [];
    const [status, reason] = computeStatus(log, others);
    const corr = JSON.stringify(others.sort());
    if (status !== log.status || reason !== log.status_reason || corr !== log.corroborated_by) {
      db.run('UPDATE logs SET status = ?, status_reason = ?, corroborated_by = ?, updated_at = ? WHERE id = ?', status, reason, corr, at, log.id);
      if (status !== log.status) {
        db.event('log.status', { workerId: log.worker_id, logId: log.id, at, payload: { from: log.status, to: status, reason, corroborated_by: others } });
        changes.push({ logId: log.id, workerId: log.worker_id, from: log.status, to: status, reason });
      }
    }
  }
  return changes;
}

export function findDuplicate(db, workerId, date, siteId, contractorId) {
  return db.get('SELECT * FROM logs WHERE worker_id = ? AND date = ? AND site_id IS ? AND contractor_id IS ? AND deleted = 0', workerId, date, siteId, contractorId);
}

export function createLog(db, input, { actor = 'worker', at = nowISO() } = {}) {
  const log = {
    id: input.id || newId('log'),
    worker_id: input.workerId,
    date: input.date,
    site_id: input.siteId ?? null,
    contractor_id: input.contractorId ?? null,
    work_type: input.work_type ?? null,
    work_label: input.work_label ?? null,
    hours: input.hours ?? null,
    wage_agreed: input.wage_agreed ?? null,
    wage_paid: input.wage_paid ?? null,
    contractor_confirmed: input.contractor_confirmed ?? null,
    transcript: input.transcript ?? null,
    lang: input.lang ?? null,
    engine: input.engine ?? null,
    confidences: input.confidences ? JSON.stringify(input.confidences) : null,
    source: input.source || 'voice',
  };
  db.run(`INSERT INTO logs (id, worker_id, date, site_id, contractor_id, work_type, work_label, hours, wage_agreed, wage_paid,
      contractor_confirmed, transcript, lang, engine, confidences, source, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'kaccha', ?, ?)`,
  log.id, log.worker_id, log.date, log.site_id, log.contractor_id, log.work_type, log.work_label, log.hours, log.wage_agreed, log.wage_paid,
  log.contractor_confirmed, log.transcript, log.lang, log.engine, log.confidences, log.source, at, at);
  db.event('log.create', { workerId: log.worker_id, logId: log.id, actor, at, payload: snapshot(log) });
  const changes = recomputeGroup(db, log.date, log.site_id, log.contractor_id, at);
  return { log: getLog(db, log.id), changes };
}

export function getLog(db, id) {
  const l = db.get(`SELECT l.*, s.name AS site_name, s.name_hi AS site_name_hi, c.name AS contractor_name, c.name_hi AS contractor_name_hi
    FROM logs l LEFT JOIN sites s ON s.id = l.site_id LEFT JOIN contractors c ON c.id = l.contractor_id WHERE l.id = ?`, id);
  return l ? decorate(l) : null;
}

function decorate(l) {
  return { ...l, corroborated_by: parseJSON(l.corroborated_by, []), confidences: parseJSON(l.confidences, null) };
}

const EDITABLE = ['date', 'site_id', 'contractor_id', 'work_type', 'work_label', 'hours', 'wage_agreed', 'wage_paid'];

export function updateLog(db, id, patch, { actor = 'worker' } = {}) {
  const before = db.get('SELECT * FROM logs WHERE id = ? AND deleted = 0', id);
  if (!before) return null;
  const fields = EDITABLE.filter((f) => patch[f] !== undefined);
  if (!fields.length) return { log: getLog(db, id), changes: [] };
  const at = nowISO();
  db.run(`UPDATE logs SET ${fields.map((f) => `${f} = ?`).join(', ')}, updated_at = ? WHERE id = ?`, ...fields.map((f) => patch[f]), at, id);
  const diff = Object.fromEntries(fields.map((f) => [f, { from: before[f], to: patch[f] }]));
  db.event('log.update', { workerId: before.worker_id, logId: id, actor, at, payload: diff });
  const changes = [
    ...recomputeGroup(db, before.date, before.site_id, before.contractor_id, at),
    ...recomputeGroup(db, patch.date ?? before.date, patch.site_id ?? before.site_id, patch.contractor_id ?? before.contractor_id, at),
  ];
  return { log: getLog(db, id), changes };
}

export function deleteLog(db, id, { actor = 'worker' } = {}) {
  const before = db.get('SELECT * FROM logs WHERE id = ? AND deleted = 0', id);
  if (!before) return null;
  const at = nowISO();
  db.run('UPDATE logs SET deleted = 1, updated_at = ? WHERE id = ?', at, id);
  db.event('log.delete', { workerId: before.worker_id, logId: id, actor, at, payload: { id } });
  const changes = recomputeGroup(db, before.date, before.site_id, before.contractor_id, at);
  return { deleted: id, changes };
}

export function recentLogs(db, workerId, limit = 40) {
  return db.all(`SELECT l.*, s.name AS site_name, s.name_hi AS site_name_hi, c.name AS contractor_name, c.name_hi AS contractor_name_hi
    FROM logs l LEFT JOIN sites s ON s.id = l.site_id LEFT JOIN contractors c ON c.id = l.contractor_id
    WHERE l.worker_id = ? AND l.deleted = 0 ORDER BY l.date DESC, l.created_at DESC LIMIT ?`, workerId, limit).map(decorate);
}

export function lastLog(db, workerId) {
  return db.get('SELECT * FROM logs WHERE worker_id = ? AND deleted = 0 ORDER BY date DESC, created_at DESC LIMIT 1', workerId) || null;
}

export function summary(db, workerId, today) {
  const from = addDays(today, -(WINDOW_DAYS - 1));
  const rows = db.all('SELECT date, status FROM logs WHERE worker_id = ? AND deleted = 0 AND date BETWEEN ? AND ?', workerId, from, today);
  const byDate = new Map();
  for (const r of rows) {
    const s = byDate.get(r.date) || new Set();
    s.add(r.status);
    byDate.set(r.date, s);
  }
  let pakka = 0; let kaccha = 0; let vivaad = 0; let adhoora = 0;
  for (const s of byDate.values()) {
    if (s.has('pakka')) pakka++;
    else if (s.has('kaccha')) kaccha++;
    else if (s.has('vivaad')) vivaad++;
    else adhoora++;
  }
  const first = db.get('SELECT MIN(date) AS d FROM logs WHERE worker_id = ? AND deleted = 0', workerId)?.d || null;
  return { pakka, kaccha, vivaad, adhoora, daysLogged: byDate.size, required: REQUIRED_DAYS, windowFrom: from, windowTo: today, firstLog: first, eligible: pakka >= REQUIRED_DAYS };
}

export function dues(db, workerId) {
  const rows = db.all(`SELECT l.id, l.date, l.wage_agreed, l.wage_paid, l.status, l.contractor_id, c.name AS contractor_name, c.name_hi AS contractor_name_hi,
      s.name AS site_name, s.name_hi AS site_name_hi
    FROM logs l JOIN contractors c ON c.id = l.contractor_id LEFT JOIN sites s ON s.id = l.site_id
    WHERE l.worker_id = ? AND l.deleted = 0 AND l.wage_agreed IS NOT NULL AND l.wage_paid IS NOT NULL AND l.wage_agreed > l.wage_paid
    ORDER BY l.date`, workerId);
  const map = new Map();
  for (const r of rows) {
    const d = map.get(r.contractor_id) || { contractorId: r.contractor_id, contractor: r.contractor_name, contractor_hi: r.contractor_name_hi, amount: 0, days: [] };
    const due = r.wage_agreed - r.wage_paid;
    d.amount += due;
    d.days.push({ logId: r.id, date: r.date, site: r.site_name, site_hi: r.site_name_hi, agreed: r.wage_agreed, paid: r.wage_paid, due, status: r.status });
    map.set(r.contractor_id, d);
  }
  const list = [...map.values()].sort((a, b) => b.amount - a.amount);
  return { total: list.reduce((s, d) => s + d.amount, 0), byContractor: list };
}

// ---- contractor confirmation (optional, only when the worker chooses to ask) ----
export function confirmLink(db, logId) {
  const log = db.get('SELECT * FROM logs WHERE id = ? AND deleted = 0', logId);
  if (!log) return null;
  if (log.confirm_token) return log.confirm_token;
  const token = randomBytes(9).toString('base64url');
  db.run('UPDATE logs SET confirm_token = ? WHERE id = ?', token, logId);
  db.event('confirm.request', { workerId: log.worker_id, logId, actor: 'worker', payload: { logId } });
  return token;
}

export function confirmView(db, token) {
  const log = db.get('SELECT * FROM logs WHERE confirm_token = ? AND deleted = 0', token);
  if (!log) return null;
  const full = getLog(db, log.id);
  const worker = getWorker(db, log.worker_id);
  return { log: full, worker: { name: worker.name, name_hi: worker.name_hi } };
}

export function answerConfirm(db, token, yes) {
  const log = db.get('SELECT * FROM logs WHERE confirm_token = ? AND deleted = 0', token);
  if (!log) return null;
  const at = nowISO();
  db.run('UPDATE logs SET contractor_confirmed = ?, updated_at = ? WHERE id = ?', yes ? 1 : 0, at, log.id);
  db.event('confirm.answer', { workerId: log.worker_id, logId: log.id, actor: 'contractor', at, payload: { answer: yes ? 'haan' : 'nahi' } });
  const changes = recomputeGroup(db, log.date, log.site_id, log.contractor_id, at);
  return { log: getLog(db, log.id), changes };
}

// ---- 90-day self-certification (MoLE Model Welfare Scheme 2018 format) ----
export function certificateRows(db, workerId, today) {
  const from = addDays(today, -(WINDOW_DAYS - 1));
  const logs = db.all(`SELECT l.*, s.name AS site_name, s.name_hi AS site_name_hi, c.name AS contractor_name, c.name_hi AS contractor_name_hi
    FROM logs l LEFT JOIN sites s ON s.id = l.site_id LEFT JOIN contractors c ON c.id = l.contractor_id
    WHERE l.worker_id = ? AND l.deleted = 0 AND l.status = 'pakka' AND l.date BETWEEN ? AND ? ORDER BY l.date, l.created_at`, workerId, from, today).map(decorate);
  const names = Object.fromEntries(listWorkers(db).map((w) => [w.id, w.name]));
  return logs.map((l) => ({
    logId: l.id, date: l.date, site: l.site_name, site_hi: l.site_name_hi, contractor: l.contractor_name, contractor_hi: l.contractor_name_hi,
    work_type: l.work_type, hours: l.hours,
    verifiedBy: l.status_reason === 'contractor_confirmed' ? 'contractor' : 'coworkers',
    coworkers: l.corroborated_by.map((id) => maskName(names[id] || 'Worker')),
  }));
}

export function maskName(name) {
  const [first, ...rest] = String(name).split(' ');
  return rest.length ? `${first} ${rest.map((r) => r[0] + '.').join(' ')}` : first;
}

export function issueCertificate(db, workerId, today) {
  const s = summary(db, workerId, today);
  if (!s.eligible) return { eligible: false, summary: s };
  const rows = certificateRows(db, workerId, today);
  const existing = db.get('SELECT * FROM certificates WHERE worker_id = ? AND to_date = ? AND days = ?', workerId, today, s.pakka);
  if (existing) return { eligible: true, certificate: existing, rows, summary: s };
  const code = `HZ-${randomBytes(2).toString('hex').toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
  const head = db.event('certificate.issue', { workerId, actor: 'worker', payload: { code, days: s.pakka, from: s.windowFrom, to: today, logs: rows.map((r) => r.logId) } });
  const cert = { id: newId('cert'), code, worker_id: workerId, from_date: s.windowFrom, to_date: today, days: s.pakka, log_ids: JSON.stringify(rows.map((r) => r.logId)), chain_seq: head.seq, chain_hash: head.hash, created_at: nowISO() };
  db.run('INSERT INTO certificates (id, code, worker_id, from_date, to_date, days, log_ids, chain_seq, chain_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    cert.id, cert.code, cert.worker_id, cert.from_date, cert.to_date, cert.days, cert.log_ids, cert.chain_seq, cert.chain_hash, cert.created_at);
  return { eligible: true, certificate: cert, rows, summary: s };
}

// What a welfare-board officer sees when they open the verification link or scan the code.
export function verifyCertificate(db, code) {
  const cert = db.get('SELECT * FROM certificates WHERE code = ?', code);
  if (!cert) return null;
  const worker = getWorker(db, cert.worker_id);
  const ids = parseJSON(cert.log_ids, []);
  const names = Object.fromEntries(listWorkers(db).map((w) => [w.id, w.name]));
  const days = ids.map((id) => {
    const l = getLog(db, id);
    if (!l) return { logId: id, missing: true };
    return {
      logId: id, date: l.date, site: l.site_name, contractor: l.contractor_name, hours: l.hours, work_type: l.work_type,
      status: l.deleted ? 'deleted' : l.status, reason: l.status_reason,
      coworkers: l.corroborated_by.map((w) => maskName(names[w] || 'Worker')),
      stillValid: !l.deleted && l.status === 'pakka',
    };
  });
  const chain = db.verifyChain();
  const anchored = db.get('SELECT hash FROM events WHERE seq = ?', cert.chain_seq)?.hash === cert.chain_hash;
  return {
    certificate: { code: cert.code, from: cert.from_date, to: cert.to_date, days: cert.days, issuedAt: cert.created_at, chainSeq: cert.chain_seq, chainHash: cert.chain_hash },
    worker: { name: worker.name, name_hi: worker.name_hi, home: worker.home, home_hi: worker.home_hi },
    days,
    stillValid: days.filter((d) => d.stillValid).length,
    chain: { ...chain, anchored },
  };
}

// ---- wage complaint to the Labour Department ----
export function complaintData(db, workerId, contractorId) {
  const d = dues(db, workerId);
  const entry = contractorId ? d.byContractor.find((x) => x.contractorId === contractorId) : d.byContractor[0];
  if (!entry) return null;
  const contractor = db.get('SELECT * FROM contractors WHERE id = ?', entry.contractorId);
  const names = Object.fromEntries(listWorkers(db).map((w) => [w.id, w.name]));
  const days = entry.days.map((day) => {
    const l = getLog(db, day.logId);
    return { ...day, hours: l.hours, work_type: l.work_type, coworkers: l.corroborated_by.map((w) => maskName(names[w] || 'Worker')), contractorConfirmed: l.contractor_confirmed === 1 };
  });
  return { contractor: { id: contractor.id, name: contractor.name, name_hi: contractor.name_hi }, amount: entry.amount, days };
}

export function fileComplaint(db, workerId, contractorId) {
  const data = complaintData(db, workerId, contractorId);
  if (!data) return null;
  const ref = `HZ-WC-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
  const id = newId('wc');
  db.run('INSERT INTO complaints (id, ref, worker_id, contractor_id, amount, log_ids, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    id, ref, workerId, data.contractor.id, data.amount, JSON.stringify(data.days.map((d) => d.logId)), nowISO());
  db.event('complaint.file', { workerId, actor: 'worker', payload: { ref, contractor: data.contractor.id, amount: data.amount, days: data.days.map((d) => d.logId) } });
  return { ref, ...data };
}

// ---- helper / NGO view ----
// A "closed circle": the same two or three people only ever vouch for each other, at a site
// nobody else reports, and no contractor has ever confirmed. Worth a field check.
export function riskFlags(db, today) {
  const from = addDays(today, -90);
  const logs = db.all("SELECT worker_id, date, site_id, contractor_id, status_reason, corroborated_by, contractor_confirmed FROM logs WHERE deleted = 0 AND date >= ? AND status = 'pakka'", from).map(decorate);
  const byWorker = new Map();
  for (const l of logs) {
    const w = byWorker.get(l.worker_id) || { days: 0, viaCoworkers: 0, partners: new Set(), confirmed: 0, sites: new Set() };
    w.days++;
    if (l.status_reason === 'coworkers') { w.viaCoworkers++; l.corroborated_by.forEach((p) => w.partners.add(p)); }
    if (l.contractor_confirmed === 1) w.confirmed++;
    w.sites.add(l.site_id);
    byWorker.set(l.worker_id, w);
  }
  const names = Object.fromEntries(listWorkers(db).map((w) => [w.id, w.name]));
  const flags = [];
  for (const [workerId, w] of byWorker) {
    if (w.viaCoworkers >= 20 && w.partners.size <= 2 && w.confirmed === 0) {
      flags.push({
        workerId, worker: names[workerId], code: 'closed_circle',
        detail: `${w.viaCoworkers} days verified only by the same ${w.partners.size} people (${[...w.partners].map((p) => names[p]).join(', ')}); no contractor confirmation in 90 days.`,
        partners: [...w.partners],
      });
    }
  }
  return flags;
}

export function helperOverview(db, today) {
  const workers = listWorkers(db).map((w) => ({ ...w, summary: summary(db, w.id, today), dues: dues(db, w.id).total }));
  const flagged = db.all(`SELECT l.*, w.name AS worker_name, s.name AS site_name, c.name AS contractor_name FROM logs l
    JOIN workers w ON w.id = l.worker_id LEFT JOIN sites s ON s.id = l.site_id LEFT JOIN contractors c ON c.id = l.contractor_id
    WHERE l.deleted = 0 AND l.status IN ('adhoora', 'vivaad') ORDER BY l.date DESC`).map(decorate);
  const totals = db.get(`SELECT COUNT(*) AS logs, SUM(status = 'pakka') AS pakka, SUM(status = 'kaccha') AS kaccha,
    SUM(status = 'vivaad') AS vivaad, SUM(status = 'adhoora') AS adhoora FROM logs WHERE deleted = 0`);
  const engines = db.all("SELECT COALESCE(engine, 'seed') AS engine, COUNT(*) AS n FROM logs WHERE deleted = 0 AND source != 'seed' GROUP BY engine");
  return {
    workers, flagged, totals, engines,
    risks: riskFlags(db, today),
    chain: db.verifyChain(),
    contractors: listContractors(db),
    sites: listSites(db),
    certificates: db.all('SELECT c.code, c.days, c.created_at, w.name AS worker FROM certificates c JOIN workers w ON w.id = c.worker_id ORDER BY c.created_at DESC LIMIT 10'),
    complaints: db.all('SELECT x.ref, x.amount, x.created_at, w.name AS worker, c.name AS contractor FROM complaints x JOIN workers w ON w.id = x.worker_id JOIN contractors c ON c.id = x.contractor_id ORDER BY x.created_at DESC LIMIT 10'),
  };
}

export function daysAgo(today, date) {
  return -daysBetween(today, date);
}
