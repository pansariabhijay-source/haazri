// Speech in and out.
//   Listening: Sarvam Saaras (if the server has SARVAM_API_KEY) via MediaRecorder + our own end-of-speech
//              detection, otherwise the browser's Web Speech API (free, no key).
//   Speaking:  Sarvam Bulbul (if keyed), otherwise speechSynthesis with a Hindi voice, otherwise roman Hindi.
import { api } from './api.js';
import { numberWords } from '/shared/hindi.js';

export class VoiceError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Read digits as words so every voice says "सात सौ", not "seven zero zero".
export const speakable = (text, script) => text.replace(/₹\s?/g, '').replace(/\d[\d,]*/g, (m) => numberWords(Number(m.replace(/,/g, '')), script));

export class Voice {
  constructor(config) {
    this.sarvam = Boolean(config?.sarvam?.ready);
    this.lang = 'hi-IN';
    this.muted = false;
    this.listening = false;
    this.speaking = false;
    this.workerId = 'w_ramesh';
    this.rec = null;
    this.audio = null;
    this.mediaStop = null;
    this.hiVoice = null;
    this.fallbackVoice = null;
    this.voicesReady = this.loadVoices();
  }

  get sttEngine() {
    // After a Sarvam failure we switch to the browser's recogniser for the rest of the session.
    if (this.sarvam && !this.sarvamDown && navigator.mediaDevices?.getUserMedia && window.MediaRecorder) return 'sarvam';
    if (SR) return 'browser';
    return 'none';
  }

  get ttsEngine() {
    if (this.sarvam) return 'sarvam';
    if (this.hiVoice) return `browser (${this.hiVoice.name})`;
    if ('speechSynthesis' in window) return 'browser (no Hindi voice: roman Hindi)';
    return 'none';
  }

  async loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const pick = () => {
      const voices = speechSynthesis.getVoices();
      const hi = voices.filter((v) => /^hi(-|_|$)/i.test(v.lang));
      this.hiVoice = hi.find((v) => /google/i.test(v.name)) || hi.find((v) => /lekha|swara|kalpana|madhur|neerja/i.test(v.name)) || hi[0] || null;
      this.fallbackVoice = voices.find((v) => /en[-_]IN/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || voices[0] || null;
      return voices.length;
    };
    if (pick()) return;
    await new Promise((resolve) => {
      speechSynthesis.addEventListener('voiceschanged', () => { pick(); resolve(); }, { once: true });
      setTimeout(resolve, 1500);
    });
  }

  stop() {
    this.stopSpeaking();
    this.stopListening(true);
  }

