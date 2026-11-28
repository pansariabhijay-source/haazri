// The rules engine: one utterance in, intent + structured work log out, with a confidence per field.
// Runs offline in a few milliseconds; the optional LLM (llm.js) is only a safety net on top of it.
import { tokenize, similarity, titleCase, hasDevanagari } from './normalize.js';
import { extractNumbers, isNumberWord } from './numbers.js';
import { extractDate } from './dates.js';
import * as L from './lexicon.js';
import { addDays, daysBetween } from '../../shared/hindi.js';

export const LOG_FIELDS = ['date', 'site', 'contractor', 'work_type', 'hours', 'wage_agreed', 'wage_paid'];
export const REQUIRED = ['site', 'contractor', 'hours', 'wage_agreed', 'wage_paid'];
export const LOW_CONF = 0.7;

const SECTOR = new Set(['sektor', 'sektar', 'sekter', 'sek']);
const CITIES = new Set(['noida', 'gurgaon', 'gurugram', 'gurgav', 'dvarka', 'rohini', 'faridabad', 'ghajiabad', 'delhi', 'dilli', 'nodia']);
const SE = new Set(['se', 'sa', 'from', 'to']);
const TAK = new Set(['tak', 'till', 'until']);
const ORDINALS = new Map([['pahla', 0], ['pehla', 0], ['pahle', 0], ['pehle', 0], ['first', 0], ['ek', 0], ['1', 0], ['dusra', 1], ['dusre', 1], ['second', 1], ['do', 1], ['2', 1], ['tisra', 2], ['third', 2], ['tin', 2], ['3', 2]]);

const KEYWORD_TOKENS = new Set([
  ...L.HOUR_UNITS, ...L.MONEY_UNITS, ...L.DAY_UNITS, ...L.TIME_UNITS, ...L.SITE_NUM_PREFIX, ...L.HONORIFICS,
  ...L.CONTRACTOR_TITLES, ...L.COMPANY_SUFFIX, ...L.POSSESSIVE, ...L.SITE_WORDS, ...L.SITE_PRE, ...L.LOCATIVE,
  ...L.WORK_VERBS, ...L.QUESTION, ...L.FILLERS, ...L.NOT_NAMES, ...L.OVERTIME, ...L.SAME,
  ...[L.AGREED, L.PAID, L.DUE, L.YES, L.NO].flatMap((list) => list.filter((p) => p.length === 1).map((p) => p[0])),
  ...Object.values(L.WORK).flatMap((list) => list.filter((p) => p.length === 1).map((p) => p[0])),
]);

// Canonical alias token lists for contractors and sites, computed once per entity list.
const aliasCache = new WeakMap();
function aliasesOf(entity, kind) {
  if (aliasCache.has(entity)) return aliasCache.get(entity);
  const names = [entity.name, entity.name_hi, ...(entity.aliases || [])].filter(Boolean);
  const lists = names.map((n) => {
    let toks = tokenize(n).map((t) => t.canon).filter((w) => w !== ',');
    if (kind === 'contractor') toks = toks.filter((w) => !L.HONORIFICS.has(w));
    if (kind === 'site') toks = normalizeSiteTokens(toks);
    return toks;
  }).filter((a) => a.length);
  aliasCache.set(entity, lists);
  return lists;
}

// "sec basath" / "सेक्टर 62" / "sector sixty two" → ["sector", "62"]
function normalizeSiteTokens(C) {
  const out = [];
  for (let i = 0; i < C.length; i++) {
    if (SECTOR.has(C[i])) {
      out.push('sector');
      const nums = extractNumbers(C.slice(i + 1, i + 4));
      if (nums.length && nums[0].start === 0) { out.push(String(nums[0].value)); i += nums[0].end + 1; }
      continue;
    }
    out.push(C[i]);
  }
  return out;
}

function plausibleName(w, exclude) {
  return Boolean(w) && w.length >= 3 && !/\d/.test(w) && !isNumberWord(w) && !KEYWORD_TOKENS.has(w) && !exclude.has(w) && w !== ',';
}

