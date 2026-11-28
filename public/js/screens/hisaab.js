import { html, dayRow, rupees, chip } from '../ui.js';
import { dateShort } from '/shared/hindi.js';
import * as S from '../say.js';

export function render(app) {
  const { state } = app;
  const d = state.dues;
  return html`
    <div class="spread"><div><div class="h1">हिसाब</div><div class="sub">Dues · what each contractor still owes you</div></div>
      <button class="btn ghost sm" data-action="read-dues">🔊 सुनें</button></div>

    <div class="card"><div class="label">कुल बाकी · Total unpaid</div><div class="big-num money-due" style="margin-top:4px">${rupees(d.total)}</div>
      <div class="sub">${d.byContractor.length ? `${d.byContractor.length} ठेकेदार · from ${d.byContractor.length} contractor(s)` : 'किसी पे कुछ बाकी नहीं · nothing owed'}</div></div>

    ${d.byContractor.map((e) => html`<div class="card">
      <div class="spread"><div><b style="font-size:18px">${e.contractor_hi || e.contractor}</b><div class="sub">${e.days.length} दिन · ${e.days.length} days</div></div>
        <div class="big-num money-due" style="font-size:26px">${rupees(e.amount)}</div></div>
      <table class="t" style="margin-top:10px">
        <thead><tr><th>दिन</th><th>साइट</th><th class="num">तय</th><th class="num">मिला</th><th class="num">बाकी</th></tr></thead>
        <tbody>${e.days.map((x) => html`<tr><td>${dateShort(x.date, 'hi')}<div>${chip(x.status)}</div></td><td>${x.site_hi || x.site || '—'}</td><td class="num">${rupees(x.agreed)}</td><td class="num">${rupees(x.paid)}</td><td class="num money-due"><b>${rupees(x.due)}</b></td></tr>`)}</tbody>
      </table>
      <div class="btn-row"><a class="btn red sm" href="/shikayat?contractor=${e.contractorId}" data-link>📣 शिकायत करें · Complain</a></div>
    </div>`)}

    <div class="section-title">सभी दिन · All logged days <span class="en">${state.logs.length} recent</span></div>
    <div class="card" style="padding:10px 12px">
      <div class="en">${chip('pakka')} = ठेकेदार ने हाँ कहा, या 2+ साथियों ने वही साइट/ठेकेदार/दिन बताया · contractor said yes, or 2+ co-workers logged the same site, contractor and day.
      ${chip('kaccha')} = अभी पुष्टि बाकी · awaiting confirmation. ${chip('vivaad')} = ठेकेदार ने मना किया · disputed. ${chip('adhoora')} = जानकारी अधूरी · incomplete.</div>
    </div>
    <div class="days">${state.logs.map((l) => dayRow(l, state.today))}</div>
  `;
}

export function mount(app) {
  app.actions['read-dues'] = () => app.voice.speak(S.duesAnswer(app.state.dues));
}
