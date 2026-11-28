// End-to-end through the HTTP API, exactly as the browser drives it — with no API keys set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.HAAZRI_DB = ':memory:';
process.env.HAAZRI_TODAY = '2026-11-28';
delete process.env.SARVAM_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
const { server, db } = await import('../server/index.js');

let base;
before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); })));
after(() => new Promise((resolve) => server.close(resolve)));

const get = async (path) => { const r = await fetch(base + path); return { status: r.status, body: await r.json() }; };
const post = async (path, body = {}) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};

test('starts with no keys and serves the app on one port', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /हाज़िरी/);
  for (const path of ['/hisaab', '/certificate', '/helper', '/verify/HZ-0000-0000']) assert.equal((await fetch(base + path)).status, 200, path);
  const { body } = await get('/api/config');
  assert.equal(body.sarvam.ready, false);
  assert.equal(body.llm.ready, false);
  assert.match(body.sarvam.note, /not set/);
});

test('optional voice services say "key not set" instead of failing', async () => {
  const stt = await fetch(base + '/api/stt', { method: 'POST', body: new Uint8Array(2000) });
  assert.equal(stt.status, 503);
  assert.equal((await stt.json()).keyMissing, 'SARVAM_API_KEY');
  const tts = await post('/api/tts', { text: 'नमस्ते' });
  assert.equal(tts.status, 503);
});

test('the core flow: speak → understand → read back → save → Pakka → 90 days → certificate → officer verification', async () => {
  let s = (await get('/api/state?worker=w_ramesh')).body;
  assert.equal(s.summary.pakka, 89);
  assert.equal(s.dues.total, 1450);

  const u = (await post('/api/understand', { worker: 'w_ramesh', text: 'आज गुप्ता जी की सेक्टर 62 वाली साइट पे शटरिंग किया 8 घंटे 700 तय हुआ था 400 मिले' })).body;
  assert.equal(u.intent, 'log');
  assert.deepEqual(u.missing, []);
  assert.equal(u.engine, 'rules');

  const yes = (await post('/api/understand', { worker: 'w_ramesh', text: 'हाँ' })).body;
  assert.equal(yes.intent, 'yes');

  const saved = await post('/api/logs', { worker: 'w_ramesh', entry: { date: u.slots.date, site: u.slots.site, contractor: u.slots.contractor, work_type: u.slots.work_type, hours: u.slots.hours.value, wage_agreed: u.slots.wage_agreed.value, wage_paid: u.slots.wage_paid.value }, transcript: u.text, engine: 'browser' });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.log.status, 'pakka');
  assert.equal(saved.body.log.status_reason, 'coworkers');
  assert.deepEqual(saved.body.corroborators.map((c) => c.name).sort(), ['Mohan Lal', 'Suresh Yadav']);
  assert.equal(saved.body.crossed90, true);
  assert.equal(saved.body.contractorDues.amount, 1750);
  assert.equal(saved.body.contractorDues.days.length, 5);

  const dup = await post('/api/logs', { worker: 'w_ramesh', entry: { site: { id: 's_62' }, contractor: { id: 'c_gupta' }, hours: 8, wage_agreed: 700, wage_paid: 400 } });
  assert.equal(dup.status, 409);

  const cert = (await post('/api/certificate', { worker: 'w_ramesh' })).body;
  assert.equal(cert.eligible, true);
  assert.equal(cert.certificate.days, 90);
  assert.equal(cert.rows.length, 90);

  const v = (await get(`/api/verify/${cert.certificate.code}`)).body;
  assert.equal(v.stillValid, 90);
  assert.equal(v.chain.ok, true);
  assert.equal(v.chain.anchored, true);
});

test('a contractor\'s one-word "haan" turns a Kaccha day Pakka', async () => {
  const s = (await get('/api/state?worker=w_ramesh')).body;
  const kaccha = s.logs.find((l) => l.status === 'kaccha');
  const { body: link } = await post(`/api/logs/${kaccha.id}/confirm-link`);
  const view = (await get(`/api/confirm/${link.token}`)).body;
  assert.equal(view.worker.name, 'Ramesh Kumar');
  const r = (await post(`/api/confirm/${link.token}`, { answer: 'yes' })).body;
  assert.equal(r.log.status, 'pakka');
  assert.equal(r.log.status_reason, 'contractor_confirmed');
});

test('a wage complaint carries the day-by-day record', async () => {
  const r = (await post('/api/complaint', { worker: 'w_ramesh', contractor: 'c_gupta' })).body;
  assert.match(r.complaint.ref, /^HZ-WC-/);
  assert.equal(r.complaint.amount, 1750);
  assert.ok(r.complaint.days.every((d) => d.due > 0));
});

test('the helper desk flags a closed circle of mutual vouching', async () => {
  const h = (await get('/api/helper')).body;
  assert.deepEqual(h.risks.map((r) => r.workerId).sort(), ['w_bablu', 'w_chhotu', 'w_guddu']);
  assert.ok(h.flagged.some((l) => l.status === 'adhoora'));
});

test('editing history behind the app\'s back is detected', async () => {
  assert.equal(db.verifyChain().ok, true);
  const ev = db.get("SELECT seq, payload FROM events WHERE type = 'log.create' ORDER BY seq LIMIT 1");
  const forged = JSON.parse(ev.payload);
  forged.hours = 12;
  db.run('UPDATE events SET payload = ? WHERE seq = ?', JSON.stringify(forged), ev.seq);
  const check = db.verifyChain();
  assert.equal(check.ok, false);
  assert.equal(check.brokenAt, ev.seq);
});
