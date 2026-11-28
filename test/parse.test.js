import { test } from 'node:test';
import assert from 'node:assert/strict';
import { understand, mergeDraft } from '../server/understand/parse.js';
import { extractNumbers } from '../server/understand/numbers.js';
import { tokenize, devanagariToLatin } from '../server/understand/normalize.js';
import { numberWords, hoursWords } from '../shared/hindi.js';

const TODAY = '2026-11-28'; // a Saturday
const ctx = {
  today: TODAY,
  workerNames: ['Ramesh', 'Suresh', 'Mohan', 'Salim'],
  contractors: [
    { id: 'c_gupta', name: 'Gupta ji', name_hi: 'गुप्ता जी', aliases: ['Gupta', 'Rakesh Gupta', 'गुप्ता'] },
    { id: 'c_sharma', name: 'Sharma ji', name_hi: 'शर्मा जी', aliases: ['Sharma', 'Vinod Sharma', 'शर्मा'] },
    { id: 'c_malik', name: 'Malik ji', name_hi: 'मलिक जी', aliases: ['Malik', 'Malik Builders', 'मलिक'] },
    { id: 'c_chauhan', name: 'Chauhan ji', name_hi: 'चौहान जी', aliases: ['Chauhan', 'चौहान'] },
  ],
  sites: [
    { id: 's_62', name: 'Sector 62, Noida', name_hi: 'सेक्टर 62, नोएडा', aliases: ['sector 62', 'sec 62', 'noida 62', 'सेक्टर 62'] },
    { id: 's_laxmi', name: 'Laxmi Nagar', name_hi: 'लक्ष्मी नगर', aliases: ['laxmi nagar', 'lakshmi nagar', 'लक्ष्मी नगर'] },
    { id: 's_mayur', name: 'Mayur Vihar Phase 3', name_hi: 'मयूर विहार फेज़ 3', aliases: ['mayur vihar', 'मयूर विहार'] },
    { id: 's_dwarka', name: 'Dwarka Sector 12', name_hi: 'द्वारका सेक्टर 12', aliases: ['dwarka', 'द्वारका', 'dwarka sector 12'] },
  ],
};

const U = (text, extra = {}) => understand(text, { ...ctx, ...extra });
const v = (r, f) => r.slots[f]?.value;
const id = (r, f) => r.slots[f]?.id;

function expectLog(r, want) {
  assert.equal(r.intent, want.intent ?? 'log', `intent for "${r.text}"`);
  for (const [k, val] of Object.entries(want)) {
    if (k === 'intent') continue;
    if (k === 'site' || k === 'contractor') assert.equal(id(r, k), val, `${k} for "${r.text}" got ${JSON.stringify(r.slots[k])}`);
    else assert.equal(v(r, k), val, `${k} for "${r.text}" got ${JSON.stringify(r.slots[k])}`);
  }
}

test('the demo sentence, Hinglish', () => {
  const r = U('Aaj Gupta ji ki Sector 62 wali site pe shuttering kiya, 8 ghante. 700 tay hua tha, 400 mile.');
  expectLog(r, { date: TODAY, contractor: 'c_gupta', site: 's_62', work_type: 'shuttering', hours: 8, wage_agreed: 700, wage_paid: 400 });
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.lowConf, []);
});

test('the demo sentence as Chrome hi-IN returns it (Devanagari + digits)', () => {
  const r = U('आज गुप्ता जी की सेक्टर 62 वाली साइट पे शटरिंग किया 8 घंटे 700 तय हुआ था 400 मिले');
  expectLog(r, { date: TODAY, contractor: 'c_gupta', site: 's_62', work_type: 'shuttering', hours: 8, wage_agreed: 700, wage_paid: 400 });
});

test('all number words in Devanagari, sector number as a word', () => {
  const r = U('आज गुप्ता जी की सेक्टर बासठ वाली साइट पर आठ घंटे शटरिंग किया सात सौ तय हुआ था चार सौ मिले');
  expectLog(r, { contractor: 'c_gupta', site: 's_62', hours: 8, wage_agreed: 700, wage_paid: 400 });
});

