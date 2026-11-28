import { html, ring, dayRow, rupees, ic, confetti, $ } from '../ui.js';
import { weekdayName, dateShort } from '/shared/hindi.js';

export function render(app) {
  const { state } = app;
  const s = state.summary;
  const w = state.worker;
  const todayLogs = state.logs.filter((l) => l.date === state.today);
  const shown = app.ringFrom ?? s.pakka;
  const top = state.dues.byContractor[0];
  const need = Math.max(0, 90 - s.pakka);
  return html`
    <section class="hero" aria-label="Verified days">
      <div class="hero-top">
        <div>
          <p class="hero-hello">नमस्ते, ${w.name_hi.split(' ')[0]} जी</p>
          <p class="hero-date">${weekdayName(state.today, 'hi')}, ${dateShort(state.today, 'hi')} · ${w.trade}</p>
        </div>
        <span class="hero-badge">${s.eligible ? html`${ic('award', { size: 14 })}सर्टिफिकेट तैयार` : html`${ic('sparkles', { size: 14 })}${need} दिन और`}</span>
      </div>
      <div class="hero-main">
        ${ring(shown)}
        <div class="hero-copy">
          <p class="k">पक्के दिन</p>
          <p class="s">Verified days in the last 12 months. 90 unlock the welfare-board certificate.</p>
          <a class="hero-link" href="/certificate" data-link>${s.eligible ? 'सर्टिफिकेट देखें' : 'कैसे पक्का होता है?'} ${ic('arrowRight', { size: 15 })}</a>
        </div>
      </div>
      <div class="hero-stats">
        <div class="hero-stat"><b>${s.pakka}</b><span>पक्का</span></div>
        <div class="hero-stat"><b>${s.kaccha}</b><span>कच्चा</span></div>
        <div class="hero-stat"><b>${s.vivaad}</b><span>विवाद</span></div>
        <div class="hero-stat"><b>${s.adhoora}</b><span>अधूरा</span></div>
      </div>
    </section>

    ${top ? html`<a class="tile" href="/hisaab" data-link>
        <span class="tile-ic saffron">${ic('rupee', { size: 21 })}</span>
        <span class="tile-body"><span class="tile-k">बाकी पैसा · Unpaid wages</span><span class="tile-v money-due">${rupees(state.dues.total)}</span></span>
        <span class="tile-side"><b>${top.contractor_hi || top.contractor}</b><small>${top.days.length} दिन · ${top.days.length} days</small></span>
        ${ic('chevronRight', { size: 18 })}
      </a>`
      : html`<div class="tile"><span class="tile-ic green">${ic('checkCircle', { size: 21 })}</span><span class="tile-body"><span class="tile-k">बाकी पैसा · Unpaid wages</span><span class="tile-v">₹0</span></span></div>`}

    ${todayLogs.length ? html`<div class="section-title">आज · Today <span class="en">${weekdayName(state.today, 'rom')}, ${dateShort(state.today, 'rom')}</span></div>
      <div class="list">${todayLogs.map((l) => dayRow(l, state.today, app.justSaved === l.id ? 'new' : ''))}</div>`
      : html`<div class="prompt-card">
        <div class="pc-head"><span class="pc-ic">${ic('mic', { size: 22 })}</span>
          <div><p class="pc-t">आज की हाज़िरी लगाइए</p><p class="pc-s">Tap the green mic and just talk — 15 seconds.</p></div></div>
        <p class="pc-quote">“आज गुप्ता जी की सेक्टर 62 वाली साइट पे शटरिंग किया, आठ घंटे। सात सौ तय था, चार सौ मिले।”</p>
      </div>`}

    <div class="section-title">पिछले दिन · Recent days <a href="/hisaab" data-link>सब देखें · all</a></div>
    <div class="list">${state.logs.filter((l) => l.date !== state.today).slice(0, 8).map((l) => dayRow(l, state.today))}</div>
  `;
}

export function mount(app, root) {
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
