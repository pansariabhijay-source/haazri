// Reviewer console: lets anyone — including judges who don't speak Hindi — drive the voice flow
// with real sample utterances, and shows exactly what the understanding engine extracted.
import { html, esc, rupees } from './ui.js';

const SAMPLES = [
  { tag: '① Demo line · Hinglish', text: 'Aaj Gupta ji ki Sector 62 wali site pe shuttering kiya, 8 ghante. 700 tay hua tha, 400 mile.', star: true },
  { tag: '② Then say yes', text: 'haan' },
  { tag: 'Devanagari, numbers as words (how Chrome hears Hindi)', text: 'आज गुप्ता जी की सेक्टर बासठ वाली साइट पे आठ घंटे शटरिंग किया, सात सौ तय था, चार सौ मिले' },
  { tag: 'Bhojpuri', text: 'Aaju Gupta ji ke Sector 62 wala site pe shuttering kailin, aath ghanta. Saat sau tay bhail rahe, chaar sau milal.' },
  { tag: 'English', text: "Today I did shuttering at Gupta ji's Sector 62 site, 8 hours, agreed 700, got 400" },
  { tag: 'Correction during read-back', text: 'Nahi, chhe sau tay tha' },
  { tag: 'Misheard amount (7000?)', text: 'Gupta ji, Sector 62, 8 ghante, saat hazaar tay, chaar sau mile' },
  { tag: 'Near-miss name (Gupt?)', text: 'Gupt ji ki sector 62 wali site, aath ghante, 700 tay, 400 mile' },
  { tag: 'Missing details → follow-up questions', text: 'Aaj Gupta ji ke yahan kaam kiya' },
  { tag: 'Ask dues', text: 'Gupta ji pe kitna baaki hai?' },
  { tag: 'Complaint', text: 'Gupta ji ki shikayat karo' },
  { tag: 'Certificate', text: 'Certificate bana do' },
  { tag: 'Two jobs in one sentence', text: 'Subah Gupta ji ki Sector 62 site pe 4 ghante kaam kiya 350 tay 350 mile, phir Sharma ji ki Laxmi Nagar wali site pe 4 ghante 350 tay 350 mile' },
];

const FIELD_LABEL = { date: 'date', site: 'site', contractor: 'contractor', work_type: 'work', hours: 'hours', wage_agreed: 'agreed ₹', wage_paid: 'paid ₹' };

