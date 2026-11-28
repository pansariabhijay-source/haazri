// The voice conversation. One turn at a time: Haazri speaks → listens → understands → decides what to ask next.
// Rules it never breaks: ask only for what is missing, double-check anything unusual, read everything back,
// and never save without a "haan".
import { api, ApiError } from './api.js';
import * as S from './say.js';
import { html, raw, $, chip, rupees, work, confetti, toast, ic } from './ui.js';
import { icon } from './icons.js';
import { addDays, dateShort, hoursWords, numberWords, WORK_TYPES } from '/shared/hindi.js';

const REQUIRED = ['site', 'contractor', 'hours', 'wage_agreed', 'wage_paid'];
const FIELDS = ['date', 'site', 'contractor', 'work_type', 'hours', 'wage_agreed', 'wage_paid'];
const LOW = 0.7;
const STASH_KEY = 'haazri.draft';
const OUTBOX_KEY = 'haazri.outbox';
const MIC = icon('mic', { size: 30, stroke: 2.2 });
const STOP = icon('stop', { size: 28 });

// "Kya badalna hai?" → which field
const FIELD_WORDS = [
  ['wage_agreed', /\b(tay|tai|dihadi|dihari|rate)\b|तय|दिहाड़ी|रेट/i],
  ['wage_paid', /\b(mila|mile|mili|paid|diya|diye)\b|मिला|मिले|दिया|दिए/i],
  ['money', /\b(paise|paisa|rupay\w*|money|amount|wage)\b|पैसे|पैसा|रुपय/i],
  ['hours', /\b(ghant\w*|hours?|samay)\b|घंट|समय/i],
  ['site', /\b(site|sait|sector|jagah)\b|साइट|सेक्टर|जगह/i],
  ['contractor', /\b(thekedar\w*|contractor|malik|naam)\b|ठेकेदार|मालिक|नाम/i],
  ['date', /\b(din|date|tarikh|tareekh|day)\b|दिन|तारीख/i],
  ['work_type', /\b(kaam|kam|work)\b|काम/i],
];
const fieldFromWords = (text) => FIELD_WORDS.find(([, re]) => re.test(text))?.[0] || null;
const isDev = (s) => /[ऀ-ॿ]/.test(s || '');
const titleCase = (s) => String(s).replace(/\b[a-z]/g, (m) => m.toUpperCase());

const PILL = {
  idle: ['आपकी बारी · Your turn', ''],
  listening: ['सुन रहा हूँ · Listening', 'listening'],
  speaking: ['बोल रहा हूँ · Speaking', 'speaking'],
  thinking: ['समझ रहा हूँ · Thinking', 'thinking'],
  done: ['हो गया · Done', 'speaking'],
  keypad: ['बटन से · Keypad', ''],
};

export class Conversation {
  constructor(app) {
    this.app = app;
    this.sheet = $('#sheet');
    this.gen = 0;
    this.greeted = false;
    this.isOpen = false;
    this.micBlocked = false;
    this.lastLine = null;
    this.resetDraft();
    window.addEventListener('online', () => this.flushOutbox());
  }

  get state() { return this.app.state; }
  get today() { return this.app.state.today; }
  get worker() { return this.app.state.worker; }
  get voice() { return this.app.voice; }

  resetDraft() {
    this.step = 'open';
    this.draft = {};
    this.expect = null;
    this.choices = null;
    this.pending = null;
    this.asked = {};
    this.fails = 0;
    this.silences = 0;
    this.queue = [];
    this.transcripts = [];
    this.engines = new Set();
    this.mode = 'voice';
    this.saved = false;
  }

