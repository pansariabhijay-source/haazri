// Tiny rendering helpers. Every interpolated value is escaped unless wrapped in raw():
// names and sentences come from speech, so nothing user-said is ever trusted as HTML.
import { STATUS, WORK_TYPES, dateShort, weekdayName, rupees } from '/shared/hindi.js';
import { icon, STATUS_ICON } from './icons.js';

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

export const ic = (name, opts) => raw(icon(name, opts));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const HI_WEEK = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
export function hiWeekShort(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return HI_WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

export function chip(status, { en = false } = {}) {
  const s = STATUS[status] || STATUS.kaccha;
  return html`<span class="chip ${status}" title="${s.en}">${ic(STATUS_ICON[status] || 'clock', { size: 13 })}${s.hi}${en ? html` <small>${s.en}</small>` : ''}</span>`;
}

export function work(key, label) {
  const w = WORK_TYPES[key] || WORK_TYPES.kaam;
  return { ...w, hi: label || w.hi };
}

export function dayRow(log, today, extraClass = '') {
  const [, , d] = log.date.split('-');
  const w = work(log.work_type, log.work_label);
  const due = log.wage_agreed != null && log.wage_paid != null ? log.wage_agreed - log.wage_paid : null;
  const isToday = log.date === today;
  return html`<div class="row ${extraClass}">
    <div class="row-date ${isToday ? 'today' : ''}"><b>${Number(d)}</b><span>${isToday ? 'आज' : hiWeekShort(log.date)}</span></div>
    <div class="row-main">
      <p class="row-t">${log.site_name_hi || log.site_name || 'साइट?'}</p>
      <p class="row-s">${log.contractor_name_hi || log.contractor_name || 'ठेकेदार?'} · ${log.work_type ? w.hi : 'काम'} · ${log.hours ?? '?'} घंटे</p>
    </div>
    <div class="row-end">${chip(log.status)}<span class="row-amt">${log.wage_paid != null ? rupees(log.wage_paid) : '—'}${due > 0 ? html` <span class="money-due">−${rupees(due)}</span>` : ''}</span></div>
  </div>`;
}

let ringSeq = 0;
export function ring(value, total = 90, { size = 116, stroke = 11, theme = 'dark', label = 'पक्के दिन' } = {}) {
  const r = (size - stroke - 4) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(1, value / total);
  const id = `rg${++ringSeq}`;
  const barStroke = theme === 'light' ? '' : `stroke="url(#${id})"`;
  return html`<div class="ring ${theme === 'light' ? 'light' : ''} ${value >= total ? 'done' : ''}" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#a6ecc8"/></linearGradient></defs>
      <circle class="track" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/>
      <circle class="bar" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}" ${raw(barStroke)} stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}" data-circ="${c}"/>
    </svg>
    <div class="center"><b data-ring-num>${value}</b><span>/${total} ${label}</span></div>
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
  const colors = ['#0E7A55', '#D4531C', '#F2C76B', '#4338CA', '#46C98F'];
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
export { rupees, STATUS, weekdayName };