test('rupee sign and रुपये units', () => {
  expectLog(U('आज गुप्ता जी की सेक्टर 62 साइट पर 8 घंटे काम किया ₹700 तय हुआ था ₹400 मिले'), { wage_agreed: 700, wage_paid: 400, hours: 8 });
  expectLog(U('गुप्ता जी सेक्टर 62, आठ घंटे, सात सौ रुपये तय थे चार सौ रुपये मिले'), { wage_agreed: 700, wage_paid: 400 });
});

test('Bhojpuri forms', () => {
  const r = U('Aaju Gupta ji ke Sector 62 wala site pe shuttering kailin, aath ghanta. Saat sau tay bhail rahe, chaar sau milal.');
  expectLog(r, { date: TODAY, contractor: 'c_gupta', site: 's_62', work_type: 'shuttering', hours: 8, wage_agreed: 700, wage_paid: 400 });
});

test('Maithili "bhetal" (got)', () => {
  expectLog(U('Aaj Gupta ji ke Sector 62 par shuttering kelaun, 8 ghanta, 700 tay, 400 bhetal'), { wage_agreed: 700, wage_paid: 400, hours: 8 });
});

test('keyword before the number', () => {
  const r = U('Tay saat sau, mila chaar sau, Sharma ji, Laxmi Nagar, plaster, nau ghante');
  expectLog(r, { contractor: 'c_sharma', site: 's_laxmi', work_type: 'plaster', hours: 9, wage_agreed: 700, wage_paid: 400 });
});

test('English sentence', () => {
  const r = U("Today I did plaster work at Sharma ji's Laxmi Nagar site for 9 hours, agreed 650, got 650");
  expectLog(r, { date: TODAY, contractor: 'c_sharma', site: 's_laxmi', work_type: 'plaster', hours: 9, wage_agreed: 650, wage_paid: 650 });
});

test('yesterday, nothing paid', () => {
  const r = U('Kal Malik ji ki Mayur Vihar wali site pe chinai ki 10 ghante, 800 tay, kuch nahi mila');
  expectLog(r, { date: '2026-11-27', contractor: 'c_malik', site: 's_mayur', work_type: 'chinai', hours: 10, wage_agreed: 800, wage_paid: 0 });
});

test('day before yesterday, time range, paid in full', () => {
  const r = U('Parson Chauhan ji ke yahan Dwarka mein dhalai, subah 8 baje se shaam 6 baje tak, dihadi 750 thi, poora mila');
  expectLog(r, { date: '2026-11-26', contractor: 'c_chauhan', site: 's_dwarka', work_type: 'dhalai', hours: 10, wage_agreed: 750, wage_paid: 750 });
});

test('time range without baje, and overtime', () => {
  assert.equal(v(U('Gupta ji sector 62, 9 se 5 tak kaam kiya, 700 tay 700 mile'), 'hours'), 8);
  assert.equal(v(U('Gupta ji sector 62, 8 ghante aur 2 ghante overtime, 900 tay, 900 mile'), 'hours'), 10);
});

test('what is owed derives what was paid', () => {
  expectLog(U('Gupta ji sector 62 8 ghante 700 tay 300 baki'), { wage_agreed: 700, wage_paid: 400 });
});

test('weekday and tarikh dates', () => {
  assert.equal(v(U('pichhle somvar Gupta ji ki sector 62 site pe 8 ghante, 700 tay, 700 mile'), 'date'), '2026-11-23');
  assert.equal(v(U('24 tarikh ko Gupta ji ke sector 62 pe 8 ghante, 700 tay 400 mile'), 'date'), '2026-11-24');
  assert.equal(v(U('Gupta ji sector 62, 8 ghante, 700 tay 400 mile'), 'date'), TODAY);
  assert.equal(U('Gupta ji sector 62, 8 ghante, 700 tay 400 mile').slots.date.source, 'default');
});

