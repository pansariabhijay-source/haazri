// Tiny rendering helpers. Every interpolated value is escaped unless wrapped in raw():
// names and sentences come from speech, so nothing user-said is ever trusted as HTML.
import { STATUS, WORK_TYPES, dateShort, weekdayName, rupees } from '/shared/hindi.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((v, i) => {
    if (v instanceof Raw) out += v.s;
    else if (Array.isArray(v)) out += v.map((x) => (x instanceof Raw ? x.s : esc(x))).join('');
    else if (v === false || v === null || v === undefined) out += '';
    else out += esc(v);
    out += strings[i + 1];
  });
  return raw(out);
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function chip(status) {
  const s = STATUS[status] || STATUS.kaccha;
  return html`<span class="chip ${status}" title="${s.en}">${s.icon} ${s.hi} <span class="en" style="color:inherit;opacity:.75">${s.en}</span></span>`;
}

export function work(key, label) {
  const w = WORK_TYPES[key] || WORK_TYPES.kaam;
  return { ...w, hi: label || w.hi };
}

export function dayRow(log, today, extraClass = '') {
  const [, , d] = log.date.split('-');
  const wk = weekdayName(log.date, 'rom').slice(0, 3);
  const w = work(log.work_type, log.work_label);
  const due = log.wage_agreed != null && log.wage_paid != null ? log.wage_agreed - log.wage_paid : null;
  const isToday = log.date === today;
  return html`<div class="day ${extraClass}">
    <div class="date"><b>${Number(d)}</b><span>${isToday ? 'आज' : wk}</span></div>
    <div class="what">
      <div class="t">${w.icon} ${log.site_name_hi || log.site_name || 'साइट?'}</div>
      <div class="s">${log.contractor_name_hi || log.contractor_name || 'ठेकेदार?'} · ${w.hi} · ${log.hours ?? '?'} घंटे</div>
    </div>
    <div class="right">${chip(log.status)}<span class="m">${log.wage_paid != null ? rupees(log.wage_paid) : '—'}${due > 0 ? html` <span class="money-due">(−${rupees(due)})</span>` : ''}</span></div>
  </div>`;
}

export function ring(value, total = 90, size = 132) {
  const r = (size - 16) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / total);
  return html`<div class="ring ${value >= total ? 'done' : ''}" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="12"/>
      <circle class="bar" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="12" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" data-circ="${c}"/>
    </svg>
    <div class="center"><b data-ring-num>${value}</b><span>/${total} पक्के दिन</span></div>
  </div>`;
}

export function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

export function confetti(container) {
  const box = document.createElement('div');
  box.className = 'confetti';
  const colors = ['#0F7B55', '#E8590C', '#F2C76B', '#3A35A8', '#46C98F'];
  for (let i = 0; i < 60; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = `${Math.random() * 0.5}s`;
    p.style.transform = `rotate(${Math.random() * 180}deg)`;
    box.appendChild(p);
  }
  container.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

export const fmtDate = (iso) => dateShort(iso, 'hi');
export { rupees, STATUS };
