// What a welfare-board officer sees after scanning or opening the certificate's verification link.
import { html, ic } from '../ui.js';
import { api } from '../api.js';
import { WORK_TYPES } from '/shared/hindi.js';

const fmt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function render(app, [code]) {
  let v;
  try { v = await api.verify(code); } catch {
    return html`<div class="wide-inner"><div class="panel"><div class="verified-hero"><div class="mark warn">${ic('alert', { size: 30 })}</div><div><div class="h1" style="margin:0">No certificate with code ${code}</div><div class="sub">Check the code printed on the certificate.</div></div></div></div></div>`;
  }
  const ok = v.chain.ok && v.chain.anchored && v.stillValid >= Math.min(90, v.certificate.days);
  const byContractor = v.days.filter((d) => d.reason === 'contractor_confirmed').length;
  return html`<div class="wide-inner">
    <div class="wide-top"><div class="wide-brand"><img src="/img/logo.svg" width="40" height="40" alt=""><div><div class="t">Record verification</div><div class="sub">For welfare-board officers and unions · सत्यापन</div></div></div>
      <a class="btn ghost sm" href="/" data-link>${ic('arrowLeft', { size: 15 })}Worker app</a></div>

    <div class="panel"><div class="verified-hero">
      <div class="mark ${ok ? '' : 'warn'}">${ic(ok ? 'shield' : 'alert', { size: 30 })}</div>
      <div><div class="h1" style="margin:0">${ok ? `Verified: ${v.stillValid} days of building work` : 'Check needed'}</div>
        <div class="sub">${v.worker.name} (${v.worker.name_hi}) · ${v.worker.home} · ${fmt(v.certificate.from)} – ${fmt(v.certificate.to)} · certificate ${v.certificate.code}</div></div></div>
      <div class="kpis" style="margin-top:16px">
        <div class="kpi"><span class="kpi-ic">${ic('award', { size: 18 })}</span><div class="label">Days on certificate</div><div class="n">${v.certificate.days}</div></div>
        <div class="kpi"><span class="kpi-ic">${ic('checkCircle', { size: 18 })}</span><div class="label">Still verified today</div><div class="n ok">${v.stillValid}</div></div>
        <div class="kpi"><span class="kpi-ic indigo">${ic('hardhat', { size: 18 })}</span><div class="label">Confirmed by contractor</div><div class="n">${byContractor}</div><div class="sub">others: 2+ co-workers each</div></div>
        <div class="kpi"><span class="kpi-ic">${ic('hash', { size: 18 })}</span><div class="label">Record chain</div><div class="n ${v.chain.ok && v.chain.anchored ? 'ok' : 'bad'}">${v.chain.ok && v.chain.anchored ? 'Intact' : 'Altered'}</div><div class="sub">${v.chain.count} events · anchored at #${v.certificate.chainSeq}</div></div>
      </div>
    </div>

    <div class="panel"><p class="panel-title"><span class="pt-ic">${ic('users', { size: 16 })}</span>How each day was verified</p>
      <div class="en" style="margin-bottom:10px;line-height:1.5">A day counts only if the contractor confirmed it by voice, or at least two other workers independently logged the same site, contractor and date that evening. Co-worker names are shortened for privacy; full details are available to the board on request.</div>
      <table class="t"><thead><tr><th>#</th><th>Date</th><th>Site</th><th>Employer / contractor</th><th>Work</th><th class="num">Hrs</th><th>Evidence</th><th>Status</th></tr></thead>
      <tbody>${v.days.map((d, i) => html`<tr><td>${i + 1}</td><td>${d.date ? fmt(d.date) : '—'}</td><td>${d.site || '—'}</td><td>${d.contractor || '—'}</td><td>${(WORK_TYPES[d.work_type] || WORK_TYPES.kaam).rom}</td><td class="num">${d.hours ?? ''}</td>
        <td>${d.reason === 'contractor_confirmed' ? 'Contractor said “haan”' : (d.coworkers || []).join(', ')}</td><td>${d.stillValid ? html`<span class="chip pakka">${ic('check', { size: 13 })}valid</span>` : html`<span class="chip vivaad">${ic('alert', { size: 13 })}${d.status || 'missing'}</span>`}</td></tr>`)}</tbody></table>
    </div>

    <div class="panel"><p class="panel-title"><span class="pt-ic indigo">${ic('landmark', { size: 16 })}</span>Legal basis</p>
      <p class="sub" style="margin:0;line-height:1.55">Registration needs 90 days of building or construction work in the preceding 12 months (Code on Social Security, 2020, s.106, in force since 21 Nov 2025; earlier BOCW Act 1996, s.12). The Ministry of Labour's Model Welfare Scheme (2018) lets boards accept self-certification that gives full details of sites, employers and days, verifiable at any given time — this page is that verification.</p>
      <p class="mono" style="margin:10px 0 0;color:var(--ink-3)">anchor ${v.certificate.chainHash} · chain head ${v.chain.head || '—'}</p>
    </div>
  </div>`;
}