test('spoken number phrases', () => {
  const n = (s) => extractNumbers(tokenize(s).map((t) => t.canon)).map((x) => x.value);
  assert.deepEqual(n('dedh hazaar'), [1500]);
  assert.deepEqual(n('saadhe saat sau'), [750]);
  assert.deepEqual(n('साढ़े सात सौ'), [750]);
  assert.deepEqual(n('satrah sau pachaas'), [1750]);
  assert.deepEqual(n('do hazaar paanch sau'), [2500]);
  assert.deepEqual(n('ek hazaar do sau'), [1200]);
  assert.deepEqual(n('seven hundred fifty'), [750]);
  assert.deepEqual(n('seven fifty'), [750]);
  assert.deepEqual(n('dhai sau'), [250]);
  assert.deepEqual(n('paune aath'), [7.75]);
  assert.deepEqual(n('डेढ़ हज़ार'), [1500]);
  assert.deepEqual(n('बारह सौ'), [1200]);
  assert.deepEqual(n('1,500'), [1500]);
  assert.deepEqual(n('hata do'), []); // "do" here means "give", not 2
  assert.deepEqual(n('Suresh ke saath'), []); // "saath" here means "with", not 60
  assert.deepEqual(n('do din'), [2]);
});

test('corrections during read-back change only what was said', () => {
  const r = U('nahi, chhe sau tay tha');
  assert.equal(r.intent, 'correction');
  assert.equal(r.yesNo, 'no');
  assert.equal(v(r, 'wage_agreed'), 600);
  assert.equal(r.slots.date, undefined);
  const draft = { wage_agreed: { value: 700, conf: 0.95 }, wage_paid: { value: 400, conf: 0.95 } };
  const { draft: next, changed } = mergeDraft(draft, r.slots);
  assert.deepEqual(changed, ['wage_agreed']);
  assert.equal(next.wage_agreed.value, 600);
  assert.equal(next.wage_paid.value, 400);
  assert.equal(v(U('700... nahi, 750 tay tha, 400 mile, Gupta ji sector 62 8 ghante'), 'wage_agreed'), 750);
});

test('yes and no in every way people say them', () => {
  for (const s of ['haan', 'haan ji', 'हाँ', 'हाँ जी', 'theek hai', 'ठीक है', 'sahi hai', 'ji', 'yes', 'ok', 'bilkul']) assert.equal(U(s).intent, 'yes', s);
  for (const s of ['nahi', 'नहीं', 'galat hai', 'na', 'no']) assert.equal(U(s).intent, 'no', s);
});

test('questions, complaints, certificate, delete', () => {
  const q = U('Gupta ji pe kitna baaki hai?');
  assert.equal(q.intent, 'query_dues');
  assert.equal(id(q, 'contractor'), 'c_gupta');
  assert.equal(U('मेरा हिसाब बताओ').intent, 'query_dues');
  const c = U('Gupta ji ki shikayat karo');
  assert.equal(c.intent, 'complaint');
  assert.equal(id(c, 'contractor'), 'c_gupta');
  assert.equal(U('certificate bana do').intent, 'certificate');
  assert.equal(U('नब्बे दिन का प्रमाण पत्र चाहिए').intent, 'certificate');
  assert.equal(U('kitne din pakke hue?').intent, 'days');
  assert.equal(U('galat hai, hata do').intent, 'delete');
});

test('answers to a single question', () => {
  assert.equal(v(U('aath', { expect: 'hours' }), 'hours'), 8);
  assert.equal(v(U('saadhe aath', { expect: 'hours' }), 'hours'), 8.5);
  assert.equal(v(U('chaar sau', { expect: 'wage_paid' }), 'wage_paid'), 400);
  assert.equal(v(U('kuch nahi', { expect: 'wage_paid' }), 'wage_paid'), 0);
  assert.equal(v(U('saat sau', { expect: 'wage_agreed' }), 'wage_agreed'), 700);
  assert.equal(id(U('Laxmi Nagar', { expect: 'site' }), 'site'), 's_laxmi');
  const s = U('Rohini wali', { expect: 'site' });
  assert.equal(v(s, 'site'), 'Rohini');
  const c = U('Tiwari', { expect: 'contractor' });
  assert.equal(v(c, 'contractor'), 'Tiwari ji');
  assert.equal(c.slots.contractor.isNew, true);
});

test('a near-miss name is flagged for a check, not trusted', () => {
  const r = U('Gupt ji ki sector 62 wali site, 8 ghante, 700 tay, 400 mile');
  assert.equal(id(r, 'contractor'), 'c_gupta');
  assert.ok(r.lowConf.includes('contractor'), JSON.stringify(r.slots.contractor));
});

