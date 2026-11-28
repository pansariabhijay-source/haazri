// Shared by the server (parsing) and the browser (speaking).
// Hindi number words, money/hour/date phrases in Devanagari and in roman Hinglish.

// 0..100 — Hindi numbers are irregular, so every word is listed.
export const HI_NUM = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सड़सठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उन्यासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
  'सौ',
];

// Roman spellings people actually type (used for subtitles and the no-Hindi-voice fallback).
export const ROM_NUM = [
  'shunya', 'ek', 'do', 'teen', 'chaar', 'paanch', 'chhah', 'saat', 'aath', 'nau',
  'das', 'gyaarah', 'baarah', 'terah', 'chaudah', 'pandrah', 'solah', 'satrah', 'athaarah', 'unnees',
  'bees', 'ikkees', 'baaees', 'teis', 'chaubees', 'pachchees', 'chhabbees', 'sattaais', 'atthaais', 'untees',
  'tees', 'iktees', 'battees', 'taintees', 'chauntees', 'paintees', 'chhattees', 'saintees', 'adtees', 'untaalees',
  'chaalees', 'iktaalees', 'bayaalees', 'taintaalees', 'chavaalees', 'paintaalees', 'chhiyaalees', 'saintaalees', 'adtaalees', 'unchaas',
  'pachaas', 'ikyaavan', 'baavan', 'tirepan', 'chauvan', 'pachpan', 'chhappan', 'sattaavan', 'atthaavan', 'unsath',
  'saath', 'iksath', 'baasath', 'tirsath', 'chaunsath', 'painsath', 'chhiyaasath', 'sadsath', 'adsath', 'unhattar',
  'sattar', 'ikhattar', 'bahattar', 'tihattar', 'chauhattar', 'pachhattar', 'chhihattar', 'sathattar', 'athhattar', 'unyaasi',
  'assi', 'ikyaasi', 'bayaasi', 'tiraasi', 'chauraasi', 'pachaasi', 'chhiyaasi', 'sattaasi', 'atthaasi', 'navaasi',
  'nabbe', 'ikyaanve', 'baanve', 'tiraanve', 'chauraanve', 'pachaanve', 'chhiyaanve', 'sattaanve', 'atthaanve', 'ninyaanve',
  'sau',
];

const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const ROM_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HI_DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const ROM_DAYS = ['Ravivaar', 'Somvaar', 'Mangalvaar', 'Budhvaar', 'Guruvaar', 'Shukravaar', 'Shanivaar'];

function wordsBelow1000(n, T, hundred) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts = [];
  if (h) parts.push(`${T[h]} ${hundred}`);
  if (r) parts.push(T[r]);
  return parts.join(' ');
}

// Integer → spoken words. Money from 1,100 to 1,999 is said the way workers say it: "satrah sau pachaas".
export function numberWords(n, script = 'hi') {
  const T = script === 'hi' ? HI_NUM : ROM_NUM;
  const W = script === 'hi'
    ? { hundred: 'सौ', thousand: 'हज़ार', lakh: 'लाख' }
    : { hundred: 'sau', thousand: 'hazaar', lakh: 'lakh' };
  n = Math.round(Math.abs(Number(n) || 0));
  if (n <= 100) return T[n];
  if (n >= 1100 && n < 2000) {
    const r = n % 100;
    return `${T[Math.floor(n / 100)]} ${W.hundred}${r ? ' ' + T[r] : ''}`;
  }
  const parts = [];
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (lakh) parts.push(`${T[lakh] ?? numberWords(lakh, script)} ${W.lakh}`);
  if (thousand) parts.push(`${T[thousand]} ${W.thousand}`);
  if (rest) parts.push(wordsBelow1000(rest, T, W.hundred));
  return parts.join(' ');
}

