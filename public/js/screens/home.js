import { html, ring, dayRow, rupees, chip, confetti, $ } from '../ui.js';
import { weekdayName, dateShort } from '/shared/hindi.js';

export function render(app) {
  const { state } = app;
  const s = state.summary;
  const w = state.worker;
  const todayLogs = state.logs.filter((l) => l.date === state.today);
  const shown = app.ringFrom ?? s.pakka;
  const top = state.dues.byContractor[0];
  return html`
    <div class="hello">
      <div>
        <div class="greet">नमस्ते, ${w.name_hi.split(' ')[0]} जी 🙏</div>
        <div class="sub">${weekdayName(state.today, 'hi')}, ${dateShort(state.today, 'hi')} · ${w.trade} · ${w.home}</div>
      </div>
    </div>

    <div class="card tap ring-card" data-action="go-cert" role="link" aria-label="Verified days">
      ${ring(shown)}
      <div>
        <div class="label">पिछले 12 महीने · Last 12 months</div>
        <div class="legend" style="margin-top:6px">
          <div>${chip('pakka')}<b>${s.pakka}</b></div>
          <div>${chip('kaccha')}<b>${s.kaccha}</b></div>
          <div>${chip('vivaad')}<b>${s.vivaad}</b></div>
          <div>${chip('adhoora')}<b>${s.adhoora}</b></div>
        </div>
        <div class="goal">${s.eligible ? '📜 सर्टिफिकेट तैयार है → · Certificate ready' : `${90 - s.pakka} दिन और — फिर सर्टिफिकेट · ${90 - s.pakka} more for the 90-day certificate`}</div>
      </div>
    </div>

    ${top ? html`<div class="card tap" data-action="go-dues">
      <div class="spread"><div><div class="label">बाकी पैसा · Unpaid wages</div><div class="big-num money-due" style="margin-top:4px">${rupees(state.dues.total)}</div></div>
      <div style="text-align:right"><b>${top.contractor_hi || top.contractor}</b><div class="sub">${top.days.length} दिन · ${top.days.length} days →</div></div></div>
    </div>` : html`<div class="card"><div class="label">बाकी पैसा · Unpaid wages</div><div class="big-num" style="margin-top:4px">₹0</div></div>`}

    ${todayLogs.length ? html`<div class="section-title">आज · Today <span class="en">${weekdayName(state.today, 'rom')}, ${dateShort(state.today, 'rom')}</span></div>
      <div class="days">${todayLogs.map((l) => dayRow(l, state.today, app.justSaved === l.id ? 'today-new' : ''))}</div>`
      : html`<div class="card" style="text-align:center">
        <div style="font-size:18px;font-weight:800">आज की हाज़िरी अभी नहीं लगी</div>
        <div class="sub">Today isn't logged yet. Tap the green mic and just talk — 15 seconds.</div>
        <div class="banner green" style="margin-top:10px;font-size:14.5px;text-align:left">🎙️ "आज गुप्ता जी की सेक्टर 62 वाली साइट पे शटरिंग किया, आठ घंटे। सात सौ तय था, चार सौ मिले।"</div>
      </div>`}

    <div class="section-title">पिछले दिन · Recent days <a href="/hisaab" data-link class="en">सब देखें · all →</a></div>
    <div class="days">${state.logs.filter((l) => l.date !== state.today).slice(0, 8).map((l) => dayRow(l, state.today))}</div>
  `;
}

export function mount(app, root) {
  app.actions['go-cert'] = () => app.navigate('/certificate');
  app.actions['go-dues'] = () => app.navigate('/hisaab');
  const s = app.state.summary;
  const from = app.ringFrom;
  app.ringFrom = null;
  if (from !== null && from !== undefined && from !== s.pakka) {
    const bar = root.querySelector('.ring .bar');
    const num = root.querySelector('[data-ring-num]');
    const circ = Number(bar.dataset.circ);
    requestAnimationFrame(() => {
      bar.style.strokeDashoffset = String(circ * (1 - Math.min(1, s.pakka / 90)));
      let n = from;
      const step = () => { n += 1; num.textContent = String(Math.min(n, s.pakka)); if (n < s.pakka) setTimeout(step, 90); };
      setTimeout(step, 300);
    });
    if (from < 90 && s.pakka >= 90) {
      root.querySelector('.ring').classList.add('done');
      confetti($('#phone'));
    }
  }
}
