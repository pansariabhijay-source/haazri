// What a contractor sees when the worker chooses to send a confirmation link: one question, one tap or one word.
import { html, rupees, chip } from '../ui.js';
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
  try { v = await api.confirmView(token); } catch { return html`<div class="card"><b>यह लिंक सही नहीं है · This link is not valid.</b></div>`; }
  app.confirmView = v;
  const l = v.log;
  const answered = l.contractor_confirmed === 1 || l.contractor_confirmed === 0;
  const q = line(v);
  return html`
    <div class="label" style="margin-top:6px">हाज़िरी · ठेकेदार पुष्टि · Contractor confirmation</div>
    <div class="h1" style="margin-top:6px">${q.hi}</div>
    <div class="sub" style="margin-top:6px">${q.en}</div>
    <div class="card"><div class="spread"><b>${l.site_name_hi || l.site_name}</b>${chip(l.status)}</div>
      <div class="sub">${dateShort(l.date, 'hi')} · ${l.hours} घंटे · ${rupees(l.wage_agreed)} तय · ${v.worker.name}</div></div>
    ${answered ? html`<div class="banner ${l.contractor_confirmed ? 'green' : 'amber'}" style="margin-top:14px">${l.contractor_confirmed ? '✓ आपने हाँ कहा — धन्यवाद। · You confirmed this day. Thank you.' : 'आपने मना किया — विवाद दर्ज हुआ। · You said no — recorded as disputed.'}</div>`
      : html`<div style="display:grid;gap:10px;margin-top:16px">
        <button class="btn primary block" style="font-size:20px;padding:16px" data-action="answer" data-a="yes">✅ हाँ, सही है <small>Yes</small></button>
        <button class="btn ghost block" style="font-size:20px;padding:16px" data-action="answer" data-a="no">❌ नहीं <small>No</small></button>
        <button class="btn ghost block" data-action="answer-voice">🎙️ बोलकर जवाब दें · Answer by voice</button>
        <button class="btn ghost block" data-action="listen-q">🔊 सुनें · Listen</button></div>`}
    <p class="en" style="margin-top:16px">Your answer is added to ${v.worker.name}'s work record. Nothing else about you is shared. Saying yes takes one tap and helps your worker get welfare benefits they are entitled to.</p>`;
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
    el.textContent = '● सुन रहा हूँ · Listening…';
    try {
      const { text } = await app.voice.listen({});
      const r = await api.understand({ text, worker: app.confirmView.log.worker_id });
      if (r.intent === 'yes' || r.yesNo === 'yes') return answer('yes');
      if (r.intent === 'no' || r.yesNo === 'no') return answer('no');
      el.textContent = `"${text}" — हाँ या नहीं बोलिए · say yes or no`;
    } catch {
      el.textContent = '🎙️ दोबारा बोलें · Try again';
    }
  };
}
