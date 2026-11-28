// The demo story, generated relative to today so it always works:
// Ramesh has 89 verified days; Suresh and Mohan already logged today at Gupta ji's Sector 62 site,
// so the moment Ramesh logs today by voice, his day turns Pakka and he crosses 90.
import { addDays, weekdayName } from '../shared/hindi.js';
import { resetAll } from './db.js';
import { createLog } from './records.js';

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORKERS = [
  { id: 'w_ramesh', name: 'Ramesh Kumar', name_hi: 'रमेश कुमार', home: 'Siwan, Bihar', home_hi: 'सीवान, बिहार', languages: 'Bhojpuri, Hindi', trade: 'Mistri (mason)', phone: '+91 98•••••241' },
  { id: 'w_suresh', name: 'Suresh Yadav', name_hi: 'सुरेश यादव', home: 'Gopalganj, Bihar', home_hi: 'गोपालगंज, बिहार', languages: 'Bhojpuri, Hindi', trade: 'Shuttering carpenter', phone: '+91 97•••••118' },
  { id: 'w_mohan', name: 'Mohan Lal', name_hi: 'मोहन लाल', home: 'Basti, Uttar Pradesh', home_hi: 'बस्ती, उत्तर प्रदेश', languages: 'Awadhi, Hindi', trade: 'Beldar (helper)', phone: '+91 99•••••560' },
  { id: 'w_salim', name: 'Salim Ansari', name_hi: 'सलीम अंसारी', home: 'Malda, West Bengal', home_hi: 'मालदा, पश्चिम बंगाल', languages: 'Bangla, Hindi', trade: 'Mistri (mason)', phone: '+91 96•••••907' },
  { id: 'w_sunita', name: 'Sunita Devi', name_hi: 'सुनीता देवी', home: 'Palamu, Jharkhand', home_hi: 'पलामू, झारखंड', languages: 'Hindi', trade: 'Beldar (helper)', phone: '+91 95•••••332' },
  { id: 'w_pappu', name: 'Pappu Manjhi', name_hi: 'पप्पू माँझी', home: 'Gaya, Bihar', home_hi: 'गया, बिहार', languages: 'Magahi, Hindi', trade: 'Sariya (rebar)', phone: '+91 94•••••775' },
  { id: 'w_bablu', name: 'Bablu Singh', name_hi: 'बबलू सिंह', home: 'Not given', home_hi: '', languages: 'Hindi', trade: 'Helper', phone: '+91 93•••••001' },
  { id: 'w_chhotu', name: 'Chhotu Ram', name_hi: 'छोटू राम', home: 'Not given', home_hi: '', languages: 'Hindi', trade: 'Helper', phone: '+91 93•••••002' },
  { id: 'w_guddu', name: 'Guddu Kumar', name_hi: 'गुड्डू कुमार', home: 'Not given', home_hi: '', languages: 'Hindi', trade: 'Helper', phone: '+91 93•••••003' },
];

export const CONTRACTORS = [
  { id: 'c_gupta', name: 'Gupta ji', name_hi: 'गुप्ता जी', aliases: ['Gupta', 'Rakesh Gupta', 'गुप्ता', 'Gupta thekedar'] },
  { id: 'c_sharma', name: 'Sharma ji', name_hi: 'शर्मा जी', aliases: ['Sharma', 'Vinod Sharma', 'शर्मा'] },
  { id: 'c_malik', name: 'Malik ji', name_hi: 'मलिक जी', aliases: ['Malik', 'Malik Builders', 'मलिक'] },
  { id: 'c_chauhan', name: 'Chauhan ji', name_hi: 'चौहान जी', aliases: ['Chauhan', 'चौहान'] },
  { id: 'c_jain', name: 'Jain ji', name_hi: 'जैन जी', aliases: ['Jain', 'जैन'] },
];

export const SITES = [
  { id: 's_62', name: 'Sector 62, Noida', name_hi: 'सेक्टर 62, नोएडा', aliases: ['sector 62', 'sec 62', 'noida 62', 'सेक्टर 62', '62 sector'], area: 'Gautam Buddh Nagar (Noida), Uttar Pradesh' },
  { id: 's_laxmi', name: 'Laxmi Nagar', name_hi: 'लक्ष्मी नगर', aliases: ['laxmi nagar', 'lakshmi nagar', 'लक्ष्मी नगर'], area: 'East Delhi, NCT of Delhi' },
  { id: 's_mayur', name: 'Mayur Vihar Phase 3', name_hi: 'मयूर विहार फेज़ 3', aliases: ['mayur vihar', 'मयूर विहार', 'mayur vihar phase 3'], area: 'East Delhi, NCT of Delhi' },
  { id: 's_dwarka', name: 'Dwarka Sector 12', name_hi: 'द्वारका सेक्टर 12', aliases: ['dwarka', 'द्वारका', 'dwarka sector 12', 'sector 12 dwarka'], area: 'South West Delhi, NCT of Delhi' },
  { id: 's_sant', name: 'Plot 7, Sant Nagar', name_hi: 'प्लॉट 7, संत नगर', aliases: ['sant nagar', 'संत नगर', 'plot 7'], area: 'North Delhi, NCT of Delhi' },
];

