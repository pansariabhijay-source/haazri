import { html, rupees, toast } from '../ui.js';
import { api } from '../api.js';
import { WORK_TYPES } from '/shared/hindi.js';
import * as S from '../say.js';

const fmt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function render(app) {
  const q = new URLSearchParams(location.search);
  const ref = q.get('ref') || (app.lastComplaint?.ref ?? null);
  const contractor = q.get('contractor') || app.lastComplaint?.contractor?.id || null;
  const { worker, data } = await api.complaint(app.workerId, contractor);
  app.complaintData = data;
  if (!data) {
    return html`<div class="h1">शिकायत</div><div class="sub">Wage complaint</div>
      <div class="card" style="text-align:center"><div style="font-size:18px;font-weight:800">किसी ठेकेदार पे पैसा बाकी नहीं</div><div class="sub">No contractor owes you money right now.</div></div>`;
  }
  const site = app.state.sites.find((s) => s.name === data.days[0]?.site);
  const area = site?.area || 'the district where the work site is';
  const filed = Boolean(ref);
  return html`
    <div class="h1">शिकायत</div><div class="sub">Wage complaint to the Labour Department</div>
    <div class="card"><div class="spread"><div><b style="font-size:18px">${data.contractor.name_hi || data.contractor.name}</b><div class="sub">${data.days.length} दिन का पैसा बाकी · unpaid for ${data.days.length} days</div></div>
      <div class="big-num money-due" style="font-size:26px">${rupees(data.amount)}</div></div>
      ${filed ? html`<div class="banner green" style="margin-top:10px">✓ शिकायत तैयार · Complaint ${ref}</div>`
        : html`<button class="btn red block" style="margin-top:12px" data-action="file-complaint" data-contractor="${data.contractor.id}">📣 शिकायत दर्ज करें · Prepare complaint</button>`}
      <div class="btn-row no-print"><button class="btn ghost sm" data-action="print">🖨️ प्रिंट / PDF</button>
        <button class="btn ghost sm" data-action="share" data-text="${`Wage complaint${ref ? ` ${ref}` : ''}: ${worker.name} is owed ${rupees(data.amount)} by ${data.contractor.name} for ${data.days.length} days of work. Record: ${location.href}`}">WhatsApp</button>
        <button class="btn ghost sm" data-action="read-complaint">🔊 सुनें</button></div>
    </div>
    <article class="doc">
      <p>To,<br>The Assistant Labour Commissioner / Labour Officer,<br>${area}</p>
      <p><b>Subject:</b> Complaint for non-payment of agreed wages by contractor ${data.contractor.name} — ${rupees(data.amount)} for ${data.days.length} days${ref ? ` (Ref. ${ref})` : ''}</p>
      <p>Sir/Madam,</p>
      <p>I, ${worker.name}, a building worker from ${worker.home} (mobile ${worker.phone}), worked for contractor <b>${data.contractor.name}</b> on the days listed below. The daily wage agreed with me was not paid in full. A total of <b>${rupees(data.amount)}</b> remains unpaid.</p>
      <p>I recorded each day in my own voice on the same evening using Haazri. Co-workers who were present logged the same site, contractor and date, as shown below.</p>
      <table class="t">
        <thead><tr><th>Date</th><th>Site</th><th>Work</th><th class="num">Hrs</th><th class="num">Agreed</th><th class="num">Paid</th><th class="num">Unpaid</th><th>Corroborated by</th></tr></thead>
        <tbody>${data.days.map((d) => html`<tr><td>${fmt(d.date)}</td><td>${d.site || '—'}</td><td>${(WORK_TYPES[d.work_type] || WORK_TYPES.kaam).rom}</td><td class="num">${d.hours}</td><td class="num">${rupees(d.agreed)}</td><td class="num">${rupees(d.paid)}</td><td class="num"><b>${rupees(d.due)}</b></td><td>${d.contractorConfirmed ? 'Contractor (by voice)' : d.coworkers.join(', ') || 'Not yet corroborated'}</td></tr>`)}</tbody>
        <tfoot><tr><td colspan="6"><b>Total unpaid</b></td><td class="num"><b>${rupees(data.amount)}</b></td><td></td></tr></tfoot>
      </table>
      <p>I request you to recover my unpaid wages from the contractor under the Code on Wages, 2019, and to take any further action you find appropriate.</p>
      <p><b>हिंदी सार:</b> ${data.contractor.name_hi || data.contractor.name} पे मेरे ${data.days.length} दिन के ${rupees(data.amount)} बाकी हैं। हर दिन का रिकॉर्ड उसी शाम मेरी आवाज़ में दर्ज हुआ और साथी मज़दूरों ने पुष्टि की। कृपया मेरा बकाया दिलवाएँ।</p>
      <div class="sign"><div>${worker.name}<br><span class="en">Consent given by voice ("haan")</span></div><div>Date: ${fmt(app.state.today)}</div></div>
    </article>`;
}

export function mount(app) {
  app.actions['file-complaint'] = async (el) => {
    const r = await api.fileComplaint(app.workerId, el.dataset.contractor);
    app.lastComplaint = r.complaint;
    toast(`शिकायत तैयार · ${r.complaint.ref}`);
    app.navigate(`/shikayat?ref=${r.complaint.ref}&contractor=${r.complaint.contractor.id}`, true);
  };
  app.actions.print = () => window.print();
  app.actions['read-complaint'] = () => {
    const d = app.complaintData;
    if (d) app.voice.speak(S.complaintAsk({ contractor: d.contractor.name, contractor_hi: d.contractor.name_hi, amount: d.amount, days: d.days }));
  };
}
