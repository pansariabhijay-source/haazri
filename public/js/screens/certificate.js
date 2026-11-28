import { html, toast, ring, ic } from '../ui.js';
import { api } from '../api.js';
import { dateShort, WORK_TYPES } from '/shared/hindi.js';
import * as S from '../say.js';

const fmt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function render(app) {
  const data = await api.certificate(app.workerId);
  app.certData = data;
  const s = data.summary;
  if (!data.eligible) return notYet(app, data);
  const cert = data.latest;
  if (!cert) {
    return html`<div class="page-head"><div><div class="h1">सर्टिफिकेट</div><div class="sub">90-day work certificate</div></div></div>
      <div class="card" style="text-align:center;padding:22px 16px">
        <div style="display:flex;justify-content:center">${ring(s.pakka, 90, { theme: 'light' })}</div>
        <div class="h1" style="font-size:20px;margin-top:12px">${s.pakka} पक्के दिन — सर्टिफिकेट बन सकता है</div>
        <div class="sub">You have ${s.pakka} verified days in the last 12 months.</div>
        <button class="btn primary block" style="margin-top:14px" data-action="issue-cert">${ic('award', { size: 18 })}सर्टिफिकेट बनाएँ · Make certificate</button></div>`;
  }
  return documentView(app, data, cert);
}

function notYet(app, data) {
  const s = data.summary;
  const kaccha = app.state.logs.filter((l) => l.status === 'kaccha');
  return html`<div class="page-head"><div><div class="h1">सर्टिफिकेट</div><div class="sub">90-day work certificate</div></div>
      <button class="icon-btn" data-action="speak-cert" aria-label="Listen">${ic('volume', { size: 18 })}</button></div>
    <div class="card" style="display:flex;gap:16px;align-items:center">${ring(s.pakka, 90, { theme: 'light', size: 108 })}
      <div><div class="h1" style="font-size:19px;margin:0">${90 - s.pakka} दिन और चाहिए</div><div class="sub" style="margin-top:4px">${90 - s.pakka} more verified days. Boards register a worker with 90 days of building work in 12 months (Code on Social Security 2020, s.106).</div></div></div>
    ${kaccha.length ? html`<div class="section-title">कच्चे दिन पक्के करवाएँ <span class="en">Get days confirmed</span></div>
      <div class="list">
        <div class="row" style="grid-template-columns:1fr"><div class="sub">A day turns Pakka when two co-workers log the same site and contractor, or the contractor says “haan”. Asking the contractor is your choice.</div></div>
        ${kaccha.map((l) => html`<div class="row" style="grid-template-columns:1fr auto">
          <div class="row-main"><p class="row-t">${dateShort(l.date, 'hi')} · ${l.site_name_hi || l.site_name}</p><p class="row-s">${l.contractor_name_hi || l.contractor_name} · ${l.corroborated_by.length} साथी · co-workers</p></div>
          <button class="btn ghost sm" data-action="confirm-link" data-id="${l.id}">${ic('link', { size: 14 })}ठेकेदार से हाँ</button></div>`)}
      </div>` : ''}`;
}

