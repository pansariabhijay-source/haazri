// The NGO / union helper desk: fix incomplete entries, see disputes, catch suspicious patterns, audit the record.
import { html, rupees, chip, toast, ic } from '../ui.js';
import { api } from '../api.js';
import { dateShort } from '/shared/hindi.js';

const EVENT_LABEL = { 'log.create': 'Day logged', 'log.status': 'Status changed', 'log.update': 'Entry edited', 'log.delete': 'Entry deleted', 'confirm.request': 'Contractor link sent', 'confirm.answer': 'Contractor answered', 'certificate.issue': 'Certificate issued', 'complaint.file': 'Complaint prepared', 'contractor.create': 'New contractor', 'site.create': 'New site' };

export async function render(app) {
  const [h, ev] = await Promise.all([api.helper(), api.events()]);
  app.helperData = h;
  const t = h.totals;
  const pct = t.logs ? Math.round((t.pakka / t.logs) * 100) : 0;
  const people = h.workers.filter((w) => !['w_bablu', 'w_chhotu', 'w_guddu'].includes(w.id) || h.risks.some((r) => r.workerId === w.id));
  return html`
  <div class="wide-inner">
    <div class="wide-top">
      <div class="wide-brand"><img src="/img/logo.svg" width="40" height="40" alt=""><div><div class="t">Helper desk</div><div class="sub">For the NGO or union volunteer at a labour chowk · हेल्पर डेस्क</div></div></div>
      <div class="btn-row" style="margin:0"><a class="btn ghost sm" href="/" data-link>${ic('arrowLeft', { size: 15 })}Worker app</a><button class="btn ghost sm" data-action="reset-demo">${ic('reset', { size: 15 })}Reset demo data</button></div>
    </div>

    <div class="kpis">
      <div class="kpi"><span class="kpi-ic">${ic('users', { size: 18 })}</span><div class="label">Workers</div><div class="n">${h.workers.length}</div></div>
      <div class="kpi"><span class="kpi-ic">${ic('calendar', { size: 18 })}</span><div class="label">Days logged</div><div class="n">${t.logs}</div></div>
      <div class="kpi"><span class="kpi-ic">${ic('checkCircle', { size: 18 })}</span><div class="label">Verified (Pakka)</div><div class="n ok">${pct}%</div><div class="sub">${t.pakka} days</div></div>
      <div class="kpi"><span class="kpi-ic amber">${ic('alert', { size: 18 })}</span><div class="label">Need attention</div><div class="n">${t.adhoora + t.vivaad}</div><div class="sub">${t.adhoora} incomplete · ${t.vivaad} disputed</div></div>
      <div class="kpi"><span class="kpi-ic indigo">${ic('award', { size: 18 })}</span><div class="label">Certificates</div><div class="n">${h.certificates.length}</div></div>
      <div class="kpi"><span class="kpi-ic">${ic('shield', { size: 18 })}</span><div class="label">Record chain</div><div class="n ${h.chain.ok ? 'ok' : 'bad'}">${h.chain.ok ? 'Intact' : 'Broken'}</div><div class="sub">${h.chain.count} hash-linked events</div></div>
    </div>

    <div class="grid2">
      <div>
        <div class="panel"><p class="panel-title"><span class="pt-ic amber">${ic('pencil', { size: 16 })}</span>Needs attention · ध्यान दें</p>
          ${h.flagged.length ? h.flagged.map((l) => html`<div class="flag">
            <div class="result-top"><div><b>${l.worker_name}</b> <span class="sub">· ${dateShort(l.date, 'rom')} · ${l.contractor_name || 'contractor?'} · ${l.site_name || 'site missing'}</span></div>${chip(l.status, { en: true })}</div>
            <div class="quote">“${l.transcript || '—'}”</div>
            ${l.status === 'adhoora' ? html`<div class="fix">
              <select data-fix-site="${l.id}" aria-label="Site"><option value="">Choose site…</option>${h.sites.filter((s) => s.id !== 's_sant').map((s) => html`<option value="${s.id}">${s.name}</option>`)}</select>
              <button class="btn primary sm" data-action="fix" data-id="${l.id}">${ic('check', { size: 14 })}Save fix</button><span class="en">The worker said “${l.contractor_name}” but no site. Ask at the chowk, then fix.</span></div>`
              : html`<div class="en" style="margin-top:6px">Contractor answered “nahi”. ${l.corroborated_by.length} co-worker(s) logged the same day — evidence for a complaint if wages are also unpaid.</div>`}
          </div>`) : html`<div class="sub">Nothing pending.</div>`}
        </div>

        <div class="panel"><p class="panel-title"><span class="pt-ic">${ic('users', { size: 16 })}</span>Workers · मज़दूर</p>
          <table class="t"><thead><tr><th>Worker</th><th>Home</th><th class="num">Pakka</th><th class="num">Kaccha</th><th class="num">Dues</th><th></th></tr></thead>
          <tbody>${people.map((w) => html`<tr><td><b>${w.name}</b><div class="sub">${w.trade}</div></td><td>${w.home}</td><td class="num"><b>${w.summary.pakka}</b>${w.summary.eligible ? html` ${chip('pakka')}` : ''}</td><td class="num">${w.summary.kaccha}</td><td class="num">${w.dues ? rupees(w.dues) : '—'}</td>
            <td style="text-align:right"><button class="btn ghost sm" data-action="open-as" data-id="${w.id}">Open as ${ic('chevronRight', { size: 14 })}</button></td></tr>`)}</tbody></table>
        </div>
      </div>

      <div>
        <div class="panel"><p class="panel-title"><span class="pt-ic amber">${ic('search', { size: 16 })}</span>Fraud checks · जाँच</p>
          ${h.risks.length ? h.risks.map((r) => html`<div class="risk-card"><b>${ic('alert', { size: 15 })}Closed circle: ${r.worker}</b><p>${r.detail}</p><p class="en" style="color:inherit;opacity:.85">Suggested: visit the site once; ask the contractor to confirm one day.</p></div>`)
            : html`<div class="sub">No suspicious patterns.</div>`}
          <div class="en" style="line-height:1.5">Haazri never needs the contractor, so it watches for fake mutual vouching instead: groups that only verify each other, at sites nobody else reports, with no contractor confirmation.</div>
        </div>

        <div class="panel"><p class="panel-title"><span class="pt-ic indigo">${ic('hash', { size: 16 })}</span>Audit trail · हर बदलाव दर्ज</p>
          <div class="en" style="margin-bottom:8px;line-height:1.5">Every change is an append-only event whose SHA-256 hash covers the previous one. Change any past record and verification fails.</div>
          <table class="t"><thead><tr><th>#</th><th>Event</th><th>By</th><th>Hash</th></tr></thead>
          <tbody>${ev.events.slice(0, 12).map((e) => html`<tr><td>${e.seq}</td><td>${EVENT_LABEL[e.type] || e.type}</td><td>${e.actor.replace(/^w_/, '')}</td><td class="mono">${e.hash.slice(0, 10)}…</td></tr>`)}</tbody></table>
        </div>
      </div>
    </div>
  </div>`;
}

export function mount(app) {
  app.actions.fix = async (el) => {
    const sel = document.querySelector(`[data-fix-site="${el.dataset.id}"]`);
    if (!sel.value) { toast('Choose a site first'); return; }
    const r = await api.patchLog(el.dataset.id, { site_id: sel.value, actor: 'helper' });
    toast(`Fixed → ${r.log.status}`);
    await app.refresh();
    app.render();
  };
  app.actions['reset-demo'] = async () => {
    await api.reset();
    try { localStorage.removeItem('haazri.draft'); localStorage.removeItem('haazri.outbox'); } catch { /* ignore */ }
    app.lastComplaint = null;
    await app.refresh();
    app.render();
    toast('Demo data reset · Ramesh is back at 89 days');
  };
  app.actions['open-as'] = async (el) => {
    await app.switchWorker(el.dataset.id);
    app.navigate('/');
  };
}