function spanFree(used, start, end) {
  for (let k = start; k <= end; k++) if (used.has(k)) return false;
  return true;
}
const mark = (used, start, end) => { for (let k = start; k <= end; k++) used.add(k); };

function displayName(tokens, start, end, suffixRaw = 'ji') {
  const raws = tokens.slice(start, end + 1).map((t) => t.raw);
  const roman = titleCase(tokens.slice(start, end + 1).map((t) => t.canon).join(' '));
  const isDev = raws.some(hasDevanagari);
  return {
    value: `${isDev ? roman : titleCase(raws.join(' ').toLowerCase())}${suffixRaw ? ' ' + suffixRaw : ''}`,
    hi: isDev ? `${raws.join(' ')}${suffixRaw === 'ji' ? ' जी' : suffixRaw ? ' ' + suffixRaw : ''}` : null,
  };
}

function findContractor(C, tokens, ctx, used, exclude) {
  const list = ctx.contractors || [];
  let best = null;
  // 1. exact alias match
  for (const e of list) {
    for (const a of aliasesOf(e, 'contractor')) {
      for (let i = 0; i + a.length <= C.length; i++) {
        if (a.every((w, k) => C[i + k] === w) && spanFree(used, i, i + a.length - 1)) {
          const cand = { id: e.id, value: e.name, hi: e.name_hi || null, conf: 0.96, start: i, end: i + a.length - 1, len: a.length, source: 'known' };
          if (!best || cand.len > best.len) best = cand;
        }
      }
    }
  }
  if (best) return best;
  // 2. near-miss of a known name sitting next to "ji"/"thekedar" (Gupt ji → Gupta ji?)
  for (let i = 0; i < C.length; i++) {
    const nameLike = L.HONORIFICS.has(C[i + 1]) || L.CONTRACTOR_TITLES.has(C[i - 1]) || L.CONTRACTOR_TITLES.has(C[i + 1]);
    if (!nameLike || !plausibleName(C[i], exclude) || used.has(i)) continue;
    for (const e of list) {
      for (const a of aliasesOf(e, 'contractor')) {
        if (a.length !== 1) continue;
        const sim = similarity(C[i], a[0]);
        if (sim >= 0.8 && (!best || sim > best.sim)) {
          // Close but not exact: below LOW_CONF so the worker is asked "Gupta ji ya Gupt ji?"
          best = { id: e.id, value: e.name, hi: e.name_hi || null, conf: sim >= 0.95 ? 0.8 : 0.64, sim, start: i, end: i, heard: tokens[i].raw, source: 'fuzzy' };
        }
      }
    }
  }
  if (best) return best;
  // 3. a new name: "Tiwari ji", "thekedar Ramlal", "Malik Builders"
  for (let i = 0; i < C.length; i++) {
    if (used.has(i)) continue;
    if (L.HONORIFICS.has(C[i]) && i > 0 && plausibleName(C[i - 1], exclude) && !used.has(i - 1)) {
      let start = i - 1;
      if (i >= 2 && plausibleName(C[i - 2], exclude) && !used.has(i - 2)) start = i - 2;
      return { id: null, ...displayName(tokens, start, i - 1, 'ji'), conf: 0.76, start, end: i, isNew: true, source: 'new' };
    }
    if (L.CONTRACTOR_TITLES.has(C[i])) {
      if (plausibleName(C[i + 1], exclude) && !used.has(i + 1)) {
        const end = L.HONORIFICS.has(C[i + 2]) ? i + 2 : i + 1;
        return { id: null, ...displayName(tokens, i + 1, i + 1, 'ji'), conf: 0.74, start: i, end, isNew: true, source: 'new' };
      }
      if (i > 0 && plausibleName(C[i - 1], exclude) && !used.has(i - 1)) {
        return { id: null, ...displayName(tokens, i - 1, i - 1, 'ji'), conf: 0.74, start: i - 1, end: i, isNew: true, source: 'new' };
      }
    }
    if (L.COMPANY_SUFFIX.has(C[i]) && i > 0 && plausibleName(C[i - 1], exclude) && !used.has(i - 1)) {
      return { id: null, ...displayName(tokens, i - 1, i - 1, titleCase(tokens[i].raw.toLowerCase())), conf: 0.74, start: i - 1, end: i, isNew: true, source: 'new' };
    }
  }
  return null;
}

