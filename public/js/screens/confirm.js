// What a contractor sees when the worker chooses to send a confirmation link: one question, one tap or one word.
import { html, rupees, chip, ic } from '../ui.js';
import { api } from '../api.js';
import { dateShort, hoursWords, WORK_TYPES } from '/shared/hindi.js';

const line = (v) => {
  const l = v.log;
  const w = WORK_TYPES[l.work_type] || WORK_TYPES.kaam;
  return {
    hi: `${v.worker.name_hi} ने बताया: ${dateShort(l.date, 'hi')} को आपकी ${l.site_name_hi || l.site_name} साइट पर ${hoursWords(l.hours, 'hi')} घंटे ${l.work_type ? `${w.hi} का ` : ''}काम किया, ${rupees(l.wage_agreed)} तय। सही है?`,
    rom: `${v.worker.name} ne bataya: ${dateShort(l.date, 'rom')} ko aapki ${l.site_name} site par ${l.hours} ghante ${l.work_type ? `${w.rom} ka ` : ''}kaam kiya, ${l.wage_agreed} tay. Sahi hai?`,
    en: `${v.worker.name} says they worked ${l.hours} hours${l.work_type ? ` (${w.en.toLowerCase()})` : ''} at your ${l.site_name} site on ${dateShort(l.date, 'rom')}, at ${rupees(l.wage_agreed)} agreed. Is that right?`,
  };
};

export async function render(app, [token]) {
  let v;
  try { v = await api.confirmView(token); } catch { return html`<div class="ask-card"><b>यह लिंक सही नहीं है · This link is not valid.</b></div>`; }
  app.confirmView = v;
  const l = v.log;
  const answered = l.contractor_confirmed === 1 || l.contractor_confirmed === 0;
  const q = line(v);
  const w = WORK_TYPES[l.work_type] || WORK_TYPES.kaam;
  return html`
    <div class="ask-card">
      <div class="result-top"><span class="label">ठेकेदार पुष्टि · Contractor confirmation</span>${chip(l.status)}</div>
      <p class="ask-q">${q.hi}</p>
      <p class="sub" style="margin:6px 0 0">${q.en}</p>
      <div class="ask-facts">
        <div class="ask-fact">${ic('calendar', { size: 18 })}<span><span class="k">दिन · Day</span><span class="v">${dateShort(l.date, 'hi')}</span></span></div>
        <div class="ask-fact">${ic('clock', { size: 18 })}<span><span class="k">घंटे · Hours</span><span class="v">${l.hours}</span></span></div>
        <div class="ask-fact">${ic('pin', { size: 18 })}<span><span class="k">साइट · Site</span><span class="v">${l.site_name_hi || l.site_name}</span></span></div>
        <div class="ask-fact">${ic('rupee', { size: 18 })}<span><span class="k">तय · Agreed</span><span class="v">${rupees(l.wage_agreed)}</span></span></div>
        <div class="ask-fact" style="grid-column:1/-1">${ic('user', { size: 18 })}<span><span class="k">मज़दूर · Worker</span><span class="v">${v.worker.name_hi} · ${l.work_type ? w.hi : 'काम'}</span></span></div>
      </div>
    </div>
    ${answered ? html`<div class="tile"><span class="tile-ic ${l.contractor_confirmed ? 'green' : 'saffron'}">${ic(l.contractor_confirmed ? 'checkCircle' : 'alert', { size: 21 })}</span><span class="tile-body"><span class="tile-k">${l.contractor_confirmed ? 'आपने हाँ कहा — धन्यवाद' : 'आपने मना किया — विवाद दर्ज हुआ'}</span><span class="sub">${l.contractor_confirmed ? 'You confirmed this day. Thank you.' : 'You said no; it is recorded as disputed.'}</span></span></div>`
      : html`<div style="display:grid;gap:10px;margin-top:14px">
        <button class="btn primary block" style="font-size:18px;padding:16px" data-action="answer" data-a="yes">${ic('check', { size: 20, stroke: 2.6 })}हाँ, सही है <small>Yes</small></button>
        <button class="btn ghost block" style="font-size:18px;padding:16px" data-action="answer" data-a="no">${ic('x', { size: 20, stroke: 2.4 })}नहीं <small>No</small></button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button class="btn soft" data-action="answer-voice">${ic('mic', { size: 17 })}बोलकर जवाब</button>
          <button class="btn soft" data-action="listen-q">${ic('volume', { size: 17 })}सुनें · Listen</button>
        </div></div>`}
    <p class="en" style="margin-top:16px;line-height:1.5">Your answer is added to ${v.worker.name}'s work record. Nothing else about you is shared. Saying yes takes one tap and helps your worker get welfare benefits they are entitled to.</p>`;
}

export function mount(app, root, [token]) {
  const answer = async (a) => {
    await api.confirmAnswer(token, a);
    await app.render();
    app.voice.speak(a === 'yes' ? { hi: 'धन्यवाद। हाज़िरी पक्की हो गई।', rom: 'Dhanyavaad. Haazri pakki ho gayi.', en: 'Thank you. The day is now verified.' } : { hi: 'ठीक है, दर्ज कर लिया।', rom: 'Theek hai, darj kar liya.', en: 'Noted.' });
  };
  app.actions.answer = (el) => answer(el.dataset.a);
  app.actions['listen-q'] = () => app.voice.speak(line(app.confirmView));
  app.actions['answer-voice'] = async (el) => {
    el.textContent = 'सुन रहा हूँ… · Listening';
    try {
      const { text } = await app.voice.listen({});
      const r = await api.understand({ text, worker: app.confirmView.log.worker_id });
      if (r.intent === 'yes' || r.yesNo === 'yes') return answer('yes');
      if (r.intent === 'no' || r.yesNo === 'no') return answer('no');
      el.textContent = `"${text}" — हाँ या नहीं बोलिए`;
    } catch {
      el.textContent = 'दोबारा बोलें · Try again';
    }
  };
}