test('a new contractor and a new site', () => {
  const r = U('Aaj Tiwari ji ki Rohini wali site pe 8 ghante beldari, 600 tay, 600 mile');
  assert.equal(v(r, 'contractor'), 'Tiwari ji');
  assert.equal(r.slots.contractor.isNew, true);
  assert.equal(v(r, 'site'), 'Rohini');
  assert.equal(v(r, 'work_type'), 'beldari');
  assert.equal(v(r, 'hours'), 8);
});

test('"wahi site" means the last site', () => {
  const r = U('Gupta ji wahi site, 8 ghante, 700 tay 400 mile', { lastLog: { site_id: 's_62' } });
  assert.equal(id(r, 'site'), 's_62');
});

test('two jobs in one sentence become two entries', () => {
  const r = U('Gupta ji ki Sector 62 site pe 4 ghante kaam kiya 350 tay 350 mile, phir Sharma ji ki Laxmi Nagar wali site pe 4 ghante 350 tay 350 mile');
  assert.ok(r.jobs, 'expected two jobs');
  assert.equal(r.jobs.length, 2);
  assert.equal(r.jobs[0].contractor.id, 'c_gupta');
  assert.equal(r.jobs[1].contractor.id, 'c_sharma');
  assert.equal(r.jobs[1].site.id, 's_laxmi');
});

test('"phir" (then) is not "FIR" (police complaint)', () => {
  const r = U('Kal subah Malik ji ki Mayur Vihar site pe 4 ghante kaam kiya 350 tay 350 mile, phir Chauhan ji ki Dwarka wali site pe 4 ghante 350 tay 350 mile');
  assert.equal(r.intent, 'log');
  assert.equal(r.jobs.length, 2);
  assert.equal(r.jobs[0].date.value, '2026-11-27');
  assert.equal(r.jobs[1].date.value, '2026-11-27');
  assert.equal(r.jobs[1].site.id, 's_dwarka');
});

test('sanity checks catch misheard amounts', () => {
  const r = U('Gupta ji, sector 62, 8 ghante, saat hazaar tay, 400 mile');
  const f = r.flags.find((x) => x.code === 'wage_unusual');
  assert.ok(f);
  assert.equal(f.suggestion, 700);
  assert.ok(U('Gupta ji sector 62, 18 ghante, 700 tay 400 mile').flags.some((x) => x.code === 'hours_unusual'));
  assert.ok(U('Gupta ji sector 62, 8 ghante, 400 tay 700 mile').flags.some((x) => x.code === 'paid_gt_agreed'));
});

test('a choice between two names', () => {
  const choices = [{ label: 'Gupta ji' }, { label: 'Gupt ji' }];
  assert.equal(U('pehla wala', { expect: 'choice', choices }).choice.index, 0);
  assert.equal(U('Gupta ji', { expect: 'choice', choices }).choice.index, 0);
});

test('glued tokens and missing fields', () => {
  expectLog(U('gupta ji sec62 8ghante 700 tay 400 mile'), { site: 's_62', hours: 8, wage_agreed: 700, wage_paid: 400 });
  const r = U('Aaj Gupta ji ki site pe kaam kiya');
  assert.equal(r.intent, 'log');
  assert.deepEqual(r.missing, ['site', 'hours', 'wage_agreed', 'wage_paid']);
});

test('transliteration and spoken words', () => {
  assert.equal(devanagariToLatin('घंटे'), 'ghante');
  assert.equal(devanagariToLatin('कल'), 'kal');
  assert.equal(devanagariToLatin('हज़ार'), 'hajar');
  assert.equal(numberWords(1750, 'hi'), 'सत्रह सौ पचास');
  assert.equal(numberWords(700, 'rom'), 'saat sau');
  assert.equal(numberWords(2500, 'rom'), 'do hazaar paanch sau');
  assert.equal(hoursWords(8.5, 'hi'), 'साढ़े आठ');
  assert.equal(hoursWords(1.5, 'rom'), 'dedh');
});

test('it is fast', () => {
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) U('आज गुप्ता जी की सेक्टर 62 वाली साइट पे शटरिंग किया 8 घंटे 700 तय हुआ था 400 मिले');
  const per = (performance.now() - t0) / 200;
  assert.ok(per < 20, `${per.toFixed(2)} ms per utterance`);
});
