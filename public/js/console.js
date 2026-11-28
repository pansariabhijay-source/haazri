// Reviewer console: lets anyone — including judges who don't speak Hindi — drive the voice flow
// with real sample utterances, and shows exactly what the understanding engine extracted.
import { html, esc, rupees, ic } from './ui.js';

const SAMPLES = [
  { tag: '① Demo line · Hinglish', text: 'Aaj Gupta ji ki Sector 62 wali site pe shuttering kiya, 8 ghante. 700 tay hua tha, 400 mile.', star: true },
  { tag: '② Then say yes', text: 'haan' },
  { tag: 'Correction', text: 'Nahi, chhe sau tay tha' },
  { tag: 'Devanagari, numbers as words', text: 'आज गुप्ता जी की सेक्टर बासठ वाली साइट पे आठ घंटे शटरिंग किया, सात सौ तय था, चार सौ मिले', wide: true },
  { tag: 'Bhojpuri', text: 'Aaju Gupta ji ke Sector 62 wala site pe shuttering kailin, aath ghanta. Saat sau tay bhail rahe, chaar sau milal.', wide: true },
  { tag: 'English', text: "Today I did shuttering at Gupta ji's Sector 62 site, 8 hours, agreed 700, got 400", wide: true },
  { tag: 'Misheard amount', text: 'Gupta ji, Sector 62, 8 ghante, saat hazaar tay, chaar sau mile' },
  { tag: 'Near-miss name', text: 'Gupt ji ki sector 62 wali site, aath ghante, 700 tay, 400 mile' },
  { tag: 'Missing details', text: 'Aaj Gupta ji ke yahan kaam kiya' },
  { tag: 'Ask dues', text: 'Gupta ji pe kitna baaki hai?' },
  { tag: 'Complaint', text: 'Gupta ji ki shikayat karo' },
  { tag: 'Certificate', text: 'Certificate bana do' },
  { tag: 'Two jobs, one sentence', text: 'Subah Gupta ji ki Sector 62 site pe 4 ghante kaam kiya 350 tay 350 mile, phir Sharma ji ki Laxmi Nagar wali site pe 4 ghante 350 tay 350 mile', wide: true },
];