function findSite(C, tokens, ctx, used) {
  const S = normalizeSiteTokens(C);
  // S can be shorter than C (number words folded into digits); map S positions back to C positions.
  const sToC = [];
  for (let i = 0, j = 0; i < C.length; i++, j++) {
    sToC[j] = i;
    if (SECTOR.has(C[i])) {
      const nums = extractNumbers(C.slice(i + 1, i + 4));
      if (nums.length && nums[0].start === 0) { sToC[j + 1] = i + 1; i += nums[0].end + 1; j++; }
    }
  }
  const cSpan = (sStart, sEnd) => [sToC[sStart], (sToC[sEnd + 1] ?? C.length) - 1];

  let best = null;
  for (const e of ctx.sites || []) {
    for (const a of aliasesOf(e, 'site')) {
      for (let i = 0; i + a.length <= S.length; i++) {
        const window = S.slice(i, i + a.length);
        let conf = 0;
        if (a.every((w, k) => window[k] === w)) conf = 0.96;
        else if (a.join(' ').length >= 6) {
          const sim = similarity(window.join(' '), a.join(' '));
          // A sector number must match exactly; only the words around it may be fuzzy.
          const numsOk = a.every((w, k) => !/^\d+$/.test(w) || window[k] === w);
          if (sim >= 0.84 && numsOk) conf = 0.74;
        }
        if (conf) {
          const [start, end] = cSpan(i, i + a.length - 1);
          if (!spanFree(used, start, end)) continue;
          const cand = { id: e.id, value: e.name, hi: e.name_hi || null, conf, start, end, len: a.length, source: conf > 0.9 ? 'known' : 'fuzzy' };
          if (!best || cand.conf > best.conf || (cand.conf === best.conf && cand.len > best.len)) best = cand;
        }
      }
    }
  }
  if (best) return best;

  // "wahi site" / "same site" → the last site this worker logged
  for (let i = 0; i < C.length; i++) {
    if (L.SAME.has(C[i]) && (L.SITE_WORDS.has(C[i + 1]) || L.SITE_WORDS.has(C[i + 2])) && ctx.lastLog?.site_id) {
      const e = (ctx.sites || []).find((s) => s.id === ctx.lastLog.site_id);
      if (e) return { id: e.id, value: e.name, hi: e.name_hi || null, conf: 0.82, start: i, end: i + 1, source: 'same' };
    }
  }

  // A sector we have never seen: "Sector 45" (+ city)
  for (let j = 0; j < S.length; j++) {
    if (S[j] === 'sector' && /^\d+$/.test(S[j + 1] || '')) {
      const [start, end0] = cSpan(j, j + 1);
      if (!spanFree(used, start, end0)) continue;
      let end = end0;
      let name = `Sector ${S[j + 1]}`;
      if (CITIES.has(C[end + 1])) { end += 1; name += `, ${titleCase(tokens[end].canon)}`; }
      return { id: null, value: name, hi: null, conf: 0.85, start, end, isNew: true, source: 'new' };
    }
  }

  // "<place> wali site", "<place> site pe"
  for (let i = 1; i < C.length; i++) {
    const marker = L.SITE_PRE.has(C[i]) || (L.SITE_WORDS.has(C[i]) && (L.LOCATIVE.has(C[i + 1]) || i === C.length - 1 || C[i + 1] === ','));
    if (!marker) continue;
    const parts = [];
    for (let j = i - 1; j >= 0 && parts.length < 3; j--) {
      const w = C[j];
      if (used.has(j) || w === ',' || L.POSSESSIVE.has(w) || L.HONORIFICS.has(w) || L.LOCATIVE.has(w) || L.FILLERS.has(w) || L.SITE_WORDS.has(w) || L.WORK_VERBS.has(w) || L.QUESTION.has(w)) break;
      if (isNumberWord(w) && !/^\d+$/.test(w)) break;
      parts.unshift(j);
    }
    if (parts.length) {
      const start = parts[0];
      const end = L.SITE_WORDS.has(C[i + 1]) ? i + 1 : i;
      const raws = parts.map((k) => tokens[k].raw);
      const isDev = raws.some(hasDevanagari);
      const value = isDev ? titleCase(parts.map((k) => tokens[k].canon).join(' ')) : titleCase(raws.join(' ').toLowerCase());
      return { id: null, value, hi: isDev ? raws.join(' ') : null, conf: 0.74, start, end, isNew: true, source: 'new' };
    }
  }
  return null;
}

