// One comparable form for Devanagari, Hinglish and English.
//
// Speech engines return Hindi in Devanagari ("आज गुप्ता जी की साइट"), people type
// Hinglish ("aaj gupta ji ki site"), and English words come out in either script.
// Everything is mapped to a loose Latin "canonical" form so one lexicon matches all three.

const DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };
const VOWELS = { 'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' };
const MATRAS = { 'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
const CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'ch', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
};
// Consonant + nukta (ड़ = r, ज़ = z→j, फ़ = f ...)
const NUKTA_FORMS = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'ज': 'j', 'ड': 'r', 'ढ': 'rh', 'फ': 'f', 'य': 'y' };
const NUKTA = '़';
const VIRAMA = '्';
const SCHWA = '\u0001'; // marks an inherent "a" until we know whether it's word-final

export function hasDevanagari(s) {
  return /[ऀ-ॿ]/.test(s);
}

export function devanagariToLatin(text) {
  const s = text.normalize('NFD');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (DIGITS[c] !== undefined) { out += DIGITS[c]; continue; }
    if (VOWELS[c] !== undefined) { out += VOWELS[c]; continue; }
    if (CONSONANTS[c] !== undefined) {
      let base = CONSONANTS[c];
      let j = i + 1;
      if (s[j] === NUKTA) { base = NUKTA_FORMS[c] ?? base; j++; }
      const next = s[j];
      if (next === VIRAMA) { out += base; i = j; continue; }
      if (next !== undefined && MATRAS[next] !== undefined) { out += base + MATRAS[next]; i = j; continue; }
      out += base + SCHWA;
      i = j - 1;
      continue;
    }
    if (c === 'ं' || c === 'ँ') { out += 'n'; continue; }
    if (c === 'ः') { out += 'h'; continue; }
    if (c === NUKTA || c === VIRAMA || c === 'ऽ') continue;
    if (MATRAS[c] !== undefined) { out += MATRAS[c]; continue; }
    if (c === '।' || c === '॥') { out += ' , '; continue; }
    out += c;
  }
  // Hindi drops the inherent "a" at the end of a word (कल = kal, not kala) unless it's the only vowel (न = na).
  return out.replace(/[^\s,.!?]+/g, (w) => {
    const vowelCount = (w.match(new RegExp(`[aeiou${SCHWA}]`, 'g')) || []).length;
    if (w.endsWith(SCHWA) && vowelCount > 1) w = w.slice(0, -1);
    return w.replaceAll(SCHWA, 'a');
  });
}

// Loose phonetic squash shared by input and lexicon, so "hazaar", "hajar" and "हज़ार" all meet.
export function squash(word) {
  return word
    .replace(/ph/g, 'f')
    .replace(/chh/g, 'ch')
    .replace(/c(?!h)/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 'j')
    .replace(/w/g, 'v')
    .replace(/a{2,}/g, 'a')
    .replace(/e{2,}/g, 'i')
    .replace(/i{2,}/g, 'i')
    .replace(/o{2,}/g, 'u')
    .replace(/u{2,}/g, 'u')
    .replace(/([bdfghjklmnprstvy])\1+/g, '$1');
}

// Split into tokens, keeping a pointer back to the original words for display.
export function tokenize(text) {
  const original = String(text ?? '');
  let s = original
    .replace(/[०-९]/g, (d) => DIGITS[d])
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1') // 1,500 → 1500 (also Indian 1,50,000)
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .replace(/₹\s*/g, ' rs ')
    .replace(/(\d)\s*\/-/g, '$1 rs ')
    .replace(/([0-9])([^\s0-9.,])/g, '$1 $2') // 8ghante → 8 ghante
    .replace(/([^\s0-9.,])([0-9])/g, '$1 $2') // sec62 → sec 62
    .replace(/[“”"'`’‘()[\]{}<>!?;:|]/g, ' ')
    .replace(/[-–—_/\\]/g, ' ');
  // Keep the comma as a soft boundary token; drop full stops that aren't decimals.
  s = s.replace(/,/g, ' , ').replace(/\.(?!\d)/g, ' , ').replace(/(?<!\d)\./g, ' ');
  const rawTokens = s.split(/\s+/).filter(Boolean);
  return rawTokens.map((raw) => {
    let latin = hasDevanagari(raw) ? devanagariToLatin(raw) : raw;
    latin = latin.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
    latin = latin.replace(/[^a-z0-9.,]/g, '');
    const canon = /^[0-9.]+$/.test(latin) ? latin : squash(latin);
    return { raw, canon };
  }).filter((t) => t.canon.length > 0);
}

export function canon(text) {
  return tokenize(text).map((t) => t.canon).join(' ');
}

// Consonant skeleton: "gupta" / "gupt" / "गुप्ता" → "gpt"; "shuttering" / "शटरिंग" → "strng".
export function skeleton(word) {
  const c = squash(word.toLowerCase());
  return c.replace(/(?!^)[aeiouy]/g, '').replace(/h/g, '').replace(/(.)\1+/g, '$1');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

// 0..1 similarity between two canonical words or phrases.
export function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ska = a.split(' ').map(skeleton).join(' ');
  const skb = b.split(' ').map(skeleton).join(' ');
  const lev = 1 - levenshtein(a, b) / Math.max(a.length, b.length);
  if (ska === skb && ska.replace(/ /g, '').length >= 2) return Math.max(0.86, lev);
  return lev;
}

// Title-case a romanised name for display: "tivari" → "Tivari"
export function titleCase(s) {
  return s.replace(/\b[a-z]/g, (m) => m.toUpperCase());
}
