// Optional safety net: when the rules engine is unsure, ask Claude to read the sentence.
// Without ANTHROPIC_API_KEY this is never called and everything still works offline.
import Anthropic from '@anthropic-ai/sdk';
import { addDays } from '../../shared/hindi.js';

export const LLM_MODEL = process.env.HAAZRI_LLM_MODEL || 'claude-opus-5-5';
export const llmReady = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

let client = null;
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim(), timeout: 12000, maxRetries: 1 }));

const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const WORK_KEYS = ['shuttering', 'chinai', 'plaster', 'dhalai', 'sariya', 'tile', 'putai', 'khudai', 'beldari', 'plumbing', 'bijli', 'welding', 'badhai', 'safai', 'kaam'];
const CONF = { type: 'object', additionalProperties: false, required: ['date', 'site', 'contractor', 'work_type', 'hours', 'wage_agreed', 'wage_paid'],
  properties: Object.fromEntries(['date', 'site', 'contractor', 'work_type', 'hours', 'wage_agreed', 'wage_paid'].map((k) => [k, { type: 'number' }])) };

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'date_offset_days', 'contractor_id', 'contractor_name', 'site_id', 'site_name', 'work_type', 'hours', 'wage_agreed', 'wage_paid', 'confidence'],
  properties: {
    intent: { type: 'string', enum: ['log', 'correction', 'query_dues', 'complaint', 'certificate', 'days', 'delete', 'no_work', 'yes', 'no', 'unknown'] },
    date_offset_days: nullable({ type: 'integer' }),
    contractor_id: nullable({ type: 'string' }),
    contractor_name: nullable({ type: 'string' }),
    site_id: nullable({ type: 'string' }),
    site_name: nullable({ type: 'string' }),
    work_type: nullable({ type: 'string', enum: WORK_KEYS }),
    hours: nullable({ type: 'number' }),
    wage_agreed: nullable({ type: 'integer' }),
    wage_paid: nullable({ type: 'integer' }),
    confidence: CONF,
  },
};

const SYSTEM = `You read one spoken sentence from a daily-wage construction worker in India and extract a work-log entry.
The sentence comes from speech recognition: it may be Devanagari, Hinglish, Bhojpuri, Maithili, Awadhi or English, unpunctuated, with misheard words.
Fields: the date worked (as an offset in days from today: 0 today, -1 "kal"/yesterday, -2 "parson"), the contractor (thekedar), the site, the kind of work, hours worked, the daily wage agreed ("tay", "rate", "dihadi") and the amount actually paid that day ("mila", "diye", "haath mein"). "300 baaki" means agreed minus paid is 300.
Hindi money words: "saat sau" = 700, "saadhe saat sau" = 750, "dedh hazaar" = 1500, "satrah sau pachaas" = 1750. "kuch nahi mila" means paid 0. "pura mila" means paid = agreed.
Match the contractor and site to the known lists below and return their id when it is clearly the same one; otherwise return null id and the name as spoken.
Intent: "log" for a workday report, "correction" if the sentence starts with no/nahi and fixes a value, "query_dues" for questions about money owed, "complaint" for shikayat, "certificate" for the 90-day certificate, "days" for how many days are verified, "delete" to remove an entry, "no_work" if they found no work, "yes"/"no" for a bare answer.
Use null for anything not said. Confidence is 0 to 1 per field; use 0 for fields that are null. Never invent values.`;

export async function llmUnderstand(text, ctx) {
  const lists = {
    contractors: (ctx.contractors || []).map((c) => ({ id: c.id, name: c.name, aliases: c.aliases })),
    sites: (ctx.sites || []).map((s) => ({ id: s.id, name: s.name, aliases: s.aliases })),
  };
  const t0 = Date.now();
  const response = await getClient().beta.messages.create({
    model: LLM_MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [{ type: 'text', text: SYSTEM }, { type: 'text', text: `Known contractors and sites:\n${JSON.stringify(lists)}` }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: `Today is ${ctx.today}.${ctx.expect ? ` We just asked the worker for: ${ctx.expect}.` : ''}\nSentence: """${String(text).slice(0, 600)}"""` }],
  });
  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
  const block = response.content.find((b) => b.type === 'text');
  if (!block) return null;
  const j = JSON.parse(block.text);
  const cap = (c) => Math.min(0.88, Math.max(0, Number(c) || 0));
  const slots = {};
  if (j.date_offset_days !== null && j.date_offset_days !== undefined) slots.date = { value: addDays(ctx.today, j.date_offset_days), conf: cap(j.confidence.date), source: 'llm' };
  if (j.contractor_id || j.contractor_name) {
    const known = (ctx.contractors || []).find((c) => c.id === j.contractor_id);
    slots.contractor = { id: known?.id || null, value: known?.name || j.contractor_name, hi: known?.name_hi || null, conf: cap(j.confidence.contractor), isNew: !known, source: 'llm' };
  }
  if (j.site_id || j.site_name) {
    const known = (ctx.sites || []).find((s) => s.id === j.site_id);
    slots.site = { id: known?.id || null, value: known?.name || j.site_name, hi: known?.name_hi || null, conf: cap(j.confidence.site), isNew: !known, source: 'llm' };
  }
  if (j.work_type) slots.work_type = { value: j.work_type, conf: cap(j.confidence.work_type), source: 'llm' };
  for (const f of ['hours', 'wage_agreed', 'wage_paid']) if (j[f] !== null && j[f] !== undefined) slots[f] = { value: j[f], conf: cap(j.confidence[f]), source: 'llm' };
  return { intent: j.intent, slots, ms: Date.now() - t0, model: response.model };
}

// Rules first; the LLM only fills gaps the rules were unsure about.
export function shouldEscalate(rules) {
  if (rules.intent === 'empty' || rules.intent === 'choice') return false;
  if (rules.intent === 'unknown') return true;
  if (['log', 'correction'].includes(rules.intent)) return rules.lowConf.length > 0 || rules.missing.length >= 2 || rules.flags.some((f) => f.code === 'wage_unusual');
  return false;
}

export function mergeResults(rules, llm) {
  const out = { ...rules, slots: { ...rules.slots }, engine: 'rules+llm', llm: { model: llm.model, ms: llm.ms } };
  if (rules.intent === 'unknown' && llm.intent) out.intent = llm.intent;
  for (const [f, s] of Object.entries(llm.slots)) {
    const mine = out.slots[f];
    if (!mine || (mine.conf < 0.85 && s.conf > mine.conf)) out.slots[f] = s;
  }
  return out;
}