function findWork(C, used) {
  let best = null;
  for (const [key, list] of Object.entries(L.WORK)) {
    for (const hit of L.findAll(C, list)) {
      if (!spanFree(used, hit.start, hit.end)) continue;
      if (!best || hit.start < best.start) best = { value: key, conf: 0.93, start: hit.start, end: hit.end, source: 'lexicon' };
    }
  }
  if (best) return best;
  for (let i = 0; i < C.length; i++) {
    if (used.has(i) || C[i].length < 6) continue;
    for (const [key, list] of Object.entries(L.WORK)) {
      for (const p of list) {
        if (p.length !== 1 || p[0].length < 6) continue;
        const sim = similarity(C[i], p[0]);
        if (sim >= 0.84 && (!best || sim > best.sim)) best = { value: key, conf: 0.72, sim, start: i, end: i, source: 'fuzzy' };
      }
    }
  }
  return best;
}

function classifyNumbers(numbers, C, ctx, used) {
  for (const n of numbers) {
    const next = C[n.end + 1];
    const next2 = C[n.end + 2];
    const prev = C[n.start - 1];
    if (!spanFree(used, n.start, n.end)) { n.kind = 'taken'; continue; }
    if (prev !== undefined && L.SITE_NUM_PREFIX.has(prev)) n.kind = 'sitenum';
    else if (next !== undefined && L.TIME_UNITS.has(next)) n.kind = 'time';
    else if (next !== undefined && L.HOUR_UNITS.has(next)) n.kind = 'hours';
    else if (next !== undefined && L.OVERTIME.has(next) && next2 !== undefined && L.HOUR_UNITS.has(next2)) n.kind = 'hours';
    else if ((next !== undefined && L.MONEY_UNITS.has(next)) || prev === 'rs') n.kind = 'money';
    else if (next !== undefined && L.DAY_UNITS.has(next)) n.kind = 'days';
    else if (n.value >= 50) n.kind = 'money';
    else if (ctx.expect === 'hours' && n.value > 0 && n.value <= 24) n.kind = 'hours';
    else if ((ctx.expect === 'wage_agreed' || ctx.expect === 'wage_paid') && n.value >= 0) n.kind = 'money';
    else n.kind = 'bare';
    if (n.kind === 'money' && n.value < 50 && !(ctx.expect || '').startsWith('wage')) n.kind = 'bare';
  }
}

