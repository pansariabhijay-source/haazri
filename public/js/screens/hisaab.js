import { html, dayRow, rupees, chip, ic } from '../ui.js';
import { dateShort } from '/shared/hindi.js';
import * as S from '../say.js';

export function render(app) {
  const { state } = app;
  const d = state.dues;
  return html`
    <div class="page-head"><div><div class="h1">हिसाब</div><div class="sub">Dues: what each contractor still owes you</div></div>
      <button class="icon-btn" data-action="read-dues" aria-label="Read aloud" title="Read aloud">${ic('volume', { size: 18 })}</button></div>

    <div class="tile" style="margin-top:14px">
      <span class="tile-ic saffron">${ic('rupee', { size: 21 })}</span>
      <span class="tile-body"><span class="tile-k">कुल बाकी · Total unpaid</span><span class="tile-v ${d.total ? 'money-due' : ''}">${rupees(d.total)}</span></span>
      <span class="tile-side"><small>${d.byContractor.length ? `${d.byContractor.length} ठेकेदार · contractor${d.byContractor.length > 1 ? 's' : ''}` : 'किसी पे कुछ बाकी नहीं'}</small></span>
    </div>

    ${d.byContractor.map((e) => html`<div class="card">
      <div class="result-top"><div><b style="font-size:17px">${e.contractor_hi || e.contractor}</b><div class="sub">${e.days.length} दिन · ${e.days.length} days unpaid</div></div>
        <div class="num money-due" style="font-size:24px">${rupees(e.amount)}</div></div>
      <table class="t" style="margin-top:10px">
        <thead><tr><th>दिन</th><th>साइट</th><th class="num">तय</th><th class="num">मिला</th><th class="num">बाकी</th></tr></thead>
        <tbody>${e.days.map((x) => html`<tr><td><b>${dateShort(x.date, 'hi')}</b><div style="margin-top:3px">${chip(x.status)}</div></td><td>${x.site_hi || x.site || '—'}</td><td class="num">${rupees(x.agreed)}</td><td class="num">${rupees(x.paid)}</td><td class="num money-due"><b>${rupees(x.due)}</b></td></tr>`)}</tbody>
      </table>
      <div class="btn-row"><a class="btn danger sm" href="/shikayat?contractor=${e.contractorId}" data-link>${ic('megaphone', { size: 15 })}शिकायत करें · Complain</a></div>
    </div>`)}

    <div class="section-title">सभी दिन · All logged days <span class="en">${state.logs.length} recent</span></div>
    <div class="card" style="margin-top:0;padding:12px 14px">
      <div class="en" style="display:grid;gap:6px;line-height:1.45">
        <span>${chip('pakka', { en: true })} contractor said “haan”, or 2+ co-workers logged the same site, contractor and day</span>
        <span>${chip('kaccha', { en: true })} waiting for a second voice · ${chip('vivaad', { en: true })} contractor said no · ${chip('adhoora', { en: true })} details missing</span>
      </div>
    </div>
    <div class="list" style="margin-top:10px">${state.logs.map((l) => dayRow(l, state.today))}</div>
  `;
}

export function mount(app) {
  app.actions['read-dues'] = () => app.voice.speak(S.duesAnswer(app.state.dues));
}
