// The NGO / union helper desk: fix incomplete entries, see disputes, catch suspicious patterns, audit the record.
import { html, rupees, chip, toast } from '../ui.js';
import { api } from '../api.js';
import { dateShort } from '/shared/hindi.js';

export async function render(app) {
  const [h, ev] = await Promise.all([api.helper(), api.events()]);
  app.helperData = h;
  const t = h.totals;
  const pct = t.logs ? Math.round((t.pakka / t.logs) * 100) : 0;
  const people = h.workers.filter((w) => !['w_bablu', 'w_chhotu', 'w_guddu'].includes(w.id) || h.risks.some((r) => r.workerId === w.id));
  return html`
  <div class="wide-inner">
    <div class="wide-top">
      <div class="row"><img src="/img/logo.svg" width="40" height="40" alt=""><div><div class="h1" style="margin:0">Haazri helper desk</div><div class="sub">For the NGO / union volunteer who supports a labour chowk · हेल्पर दीदी का डेस्क</div></div></div>
      <div class="btn-row" style="margin:0"><a class="btn ghost sm" href="/" data-link>← Worker app</a><button class="btn ghost sm" data-action="reset-demo">↺ Reset demo data</button></div>
    </div>

    <div class="kpis">
      <div class="kpi"><div class="label">Workers</div><div class="n">${h.workers.length}</div></div>
      <div class="kpi"><div class="label">Days logged</div><div class="n">${t.logs}</div></div>
      <div class="kpi"><div class="label">Verified (Pakka)</div><div class="n">${pct}%</div><div class="sub">${t.pakka} days</div></div>
      <div class="kpi"><div class="label">Need attention</div><div class="n">${t.adhoora + t.vivaad}</div><div class="sub">${t.adhoora} incomplete · ${t.vivaad} disputed</div></div>
      <div class="kpi"><div class="label">Certificates</div><div class="n">${h.certificates.length}</div></div>
      <div class="kpi"><div class="label">Record chain</div><div class="n" style="color:${h.chain.ok ? 'var(--green)' : 'var(--red)'}">${h.chain.ok ? '✓ intact' : '✗ broken'}</div><div class="sub">${h.chain.count} hash-linked events</div></div>
    </div>

    <div class="grid2" style="margin-top:14px">
      <div>
        <div class="card"><h3 style="margin:0 0 8px">Needs attention · ध्यान दें</h3>
          ${h.flagged.length ? h.flagged.map((l) => html`<div style="padding:10px 0;border-top:1px solid var(--line)">
            <div class="spread"><div><b>${l.worker_name}</b> · ${dateShort(l.date, 'rom')} · ${l.contractor_name || 'contractor?'} · ${l.site_name || 'site missing'}</div>${chip(l.status)}</div>
            <div class="sub">“${l.transcript || '—'}”</div>
            ${l.status === 'adhoora' ? html`<div class="fix" style="margin-top:6px">
              <select data-fix-site="${l.id}"><option value="">Choose site…</option>${h.sites.filter((s) => s.id !== 's_sant').map((s) => html`<option value="${s.id}">${s.name}</option>`)}</select>
              <button class="btn primary sm" data-action="fix" data-id="${l.id}">Save fix</button><span class="en">The worker said "${l.contractor_name}" but no site. Call or ask at the chowk, then fix.</span></div>`
              : html`<div class="en" style="margin-top:4px">Contractor answered "nahi". ${l.corroborated_by.length} co-worker(s) logged the same day — evidence for a complaint if wages are also unpaid.</div>`}
          </div>`) : html`<div class="sub">Nothing pending.</div>`}
        </div>

        <div class="card"><h3 style="margin:0 0 8px">Workers · मज़दूर</h3>
          <table class="t"><thead><tr><th>Worker</th><th>Home</th><th class="num">Pakka</th><th class="num">Kaccha</th><th class="num">Dues</th><th></th></tr></thead>
          <tbody>${people.map((w) => html`<tr><td><b>${w.name}</b><div class="sub">${w.trade}</div></td><td>${w.home}</td><td class="num">${w.summary.pakka}${w.summary.eligible ? ' ✓' : ''}</td><td class="num">${w.summary.kaccha}</td><td class="num">${w.dues ? rupees(w.dues) : '—'}</td>
            <td><button class="btn ghost sm" data-action="open-as" data-id="${w.id}">Open app as</button></td></tr>`)}</tbody></table>
        </div>
      </div>

      <div>
        <div class="card"><h3 style="margin:0 0 8px">Fraud checks · जाँच</h3>
          ${h.risks.length ? h.risks.map((r) => html`<div class="banner amber" style="margin-bottom:8px"><b>Closed circle: ${r.worker}</b><div style="font-weight:500">${r.detail}</div><div class="en" style="color:inherit">Suggested: visit the site once; ask the contractor to confirm one day.</div></div>`)
            : html`<div class="sub">No suspicious patterns.</div>`}
          <div class="en">Haazri never needs the contractor, so it must catch fake mutual vouching instead: groups that only ever verify each other, at sites nobody else reports, with no contractor confirmation, are flagged for a field check.</div>
        </div>

        <div class="card"><h3 style="margin:0 0 8px">Audit trail · हर बदलाव दर्ज</h3>
          <div class="en" style="margin-bottom:6px">Every create, edit, delete, confirmation and certificate is an append-only event whose SHA-256 hash covers the previous one. Change any past record and verification fails.</div>
          <table class="t"><thead><tr><th>#</th><th>Event</th><th>By</th><th>Hash</th></tr></thead>
          <tbody>${ev.events.slice(0, 14).map((e) => html`<tr><td>${e.seq}</td><td>${e.type}</td><td>${e.actor}</td><td class="mono" style="font-family:ui-monospace,monospace;font-size:11px">${e.hash.slice(0, 12)}…</td></tr>`)}</tbody></table>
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