function findHours(numbers, C, used) {
  // "8 baje se 6 baje tak" / "subah 9 se shaam 5 tak"
  for (let a = 0; a < numbers.length - 1; a++) {
    const n1 = numbers[a];
    const n2 = numbers[a + 1];
    if (n1.value > 12 || n2.value > 12 || n1.kind === 'taken' || n2.kind === 'taken') continue;
    const between = C.slice(n1.end + 1, n2.start);
    const after = C[n2.end + 1];
    const hasSe = between.some((w) => SE.has(w));
    const timeish = n1.kind === 'time' || n2.kind === 'time' || TAK.has(after) || TAK.has(C[n2.end + 2]);
    if (hasSe && timeish && between.length <= 3) {
      let h = n2.value - n1.value;
      if (h <= 0) h += 12;
      n1.kind = 'taken'; n2.kind = 'taken';
      return { value: h, conf: 0.88, start: n1.start, end: n2.end, source: 'range' };
    }
  }
  const mentions = numbers.filter((n) => n.kind === 'hours');
  if (mentions.length) {
    const near = (n) => C.slice(Math.max(0, n.start - 2), n.end + 3).some((w) => L.OVERTIME.has(w));
    const ot = mentions.filter(near);
    const base = mentions.filter((n) => !near(n));
    let value;
    if (ot.length && base.length) value = base[base.length - 1].value + ot.reduce((s, n) => s + n.value, 0);
    else value = mentions[mentions.length - 1].value;
    const last = mentions[mentions.length - 1];
    return { value, conf: last.colloquial ? 0.75 : last.words ? 0.9 : 0.95, start: mentions[0].start, end: last.end + 1, source: 'said' };
  }
  if (L.has(C, L.FULL_DAY)) return { value: 8, conf: 0.62, source: 'full_day' };
  if (L.has(C, L.HALF_DAY)) return { value: 4, conf: 0.62, source: 'half_day' };
  return null;
}

function findWages(numbers, C, ctx) {
  const cands = numbers.filter((n) => n.kind === 'money');
  const kw = [
    ...L.findAll(C, L.AGREED).map((h) => ({ ...h, label: 'agreed' })),
    ...L.findAll(C, L.PAID).map((h) => ({ ...h, label: 'paid' })),
    ...L.findAll(C, L.DUE).map((h) => ({ ...h, label: 'due' })),
  ];
  const out = {};
  // Which side do keywords sit on? "700 tay hua" (number first) vs "tay saat sau" (keyword first).
  let style = 'numFirst';
  if (cands.length) {
    const m0 = cands[0];
    const before = kw.some((k) => k.end < m0.start && m0.start - k.end <= 2);
    const after = kw.some((k) => k.start > m0.end && k.start - m0.end <= 3);
    if (before && !after) style = 'kwFirst';
  }
  const labelled = [];
  cands.forEach((n, idx) => {
    const prevBound = idx > 0 ? cands[idx - 1].end : -1;
    const nextBound = idx < cands.length - 1 ? cands[idx + 1].start : C.length;
    let bestLabel = null;
    let bestScore = 0;
    for (const k of kw) {
      let score = 0;
      if (k.start > n.end && k.start < nextBound && k.start - n.end <= 3) score = (style === 'numFirst' ? 1 : 0.7) / (k.start - n.end);
      else if (k.end < n.start && k.end > prevBound && n.start - k.end <= 3) score = (style === 'kwFirst' ? 1 : 0.7) / (n.start - k.end);
      if (score > bestScore) { bestScore = score; bestLabel = k.label; }
    }
    labelled.push({ n, label: bestLabel });
  });
  const conf = (n) => (n.colloquial ? 0.72 : n.words ? 0.9 : 0.95);
  for (const { n, label } of labelled) {
    if (label) out[label] = { value: n.value, conf: conf(n), start: n.start, end: n.end, source: 'keyword' };
  }
  // Numbers nobody claimed: use what we were asking for, else guess agreed-then-paid.
  const free = labelled.filter((x) => !x.label).map((x) => x.n);
  for (const n of free) {
    if (ctx.expect === 'wage_paid' && !out.paid) out.paid = { value: n.value, conf: conf(n), source: 'expected' };
    else if (ctx.expect === 'wage_agreed' && !out.agreed) out.agreed = { value: n.value, conf: conf(n), source: 'expected' };
    else if (!out.agreed) out.agreed = { value: n.value, conf: 0.6, source: 'guess' };
    else if (!out.paid) out.paid = { value: n.value, conf: 0.55, source: 'guess' };
  }
  if (!out.paid) {
    if (L.has(C, L.ZERO_PAID) || (ctx.expect === 'wage_paid' && /\b(kuch nahi|kuch nahin|kuch bhi nahi|nothing|jiro|zero|nahi|nahin|na)\b/.test(C.join(' ')) && !cands.length)) {
      out.paid = { value: 0, conf: 0.88, source: 'none_paid' };
    } else if (L.has(C, L.FULL_PAID) && out.agreed) {
      out.paid = { value: out.agreed.value, conf: 0.85, source: 'full_paid' };
    } else if (L.has(C, L.HALF_PAID) && out.agreed) {
      out.paid = { value: Math.round(out.agreed.value / 2), conf: 0.75, source: 'half_paid' };
    }
  }
  if (out.due) {
    if (out.agreed && !out.paid) out.paid = { value: Math.max(0, out.agreed.value - out.due.value), conf: 0.85, source: 'derived' };
    else if (out.paid && !out.agreed) out.agreed = { value: out.paid.value + out.due.value, conf: 0.82, source: 'derived' };
  }
  return out;
}

