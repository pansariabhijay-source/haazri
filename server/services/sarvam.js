// Sarvam AI — Indian-language speech-to-text (Saaras) and text-to-speech (Bulbul).
// Optional: without SARVAM_API_KEY the browser's own speech engine is used instead.
import { createHash } from 'node:crypto';

const BASE = 'https://api.sarvam.ai';
const key = () => process.env.SARVAM_API_KEY?.trim() || '';

export const sarvamReady = () => Boolean(key());

export const sarvamConfig = () => ({
  sttModel: process.env.SARVAM_STT_MODEL || 'saaras:v4',
  ttsModel: process.env.SARVAM_TTS_MODEL || 'bulbul:v3',
  speaker: process.env.SARVAM_TTS_SPEAKER || 'shubh',
});

const EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };

export class SarvamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function call(path, init) {
  const res = await fetch(BASE + path, { ...init, signal: AbortSignal.timeout(20000) });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j?.error?.message || msg; } catch { /* not JSON */ }
    throw new SarvamError(res.status, `Sarvam ${path}: ${msg}`);
  }
  return res.json();
}

// keyterms bias recognition toward names this worker actually uses ("Gupta ji", "Sector 62").
export async function transcribe(audio, mime = 'audio/webm', { language = 'hi-IN', keyterms = [] } = {}) {
  if (!sarvamReady()) throw new SarvamError(503, 'SARVAM_API_KEY not set');
  const cfg = sarvamConfig();
  const base = mime.split(';')[0].trim();
  const form = new FormData();
  form.append('file', new Blob([audio], { type: base }), `speech.${EXT[base] || 'webm'}`);
  form.append('model', cfg.sttModel);
  form.append('mode', 'transcribe');
  form.append('language_code', language || 'unknown');
  const terms = [...new Set(keyterms.filter(Boolean).map((t) => String(t).slice(0, 64)))].slice(0, 50);
  if (terms.length && cfg.sttModel === 'saaras:v4') form.append('keyterms', JSON.stringify(terms));
  const t0 = Date.now();
  const j = await call('/speech-to-text', { method: 'POST', headers: { 'api-subscription-key': key() }, body: form });
  return { transcript: j.transcript || '', language: j.language_code || language, requestId: j.request_id || null, ms: Date.now() - t0, engine: `sarvam:${cfg.sttModel}` };
}

// Prompts repeat a lot ("Sahi hai?"), so audio is cached in memory: repeated lines cost nothing.
const ttsCache = new Map();
const TTS_CACHE_MAX = 300;

export async function speak(text, { language = 'hi-IN', pace = 0.95 } = {}) {
  if (!sarvamReady()) throw new SarvamError(503, 'SARVAM_API_KEY not set');
  const cfg = sarvamConfig();
  const clean = String(text).slice(0, 1500);
  const cacheKey = createHash('sha1').update(`${cfg.ttsModel}|${cfg.speaker}|${language}|${pace}|${clean}`).digest('hex');
  if (ttsCache.has(cacheKey)) return { audio: ttsCache.get(cacheKey), cached: true };
  const j = await call('/text-to-speech', {
    method: 'POST',
    headers: { 'api-subscription-key': key(), 'content-type': 'application/json' },
    body: JSON.stringify({ text: clean, language_code: language, model: cfg.ttsModel, speaker: cfg.speaker, pace }),
  });
  const audio = Buffer.from(j.audios?.[0] || '', 'base64');
  if (!audio.length) throw new SarvamError(502, 'Sarvam returned no audio');
  if (ttsCache.size >= TTS_CACHE_MAX) ttsCache.delete(ttsCache.keys().next().value);
  ttsCache.set(cacheKey, audio);
  return { audio, cached: false };
}