// 8 → "आठ", 8.5 → "साढ़े आठ", 1.5 → "डेढ़", 2.5 → "ढाई", 7.75 → "पौने आठ", 6.25 → "सवा छह"
export function hoursWords(h, script = 'hi') {
  const T = script === 'hi' ? HI_NUM : ROM_NUM;
  const hi = script === 'hi';
  const whole = Math.floor(h);
  const frac = Math.round((h - whole) * 100) / 100;
  if (frac === 0) return T[whole] ?? String(h);
  if (frac === 0.5) {
    if (whole === 1) return hi ? 'डेढ़' : 'dedh';
    if (whole === 2) return hi ? 'ढाई' : 'dhaai';
    if (whole === 0) return hi ? 'आधा' : 'aadha';
    return `${hi ? 'साढ़े' : 'saadhe'} ${T[whole]}`;
  }
  if (frac === 0.25) return `${hi ? 'सवा' : 'sava'} ${T[whole]}`;
  if (frac === 0.75) return `${hi ? 'पौने' : 'paune'} ${T[whole + 1]}`;
  return String(h);
}

export function rupees(n) {
  return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
}

export function moneyWords(n, script = 'hi') {
  return `${numberWords(n, script)} ${script === 'hi' ? 'रुपये' : 'rupaye'}`;
}

// "2026-11-24" → "24 नवंबर" / "24 November"
export function dateShort(iso, script = 'hi') {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${(script === 'hi' ? HI_MONTHS : ROM_MONTHS)[m - 1]}`;
}

// Spoken date: "चौबीस नवंबर, सोमवार"
export function dateWords(iso, script = 'hi') {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const T = script === 'hi' ? HI_NUM : ROM_NUM;
  return `${T[d]} ${(script === 'hi' ? HI_MONTHS : ROM_MONTHS)[m - 1]}, ${(script === 'hi' ? HI_DAYS : ROM_DAYS)[dow]}`;
}

export function weekdayName(iso, script = 'hi') {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return (script === 'hi' ? HI_DAYS : ROM_DAYS)[dow];
}

// Calendar helpers on plain YYYY-MM-DD strings (no timezone surprises).
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

export function daysBetween(a, b) {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

// Today's date in India, whatever timezone the server or browser runs in.
export function todayIST(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

export const STATUS = {
  pakka: { hi: 'पक्का', rom: 'Pakka', en: 'Verified', icon: '✅' },
  kaccha: { hi: 'कच्चा', rom: 'Kaccha', en: 'Unverified', icon: '🟡' },
  vivaad: { hi: 'विवाद', rom: 'Vivaad', en: 'Disputed', icon: '⚠️' },
  adhoora: { hi: 'अधूरा', rom: 'Adhoora', en: 'Incomplete', icon: '✏️' },
};

export const WORK_TYPES = {
  shuttering: { hi: 'शटरिंग', rom: 'Shuttering', en: 'Shuttering / formwork', icon: '🪵' },
  chinai: { hi: 'चिनाई', rom: 'Chinai', en: 'Brick masonry', icon: '🧱' },
  plaster: { hi: 'प्लास्टर', rom: 'Plaster', en: 'Plastering', icon: '🪣' },
  dhalai: { hi: 'ढलाई', rom: 'Dhalai', en: 'Concrete / slab casting', icon: '🏗️' },
  sariya: { hi: 'सरिया बँधाई', rom: 'Sariya', en: 'Rebar bending', icon: '🔩' },
  tile: { hi: 'टाइल-पत्थर', rom: 'Tile', en: 'Tiles / marble', icon: '🔲' },
  putai: { hi: 'पुताई-पेंट', rom: 'Putai', en: 'Painting / putty', icon: '🖌️' },
  khudai: { hi: 'खुदाई', rom: 'Khudai', en: 'Digging / foundation', icon: '⛏️' },
  beldari: { hi: 'बेलदारी', rom: 'Beldari', en: 'Helper / material carrying', icon: '🧺' },
  plumbing: { hi: 'प्लंबिंग', rom: 'Plumbing', en: 'Plumbing', icon: '🔧' },
  bijli: { hi: 'बिजली का काम', rom: 'Bijli', en: 'Electrical wiring', icon: '💡' },
  welding: { hi: 'वेल्डिंग', rom: 'Welding', en: 'Welding / grills', icon: '🔥' },
  badhai: { hi: 'बढ़ईगिरी', rom: 'Badhai', en: 'Carpentry', icon: '🪚' },
  safai: { hi: 'मलबा-सफ़ाई', rom: 'Safai', en: 'Debris clearing', icon: '🧹' },
  kaam: { hi: 'काम', rom: 'Kaam', en: 'Construction work', icon: '👷' },
};