function detectYesNo(C) {
  const meaningful = C.filter((w) => w !== ',');
  if (!meaningful.length) return null;
  const head = meaningful.slice(0, 3);
  const startsWith = (list) => list.some((p) => p.every((w, k) => head[k] === w));
  if (startsWith(L.NO)) return 'no';
  if (startsWith(L.YES)) return 'yes';
  if (meaningful.length <= 4) {
    if (L.has(meaningful, L.NO.filter((p) => p[0] !== 'na'))) return 'no';
    if (L.has(meaningful, L.YES.filter((p) => !['ji', 'ha', 'karo', 'bana'].includes(p[0])))) return 'yes';
  }
  return null;
}

function pickChoice(C, choices = []) {
  if (!choices.length) return null;
  for (const w of C) if (ORDINALS.has(w) && ORDINALS.get(w) < choices.length) return { index: ORDINALS.get(w), conf: 0.85 };
  let best = null;
  choices.forEach((ch, index) => {
    const label = tokenize(ch.label).map((t) => t.canon).filter((w) => !L.HONORIFICS.has(w)).join(' ');
    const said = C.filter((w) => !L.HONORIFICS.has(w) && !L.FILLERS.has(w) && !L.YES.some((p) => p[0] === w)).join(' ');
    if (!label || !said) return;
    const s = said.includes(label) ? 1 : similarity(said, label);
    if (s >= 0.7 && (!best || s > best.score)) best = { index, conf: Math.min(0.95, s), score: s };
  });
  return best;
}

function extractLog(C, tokens, ctx, numbers) {
  const used = new Set();
  const slots = {};
  const exclude = new Set((ctx.workerNames || []).flatMap((n) => tokenize(n).map((t) => t.canon)));

  const date = extractDate(C, ctx.today, numbers);
  if (date) { slots.date = { value: date.value, conf: date.conf, source: 'said' }; mark(used, date.start, date.end); }

  const contractor = findContractor(C, tokens, ctx, used, exclude);
  if (contractor) { slots.contractor = contractor; mark(used, contractor.start, contractor.end); }

  const site = findSite(C, tokens, ctx, used);
  if (site) { slots.site = site; mark(used, site.start, site.end); }

  // Numbers inside the date/site spans are not hours or money.
  classifyNumbers(numbers, C, ctx, used);

  const work = findWork(C, used);
  if (work) slots.work_type = work;

  const hours = findHours(numbers, C, used);
  if (hours) slots.hours = hours;

  const wages = findWages(numbers, C, ctx);
  if (wages.agreed) slots.wage_agreed = wages.agreed;
  if (wages.paid) slots.wage_paid = wages.paid;

  // Answers to a direct question ("Kis site pe?" → "Laxmi Nagar")
  const content = tokens.filter((t, i) => !used.has(i) && !L.FILLERS.has(t.canon) && !L.LOCATIVE.has(t.canon) && t.canon !== ',' && !L.YES.some((p) => p.length === 1 && p[0] === t.canon));
  if (ctx.expect === 'site' && !slots.site && content.length && content.length <= 4 && !numbers.some((n) => n.kind === 'money' || n.kind === 'hours')) {
    const raws = content.filter((t) => !L.SITE_WORDS.has(t.canon) && !L.SITE_PRE.has(t.canon)).map((t) => t.raw);
    if (raws.length) {
      const isDev = raws.some(hasDevanagari);
      slots.site = { id: null, value: isDev ? titleCase(content.map((t) => t.canon).join(' ')) : titleCase(raws.join(' ').toLowerCase()), hi: isDev ? raws.join(' ') : null, conf: 0.72, isNew: true, source: 'answer' };
    }
  }
  if (ctx.expect === 'contractor' && !slots.contractor) {
    const name = content.find((t) => plausibleName(t.canon, exclude));
    if (name) {
      const idx = tokens.indexOf(name);
      slots.contractor = { id: null, ...displayName(tokens, idx, idx, 'ji'), conf: 0.7, isNew: true, source: 'answer' };
    }
  }
  if (ctx.expect === 'work_type' && !slots.work_type && content.length && content.length <= 4) {
    slots.work_type = { value: 'kaam', label: content.map((t) => t.raw).join(' '), conf: 0.7, source: 'answer' };
  }
  return slots;
}