const WORK_WORD = { shuttering: 'shuttering', chinai: 'chinai', plaster: 'plaster', dhalai: 'dhalai', tile: 'tile', beldari: 'beldari', sariya: 'sariya bandhai' };
const SHORT = { c_gupta: 'Gupta ji', c_sharma: 'Sharma ji', c_malik: 'Malik ji', c_chauhan: 'Chauhan ji', c_jain: 'Jain ji' };
const SITE_SHORT = { s_62: 'Sector 62', s_laxmi: 'Laxmi Nagar', s_mayur: 'Mayur Vihar', s_dwarka: 'Dwarka', s_sant: 'Sant Nagar' };

function transcript(l) {
  const site = l.siteId ? `ki ${SITE_SHORT[l.siteId]} wali site pe ` : 'ke yahan ';
  const paid = l.wage_paid === l.wage_agreed ? 'pura mila' : `${l.wage_paid} mile`;
  return `Aaj ${SHORT[l.contractorId]} ${site}${WORK_WORD[l.work_type] || 'kaam'} kiya, ${l.hours} ghante. ${l.wage_agreed} tay tha, ${paid}.`;
}

export function seedDemo(db, today) {
  const rand = rng(2024);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const created = new Date().toISOString();

  db.tx(() => {
    resetAll(db);
    for (const w of WORKERS) db.run('INSERT INTO workers (id, name, name_hi, home, home_hi, languages, trade, phone, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', w.id, w.name, w.name_hi, w.home, w.home_hi, w.languages, w.trade, w.phone, created);
    for (const c of CONTRACTORS) db.run('INSERT INTO contractors (id, name, name_hi, aliases, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)', c.id, c.name, c.name_hi, JSON.stringify(c.aliases), 'seed', created);
    for (const s of SITES) db.run('INSERT INTO sites (id, name, name_hi, aliases, area, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', s.id, s.name, s.name_hi, JSON.stringify(s.aliases), s.area, 'seed', created);

    const logs = [];
    const add = (workerId, date, contractorId, siteId, work_type, hours, wage_agreed, wage_paid, extra = {}) =>
      logs.push({ workerId, date, contractorId, siteId, work_type, hours, wage_agreed, wage_paid, ...extra });

    // Ramesh started using Haazri ~6 months ago. Four stints, a GRAP construction ban, Sundays off.
    const periods = [
      { from: -175, to: -121, c: 'c_chauhan', s: 's_dwarka', work: ['dhalai', 'chinai'], wage: 700, gang: ['w_salim', 'w_pappu', 'w_sunita'] },
      { from: -120, to: -76, c: 'c_malik', s: 's_mayur', work: ['chinai', 'plaster'], wage: 750, gang: ['w_salim', 'w_mohan', 'w_sunita'] },
      { from: -75, to: -36, c: 'c_sharma', s: 's_laxmi', work: ['plaster', 'tile'], wage: 650, gang: ['w_suresh', 'w_pappu'] },
      { from: -35, to: -1, c: 'c_gupta', s: 's_62', work: ['shuttering'], wage: 700, gang: ['w_suresh', 'w_mohan', 'w_salim'] },
    ];
    const banFrom = -22; const banTo = -16; // GRAP stage IV: all construction stopped
    const eligible = [];
    for (const p of periods) {
      for (let d = p.from; d <= p.to; d++) {
        const date = addDays(today, d);
        if (weekdayName(date, 'rom') === 'Ravivaar') continue;
        if (d >= banFrom && d <= banTo) continue;
        eligible.push({ d, date, p });
      }
    }
    // Every working day at Gupta ji's current site, then evenly spaced days from the older stints:
    // exactly 96 logged days, whatever weekday today is.
    const current = eligible.filter((x) => x.p.c === 'c_gupta');
    const olderPool = eligible.filter((x) => x.p.c !== 'c_gupta');
    const need = 96 - current.length;
    const older = Array.from({ length: need }, (_, k) => olderPool[Math.floor((k * olderPool.length) / need)]);
    const days = [...older, ...current].sort((a, b) => a.d - b.d);
    const recent = current.slice(-6);

    // 96 days = 89 Pakka + 1 Vivaad + 1 Adhoora + 5 Kaccha
    const sharmaDays = days.filter((x) => x.p.c === 'c_sharma');
    const malikDays = days.filter((x) => x.p.c === 'c_malik');
    const vivaadDay = malikDays[malikDays.length - 3].date; // Malik ji said "nahi" (compliance fear), though paid in cash
    const adhooraDay = sharmaDays[1].date; // the site was never said
    const loneDays = new Set([sharmaDays[sharmaDays.length - 3].date, sharmaDays[sharmaDays.length - 6].date, malikDays[2].date]); // nobody else there
    const fresh = new Set(recent.slice(-2).map((x) => x.date)); // only Suresh has logged these so far
    const confirmedBySharma = new Set(sharmaDays.filter((_, i) => i % 2 === 0).map((x) => x.date));
    const duesDays = new Map(recent.slice(0, 4).map((x, i) => [x.date, [300, 400, 350, 400][i]])); // ₹1,450 over 4 days

    for (const { date, p } of days) {
      const work = pick(p.work);
      const hours = pick([8, 8, 8, 9, 8, 10, 8]);
      const short = duesDays.get(date) || 0;
      if (date === adhooraDay) {
        add('w_ramesh', date, p.c, null, work, hours, p.wage, p.wage, { transcript: `Aaj ${SHORT[p.c]} ke yahan ${work} kiya, ${hours} ghante.` });
        continue;
      }
      const ramesh = { contractor_confirmed: null };
      if (date === vivaadDay) ramesh.contractor_confirmed = 0;
      else if (p.c === 'c_sharma' && confirmedBySharma.has(date) && !loneDays.has(date)) ramesh.contractor_confirmed = 1;
      add('w_ramesh', date, p.c, p.s, work, hours, p.wage, p.wage - short, ramesh);

      let mates = [];
      if (loneDays.has(date)) mates = [];
      else if (fresh.has(date)) mates = ['w_suresh'];
      else if (p.c === 'c_sharma') mates = ramesh.contractor_confirmed === 1 ? [pick(p.gang)] : [...p.gang];
      else mates = [...p.gang].sort(() => rand() - 0.5).slice(0, 2 + Math.floor(rand() * 2));
      for (const m of mates) add(m, date, p.c, p.s, m === 'w_mohan' || m === 'w_sunita' ? 'beldari' : work, hours, m === 'w_mohan' || m === 'w_sunita' ? 500 : p.wage, m === 'w_mohan' || m === 'w_sunita' ? 500 : p.wage);
    }

    // Co-workers' own days elsewhere, in small gangs, so their histories look real too.
    const taken = new Set(days.map((x) => x.date));
    const crews = [['w_suresh', 'w_mohan', 'w_pappu'], ['w_salim', 'w_sunita', 'w_pappu']];
    for (let d = -170; d <= -1; d++) {
      const date = addDays(today, d);
      if (taken.has(date) || weekdayName(date, 'rom') === 'Ravivaar' || (d >= banFrom && d <= banTo) || rand() < 0.45) continue;
      const crew = pick(crews);
      const [c, s] = pick([['c_sharma', 's_laxmi'], ['c_chauhan', 's_dwarka'], ['c_malik', 's_mayur']]);
      for (const m of crew) add(m, date, c, s, m === 'w_pappu' ? 'sariya' : 'beldari', 8, m === 'w_pappu' ? 650 : 500, m === 'w_pappu' ? 650 : 500);
    }

    // A closed circle at a site nobody else reports: three people who only ever vouch for each other.
    for (let d = -60; d <= -1; d++) {
      const date = addDays(today, d);
      if (weekdayName(date, 'rom') === 'Ravivaar' || d % 2 === 0) continue;
      for (const m of ['w_bablu', 'w_chhotu', 'w_guddu']) add(m, date, 'c_jain', 's_sant', 'beldari', 8, 600, 600);
    }

    // Today: Suresh and Mohan have already logged at Gupta ji's Sector 62 site.
    add('w_suresh', today, 'c_gupta', 's_62', 'shuttering', 8, 700, 500);
    add('w_mohan', today, 'c_gupta', 's_62', 'beldari', 8, 500, 500);

    logs.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let i = 0;
    for (const l of logs) {
      const at = `${l.date}T13:${String(10 + (i++ % 49)).padStart(2, '0')}:00.000Z`; // ~7pm IST, after the shift
      createLog(db, { ...l, transcript: l.transcript || transcript(l), engine: 'seed', lang: 'hi-IN', source: 'seed' }, { actor: l.workerId, at });
    }
    db.meta('seed_date', today);
    db.meta('seeded_at', created);
  });
}
