// "aaj", "kal", "parson", "pichhle somvaar", "13 tarikh", "24 November", "आज", "yesterday" → YYYY-MM-DD
import { addDays } from '../../shared/hindi.js';
import { tokenize } from './normalize.js';

const c1 = (w) => tokenize(w).map((t) => t.canon).join(' ');
const map = (pairs) => { const m = new Map(); pairs.forEach(([words, v]) => words.forEach((w) => m.set(c1(w), v))); return m; };

const RELATIVE = map([
  [['aaj', 'aj', 'आज', 'today', 'aaju', 'आजु', 'aaji', 'tonight', 'abhi abhi'], 0],
  [['kal', 'kaal', 'कल', 'kalh', 'kaalh', 'काल्ह', 'kaalhu', 'yesterday', 'bitey kal', 'beete kal'], -1],
  [['parson', 'parso', 'parsun', 'परसों', 'परसो', 'narson'], -2],
]);

const WEEKDAYS = map([
  [['ravivar', 'raviwar', 'रविवार', 'itvar', 'itwar', 'etwar', 'इतवार', 'sunday'], 0],
  [['somvar', 'somwar', 'सोमवार', 'monday'], 1],
  [['mangalvar', 'mangalwar', 'mangal', 'मंगलवार', 'मंगल', 'tuesday'], 2],
  [['budhvar', 'budhwar', 'budh', 'बुधवार', 'बुध', 'wednesday'], 3],
  [['guruvar', 'guruwar', 'brihaspativar', 'bihaspat', 'veervar', 'गुरुवार', 'बृहस्पतिवार', 'वीरवार', 'thursday'], 4],
  [['shukravar', 'shukrawar', 'shukra', 'jumma', 'शुक्रवार', 'शुक्र', 'जुम्मा', 'friday'], 5],
  [['shanivar', 'shaniwar', 'shani', 'शनिवार', 'शनि', 'saturday'], 6],
]);

const MONTHS = map([
  [['january', 'janvari', 'जनवरी', 'jan'], 1], [['february', 'farvari', 'फ़रवरी', 'फरवरी', 'feb'], 2], [['march', 'मार्च'], 3],
  [['april', 'aprail', 'अप्रैल'], 4], // May is left out: "mai"/"मई" collides with Hinglish "mai" (I) [['june', 'jun', 'जून'], 6], [['july', 'julai', 'जुलाई'], 7],
  [['august', 'agast', 'अगस्त', 'aug'], 8], [['september', 'sitambar', 'सितंबर', 'सितम्बर', 'sept'], 9],
  [['october', 'aktubar', 'अक्टूबर', 'oct'], 10], [['november', 'navambar', 'नवंबर', 'नवम्बर', 'nov'], 11],
  [['december', 'disambar', 'दिसंबर', 'दिसम्बर', 'dec'], 12],
]);

const PAST = new Set(['pichhle', 'pichle', 'पिछले', 'pichhla', 'last', 'beete', 'बीते', 'gaye', 'गए'].map(c1));
const TARIKH = new Set(['tarikh', 'tareekh', 'तारीख', 'तारीख़', 'date', 'tarik'].map(c1));
const SMALL_ORDINAL = /^(\d{1,2})(st|nd|rd|th)?$/;

function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function dayOfMonthDate(today, day, month = null) {
  const [y, m] = today.split('-').map(Number);
  let mm = month ?? m;
  let yy = y;
  // A date later than today means the previous month (or year), since we log past work.
  const candidate = `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (candidate > today) {
    if (month === null) { mm -= 1; if (mm === 0) { mm = 12; yy -= 1; } } else { yy -= 1; }
  }
  const d = `${yy}-${String(mm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return Number.isNaN(Date.parse(d)) ? null : d;
}

// Returns { value, conf, start, end, how } or null. `numbers` are spans from extractNumbers.
export function extractDate(C, today, numbers = []) {
  for (let i = 0; i < C.length; i++) {
    const t = C[i];
    // "day before yesterday"
    if (t === 'day' && C[i + 1] === 'before' && C[i + 2] === 'yesterday') return { value: addDays(today, -2), conf: 0.97, start: i, end: i + 2, how: 'relative' };
    if (RELATIVE.has(t)) {
      // "kal wali site" is about a site, not the date of this log
      if (C[i + 1] === 'vali' || C[i + 1] === 'vale' || C[i + 1] === 'vala') continue;
      return { value: addDays(today, RELATIVE.get(t)), conf: 0.97, start: i, end: i, how: 'relative' };
    }
    if (WEEKDAYS.has(t)) {
      const target = WEEKDAYS.get(t);
      let back = (weekdayOf(today) - target + 7) % 7;
      if (back === 0 && PAST.has(C[i - 1])) back = 7;
      return { value: addDays(today, -back), conf: 0.9, start: Math.max(0, PAST.has(C[i - 1]) ? i - 1 : i), end: i, how: 'weekday' };
    }
  }
  // "13 tarikh", "13 November", "November 13"
  for (const n of numbers) {
    if (!Number.isInteger(n.value) || n.value < 1 || n.value > 31) continue;
    const next = C[n.end + 1];
    const prev = C[n.start - 1];
    if (next !== undefined && TARIKH.has(next)) return { value: dayOfMonthDate(today, n.value), conf: 0.9, start: n.start, end: n.end + 1, how: 'tarikh' };
    if (next !== undefined && MONTHS.has(next)) return { value: dayOfMonthDate(today, n.value, MONTHS.get(next)), conf: 0.93, start: n.start, end: n.end + 1, how: 'month' };
    if (prev !== undefined && MONTHS.has(prev)) return { value: dayOfMonthDate(today, n.value, MONTHS.get(prev)), conf: 0.9, start: n.start - 1, end: n.end, how: 'month' };
  }
  // "13th" alone after "date"/"tarikh"
  for (let i = 0; i < C.length - 1; i++) {
    if (TARIKH.has(C[i]) && SMALL_ORDINAL.test(C[i + 1])) {
      const day = Number(C[i + 1].match(SMALL_ORDINAL)[1]);
      if (day >= 1 && day <= 31) return { value: dayOfMonthDate(today, day), conf: 0.85, start: i, end: i + 1, how: 'tarikh' };
    }
  }
  return null;
}