function flagsFor(slots, today) {
  const flags = [];
  const unusual = (v) => v > 0 && (v < 200 || v > 2000);
  for (const f of ['wage_agreed', 'wage_paid']) {
    const v = slots[f]?.value;
    if (v === undefined || v === 0) continue;
    if (unusual(v)) {
      // 7000 for a day's work is almost always "saat sau" misheard as "saat hazaar"
      const suggestion = v > 2000 && v % 10 === 0 && !unusual(v / 10) ? v / 10 : null;
      flags.push({ code: 'wage_unusual', field: f, value: v, suggestion });
    }
  }
  const h = slots.hours?.value;
  if (h !== undefined && (h > 14 || h < 1)) flags.push({ code: 'hours_unusual', field: 'hours', value: h });
  if (slots.wage_agreed && slots.wage_paid && slots.wage_paid.value > slots.wage_agreed.value) flags.push({ code: 'paid_gt_agreed', field: 'wage_paid' });
  if (slots.date && today) {
    const diff = daysBetween(today, slots.date.value);
    if (diff > 0) flags.push({ code: 'future_date', field: 'date' });
    else if (diff < -60) flags.push({ code: 'old_date', field: 'date' });
  }
  return flags;
}

function splitJobs(C) {
  const hits = L.findAll(C, L.NEXT_JOB).filter((h) => h.start > 2 && h.end < C.length - 2);
  if (!hits.length) return null;
  const cut = hits[0];
  return [[0, cut.start - 1], [cut.end + 1, C.length - 1]];
}