  stopSpeaking() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (this.audio) { this.audio.pause(); this.audio.dispatchEvent(new Event('ended')); this.audio = null; }
    this.speaking = false;
  }

  stopListening(abort = false) {
    if (this.rec) { try { abort ? this.rec.abort() : this.rec.stop(); } catch { /* already stopped */ } }
    if (this.mediaStop) this.mediaStop(abort);
  }

  // line = { hi, rom, en }. Resolves when speech has finished (or immediately when muted).
  async speak(line, { pace = 0.95 } = {}) {
    if (this.muted || !line) { await sleep(250); return; }
    this.stopSpeaking();
    this.speaking = true;
    try {
      if (this.sarvam) {
        try { await this.speakSarvam(line, pace); return; } catch { /* fall back to the browser voice */ }
      }
      await this.speakBrowser(line, pace);
    } finally {
      this.speaking = false;
    }
  }

  async speakSarvam(line, pace) {
    const res = await api.tts(speakable(line.hi, 'hi'), pace);
    const url = URL.createObjectURL(await res.blob());
    const audio = new Audio(url);
    this.audio = audio;
    await new Promise((resolve) => {
      audio.addEventListener('ended', resolve, { once: true });
      audio.addEventListener('error', resolve, { once: true });
      audio.play().catch(resolve);
    });
    URL.revokeObjectURL(url);
  }

  async speakBrowser(line, pace) {
    if (!('speechSynthesis' in window)) { await sleep(300); return; }
    await this.voicesReady;
    const useHindi = Boolean(this.hiVoice);
    const text = useHindi ? speakable(line.hi, 'hi') : speakable(line.rom || line.en || line.hi, 'rom');
    // Chrome cuts long utterances off, so speak sentence by sentence.
    const parts = text.split(/(?<=[।?!.])\s+/).filter(Boolean);
    for (const part of parts) {
      if (!this.speaking) return;
      await new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(part);
        if (useHindi) { u.voice = this.hiVoice; u.lang = this.hiVoice.lang; } else if (this.fallbackVoice) { u.voice = this.fallbackVoice; u.lang = this.fallbackVoice.lang; }
        u.rate = pace;
        const done = () => { clearTimeout(t); resolve(); };
        const t = setTimeout(done, 1500 + part.length * 110); // never hang if 'end' doesn't fire
        u.onend = done;
        u.onerror = done;
        speechSynthesis.speak(u);
      });
    }
  }

  // Resolves { text, engine, confidence }. Rejects VoiceError with code:
  // no-speech | not-allowed | network | unsupported | aborted | no-match | stt-failed
  async listen({ onInterim, onLevel, onPhase, silenceMs = 6000, maxMs = 15000 } = {}) {
    this.stopSpeaking();
    const engine = this.sttEngine;
    if (engine === 'none') throw new VoiceError('unsupported', 'This browser cannot recognise speech');
    this.listening = true;
    try {
      return engine === 'sarvam'
        ? await this.listenSarvam({ onLevel, onPhase, silenceMs, maxMs })
        : await this.listenBrowser({ onInterim, silenceMs, maxMs });
    } finally {
      this.listening = false;
      this.rec = null;
      this.mediaStop = null;
    }
  }

  listenBrowser({ onInterim, silenceMs, maxMs }) {
    return new Promise((resolve, reject) => {
      const rec = new SR();
      this.rec = rec;
      rec.lang = this.lang;
      rec.interimResults = true;
      rec.continuous = true; // a pause mid-sentence shouldn't end the turn; we end it ourselves
      rec.maxAlternatives = 1;
      let finalText = '';
      let confidence = null;
      let heard = false;
      let aborted = false;
      let errorCode = null;
      let endTimer = null;
      const silenceTimer = setTimeout(() => { if (!heard) { errorCode = 'no-speech'; rec.abort(); } }, silenceMs);
      const hardStop = setTimeout(() => rec.stop(), maxMs);
      rec.onspeechstart = () => { heard = true; };
      rec.onresult = (e) => {
        heard = true;
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) { finalText += ` ${r[0].transcript}`; confidence = r[0].confidence; } else interim += r[0].transcript;
        }
        onInterim?.((finalText + ' ' + interim).trim());
        clearTimeout(endTimer);
        endTimer = setTimeout(() => rec.stop(), 1700); // ~1.7 s of quiet ends the turn
      };
      rec.onerror = (e) => {
        if (e.error === 'aborted') { aborted = true; return; }
        errorCode = { 'no-speech': 'no-speech', 'audio-capture': 'not-allowed', 'not-allowed': 'not-allowed', 'service-not-allowed': 'not-allowed', network: 'network', 'language-not-supported': 'unsupported' }[e.error] || 'stt-failed';
      };
      rec.onend = () => {
        clearTimeout(silenceTimer); clearTimeout(hardStop); clearTimeout(endTimer);
        const text = finalText.trim();
        if (text) resolve({ text, engine: `browser:${rec.lang}`, confidence });
        else if (errorCode) reject(new VoiceError(errorCode));
        else if (aborted) reject(new VoiceError('aborted'));
        else reject(new VoiceError(heard ? 'no-match' : 'no-speech'));
      };
      try { rec.start(); } catch { reject(new VoiceError('stt-failed')); }
    });
  }

  async listenSarvam({ onLevel, onPhase, silenceMs, maxMs }) {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      throw new VoiceError('not-allowed');
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);

    const result = await new Promise((resolve, reject) => {
      let aborted = false;
      let heard = false;
      let lastLoud = performance.now();
      const started = performance.now();
      let floor = 0.01;
      const finish = (abort) => {
        aborted = Boolean(abort);
        clearInterval(timer);
        if (recorder.state !== 'inactive') recorder.stop();
      };
      this.mediaStop = finish;
      const timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const x of buf) sum += x * x;
        const rms = Math.sqrt(sum / buf.length);
        const t = performance.now() - started;
        if (t < 300) floor = Math.max(floor, rms); // learn the room's noise level first
        const threshold = Math.max(0.02, floor * 2.5);
        onLevel?.(Math.min(1, rms / (threshold * 3)));
        if (rms > threshold) { heard = true; lastLoud = performance.now(); }
        if (!heard && t > silenceMs) finish();
        if (heard && performance.now() - lastLoud > 1500) finish();
        if (t > maxMs) finish();
      }, 80);
      recorder.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        ctx.close();
        if (aborted) return reject(new VoiceError('aborted'));
        if (!heard) return reject(new VoiceError('no-speech'));
        resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }));
      };
      recorder.start(250);
    });
    onPhase?.('uploading');
    try {
      const r = await api.stt(result, this.lang, this.workerId);
      if (!r.transcript?.trim()) throw new VoiceError('no-match');
      return { text: r.transcript.trim(), engine: r.engine || 'sarvam', confidence: null };
    } catch (err) {
      if (err instanceof VoiceError && err.code === 'no-match') throw err;
      if (SR) this.sarvamDown = true; // fall back to browser speech from the next turn
      throw new VoiceError(err.status === 503 ? 'stt-failed' : 'network', err.message);
    }
  }
}