export class ReviewerConsole {
  constructor(app, el) {
    this.app = app;
    this.el = el;
    this.last = null;
    this.lastEngine = null;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-sample]');
      if (b) { this.el.classList.remove('open'); this.app.convo.inject(SAMPLES[Number(b.dataset.sample)].text, 'demo'); }
      const l = e.target.closest('[data-lang]');
      if (l) { this.app.voice.lang = l.dataset.lang; try { localStorage.setItem('haazri.lang', l.dataset.lang); } catch { /* ignore */ } this.render(); }
    });
  }

  showResult(r, engine) {
    this.last = r;
    this.lastEngine = engine;
    this.renderInspect();
  }

  renderInspect() {
    const box = this.el.querySelector('#inspect');
    if (!box) return;
    const r = this.last;
    if (!r) { box.innerHTML = '<div class="head">Waiting for speech…</div><div style="color:#9aa1ad">Tap the green mic, or click a sample. Every utterance is parsed here: intent, each field with its confidence, and which engine read it.</div>'; return; }
    const val = (f, s) => {
      if (f === 'site' || f === 'contractor') return `${s.value}${s.id ? '' : ' (new)'}`;
      if (f === 'wage_agreed' || f === 'wage_paid') return rupees(s.value);
      return String(s.value);
    };
    const lines = Object.entries(r.slots || {}).map(([f, s]) => html`<div class="ln"><span class="k">${FIELD_LABEL[f] || f}</span><span class="v" title="${s.source}">${val(f, s)} <span style="color:#9aa1ad">· ${s.source}</span></span>
      <span class="bar ${s.conf < 0.7 ? 'low' : ''}" title="confidence ${s.conf}"><i style="width:${Math.round(s.conf * 100)}%"></i></span></div>`);
    box.innerHTML = String(html`<div class="head">intent: ${r.intent}${r.yesNo ? ` · ${r.yesNo}` : ''} · ${r.engine}${r.llm ? ` (${r.llm.model}, ${r.llm.ms} ms)` : ''} · ${r.ms} ms</div>
      <div style="color:#9aa1ad;margin-bottom:6px">heard (${esc(this.lastEngine)}): “${r.text}”</div>
      ${lines.length ? lines : html`<div style="color:#9aa1ad">no work-log fields</div>`}
      ${r.missing?.length && ['log', 'correction'].includes(r.intent) ? html`<div class="note">missing → will ask: ${r.missing.join(', ')}</div>` : ''}
      ${r.lowConf?.length ? html`<div class="note">unsure → will double-check: ${r.lowConf.join(', ')}</div>` : ''}
      ${r.flags?.length ? html`<div class="note">sanity flags: ${r.flags.map((f) => f.code + (f.suggestion ? ` (did you mean ${f.suggestion}?)` : '')).join(', ')}</div>` : ''}
      ${r.jobs ? html`<div class="note">${r.jobs.length} jobs found → ${r.jobs.length} entries</div>` : ''}
      ${r.llmError ? html`<div class="note">LLM fallback failed, rules result used: ${r.llmError}</div>` : ''}`);
  }

  render() {
    const { app } = this;
    const cfg = app.config;
    const v = app.voice;
    const s = app.state?.summary;
    const stt = v.sttEngine === 'sarvam' ? `Sarvam ${cfg.sarvam.sttModel}` : v.sttEngine === 'browser' ? `Browser Web Speech (${v.lang})` : 'Not supported here — use typing/buttons';
    this.el.innerHTML = String(html`<div class="con">
      <button class="icon-btn only-mobile close-console" data-action="close-console" aria-label="Close">✕</button>
      <h2>Reviewer console</h2>
      <p class="lede">Haazri is for a mason like Ramesh who can barely read: he speaks for 15 seconds after work, and his co-workers' logs verify his. <b>Ramesh has ${s ? s.pakka : '…'} verified days</b>; Suresh and Mohan already logged today at Gupta ji's site.</p>
      <h3>Try the core flow (60 seconds)</h3>
      <ol>
        <li>Tap the green 🎙️ and say the demo line (in Hindi or English), <b>or click sample ①</b>.</li>
        <li>Haazri reads it back. Say "haan" (or click ②, or tap ✅).</li>
        <li>Watch the day turn <b>Pakka</b>, the ring cross <b>89 → 90</b>, and the 90-day certificate get offered. Say "haan" again.</li>
      </ol>
      <h3>Sample utterances — click to "speak" them</h3>
      <div class="samples">${SAMPLES.map((x, i) => html`<button class="sample ${x.star ? 'star' : ''}" data-sample="${i}"><span class="tag">${x.tag}</span><span class="txt">${x.text}</span></button>`)}</div>
      <h3>What Haazri understood</h3>
      <div class="inspect" id="inspect"></div>
      <h3>Speech language</h3>
      <div class="seg"><button data-lang="hi-IN" class="${v.lang === 'hi-IN' ? 'on' : ''}">हिंदी hi-IN</button><button data-lang="en-IN" class="${v.lang === 'en-IN' ? 'on' : ''}">English en-IN</button></div>
      <div class="en" style="margin-top:4px">hi-IN also understands Hinglish and Bhojpuri-accented Hindi. Choose en-IN if you'll speak English.</div>
      <h3>System</h3>
      <div class="status-list">
        <div><span><span class="dot ${v.sttEngine !== 'none' ? 'ok' : 'off'}"></span>Speech in</span><span>${stt}</span></div>
        <div><span><span class="dot ${v.ttsEngine !== 'none' ? 'ok' : 'off'}"></span>Voice out</span><span>${v.sarvam ? `Sarvam ${cfg.sarvam.ttsModel} (${cfg.sarvam.speaker})` : v.ttsEngine}</span></div>
        <div><span><span class="dot ok"></span>Understanding</span><span>Rules engine (offline, ~1 ms)${cfg.llm.ready ? ` + ${cfg.llm.model} when unsure` : ''}</span></div>
        <div><span><span class="dot ${cfg.sarvam.ready ? 'ok' : 'off'}"></span>SARVAM_API_KEY</span><span>${cfg.sarvam.ready ? 'set' : 'key not set (optional)'}</span></div>
        <div><span><span class="dot ${cfg.llm.ready ? 'ok' : 'off'}"></span>ANTHROPIC_API_KEY</span><span>${cfg.llm.ready ? 'set' : 'key not set (optional)'}</span></div>
        <div><span><span class="dot ok"></span>Record</span><span>SQLite + SHA-256 hash chain</span></div>
      </div>
      <h3>Other views</h3>
      <div class="links">
        <a class="btn ghost sm" href="/helper" data-link>Helper desk (NGO) →</a>
        <a class="btn ghost sm" href="/certificate" data-link>Certificate →</a>
        <a class="btn ghost sm" href="/hisaab" data-link>Dues →</a>
      </div>
      <p class="en" style="margin-top:14px">Demo data re-seeds daily (DEMO_MODE=on). Reset anytime from the helper desk. Built voice-first with Wispr Flow.</p>
    </div>`);
    this.renderInspect();
  }
}
