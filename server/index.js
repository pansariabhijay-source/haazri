// Haazri server: static app + JSON API on one port. No framework, one optional dependency.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db.js';
import { seedDemo } from './seed.js';
import * as R from './records.js';
import { understand, refresh } from './understand/parse.js';
import { llmReady, llmUnderstand, shouldEscalate, mergeResults, LLM_MODEL } from './understand/llm.js';
import { sarvamReady, sarvamConfig, transcribe, speak, SarvamError } from './services/sarvam.js';
import { todayIST } from '../shared/hindi.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = '1.0.0';
const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.HAAZRI_DB || join(ROOT, 'data', 'haazri.db');
const DEMO = (process.env.DEMO_MODE || 'on').toLowerCase() !== 'off';
const today = () => process.env.HAAZRI_TODAY || todayIST();

export const db = openDb(DB_FILE);

// Demo mode: the story is re-seeded relative to today, so "Suresh and Mohan logged today" stays true.
function ensureData() {
  const empty = !db.get('SELECT 1 AS x FROM workers LIMIT 1');
  if (empty || (DEMO && db.meta('seed_date') !== today())) seedDemo(db, today());
}
ensureData();

const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
const SPA = [/^\/$/, /^\/log\/?$/, /^\/hisaab\/?$/, /^\/certificate\/?$/, /^\/shikayat\/?$/, /^\/helper\/?$/, /^\/about\/?$/, /^\/confirm\/[\w-]+\/?$/, /^\/verify\/[\w-]+\/?$/];

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'microphone=(self)',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'",
};

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  const payload = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...SECURITY_HEADERS, ...headers });
  res.end(payload);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new HttpError(413, 'Request too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function json(req) {
  const buf = await readBody(req, 256 * 1024);
  if (!buf.length) return {};
  try { return JSON.parse(buf.toString('utf8')); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

function workerFrom(id) {
  const w = R.getWorker(db, id || 'w_ramesh');
  if (!w) throw new HttpError(404, 'Unknown worker');
  return w;
}

const num = (v) => (v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const slotValue = (s) => (s && typeof s === 'object' && 'value' in s ? s.value : s);

function context(worker) {
  const workers = R.listWorkers(db);
  return {
    today: today(),
    contractors: R.listContractors(db),
    sites: R.listSites(db),
    workerNames: workers.map((w) => w.name.split(' ')[0]),
    lastLog: R.lastLog(db, worker.id),
  };
}

function state(worker) {
  const t = today();
  return {
    today: t,
    worker,
    summary: R.summary(db, worker.id, t),
    dues: R.dues(db, worker.id),
    logs: R.recentLogs(db, worker.id, 40),
    contractors: R.listContractors(db),
    sites: R.listSites(db),
  };
}

const names = () => Object.fromEntries(R.listWorkers(db).map((w) => [w.id, { name: w.name, name_hi: w.name_hi }]));

const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

route('GET', /^\/api\/health$/, () => ({ ok: true, version: VERSION, today: today() }));

route('GET', /^\/api\/config$/, () => ({
  version: VERSION,
  today: today(),
  demo: DEMO,
  sarvam: { ready: sarvamReady(), ...sarvamConfig(), note: sarvamReady() ? null : 'SARVAM_API_KEY not set — using the browser\'s speech engine' },
  llm: { ready: llmReady(), model: LLM_MODEL, note: llmReady() ? null : 'ANTHROPIC_API_KEY not set — rules engine only' },
  workers: R.listWorkers(db).map((w) => ({ id: w.id, name: w.name, name_hi: w.name_hi, trade: w.trade })),
}));

route('GET', /^\/api\/state$/, (req, url) => state(workerFrom(url.searchParams.get('worker'))));

route('POST', /^\/api\/understand$/, async (req) => {
  const body = await json(req);
  const text = String(body.text || '').slice(0, 600);
  const worker = workerFrom(body.worker);
  const ctx = { ...context(worker), expect: body.expect || null, choices: Array.isArray(body.choices) ? body.choices : [] };
  let result = understand(text, ctx);
  if (llmReady() && shouldEscalate(result)) {
    try {
      const llm = await llmUnderstand(text, ctx);
      if (llm) result = refresh(mergeResults(result, llm), ctx.today);
    } catch (err) {
      result.llmError = err?.message?.slice(0, 160) || 'LLM call failed';
    }
  }
  delete result.tokens;
  return result;
});

route('POST', /^\/api\/logs$/, async (req) => {
  const body = await json(req);
  const worker = workerFrom(body.worker);
  const e = body.entry || {};
  const t = today();
  const date = slotValue(e.date) || t;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Bad date');
  const siteId = R.resolveEntity(db, 'site', e.site && slotValue(e.site) ? (typeof e.site === 'object' ? e.site : { value: e.site }) : null, worker.id);
  const contractorId = R.resolveEntity(db, 'contractor', e.contractor && slotValue(e.contractor) ? (typeof e.contractor === 'object' ? e.contractor : { value: e.contractor }) : null, worker.id);
  const fields = {
    date, siteId, contractorId,
    work_type: slotValue(e.work_type) || null,
    work_label: e.work_type?.label || null,
    hours: num(slotValue(e.hours)),
    wage_agreed: num(slotValue(e.wage_agreed)),
    wage_paid: num(slotValue(e.wage_paid)),
  };
  const before = R.summary(db, worker.id, t);
  const dup = R.findDuplicate(db, worker.id, date, siteId, contractorId);
  if (dup && !body.replaceId && !body.force) throw new HttpError(409, 'Already logged', { duplicate: R.getLog(db, dup.id) });

  const result = db.tx(() => {
    if (body.replaceId || dup) {
      return R.updateLog(db, body.replaceId || dup.id, {
        date: fields.date, site_id: fields.siteId, contractor_id: fields.contractorId, work_type: fields.work_type, work_label: fields.work_label,
        hours: fields.hours, wage_agreed: fields.wage_agreed, wage_paid: fields.wage_paid,
      }, { actor: worker.id });
    }
    return R.createLog(db, {
      workerId: worker.id, ...fields,
      transcript: String(body.transcript || '').slice(0, 1000) || null,
      lang: body.lang || null, engine: body.engine || null,
      confidences: body.confidences || null, source: body.source === 'keypad' ? 'keypad' : 'voice',
    }, { actor: worker.id });
  });
  const after = R.summary(db, worker.id, t);
  const who = names();
  const d = R.dues(db, worker.id);
  return {
    log: result.log,
    changes: result.changes,
    before, after,
    crossed90: before.pakka < R.REQUIRED_DAYS && after.pakka >= R.REQUIRED_DAYS,
    corroborators: result.log.corroborated_by.map((id) => who[id]).filter(Boolean),
    contractorDues: d.byContractor.find((x) => x.contractorId === result.log.contractor_id) || null,
    dues: d,
  };
});

route('PATCH', /^\/api\/logs\/([\w-]+)$/, async (req, url, [id]) => {
  const body = await json(req);
  const actor = body.actor === 'helper' ? 'helper' : 'worker';
  const patch = {};
  if (body.site !== undefined) patch.site_id = R.resolveEntity(db, 'site', typeof body.site === 'object' ? body.site : { value: body.site }, actor);
  if (body.contractor !== undefined) patch.contractor_id = R.resolveEntity(db, 'contractor', typeof body.contractor === 'object' ? body.contractor : { value: body.contractor }, actor);
  for (const f of ['site_id', 'contractor_id', 'date', 'work_type']) if (body[f] !== undefined) patch[f] = body[f];
  for (const f of ['hours', 'wage_agreed', 'wage_paid']) if (body[f] !== undefined) patch[f] = num(body[f]);
  const r = db.tx(() => R.updateLog(db, id, patch, { actor }));
  if (!r) throw new HttpError(404, 'No such log');
  return r;
});

route('DELETE', /^\/api\/logs\/([\w-]+)$/, (req, url, [id]) => {
  const r = db.tx(() => R.deleteLog(db, id, { actor: url.searchParams.get('actor') === 'helper' ? 'helper' : 'worker' }));
  if (!r) throw new HttpError(404, 'No such log');
  return r;
});

route('POST', /^\/api\/logs\/([\w-]+)\/confirm-link$/, (req, url, [id]) => {
  const token = R.confirmLink(db, id);
  if (!token) throw new HttpError(404, 'No such log');
  return { token, path: `/confirm/${token}` };
});

route('GET', /^\/api\/confirm\/([\w-]+)$/, (req, url, [token]) => {
  const v = R.confirmView(db, token);
  if (!v) throw new HttpError(404, 'This link is not valid');
  return v;
});

route('POST', /^\/api\/confirm\/([\w-]+)$/, async (req, url, [token]) => {
  const body = await json(req);
  if (!['yes', 'no'].includes(body.answer)) throw new HttpError(400, 'answer must be yes or no');
  const r = db.tx(() => R.answerConfirm(db, token, body.answer === 'yes'));
  if (!r) throw new HttpError(404, 'This link is not valid');
  return r;
});

route('GET', /^\/api\/certificate$/, (req, url) => {
  const worker = workerFrom(url.searchParams.get('worker'));
  const t = today();
  const s = R.summary(db, worker.id, t);
  const latest = db.get('SELECT * FROM certificates WHERE worker_id = ? ORDER BY created_at DESC LIMIT 1', worker.id) || null;
  return { worker, summary: s, eligible: s.eligible, rows: R.certificateRows(db, worker.id, t), latest };
});

route('POST', /^\/api\/certificate$/, async (req) => {
  const body = await json(req);
  const worker = workerFrom(body.worker);
  return { worker, ...db.tx(() => R.issueCertificate(db, worker.id, today())) };
});

route('GET', /^\/api\/verify\/([\w-]+)$/, (req, url, [code]) => {
  const v = R.verifyCertificate(db, code.toUpperCase());
  if (!v) throw new HttpError(404, 'No certificate with this code');
  return v;
});

route('GET', /^\/api\/complaint$/, (req, url) => {
  const worker = workerFrom(url.searchParams.get('worker'));
  const data = R.complaintData(db, worker.id, url.searchParams.get('contractor') || null);
  return { worker, data };
});

route('POST', /^\/api\/complaint$/, async (req) => {
  const body = await json(req);
  const worker = workerFrom(body.worker);
  const r = db.tx(() => R.fileComplaint(db, worker.id, body.contractor || null));
  if (!r) throw new HttpError(400, 'Nothing is owed by this contractor');
  return { worker, complaint: r };
});

route('GET', /^\/api\/helper$/, () => R.helperOverview(db, today()));

route('GET', /^\/api\/events$/, (req, url) => {
  const limit = Math.min(200, Number(url.searchParams.get('limit')) || 50);
  const worker = url.searchParams.get('worker');
  const rows = worker
    ? db.all('SELECT seq, at, type, worker_id, log_id, actor, hash FROM events WHERE worker_id = ? ORDER BY seq DESC LIMIT ?', worker, limit)
    : db.all('SELECT seq, at, type, worker_id, log_id, actor, hash FROM events ORDER BY seq DESC LIMIT ?', limit);
  return { events: rows, chain: db.verifyChain() };
});

route('POST', /^\/api\/reset$/, () => {
  seedDemo(db, today());
  return { ok: true, today: today() };
});

route('POST', /^\/api\/stt$/, async (req, url) => {
  if (!sarvamReady()) throw new HttpError(503, 'SARVAM_API_KEY not set', { keyMissing: 'SARVAM_API_KEY' });
  const audio = await readBody(req, 3 * 1024 * 1024);
  if (audio.length < 1000) throw new HttpError(400, 'No audio received');
  const worker = workerFrom(url.searchParams.get('worker'));
  const ctx = context(worker);
  // Bias recognition toward the names this worker actually uses, then everyone else's.
  const mine = R.recentLogs(db, worker.id, 60);
  const keyterms = [
    ...mine.map((l) => l.contractor_name), ...mine.map((l) => l.site_name?.split(',')[0]),
    ...ctx.contractors.map((c) => c.name), ...ctx.sites.map((s) => s.name.split(',')[0]),
    'shuttering', 'dihadi', 'thekedar',
  ].filter(Boolean);
  try {
    return await transcribe(audio, req.headers['content-type'] || 'audio/webm', { language: url.searchParams.get('lang') || 'hi-IN', keyterms });
  } catch (err) {
    throw new HttpError(err instanceof SarvamError ? 502 : 500, err.message);
  }
});

route('POST', /^\/api\/tts$/, async (req) => {
  if (!sarvamReady()) throw new HttpError(503, 'SARVAM_API_KEY not set', { keyMissing: 'SARVAM_API_KEY' });
  const body = await json(req);
  const text = String(body.text || '').trim();
  if (!text) throw new HttpError(400, 'No text');
  try {
    const { audio, cached } = await speak(text, { pace: Math.min(1.5, Math.max(0.6, Number(body.pace) || 0.95)) });
    return { __binary: audio, type: 'audio/wav', headers: { 'x-tts-cache': cached ? 'hit' : 'miss' } };
  } catch (err) {
    throw new HttpError(err instanceof SarvamError ? 502 : 500, err.message);
  }
});

async function serveStatic(res, pathname) {
  let rel = pathname;
  let base = join(ROOT, 'public');
  if (pathname.startsWith('/shared/')) { base = join(ROOT, 'shared'); rel = pathname.slice('/shared'.length); }
  if (SPA.some((r) => r.test(pathname))) rel = '/index.html';
  const file = normalize(join(base, decodeURIComponent(rel)));
  if (!file.startsWith(base + sep)) return send(res, 403, { error: 'Forbidden' });
  try {
    const data = await readFile(file);
    const type = STATIC_TYPES[extname(file)] || 'application/octet-stream';
    const cache = extname(file) === '.html' ? 'no-cache' : 'public, max-age=300';
    send(res, 200, data, type, { 'cache-control': cache });
  } catch {
    send(res, 404, { error: 'Not found' });
  }
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      ensureData();
      const r = routes.find((x) => x.method === req.method && x.pattern.test(url.pathname));
      if (!r) throw new HttpError(404, 'No such endpoint');
      const params = url.pathname.match(r.pattern).slice(1);
      const out = await r.handler(req, url, params);
      if (out && out.__binary) return send(res, 200, out.__binary, out.type, out.headers);
      return send(res, 200, out);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed' });
    return await serveStatic(res, url.pathname);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    return send(res, status, { error: err.message || 'Server error', ...(err.extra || {}) });
  }
});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  server.listen(PORT, () => {
    console.log(`Haazri is running on http://localhost:${PORT}`);
    console.log(`  speech: ${sarvamReady() ? `Sarvam ${sarvamConfig().sttModel} + ${sarvamConfig().ttsModel}` : 'browser Web Speech (SARVAM_API_KEY not set)'}`);
    console.log(`  understanding: rules engine${llmReady() ? ` + ${LLM_MODEL} fallback` : ' (ANTHROPIC_API_KEY not set)'}`);
    console.log(`  demo mode: ${DEMO ? 'on (story re-seeded for today)' : 'off'} · data: ${DB_FILE}`);
  });
  const stop = () => { server.close(); db.close(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