  // ---------------------------------------------------------------- open / close
  mount() {
    this.sheet.innerHTML = `
      <div class="sheet-head">
        <button class="icon-btn" data-action="close-sheet" aria-label="Close">${icon('x', { size: 18 })}</button>
        <div class="sh-title"><b>आज की हाज़िरी</b><span>Voice entry · बोलकर</span></div>
        <span class="state-pill" id="pill"></span>
      </div>
      <div class="entry" id="entry"></div>
      <div class="chat" id="chat" aria-live="polite"></div>
      <div class="keypad" id="keypad" hidden></div>
      <div class="sheet-foot">
        <div class="interim" id="interim"></div>
        <div class="wave" id="wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        <div class="foot-row">
          <button class="side-btn" data-action="keypad" title="Fill with buttons"><span class="bubble-ic">${icon('keyboard', { size: 20 })}</span>बटन</button>
          <button class="talk" id="talk" data-action="talk" aria-label="Speak">${MIC}</button>
          <button class="side-btn" data-action="type-toggle" title="Type instead"><span class="bubble-ic">${icon('pencil', { size: 19 })}</span>लिखें</button>
        </div>
        <div class="level" id="level" hidden><i></i></div>
        <div class="yn" id="yn">
          <button class="btn primary" data-action="say-yes"></button>
          <button class="btn ghost" data-action="say-no"></button>
        </div>
        <form class="typebox" id="typebox" hidden>
          <input id="typeInput" placeholder="या लिखकर भेजें · or type what you'd say" autocomplete="off" aria-label="Type instead of speaking">
          <button class="btn primary sm" type="submit" aria-label="Send">${icon('send', { size: 17 })}</button>
        </form>
      </div>`;
    $('#typebox', this.sheet).addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#typeInput', this.sheet);
      const text = input.value.trim();
      if (text) { input.value = ''; this.handle(text, 'typed'); }
    });
  }

  async open({ silent = false } = {}) {
    if (!this.isOpen) {
      this.mount();
      this.resetDraft();
      this.sheet.classList.add('open');
      this.sheet.setAttribute('aria-hidden', 'false');
      this.isOpen = true;
      this.renderEntry();
      if (this.micBlocked || this.voice.sttEngine === 'none') this.showType(true);
    }
    const g = ++this.gen;
    if (silent) { this.step = 'open'; this.setPill('idle'); return; }
    const stash = this.loadStash();
    if (stash) return this.askYesNo(S.resumeAsk(), { type: 'resume', stash }, g);
    this.step = 'open';
    const line = this.greeted ? S.goAhead() : S.greet(this.worker);
    this.greeted = true;
    return this.ask(line, g);
  }

  close() {
    this.gen++;
    this.voice.stop();
    if (!this.saved && Object.keys(this.draft).length) this.stash();
    this.sheet.classList.remove('open');
    this.sheet.setAttribute('aria-hidden', 'true');
    this.isOpen = false;
  }

  // From the reviewer console or the type box: behaves exactly like speech.
  async inject(text, tag = 'demo') {
    if (!this.isOpen) await this.open({ silent: true });
    if (this.step === 'done') this.startNew(false);
    return this.handle(text, tag);
  }

  startNew(speak = true) {
    this.resetDraft();
    this.renderEntry();
    this.$('#chat').innerHTML = '';
    if (speak) { const g = ++this.gen; return this.ask(S.goAhead(), g); }
    return null;
  }

  // ---------------------------------------------------------------- turn mechanics
  async say(line, g, opts = {}) {
    if (g !== this.gen) return;
    this.lastLine = line;
    this.addBot(line);
    this.setPill('speaking');
    this.setTalk('speaking');
    await this.voice.speak(line, opts);
    if (g === this.gen) { this.setPill('idle'); this.setTalk('idle'); }
  }

  async ask(line, g, opts) {
    await this.say(line, g, opts);
    if (g !== this.gen) return;
    return this.listenTurn(g);
  }

  async listenTurn(g) {
    if (g !== this.gen || !this.isOpen || this.mode === 'keypad') return;
    if (this.micBlocked || this.voice.sttEngine === 'none') { this.setPill('idle'); return; }
    this.setPill('listening');
    this.setTalk('listening');
    this.interim('');
    this.$('#level').hidden = this.voice.sttEngine !== 'sarvam';
    try {
      const r = await this.voice.listen({
        onInterim: (t) => g === this.gen && this.interim(t),
        onLevel: (v) => g === this.gen && this.level(v),
        onPhase: () => g === this.gen && this.setPill('thinking'),
      });
      if (g !== this.gen) return;
      this.silences = 0;
      return this.handle(r.text, r.engine);
    } catch (e) {
      if (g !== this.gen) return;
      return this.onListenError(e, g);
    } finally {
      if (g === this.gen) { this.level(0); this.$('#level').hidden = true; }
    }
  }

  async handle(text, engine = 'typed') {
    const g = ++this.gen;
    this.voice.stop();
    this.interim('');
    this.addUser(text, engine);
    this.transcripts.push(text);
    this.engines.add(String(engine).split(':')[0]);
    this.setPill('thinking');
    this.setTalk('thinking');
    let r;
    try {
      r = await api.understand({ text, worker: this.worker.id, expect: this.expect, choices: (this.choices || []).map((c) => ({ label: c.label })) });
    } catch {
      if (g !== this.gen) return;
      return this.ask(S.netProblem(), g);
    }
    if (g !== this.gen) return;
    this.app.console?.showResult(r, engine);
    return this.dispatch(r, g);
  }

  dispatch(r, g) {
    if (r.intent === 'stop') return this.finish(S.bye(), g, { stash: true });
    switch (this.step) {
      case 'confirm': return this.onConfirm(r, g);
      case 'yesno': return this.onYesNo(r, g);
      case 'choice': return this.onChoice(r, g);
      case 'what': return this.onWhat(r, g);
      case 'collect': return this.onCollect(r, g);
      default: return this.onOpen(r, g);
    }
  }

  // ---------------------------------------------------------------- understanding → next step
  merge(slots = {}) {
    const changed = [];
    for (const f of FIELDS) {
      const s = slots[f];
      if (!s) continue;
      if (f === 'date' && s.source === 'default' && this.draft.date) continue;
      const before = this.draft[f]?.value;
      this.draft[f] = { ...s };
      if (before !== s.value) changed.push(f);
    }
    return changed;
  }

  said(slots = {}) {
    return Object.fromEntries(Object.entries(slots).filter(([k, s]) => !(k === 'date' && s.source === 'default')));
  }

  // The first thing that stops us reading back, or null when the entry is ready.
  issue() {
    const d = this.draft;
    for (const f of ['wage_agreed', 'wage_paid']) {
      const v = d[f]?.value;
      if (v > 0 && (v < 200 || v > 2000) && !d[f].checked) return { kind: 'wage', field: f, value: v };
    }
    if (d.hours && (d.hours.value > 14 || d.hours.value < 1) && !d.hours.checked) return { kind: 'hours' };
    if (d.wage_agreed && d.wage_paid && d.wage_paid.value > d.wage_agreed.value && !d.wage_paid.checked) return { kind: 'swap' };
    if (d.date && d.date.value > this.today) return { kind: 'future' };
    const low = FIELDS.find((f) => d[f] && d[f].conf < LOW && !d[f].checked);
    if (low) return { kind: 'low', field: low };
    const missing = REQUIRED.find((f) => !d[f]);
    if (missing) return { kind: 'missing', field: missing };
    return null;
  }

  async next(g) {
    this.step = 'collect';
    this.expect = null;
    this.renderEntry();
    const d = this.draft;
    const i = this.issue();
    if (!i) return this.readback(g);
    if (i.kind === 'wage') {
      const v = i.value;
      const s = v > 2000 && v % 10 === 0 && v / 10 >= 200 && v / 10 <= 2000 ? v / 10 : null; // "saat hazaar" vs "saat sau"
      if (s) {
        return this.askChoice(S.choiceOf(rupees(v), rupees(s)), [
          { label: numberWords(v, 'rom'), value: v, apply: () => { d[i.field] = { ...d[i.field], value: v, conf: 0.95, checked: true }; } },
          { label: numberWords(s, 'rom'), value: s, apply: () => { d[i.field] = { ...d[i.field], value: s, conf: 0.95, checked: true }; } },
        ], g);
      }
      return this.askYesNo(S.confirmValue(i.field, v), { type: 'check', field: i.field }, g);
    }
    if (i.kind === 'hours') return this.askYesNo(S.confirmValue('hours', d.hours.value), { type: 'check', field: 'hours' }, g);
    if (i.kind === 'swap') return this.askYesNo(S.swapCheck(d.wage_agreed.value, d.wage_paid.value), { type: 'swap' }, g);
    if (i.kind === 'future') { delete d.date; this.expect = 'date'; this.renderEntry(); return this.ask(S.futureDate(), g); }
    if (i.kind === 'low') return this.resolveLow(i.field, g);
    return this.askField(i.field, g);
  }

  resolveLow(f, g) {
    const s = this.draft[f];
    if (f === 'contractor' && s.source === 'fuzzy' && s.heard) {
      const heardName = `${isDev(s.heard) ? s.heard : titleCase(s.heard.toLowerCase())} ${isDev(s.heard) ? 'जी' : 'ji'}`;
      return this.askChoice(S.choiceOf(s.hi || s.value, heardName), [
        { label: s.value, apply: () => { this.draft.contractor = { ...s, conf: 0.95, checked: true }; } },
        { label: heardName, apply: () => { this.draft.contractor = { id: null, value: isDev(s.heard) ? `${titleCase(s.heard)} ji` : heardName, hi: isDev(s.heard) ? heardName : null, conf: 0.9, isNew: true, checked: true }; } },
      ], g);
    }
    if (['wage_agreed', 'wage_paid', 'hours'].includes(f)) return this.askYesNo(S.confirmValue(f, s.value), { type: 'check', field: f }, g);
    return this.askYesNo(S.siteCheck(this.slotLabel(f, s)), { type: 'check', field: f }, g);
  }

  slotLabel(f, s) {
    if (f === 'work_type') { const w = work(s.value, s.label); return { hi: w.hi, value: w.rom }; }
    if (f === 'date') return { hi: dateShort(s.value, 'hi'), value: dateShort(s.value, 'rom') };
    return s;
  }

  async askField(f, g) {
    this.asked[f] = (this.asked[f] || 0) + 1;
    if (this.asked[f] > 2) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
    this.step = 'collect';
    this.expect = f;
    this.renderEntry();
    return this.ask(this.asked[f] === 1 ? S.ask[f]() : S.askAgain[f](), g);
  }

  askYesNo(line, pending, g) {
    this.step = 'yesno';
    this.pending = pending;
    this.expect = null;
    this.showYN(true, pending.type);
    return this.ask(line, g);
  }

  askChoice(line, choices, g) {
    this.step = 'choice';
    this.expect = 'choice';
    this.choices = choices;
    this.renderEntry();
    this.addBot(null, html`<div class="actions">${choices.map((c, i) => html`<button class="btn ghost sm" data-action="choice" data-idx="${i}">${c.label}</button>`)}</div>`);
    return this.ask(line, g);
  }

  async readback(g) {
    this.step = 'confirm';
    this.expect = null;
    this.fails = 0;
    this.renderEntry();
    this.showYN(true, 'confirm');
    return this.ask(S.readback(this.draft, this.today), g, { pace: 0.9 });
  }

  async onOpen(r, g) {
    switch (r.intent) {
      case 'log':
      case 'correction':
        this.fails = 0;
        this.draft = {};
        this.merge(r.slots);
        if (r.jobs?.length > 1) this.queue = r.jobs.slice(1);
        return this.next(g);
      case 'query_dues': return this.answerDues(r.slots.contractor, g);
      case 'complaint': return this.complaintFlow(r.slots.contractor, g);
      case 'certificate': return this.certificateFlow(g);
      case 'days': return this.finish(S.daysAnswer(this.state.summary), g);
      case 'delete': return this.deleteFlow(r, g);
      case 'no_work': return this.finish(S.noWork(), g);
      case 'repeat': return this.ask(this.lastLine || S.goAhead(), g);
      case 'help': return this.ask(S.help(), g);
      default: return this.notUnderstood(g);
    }
  }

  async notUnderstood(g) {
    this.fails++;
    if (this.fails === 1) {
      const last = this.state.logs[0];
      return this.ask(S.notUnderstood(last?.contractor_name_hi || null), g);
    }
    if (this.fails === 2) { await this.say(S.stepByStep(), g); if (g !== this.gen) return; return this.next(g); }
    await this.say(S.keypadOffer(), g);
    return this.showKeypad();
  }

  async onCollect(r, g) {
    const said = this.said(r.slots);
    if (Object.keys(said).length && !['query_dues', 'complaint', 'certificate', 'days'].includes(r.intent)) {
      const changed = this.merge(said);
      if (changed.length) { this.fails = 0; return this.next(g); }
    }
    if (r.intent === 'delete') return this.finish(S.cancelled(), g);
    if (r.intent === 'no_work') return this.finish(S.noWork(), g);
    this.fails++;
    if (this.fails >= 3) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
    if (this.expect && S.ask[this.expect]) return this.askField(this.expect, g);
    return this.ask(S.noise(), g);
  }

  async onConfirm(r, g) {
    const said = this.said(r.slots);
    if (Object.keys(said).length && ['log', 'correction'].includes(r.intent)) {
      const changed = this.merge(said);
      if (changed.length) {
        if (this.issue()) return this.next(g);
        this.step = 'confirm';
        this.renderEntry();
        this.showYN(true, 'confirm');
        return this.ask(S.readbackChanged(this.draft, changed, this.today), g, { pace: 0.92 });
      }
    }
    if (r.intent === 'yes' || (r.yesNo === 'yes' && !Object.keys(said).length)) return this.save(g);
    if (r.intent === 'no' || r.yesNo === 'no') {
      this.step = 'what';
      this.showYN(false);
      return this.ask(S.whatToChange(), g);
    }
    if (r.intent === 'delete') return this.finish(S.cancelled(), g);
    this.fails++;
    return this.ask(S.sayYesNo(), g);
  }

  async onWhat(r, g) {
    const said = this.said(r.slots);
    if (Object.keys(said).length) {
      const changed = this.merge(said);
      if (changed.length) {
        if (this.issue()) return this.next(g);
        this.step = 'confirm';
        this.showYN(true, 'confirm');
        this.renderEntry();
        return this.ask(S.readbackChanged(this.draft, changed, this.today), g, { pace: 0.92 });
      }
    }
    const field = fieldFromWords(r.text);
    if (field === 'money') {
      delete this.draft.wage_agreed; delete this.draft.wage_paid;
      this.asked.wage_agreed = 0; this.asked.wage_paid = 0;
      return this.next(g);
    }
    if (field) {
      delete this.draft[field];
      this.asked[field] = 0;
      if (field === 'date' || field === 'work_type') return this.askField(field, g);
      return this.next(g);
    }
    if (r.intent === 'yes') return this.readback(g);
    if (r.intent === 'delete') return this.finish(S.cancelled(), g);
    this.fails++;
    if (this.fails >= 2) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
    return this.ask(S.whatToChange(), g);
  }

  async onChoice(r, g) {
    let idx = r.intent === 'choice' ? r.choice.index : -1;
    if (idx < 0) {
      const vals = Object.values(r.slots || {}).map((s) => s.value);
      idx = this.choices.findIndex((c) => c.value !== undefined && vals.includes(c.value));
    }
    if (idx < 0 && (r.intent === 'yes' || r.yesNo === 'yes')) idx = 0;
    if (idx < 0) {
      this.fails++;
      if (this.fails >= 3) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
      return this.ask(this.lastLine, g);
    }
    return this.pickChoice(idx, g);
  }

  pickChoice(idx, g = ++this.gen) {
    const c = this.choices?.[idx];
    if (!c) return null;
    this.voice.stop();
    this.choices = null;
    this.fails = 0;
    c.apply();
    return this.next(g);
  }

  async onYesNo(r, g) {
    const p = this.pending;
    const yes = r.intent === 'yes' || r.yesNo === 'yes';
    const no = r.intent === 'no' || r.yesNo === 'no';
    const said = this.said(r.slots);
    // "nahi, nau ghante" while checking a value: take the new value directly
    if (p && ['check', 'swap'].includes(p.type) && Object.keys(said).length && ['log', 'correction'].includes(r.intent)) {
      this.pending = null;
      this.showYN(false);
      const changed = this.merge(said);
      for (const f of changed) this.draft[f].checked = true;
      return this.next(g);
    }
    if (!yes && !no) {
      this.fails++;
      return this.ask(S.sayYesNo(), g);
    }
    this.pending = null;
    this.fails = 0;
    this.showYN(false);
    switch (p?.type) {
      case 'check':
        if (yes) { this.draft[p.field] = { ...this.draft[p.field], conf: Math.max(0.9, this.draft[p.field].conf), checked: true }; return this.next(g); }
        delete this.draft[p.field];
        this.asked[p.field] = 0;
        return this.askField(p.field, g);
      case 'swap':
        if (yes) {
          const a = this.draft.wage_agreed;
          const pd = this.draft.wage_paid;
          this.draft.wage_agreed = { ...pd, checked: true };
          this.draft.wage_paid = { ...a, checked: true };
        } else this.draft.wage_paid.checked = true;
        return this.next(g);
      case 'replace': return yes ? this.save(g, { replaceId: p.id }) : this.finish(S.keptOld(), g);
      case 'cert': return yes ? this.issueCertificate(g) : this.finish(S.certLater(), g);
      case 'complaint': return yes ? this.fileComplaint(p.contractorId, g) : this.finish(S.bye(), g);
      case 'share':
        if (yes) { this.share(p.text); return this.finish(S.shareOpened(), g, { then: p.after }); }
        return this.finish(null, g, { then: p.after });
      case 'delete':
        if (yes) {
          await api.deleteLog(p.log.id);
          await this.app.refresh();
          return this.finish(S.deleted(), g);
        }
        return this.finish(S.bye(), g);
      case 'resume':
        this.clearStash();
        if (yes) { this.draft = p.stash.draft; this.asked = {}; this.greeted = true; return this.next(g); }
        this.step = 'open';
        this.greeted = true;
        return this.ask(S.greet(this.worker), g);
      default:
        return this.finish(null, g);
    }
  }

  // ---------------------------------------------------------------- saving
  entryPayload() {
    const d = this.draft;
    const ent = (s) => (s ? { id: s.id || null, value: s.value, hi: s.hi || null } : null);
    return {
      date: d.date?.value || this.today,
      site: ent(d.site),
      contractor: ent(d.contractor),
      work_type: d.work_type ? { value: d.work_type.value, label: d.work_type.label || null } : null,
      hours: d.hours?.value ?? null,
      wage_agreed: d.wage_agreed?.value ?? null,
      wage_paid: d.wage_paid?.value ?? null,
    };
  }

  async save(g, { replaceId = null } = {}) {
    this.showYN(false);
    this.setPill('thinking');
    const payload = {
      worker: this.worker.id,
      entry: this.entryPayload(),
      transcript: this.transcripts.join(' | '),
      engine: [...this.engines].join('+') || 'typed',
      lang: this.voice.lang,
      source: this.mode === 'keypad' ? 'keypad' : 'voice',
      confidences: Object.fromEntries(FIELDS.filter((f) => this.draft[f]).map((f) => [f, this.draft[f].conf])),
      replaceId,
    };
    if (!navigator.onLine) { this.queueOffline(payload); this.saved = true; return this.finish(S.offlineQueued(), g); }
    let res;
    try {
      res = await api.saveLog(payload);
    } catch (e) {
      if (g !== this.gen) return;
      if (e instanceof ApiError && e.status === 409) return this.askYesNo(S.duplicate(), { type: 'replace', id: e.body.duplicate.id }, g);
      if (!(e instanceof ApiError)) { this.queueOffline(payload); this.saved = true; return this.finish(S.offlineQueued(), g); }
      return this.ask(S.netProblem(), g);
    }
    if (g !== this.gen) return;
    return this.afterSave(res, g);
  }

  async afterSave(res, g) {
    this.saved = true;
    this.clearStash();
    this.lastSavedId = res.log.id;
    this.app.justSaved = res.log.id;
    await this.app.refresh({ celebrateFrom: res.before.pakka });
    this.addResult(res);
    await this.say(S.saved(), g);
    await this.say(S.statusLine(res.log, res.corroborators), g);
    if (res.contractorDues?.amount > 0) await this.say(S.duesLine(res.contractorDues), g);
    if (g !== this.gen) return;
    if (res.crossed90) {
      confetti(this.sheet);
      return this.askYesNo(S.crossed90(), { type: 'cert' }, g);
    }
    if (this.queue.length) {
      await this.say(S.nextJob(), g);
      this.draft = {};
      this.saved = false;
      this.transcripts = [];
      this.merge(this.queue.shift());
      this.asked = {};
      return this.next(g);
    }
    return this.finish(res.after.pakka < 90 ? S.progress(res.after.pakka) : null, g);
  }

  async issueCertificate(g) {
    this.setPill('thinking');
    const r = await api.issueCertificate(this.worker.id);
    if (g !== this.gen) return;
    if (!r.eligible) return this.finish(S.certNotYet(r.summary), g);
    const url = `${location.origin}/verify/${r.certificate.code}`;
    this.addBot(null, html`<div class="result-top"><span class="label">सर्टिफिकेट · Certificate</span>${chip('pakka', { en: true })}</div>
      <div class="result-place">${ic('award', { size: 17 })} ${r.certificate.days} पक्के दिन · self-certification</div>
      <div class="en">Code <b>${r.certificate.code}</b> · every date, site and employer, verifiable online</div>
      <div class="actions"><a class="btn primary sm" href="/certificate" data-link data-close-sheet>${ic('eye', { size: 15 })}देखें · View</a>
      <button class="btn ghost sm" data-action="share" data-text="${this.certShareText(r)}">${ic('message', { size: 15 })}WhatsApp</button></div>`, true);
    return this.askYesNo(S.certReady(), { type: 'share', text: this.certShareText(r), url, after: '/certificate' }, g);
  }

  certShareText(r) {
    return `${this.worker.name} — Haazri self-certification: ${r.certificate.days} verified days of building work (${r.certificate.from} to ${r.certificate.to}). Verify: ${location.origin}/verify/${r.certificate.code}`;
  }

  async fileComplaint(contractorId, g) {
    this.setPill('thinking');
    const r = await api.fileComplaint(this.worker.id, contractorId);
    if (g !== this.gen) return;
    const c = r.complaint;
    const text = `Wage complaint ${c.ref}: ${this.worker.name} is owed ${rupees(c.amount)} by ${c.contractor.name} for ${c.days.length} days. Day-by-day record: ${location.origin}/shikayat?ref=${c.ref}`;
    this.addBot(null, html`<div class="result-top"><span class="label">शिकायत · Complaint</span><span class="chip vivaad">${ic('megaphone', { size: 13 })}${c.ref}</span></div>
      <div class="result-place">${c.contractor.name} · ${rupees(c.amount)} · ${c.days.length} दिन</div>
      <div class="actions"><a class="btn primary sm" href="/shikayat?ref=${c.ref}" data-link data-close-sheet>${ic('file', { size: 15 })}चिट्ठी देखें · View letter</a>
      <button class="btn ghost sm" data-action="share" data-text="${text}">${ic('message', { size: 15 })}WhatsApp</button></div>`, true);
    return this.askYesNo(S.complaintDone(), { type: 'share', text, after: `/shikayat?ref=${c.ref}` }, g);
  }

  share(text) {
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const w = window.open(url, '_blank', 'noopener');
    if (!w) toast('WhatsApp बटन दबाइए · Tap the WhatsApp button');
  }

  // ---------------------------------------------------------------- other intents
  async answerDues(contractor, g) {
    const dues = this.state.dues;
    const list = contractor ? dues.byContractor.filter((x) => x.contractorId === contractor.id) : dues.byContractor;
    if (list.length) {
      this.addBot(null, html`<div class="label">हिसाब · Dues</div>${list.map((e) => html`
        <div class="result-top" style="margin-top:8px"><b>${e.contractor_hi || e.contractor}</b><b class="num money-due">${rupees(e.amount)}</b></div>
        <div class="en">${e.days.map((d) => `${dateShort(d.date, 'rom')}: −${rupees(d.due)}`).join(' · ')}</div>`)}
        <div class="actions"><a class="btn ghost sm" href="/hisaab" data-link data-close-sheet>${ic('wallet', { size: 15 })}पूरा हिसाब · Full dues</a></div>`, true);
    }
    return this.finish(S.duesAnswer(dues, contractor), g);
  }

  complaintFlow(contractor, g) {
    const dues = this.state.dues;
    const e = contractor ? dues.byContractor.find((x) => x.contractorId === contractor.id) : dues.byContractor[0];
    if (!e) return this.finish(S.duesAnswer(dues, contractor), g);
    return this.askYesNo(S.complaintAsk(e), { type: 'complaint', contractorId: e.contractorId }, g);
  }

  certificateFlow(g) {
    const s = this.state.summary;
    if (s.eligible) return this.askYesNo(S.certAsk(), { type: 'cert' }, g);
    return this.finish(S.certNotYet(s), g);
  }

  deleteFlow(r, g) {
    const logs = this.state.logs;
    const target = r.slots?.date ? logs.find((l) => l.date === r.slots.date.value) : logs.find((l) => l.id === this.lastSavedId) || logs[0];
    if (!target) return this.finish(S.nothingToDelete(), g);
    return this.askYesNo(S.deleteAsk(target), { type: 'delete', log: target }, g);
  }

  // ---------------------------------------------------------------- failures
  async onListenError(e, g) {
    this.setTalk('idle');
    switch (e.code) {
      case 'aborted': return null;
      case 'no-speech':
        this.silences++;
        if (this.silences === 1) return this.ask(S.areYouThere(), g);
        if (Object.keys(this.draft).length && !this.saved) this.stash();
        return this.finish(Object.keys(this.draft).length && !this.saved ? S.laterBye() : null, g);
      case 'not-allowed':
        this.micBlocked = true;
        this.showType(true);
        await this.say(S.micBlocked(), g);
        return this.step === 'confirm' || this.step === 'yesno' ? null : this.showKeypad();
      case 'unsupported':
        this.showType(true);
        await this.say(S.noSpeechSupport(), g);
        return this.showKeypad();
      case 'network':
      case 'stt-failed':
        this.fails++;
        if (this.fails >= 2) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
        return this.ask(S.netProblem(), g);
      default:
        this.fails++;
        if (this.fails >= 3) { await this.say(S.keypadOffer(), g); return this.showKeypad(); }
        if (this.fails === 2 && this.step === 'open') { await this.say(S.stepByStep(), g); return this.next(g); }
        return this.ask(S.noise(), g);
    }
  }

  async finish(line, g, { then = null, stash = false } = {}) {
    if (stash && !this.saved) this.stash();
    this.step = 'done';
    this.expect = null;
    this.pending = null;
    this.choices = null;
    this.showYN(false);
    if (line) await this.say(line, g);
    if (g !== this.gen) return;
    this.setPill('done');
    this.setTalk('idle');
    if (then) setTimeout(() => { if (g === this.gen && this.isOpen) { this.close(); this.app.navigate(then); } }, 900);
  }

  // ---------------------------------------------------------------- buttons
  onTalk() {
    if (this.mode === 'keypad') { this.hideKeypad(); return this.listenTurn(++this.gen); }
    if (this.voice.listening) { this.voice.stopListening(false); return null; }
    if (this.voice.speaking) { const g = ++this.gen; this.voice.stopSpeaking(); return this.listenTurn(g); } // talk over Haazri
    if (this.step === 'done') return this.startNew(true);
    return this.listenTurn(++this.gen);
  }

  yes() { return this.handle('हाँ', 'button'); }
  no() { return this.handle('नहीं', 'button'); }

  showType(on) {
    const box = this.$('#typebox');
    if (box) box.hidden = on === undefined ? !box.hidden : !on;
    if (box && !box.hidden) this.$('#typeInput').focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- keypad (no mic, noisy site, or the worker's choice)
  showKeypad() {
    this.gen++;
    this.voice.stop();
    this.mode = 'keypad';
    this.setPill('keypad');
    this.setTalk('idle');
    const d = this.draft;
    this.kp = {
      date: d.date?.value || this.today,
      site: d.site ? { ...d.site } : null,
      contractor: d.contractor ? { ...d.contractor } : null,
      work: d.work_type?.value || null,
      hours: d.hours?.value ?? 8,
      agreed: d.wage_agreed?.value ?? '',
      paid: d.wage_paid?.value ?? '',
    };
    this.renderKeypad();
    this.$('#chat').hidden = true;
    this.$('#entry').hidden = true;
    this.$('#keypad').hidden = false;
    this.$('#yn').classList.remove('show');
  }

  hideKeypad() {
    this.mode = 'voice';
    this.$('#keypad').hidden = true;
    this.$('#chat').hidden = false;
    this.$('#entry').hidden = false;
  }

  renderKeypad() {
    const k = this.kp;
    const st = this.state;
    const recentSites = [...new Map(st.logs.filter((l) => l.site_id).map((l) => [l.site_id, { id: l.site_id, value: l.site_name, hi: l.site_name_hi }])).values()];
    const sites = [...recentSites, ...st.sites.filter((s) => !recentSites.some((r) => r.id === s.id) && s.id !== 's_sant').map((s) => ({ id: s.id, value: s.name, hi: s.name_hi }))].slice(0, 6);
    const recentC = [...new Map(st.logs.filter((l) => l.contractor_id).map((l) => [l.contractor_id, { id: l.contractor_id, value: l.contractor_name, hi: l.contractor_name_hi }])).values()];
    const contractors = [...recentC, ...st.contractors.filter((c) => !recentC.some((r) => r.id === c.id) && c.id !== 'c_jain').map((c) => ({ id: c.id, value: c.name, hi: c.name_hi }))].slice(0, 6);
    const dates = [[this.today, 'आज'], [addDays(this.today, -1), 'कल'], [addDays(this.today, -2), 'परसों']];
    const on = (a, b) => (a && b && a === b ? 'on' : '');
    this.$('#keypad').innerHTML = String(html`
      <div class="kp-group"><span class="label">${ic('calendar', { size: 14 })}दिन · Day</span><div class="choices">${dates.map(([v, l]) => html`<button class="choice ${on(k.date, v)}" data-action="kp" data-k="date" data-v="${v}">${l} <span class="en">${dateShort(v, 'rom')}</span></button>`)}</div></div>
      <div class="kp-group"><span class="label">${ic('pin', { size: 14 })}साइट · Site</span><div class="choices">${sites.map((s) => html`<button class="choice ${on(k.site?.id, s.id)}" data-action="kp" data-k="site" data-v="${s.id}">${s.hi || s.value}</button>`)}</div>
        <input class="amount text" placeholder="नई साइट · new site" data-kp-input="site" value="${k.site && !k.site.id ? k.site.value : ''}"></div>
      <div class="kp-group"><span class="label">${ic('hardhat', { size: 14 })}ठेकेदार · Contractor</span><div class="choices">${contractors.map((c) => html`<button class="choice ${on(k.contractor?.id, c.id)}" data-action="kp" data-k="contractor" data-v="${c.id}">${c.hi || c.value}</button>`)}</div>
        <input class="amount text" placeholder="नया ठेकेदार · new contractor" data-kp-input="contractor" value="${k.contractor && !k.contractor.id ? k.contractor.value : ''}"></div>
      <div class="kp-group"><span class="label">${ic('hammer', { size: 14 })}काम · Work</span><div class="choices">${Object.entries(WORK_TYPES).filter(([key]) => key !== 'kaam').map(([key, w]) => html`<button class="choice ${on(k.work, key)}" data-action="kp" data-k="work" data-v="${key}">${w.hi}</button>`)}</div></div>
      <div class="kp-group"><span class="label">${ic('clock', { size: 14 })}घंटे · Hours</span><div class="stepper"><button data-action="kp" data-k="hours" data-v="-0.5" aria-label="less">${ic('minus', { size: 18 })}</button><output>${k.hours}</output><button data-action="kp" data-k="hours" data-v="0.5" aria-label="more">${ic('plus', { size: 18 })}</button></div></div>
      <div class="kp-group"><span class="label">${ic('rupee', { size: 14 })}तय · Agreed per day</span><input class="amount" inputmode="numeric" data-kp-input="agreed" value="${k.agreed}" placeholder="700">
        <div class="choices" style="margin-top:6px">${[500, 600, 650, 700, 750, 800].map((v) => html`<button class="choice ${on(Number(k.agreed), v)}" data-action="kp" data-k="agreed" data-v="${v}">${rupees(v)}</button>`)}</div></div>
      <div class="kp-group"><span class="label">${ic('wallet', { size: 14 })}मिला · Paid today</span><input class="amount" inputmode="numeric" data-kp-input="paid" value="${k.paid}" placeholder="400">
        <div class="choices" style="margin-top:6px"><button class="choice" data-action="kp" data-k="paid" data-v="full">पूरा · full</button><button class="choice" data-action="kp" data-k="paid" data-v="0">कुछ नहीं · 0</button>${[300, 400, 500].map((v) => html`<button class="choice ${on(Number(k.paid), v)}" data-action="kp" data-k="paid" data-v="${v}">${rupees(v)}</button>`)}</div></div>
      <button class="btn primary block" data-action="kp-done">आगे — पढ़कर सुनाओ ${ic('arrowRight', { size: 17 })}<small>Review</small></button>
      <button class="btn ghost block" style="margin-top:8px" data-action="kp-voice">${ic('mic', { size: 17 })}बोलकर भरें · Speak instead</button>`);
  }

  readKeypadInputs() {
    for (const input of this.sheet.querySelectorAll('[data-kp-input]')) {
      const key = input.dataset.kpInput;
      const v = input.value.trim();
      if (key === 'site' || key === 'contractor') {
        if (v) this.kp[key] = { id: null, value: key === 'contractor' && !/\bji$/i.test(v) ? `${v} ji` : v, hi: isDev(v) ? v : null };
      } else this.kp[key] = v === '' ? '' : Number(v.replace(/[^\d.]/g, ''));
    }
  }

  onKeypad(k, v) {
    this.readKeypadInputs();
    const st = this.state;
    if (k === 'date') this.kp.date = v;
    if (k === 'site') { const s = st.sites.find((x) => x.id === v); this.kp.site = { id: s.id, value: s.name, hi: s.name_hi }; }
    if (k === 'contractor') { const c = st.contractors.find((x) => x.id === v); this.kp.contractor = { id: c.id, value: c.name, hi: c.name_hi }; }
    if (k === 'work') this.kp.work = v;
    if (k === 'hours') this.kp.hours = Math.min(16, Math.max(0.5, Number(this.kp.hours) + Number(v)));
    if (k === 'agreed') this.kp.agreed = Number(v);
    if (k === 'paid') this.kp.paid = v === 'full' ? Number(this.kp.agreed) || '' : Number(v);
    this.renderKeypad();
  }

  keypadDone() {
    this.readKeypadInputs();
    const k = this.kp;
    const missing = [!k.site && 'साइट', !k.contractor && 'ठेकेदार', k.agreed === '' && 'तय', k.paid === '' && 'मिला'].filter(Boolean);
    if (missing.length) { toast(`भरिए: ${missing.join(', ')}`); return; }
    const c = { conf: 0.99, source: 'keypad', checked: true };
    this.draft = {
      date: { value: k.date, ...c },
      site: { ...k.site, ...c },
      contractor: { ...k.contractor, ...c },
      ...(k.work ? { work_type: { value: k.work, ...c } } : {}),
      hours: { value: Number(k.hours), ...c },
      wage_agreed: { value: Number(k.agreed), ...c },
      wage_paid: { value: Number(k.paid), ...c },
    };
    this.engines.add('keypad');
    this.hideKeypad();
    this.mode = 'keypad-review';
    return this.readback(++this.gen);
  }

  // ---------------------------------------------------------------- offline + unfinished drafts
  stash() {
    try { localStorage.setItem(STASH_KEY, JSON.stringify({ worker: this.worker.id, date: this.today, draft: this.draft })); } catch { /* private mode */ }
  }
  loadStash() {
    try {
      const s = JSON.parse(localStorage.getItem(STASH_KEY) || 'null');
      if (s && s.worker === this.worker.id && s.date === this.today && Object.keys(s.draft || {}).length) return s;
    } catch { /* ignore */ }
    return null;
  }
  clearStash() { try { localStorage.removeItem(STASH_KEY); } catch { /* ignore */ } }

  queueOffline(payload) {
    try {
      const box = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]');
      box.push(payload);
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(box));
    } catch { /* ignore */ }
    this.app.updateOffline?.();
  }

  async flushOutbox() {
    let box = [];
    try { box = JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); } catch { return; }
    if (!box.length) return;
    const left = [];
    for (const p of box) {
      try { await api.saveLog(p); } catch (e) { if (!(e instanceof ApiError)) left.push(p); }
    }
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(left));
    if (left.length < box.length) { toast(`${box.length - left.length} हाज़िरी भेज दी · sent`); await this.app.refresh(); }
    this.app.updateOffline?.();
  }

  // ---------------------------------------------------------------- rendering
  $(sel) { return this.sheet.querySelector(sel); }

  setPill(state) {
    const el = this.$('#pill');
    if (!el) return;
    const [text, cls] = PILL[state] || PILL.idle;
    el.innerHTML = `<i class="dot"></i><span>${text}</span>`;
    el.className = `state-pill ${cls}`;
  }

  setTalk(state) {
    const t = this.$('#talk');
    if (!t) return;
    t.className = `talk ${state === 'idle' ? '' : state}`;
    t.innerHTML = state === 'listening' ? STOP : MIC;
    t.setAttribute('aria-label', state === 'listening' ? 'Stop listening' : 'Speak');
    this.$('#wave')?.classList.toggle('on', state === 'listening');
  }

  interim(text) { const el = this.$('#interim'); if (el) el.textContent = text ? `“${text}”` : ''; }
  level(v) { const i = this.$('#level i'); if (i) i.style.width = `${Math.round(v * 100)}%`; }

  showYN(on, kind = 'confirm') {
    const el = this.$('#yn');
    if (!el) return;
    el.classList.toggle('show', on);
    const [y, n] = el.querySelectorAll('button');
    if (kind === 'confirm') {
      y.innerHTML = `${icon('check', { size: 18, stroke: 2.6 })}हाँ <small>Yes, save</small>`;
      n.innerHTML = `${icon('pencil', { size: 17 })}बदलो <small>Change</small>`;
    } else {
      y.innerHTML = `${icon('check', { size: 18, stroke: 2.6 })}हाँ <small>Yes</small>`;
      n.innerHTML = `${icon('x', { size: 18, stroke: 2.4 })}नहीं <small>No</small>`;
    }
  }

  addBot(line, extra = null, rich = false) {
    const chat = this.$('#chat');
    if (!chat) return;
    const div = document.createElement('div');
    div.className = `bubble bot${rich ? ' rich' : ''}`;
    div.innerHTML = String(html`${line ? html`<div class="hi">${line.hi}</div><div class="en">${line.en}</div>` : ''}${extra || ''}`);
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
  }

  addUser(text, engine) {
    const chat = this.$('#chat');
    if (!chat) return;
    const [ico, label] = { typed: ['pencil', 'typed'], demo: ['flask', 'demo sample'], button: ['check', 'button'], keypad: ['keyboard', 'keypad'] }[engine]
      || ['mic', String(engine).startsWith('sarvam') ? String(engine) : String(engine).replace('browser:', 'browser speech · ')];
    const div = document.createElement('div');
    div.className = 'bubble user';
    div.innerHTML = String(html`${text}<span class="meta">${ic(ico, { size: 12, stroke: 2.4 })}${label}</span>`);
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
  }

  addResult(res) {
    const l = res.log;
    const names = res.corroborators.map((c) => c.name_hi || c.name);
    this.addBot(null, html`
      <div class="result-top"><span class="label">हाज़िरी लगी · Saved</span>${chip(l.status, { en: true })}</div>
      <div class="result-place">${l.site_name_hi || l.site_name} · ${l.contractor_name_hi || l.contractor_name} · ${l.hours} घंटे</div>
      ${names.length ? html`<div class="result-who">${ic('users', { size: 15 })}${names.join(', ')} ने भी यही बताया · confirmed by co-workers</div>` : ''}
      <div class="progress"><div class="progress-top"><b>${res.after.pakka}<small> / 90</small></b><span class="en">${res.before.pakka} → ${res.after.pakka} पक्के दिन · verified days</span></div>
      <div class="pbar"><i style="width:${Math.min(100, (res.after.pakka / 90) * 100)}%"></i></div></div>`, true);
  }

  renderEntry() {
    const el = this.$('#entry');
    if (!el) return;
    const d = this.draft;
    const cls = (f) => (this.expect === f ? 'asking' : d[f] ? (d[f].conf < LOW && !d[f].checked ? 'low' : 'ok') : '');
    const val = (f, fn) => (d[f] ? fn(d[f]) : html`<span class="ph">${this.expect === f ? 'सुन रहा हूँ…' : '—'}</span>`);
    const date = d.date?.value || this.today;
    const due = d.wage_agreed && d.wage_paid ? d.wage_agreed.value - d.wage_paid.value : null;
    const field = (f, iconName, label, value, full = false) => html`<div class="f ${full ? 'full' : ''} ${cls(f)}"><span class="f-ic">${ic(iconName, { size: 16 })}</span><span class="f-txt"><span class="k">${label}</span><span class="v">${value}</span></span></div>`;
    el.innerHTML = String(html`
      ${field('date', 'calendar', 'दिन · Day', html`${date === this.today ? 'आज' : dateShort(date, 'hi')} <small>${dateShort(date, 'rom')}</small>`)}
      ${field('hours', 'clock', 'घंटे · Hours', val('hours', (s) => html`${hoursWords(s.value, 'hi')} <small>${s.value} h</small>`))}
      ${field('site', 'pin', 'साइट · Site', val('site', (s) => html`${s.hi || s.value}${s.isNew ? html` <small>नई · new</small>` : ''}`), true)}
      ${field('contractor', 'hardhat', 'ठेकेदार · Contractor', val('contractor', (s) => html`${s.hi || s.value}${s.isNew ? html` <small>नए</small>` : ''}`))}
      ${field('work_type', 'hammer', 'काम · Work', val('work_type', (s) => work(s.value, s.label).hi))}
      <div class="money">
        <div class="f ${cls('wage_agreed')}"><span class="k">तय · Agreed</span><span class="v">${val('wage_agreed', (s) => rupees(s.value))}</span></div>
        <div class="f ${cls('wage_paid')}"><span class="k">मिला · Paid</span><span class="v">${val('wage_paid', (s) => rupees(s.value))}</span></div>
        <div class="f due ${due !== null ? 'ok' : ''}"><span class="k">बाकी · Due</span><span class="v">${due !== null ? rupees(Math.max(0, due)) : html`<span class="ph">—</span>`}</span></div>
      </div>`);
  }
}

export { raw };