export function understand(text, ctx = {}) {
  const t0 = performance.now();
  const today = ctx.today;
  const tokens = tokenize(text);
  const C = tokens.map((t) => t.canon);
  const result = { text, intent: 'unknown', yesNo: null, slots: {}, jobs: null, flags: [], missing: [], lowConf: [], engine: 'rules' };
  const done = () => {
    result.missing = REQUIRED.filter((f) => !result.slots[f]);
    result.lowConf = Object.entries(result.slots).filter(([, s]) => s.conf < LOW_CONF).map(([f]) => f);
    result.ms = Math.round((performance.now() - t0) * 10) / 10;
    for (const s of Object.values(result.slots)) { delete s.start; delete s.end; delete s.len; delete s.sim; }
    return result;
  };
  if (!C.filter((w) => w !== ',').length) { result.intent = 'empty'; return done(); }

  result.yesNo = detectYesNo(C);
  if (ctx.expect === 'choice') {
    const choice = pickChoice(C, ctx.choices);
    if (choice) { result.intent = 'choice'; result.choice = choice; return done(); }
  }

  const numbers = extractNumbers(C);
  const jobsSpans = ctx.expect ? null : splitJobs(C);
  let slots;
  if (jobsSpans) {
    const parts = jobsSpans.map(([a, b]) => {
      const sub = C.slice(a, b + 1);
      return extractLog(sub, tokens.slice(a, b + 1), ctx, extractNumbers(sub));
    });
    if (parts.every((p) => p.site || p.contractor)) {
      const shared = extractDate(C, today, numbers);
      for (const p of parts) if (!p.date && shared) p.date = { value: shared.value, conf: shared.conf, source: 'said' };
      result.jobs = parts;
      slots = parts[0];
    }
  }
  if (!slots) slots = extractLog(C, tokens, ctx, numbers);

  const logSignal = ['site', 'contractor', 'hours', 'wage_agreed', 'wage_paid', 'work_type'].some((f) => slots[f]) || C.some((w) => L.WORK_VERBS.has(w));
  const question = C.some((w) => L.QUESTION.has(w));

  if (L.has(C, L.STOP) && C.length <= 4) result.intent = 'stop';
  else if (L.has(C, L.NO_WORK) && !slots.hours && !slots.wage_agreed) result.intent = 'no_work';
  else if (L.has(C, L.COMPLAINT)) result.intent = 'complaint';
  else if (L.has(C, L.DELETE) && C.length <= 8 && !slots.hours && !slots.wage_agreed) result.intent = 'delete';
  else if (L.has(C, L.DAYS_QUERY)) result.intent = 'days';
  else if (L.has(C, L.CERTIFICATE) && !(slots.hours || slots.wage_agreed)) result.intent = 'certificate';
  else if ((question && L.has(C, L.DUES_WORDS) && !slots.hours) || (L.has(C, L.HISAB) && !slots.hours && !slots.wage_agreed)) result.intent = 'query_dues';
  else if (L.has(C, L.REPEAT) && C.length <= 5) result.intent = 'repeat';
  else if (L.has(C, L.HELP) && C.length <= 6 && !logSignal) result.intent = 'help';
  else if (logSignal || (ctx.expect && Object.keys(slots).some((f) => f !== 'date'))) result.intent = result.yesNo === 'no' ? 'correction' : 'log';
  else if (result.yesNo) result.intent = result.yesNo;

  if (['log', 'correction'].includes(result.intent)) {
    if (!slots.date && result.intent === 'log' && !ctx.expect) slots.date = { value: today, conf: 0.8, source: 'default' };
    result.slots = slots;
    result.flags = flagsFor(slots, today);
  } else if (['query_dues', 'complaint'].includes(result.intent) && slots.contractor) {
    result.slots = { contractor: slots.contractor };
  } else if (result.intent === 'delete' && slots.date) {
    result.slots = { date: slots.date };
  }
  return done();
}

// Apply a parsed correction/answer onto a draft entry: only the fields that were said change.
export function mergeDraft(draft, slots) {
  const next = { ...draft };
  const changed = [];
  for (const f of LOG_FIELDS) {
    if (!slots[f]) continue;
    if (f === 'date' && slots[f].source === 'default' && draft.date) continue;
    const before = draft[f]?.value;
    next[f] = slots[f];
    if (before !== slots[f].value) changed.push(f);
  }
  return { draft: next, changed };
}

export { addDays };

// Recompute derived fields after slots change (e.g. after merging in the LLM's reading).
export function refresh(result, today) {
  if (['log', 'correction'].includes(result.intent) && !result.slots.date && result.intent === 'log') {
    result.slots.date = { value: today, conf: 0.8, source: 'default' };
  }
  result.missing = REQUIRED.filter((f) => !result.slots[f]);
  result.lowConf = Object.entries(result.slots).filter(([, s]) => s.conf < LOW_CONF).map(([f]) => f);
  if (['log', 'correction'].includes(result.intent)) result.flags = flagsFor(result.slots, today);
  return result;
}