const FIELD_LABEL = { date: 'date', site: 'site', contractor: 'contractor', work_type: 'work', hours: 'hours', wage_agreed: 'agreed', wage_paid: 'paid' };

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
    if (!r) { box.innerHTML = '<div class="head">Waiting for speech…</div><div class="heard">Tap the mic or click a sample. Each sentence is parsed here: the intent, every field with its confidence, and which engine read it.</div>'; return; }
    const val = (f, s) => {
      if (f === 'site' || f === 'contractor') return html`${s.value}${s.id ? '' : html` <em>new</em>`}`;
      if (f === 'wage_agreed' || f === 'wage_paid') return rupees(s.value);
      return String(s.value);
    };
    const lines = Object.entries(r.slots || {}).map(([f, s]) => html`<div class="ln"><span class="k">${FIELD_LABEL[f] || f}</span><span class="v" title="${s.source}">${val(f, s)} <em>${s.source}</em></span>
      <span class="cbar ${s.conf < 0.7 ? 'low' : ''}" title="confidence ${s.conf}"><i style="width:${Math.round(s.conf * 100)}%"></i></span></div>`);
    box.innerHTML = String(html`<div class="head">${r.intent}${r.yesNo ? ` · ${r.yesNo}` : ''} · ${r.engine}${r.llm ? ` (${r.llm.model}, ${r.llm.ms} ms)` : ''} · ${r.ms} ms</div>
      <div class="heard">heard via ${esc(this.lastEngine)}: “${r.text}”</div>
      ${lines.length ? lines : html`<div class="heard">no work-log fields</div>`}
      ${r.missing?.length && ['log', 'correction'].includes(r.intent) ? html`<div class="note">Will ask for: ${r.missing.join(', ')}</div>` : ''}
      ${r.lowConf?.length ? html`<div class="note">Will double-check: ${r.lowConf.join(', ')}</div>` : ''}
      ${r.flags?.length ? html`<div class="note">Sanity checks: ${r.flags.map((f) => f.code + (f.suggestion ? ` (did you mean ${f.suggestion}?)` : '')).join(', ')}</div>` : ''}
      ${r.jobs ? html`<div class="note">${r.jobs.length} jobs found → ${r.jobs.length} entries</div>` : ''}
      ${r.llmError ? html`<div class="note">LLM fallback failed, rules result used: ${r.llmError}</div>` : ''}`);
  }

  render() {
    const { app } = this;
    const cfg = app.config;
    const v = app.voice;
    const s = app.state?.summary;
    const stt = v.sttEngine === 'sarvam' ? `Sarvam ${cfg.sarvam.sttModel}` : v.sttEngine === 'browser' ? `Browser speech (${v.lang})` : 'Not supported here';
    const row = (iconName, label, value, state) => html`<div class="srow ${state}">${ic(iconName, { size: 17 })}<span>${label}</span><span>${value}</span></div>`;
    this.el.innerHTML = String(html`<div class="con">
      <div class="con-head"><span class="con-badge">${ic('flask', { size: 14 })}Reviewer console</span>
        <button class="icon-btn only-mobile" data-action="close-console" aria-label="Close">${ic('x', { size: 17 })}</button></div>
      <h2>Try Haazri in 60 seconds</h2>
      <p class="lede">Ramesh, a mason who can barely read, speaks for 15 seconds after work. Co-workers' logs verify his day. <b>He has ${s ? s.pakka : '…'} verified days</b>, and Suresh and Mohan already logged today at Gupta ji's site.</p>
      <ol class="steps">
        <li><b class="n">1</b><span>Tap the green mic and say the demo line, in Hindi or English — or click sample ①.</span></li>
        <li><b class="n">2</b><span>Haazri reads it back. Say “haan”, click ②, or tap the green button.</span></li>
        <li><b class="n">3</b><span>The day turns <b>Pakka</b>, the ring crosses <b>89 → 90</b> and the certificate is offered. Say “haan” again.</span></li>
      </ol>
      <h3>${ic('waves', { size: 14 })}Say it, or click it</h3>
      <div class="samples">${SAMPLES.map((x, i) => html`<button class="sample ${x.star ? 'star' : ''} ${x.wide ? 'full' : ''}" data-sample="${i}"><span class="tag">${x.tag}</span><span class="txt">${x.text}</span></button>`)}</div>
      <h3>${ic('sparkles', { size: 14 })}What Haazri understood</h3>
      <div class="inspect" id="inspect"></div>
      <h3>${ic('languages', { size: 14 })}Speech language</h3>
      <div class="seg"><button data-lang="hi-IN" class="${v.lang === 'hi-IN' ? 'on' : ''}">हिंदी · hi-IN</button><button data-lang="en-IN" class="${v.lang === 'en-IN' ? 'on' : ''}">English · en-IN</button></div>
      <p class="fine" style="margin-top:8px">hi-IN also understands Hinglish and Bhojpuri-accented Hindi. Pick en-IN to speak English.</p>
      <h3>${ic('info', { size: 14 })}System</h3>
      <div class="status-list">
        ${row('mic', 'Speech in', stt, v.sttEngine !== 'none' ? 'ok' : 'off')}
        ${row('volume', 'Voice out', v.sarvam ? `Sarvam ${cfg.sarvam.ttsModel}` : v.ttsEngine, v.ttsEngine !== 'none' ? 'ok' : 'off')}
        ${row('sparkles', 'Understanding', `Rules engine, offline${cfg.llm.ready ? ` + ${cfg.llm.model}` : ''}`, 'ok')}
        ${row('database', 'Record', 'SQLite + SHA-256 chain', 'ok')}
        ${row('link', 'SARVAM_API_KEY', cfg.sarvam.ready ? 'set' : 'not set (optional)', cfg.sarvam.ready ? 'ok' : 'off')}
        ${row('link', 'ANTHROPIC_API_KEY', cfg.llm.ready ? 'set' : 'not set (optional)', cfg.llm.ready ? 'ok' : 'off')}
      </div>
      <h3>${ic('external', { size: 14 })}Other views</h3>
      <div class="links">
        <a class="btn ghost sm" href="/helper" data-link>${ic('users', { size: 15 })}Helper desk</a>
        <a class="btn ghost sm" href="/certificate" data-link>${ic('award', { size: 15 })}Certificate</a>
        <a class="btn ghost sm" href="/hisaab" data-link>${ic('wallet', { size: 15 })}Dues</a>
      </div>
      <p class="fine">Demo data re-creates itself each day (DEMO_MODE=on); reset any time from the helper desk. Built voice-first with Wispr Flow.</p>
    </div>`);
    this.renderInspect();
  }
}