export function documentView(app, data, cert) {
  const w = data.worker;
  const rows = data.rows;
  const sites = new Set(rows.map((r) => r.site));
  const employers = new Set(rows.map((r) => r.contractor));
  const url = `${location.origin}/verify/${cert.code}`;
  return html`
    <div class="page-head no-print"><div><div class="h1">सर्टिफिकेट</div><div class="sub">Ready to print or share</div></div></div>
    <div class="btn-row no-print">
      <button class="btn primary sm" data-action="print">${ic('printer', { size: 15 })}प्रिंट / PDF</button>
      <button class="btn ghost sm" data-action="share" data-text="${`${w.name} — Haazri self-certification: ${cert.days} verified days of building work (${fmt(cert.from_date)} – ${fmt(cert.to_date)}). Verify: ${url}`}">${ic('message', { size: 15 })}WhatsApp</button>
      <a class="btn ghost sm" href="/verify/${cert.code}" data-link>${ic('shield', { size: 15 })}अधिकारी जाँच · Officer view</a>
      <button class="btn ghost sm" data-action="speak-cert" aria-label="Listen">${ic('volume', { size: 15 })}</button>
    </div>
    <article class="doc" aria-label="Self-certification document">
      <div class="doc-band">
        <div class="brandline"><img src="/img/logo.svg" width="26" height="26" alt="" style="border-radius:7px"><span>हाज़िरी · Haazri<br><small>Voice record of building work</small></span></div>
        <div class="seal"><b>${cert.days}</b><span>verified</span></div>
      </div>
      <h2>स्व-प्रमाणन: भवन एवं अन्य निर्माण कार्य के ${cert.days} दिन</h2>
      <h3>Self-certification of ${cert.days} days of building and other construction work<br>
      for registration / renewal as a beneficiary — Code on Social Security, 2020, s.106 (earlier BOCW Act, 1996, s.12)</h3>
      <div class="stamp"><span>${ic('checkCircle', { size: 15 })} ${cert.days} verified days in 12 months</span><span>Code: ${cert.code}</span></div>
      <div class="kv">
        <b>Worker / श्रमिक</b><span>${w.name} (${w.name_hi})</span>
        <b>Home / निवास</b><span>${w.home} (${w.home_hi})</span>
        <b>Trade / काम</b><span>${w.trade}</span>
        <b>Mobile</b><span>${w.phone}</span>
        <b>Period / अवधि</b><span>${fmt(cert.from_date)} – ${fmt(cert.to_date)}</span>
        <b>Sites · Employers</b><span>${sites.size} sites · ${employers.size} employers/contractors</span>
        <b>Verify online</b><span>${url}</span>
      </div>
      <table class="t">
        <thead><tr><th>#</th><th>Date</th><th>Site</th><th>Employer / contractor</th><th>Work</th><th class="num">Hrs</th><th>Verified by</th></tr></thead>
        <tbody>${rows.map((r, i) => html`<tr><td>${i + 1}</td><td>${fmt(r.date)}</td><td>${r.site}</td><td>${r.contractor}</td><td>${(WORK_TYPES[r.work_type] || WORK_TYPES.kaam).rom}</td><td class="num">${r.hours}</td>
          <td>${r.verifiedBy === 'contractor' ? 'Contractor (by voice)' : `Co-workers: ${r.coworkers.join(', ')}`}</td></tr>`)}</tbody>
      </table>
      <p><b>घोषणा (${w.name_hi}):</b> पिछले 12 महीनों में ऊपर लिखी साइटों पर, लिखे गए ठेकेदारों के यहाँ, मैंने ${cert.days} दिन भवन निर्माण का काम किया। हर दिन का विवरण उसी शाम मेरी आवाज़ में दर्ज हुआ, और उसी साइट के साथी मज़दूरों या ठेकेदार ने उसकी पुष्टि की।</p>
      <p><b>Declaration:</b> I, ${w.name}, declare that I was engaged in building or other construction work on the ${cert.days} days listed above, at the sites and with the employers named. Each day was recorded in my own voice the same evening, and was corroborated by co-workers who logged the same site, contractor and date, or confirmed by the contractor. As the Model Welfare Scheme for Building and Other Construction Workers (Ministry of Labour &amp; Employment, 2018) requires for self-certification, full details of the sites, employers and days of work are given, and they are verifiable at any time at the link above.</p>
      <p class="en">Where a state requires attestation (e.g. Maharashtra, Punjab, Rajasthan), a registered trade union or employer can attest this record using the verification link.</p>
      <div class="sign"><div>Worker's signature / thumb impression<br><span class="en">Consent given by voice ("haan") · ${fmt(cert.created_at.slice(0, 10))}</span></div><div>Attested by (union / employer, if required)</div></div>
      <p class="mono" style="margin-top:14px">Record integrity: event #${cert.chain_seq} · ${cert.chain_hash}</p>
    </article>`;
}

export function mount(app) {
  app.actions['issue-cert'] = async () => {
    await api.issueCertificate(app.workerId);
    await app.render();
    app.voice.speak(S.certReady());
  };
  app.actions.print = () => window.print();
  app.actions['speak-cert'] = () => app.voice.speak(app.certData?.eligible ? S.certAsk() : S.certNotYet(app.certData.summary));
  app.actions['confirm-link'] = async (el) => {
    const { path } = await api.confirmLink(el.dataset.id);
    const url = `${location.origin}${path}`;
    try { await navigator.clipboard.writeText(url); toast('लिंक कॉपी हुआ · Link copied — send it to the contractor'); } catch { toast(url, 6000); }
    el.outerHTML = String(html`<a class="btn soft sm" href="${path}" data-link>${ic('external', { size: 14 })}लिंक खोलें</a>`);
  };
}
