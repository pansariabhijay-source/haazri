// Reads spoken numbers: "700", "saat sau", "साढ़े सात सौ" (750), "dedh hazaar" (1500),
// "satrah sau pachaas" (1750), "seven hundred fifty", colloquial "saat pachaas" (750).
import { HI_NUM, ROM_NUM } from '../../shared/hindi.js';
import { tokenize } from './normalize.js';
import { HOUR_UNITS, MONEY_UNITS, DAY_UNITS, TIME_UNITS } from './lexicon.js';

const c1 = (w) => tokenize(w).map((t) => t.canon).join(' ');

const SMALL = new Map();
const addSmall = (word, n) => { const k = c1(word); if (k && !SMALL.has(k)) SMALL.set(k, n); };
HI_NUM.forEach((w, n) => { if (n < 100) addSmall(w, n); });
ROM_NUM.forEach((w, n) => { if (n < 100) addSmall(w, n); });
const EXTRA = {
  0: ['zero', 'sunya'], 1: ['one', 'ik'], 2: ['two', 'du', 'doo'], 3: ['three', 'tin'], 4: ['four', 'char'],
  5: ['five', 'panch', 'paach', 'पांच'], 6: ['six', 'chhe', 'che', 'chah', 'chha', 'chhey', 'छः', 'छे'], 7: ['seven', 'sat'], 8: ['eight', 'ath'],
  9: ['nine'], 10: ['ten', 'dus'], 11: ['eleven', 'gyara'], 12: ['twelve', 'bara'], 13: ['thirteen', 'tera'], 14: ['fourteen', 'chauda'],
  15: ['fifteen', 'pandra', 'पन्द्रह'], 16: ['sixteen', 'sola'], 17: ['seventeen', 'satra'], 18: ['eighteen', 'athara'], 19: ['nineteen', 'unnis'],
  20: ['twenty', 'bis'], 25: ['pachis', 'pachchis'], 30: ['thirty', 'tis'], 40: ['forty', 'fourty', 'chalis'], 50: ['fifty', 'pachas'],
  60: ['sixty'], 70: ['seventy'], 75: ['pachattar'], 80: ['eighty', 'asi'], 90: ['ninety', 'nabe'],
};
for (const [n, words] of Object.entries(EXTRA)) words.forEach((w) => addSmall(w, Number(n)));

const MULT = new Map();
[['सौ', 100], ['sau', 100], ['sai', 100], ['hundred', 100], ['हज़ार', 1000], ['हजार', 1000], ['hazaar', 1000], ['hazar', 1000],
  ['hajar', 1000], ['hajaar', 1000], ['thousand', 1000], ['लाख', 100000], ['lakh', 100000], ['lac', 100000]]
  .forEach(([w, v]) => MULT.set(c1(w), v));

// Values that stand on their own as a coefficient: dedh hazaar, dhai sau, aadha din
const COEF = new Map();
[['डेढ़', 1.5], ['डेढ', 1.5], ['dedh', 1.5], ['derh', 1.5], ['ded', 1.5], ['der', 1.5], ['ढाई', 2.5], ['dhai', 2.5], ['dhaai', 2.5],
  ['adhai', 2.5], ['arhai', 2.5], ['अढ़ाई', 2.5], ['आधा', 0.5], ['aadha', 0.5], ['आधे', 0.5], ['aadhe', 0.5], ['half', 0.5]]
  .forEach(([w, v]) => COEF.set(c1(w), v));

// Modifiers on the next number: saadhe saat (7.5), paune aath (7.75), sava chhah (6.25)
const MODS = new Map();
[['साढ़े', 0.5], ['साढे', 0.5], ['saadhe', 0.5], ['sadhe', 0.5], ['sarhe', 0.5], ['saade', 0.5], ['sade', 0.5],
  ['पौने', -0.25], ['paune', -0.25], ['pone', -0.25], ['सवा', 0.25], ['sava', 0.25], ['sawa', 0.25]]
  .forEach(([w, v]) => MODS.set(c1(w), v));

// Words that are numbers only when a number belongs there: "do" (2 / "give"), "saath" (60 / "with").
const AMBIGUOUS = new Set([c1('do'), c1('saath')]);

const isDigits = (t) => /^\d+(\.\d+)?$/.test(t);

function atom(t) {
  if (t === undefined) return null;
  if (isDigits(t)) return { value: parseFloat(t), digits: true };
  if (SMALL.has(t)) return { value: SMALL.get(t), digits: false };
  if (COEF.has(t)) return { value: COEF.get(t), digits: false, coef: true };
  return null;
}

function numericNext(t) {
  return t !== undefined && (MULT.has(t) || HOUR_UNITS.has(t) || MONEY_UNITS.has(t) || DAY_UNITS.has(t) || TIME_UNITS.has(t) || MODS.has(t) || atom(t) !== null);
}

export function isNumberWord(t) {
  return isDigits(t) || SMALL.has(t) || MULT.has(t) || COEF.has(t) || MODS.has(t);
}

function readNumber(C, start) {
  let k = start;
  let total = 0;
  let cur = null;
  let mod = 0;
  let used = false;
  let words = false;
  let colloquial = false;
  let afterHundred = false;
  let plainSmall = false; // last thing read was a bare 1..9 word with no multiplier yet

  while (k < C.length) {
    const t = C[k];
    if (MODS.has(t) && (atom(C[k + 1]) || MULT.has(C[k + 1]))) {
      if (cur !== null && !afterHundred) break;
      mod = MODS.get(t); words = true; k++; continue;
    }
    if ((t === 'and' || t === 'aur') && used && (atom(C[k + 1]) || MULT.has(C[k + 1]))) { k++; continue; }
    const a = atom(t);
    if (a) {
      if (!a.digits && AMBIGUOUS.has(t)) {
        const prevMult = k > 0 && MULT.has(C[k - 1]);
        if (!numericNext(C[k + 1]) && !prevMult) break;
      }
      if (cur === null) {
        cur = a.value + mod; mod = 0;
        plainSmall = !a.digits && !a.coef && a.value >= 1 && a.value <= 9;
      } else if (afterHundred && a.value < 100) {
        cur += a.value; afterHundred = false; plainSmall = false;
      } else if (!a.digits && cur >= 20 && cur < 100 && cur % 10 === 0 && a.value < 10) {
        cur += a.value; plainSmall = false; // twenty five
      } else if (plainSmall && !a.digits && a.value >= 10 && a.value <= 99 && !MULT.has(C[k + 1])) {
        cur = cur * 100 + a.value; colloquial = true; plainSmall = false; // "saat pachaas" = 750
      } else {
        break;
      }
      if (!a.digits) words = true;
      used = true; k++; continue;
    }
    if (MULT.has(t)) {
      const m = MULT.get(t);
      const base = cur ?? (1 + mod);
      if (m === 100) { cur = base * 100; afterHundred = true; } else { total += base * m; cur = null; afterHundred = false; }
      mod = 0; used = true; words = true; plainSmall = false; k++; continue;
    }
    break;
  }
  if (!used) return null;
  const value = Math.round((total + (cur ?? 0)) * 100) / 100;
  return { value, start, end: k - 1, words, colloquial };
}

// All numbers in a canonical token list, each with its token span.
export function extractNumbers(C) {
  const out = [];
  let i = 0;
  while (i < C.length) {
    const r = readNumber(C, i);
    if (r) { out.push(r); i = r.end + 1; } else i++;
  }
  return out;
}

export { SMALL, MULT };
