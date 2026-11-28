// What a welfare-board officer sees after scanning or opening the certificate's verification link.
import { html } from '../ui.js';
import { api } from '../api.js';
import { WORK_TYPES } from '/shared/hindi.js';

const fmt = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export async function render(app, [code]) {
  let v;
  try { v = await api.verify(code); } catch {
    return html`<div class="wide-inner"><div class="card"><div class="verified-hero"><div class="mark warn">?</div><div><div class="h1" style="margin:0">No certificate with code ${code}</div><div class="sub">Check the code printed on the certificate.</div></div></div></div></div>`;
  }
  const ok = v.chain.ok && v.chain.anchored && v.stillValid >= Math.min(90, v.certificate.days);
  const byContractor = v.days.filter((d) => d.reason === 'contractor_confirmed').length;
  return html`<div class="wide-inner">
    <div class="wide-top"><div class="row"><img src="/img/logo.svg" width="40" height="40" alt=""><div><div class="h1" style="margin:0">Haazri record verification</div><div class="sub">For welfare-board officers and unions · सत्यापन</div></div></div>
      <a class="btn ghost sm" href="/" data-link>← Worker app</a></div>

    <div class="card"><div class="verified-hero">
      <div class="mark ${ok ? '' : 'warn'}">${ok ? '✓' : '!'}</div>
      <div><div class="h1" style="margin:0">${ok ? `Verified: ${v.stillValid} days of building work` : 'Check needed'}</div>
        <div class="sub">${v.worker.name} (${v.worker.name_hi}) · ${v.worker.home} · ${fmt(v.certificate.from)} – ${fmt(v.certificate.to)} · certificate ${v.certificate.code}</div></div></div>
      <div class="kpis" style="margin-top:14px">
        <div class="kpi"><div class="label">Days on certificate</div><div class="n">${v.certificate.days}</div></div>
        <div class="kpi"><div class="label">Still verified today</div><div class="n">${v.stillValid}</div></div>
        <div class="kpi"><div class="label">Confirmed by contractor</div><div class="n">${byContractor}</div><div class="sub">others: 2+ co-workers each</div></div>
        <div class="kpi"><div class="label">Record chain</div><div class="n" style="color:${v.chain.ok && v.chain.anchored ? 'var(--green)' : 'var(--red)'}">${v.chain.ok && v.chain.anchored ? '✓ intact' : '✗ altered'}</div><div class="sub">${v.chain.count} events · anchored at #${v.certificate.chainSeq}</div></div>
      </div>
    </div>

    <div class="card"><h3 style="margin:0 0 8px">How each day was verified</h3>
      <div class="en" style="margin-bottom:8px">A day counts only if the contractor confirmed it by voice, or at least two other workers independently logged the same site, contractor and date that evening. Co-worker names are shortened for privacy; full details are available to the board on request.</div>
      <table class="t"><thead><tr><th>#</th><th>Date</th><th>Site</th><th>Employer / contractor</th><th>Work</th><th class="num">Hrs</th><th>Evidence</th><th>Status</th></tr></thead>
      <tbody>${v.days.map((d, i) => html`<tr><td>${i + 1}</td><td>${d.date ? fmt(d.date) : '—'}</td><td>${d.site || '—'}</td><td>${d.contractor || '—'}</td><td>${(WORK_TYPES[d.work_type] || WORK_TYPES.kaam).rom}</td><td class="num">${d.hours ?? ''}</td>
        <td>${d.reason === 'contractor_confirmed' ? 'Contractor said "haan"' : (d.coworkers || []).join(', ')}</td><td>${d.stillValid ? '✓' : `⚠ ${d.status || 'missing'}`}</td></tr>`)}</tbody></table>
    </div>

    <div class="card"><h3 style="margin:0 0 6px">Legal basis</h3>
      <p class="sub" style="margin:0">Registration needs 90 days of building or construction work in the preceding 12 months (Code on Social Security, 2020, s.106, in force since 21 Nov 2025; earlier BOCW Act 1996, s.12). The Ministry of Labour's Model Welfare Scheme (2018) lets boards accept self-certification that gives full details of sites, employers and days, verifiable at any given time — this page is that verification.</p>
      <p class="mono" style="font-family:ui-monospace,monospace;font-size:11px;word-break:break-all;margin:8px 0 0">anchor ${v.certificate.chainHash} · chain head ${v.chain.head || '—'}</p>
    </div>
  </div>`;
}
