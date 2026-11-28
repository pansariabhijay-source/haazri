// App shell: router, global actions, state refresh. Screens live in ./screens/*.
import { api } from './api.js';
import { Voice } from './voice.js';
import { Conversation } from './convo.js';
import { ReviewerConsole } from './console.js';
import { $, $$, html, toast, ic } from './ui.js';
import { icon } from './icons.js';
import * as home from './screens/home.js';
import * as hisaab from './screens/hisaab.js';
import * as certificate from './screens/certificate.js';
import * as shikayat from './screens/shikayat.js';
import * as confirm from './screens/confirm.js';
import * as helper from './screens/helper.js';
import * as verify from './screens/verify.js';

const ROUTES = [
  { re: /^\/$/, screen: home, tab: '/' },
  { re: /^\/log\/?$/, screen: home, tab: '/', openMic: true },
  { re: /^\/hisaab\/?$/, screen: hisaab, tab: '/hisaab' },
  { re: /^\/certificate\/?$/, screen: certificate, tab: '/certificate' },
  { re: /^\/shikayat\/?$/, screen: shikayat, tab: '/shikayat' },
  { re: /^\/confirm\/([\w-]+)\/?$/, screen: confirm, bare: true },
  { re: /^\/helper\/?$/, screen: helper, wide: true },
  { re: /^\/verify\/([\w-]+)\/?$/, screen: verify, wide: true },
];

const store = {
  get: (k, d = null) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const app = {
  config: null,
  state: null,
  voice: null,
  convo: null,
  console: null,
  actions: {},
  workerId: store.get('haazri.worker', 'w_ramesh'),
  ringFrom: null,

  async refresh({ celebrateFrom = null } = {}) {
    this.state = await api.state(this.workerId);
    if (celebrateFrom !== null) this.ringFrom = celebrateFrom;
    this.renderChrome();
    if (currentRoute().screen === home || !this.convo?.isOpen) await this.render();
    this.console?.render();
  },

  navigate(path, replace = false) {
    history[replace ? 'replaceState' : 'pushState']({}, '', path);
    this.render();
  },

  async switchWorker(id) {
    this.workerId = id;
    store.set('haazri.worker', id);
    this.voice.workerId = id;
    this.convo.close();
    this.convo.greeted = false;
    await this.refresh();
    toast(`अब: ${this.state.worker.name_hi} · Now logging as ${this.state.worker.name}`);
  },

  renderChrome() {
    const w = this.state.worker;
    const initials = w.name.split(' ').map((p) => p[0]).join('').slice(0, 2);
    $('#workerBtn').innerHTML = String(html`<span class="av">${initials}</span>${w.name_hi.split(' ')[0]}${ic('chevronDown', { size: 16 })}`);
    $('#muteBtn').innerHTML = icon(this.voice.muted ? 'volumeOff' : 'volume', { size: 19 });
    this.updateOffline();
  },

  updateOffline() {
    let queued = 0;
    try { queued = JSON.parse(localStorage.getItem('haazri.outbox') || '[]').length; } catch { /* ignore */ }
    $('#offlineBar').hidden = navigator.onLine && !queued;
    if (!navigator.onLine || queued) $('#offlineBar').innerHTML = `${icon('wifiOff', { size: 16 })}<span>नेट नहीं है — ${queued} हाज़िरी फ़ोन में रखी है, नेट आते ही भेज देंगे</span>`;
  },

  async render() {
    const route = currentRoute();
    const params = location.pathname.match(route.re).slice(1);
    const stage = $('#stage');
    const wide = $('#wide');
    this.actions = {};
    if (route.wide) {
      stage.hidden = true;
      wide.hidden = false;
      wide.innerHTML = '<div class="wide-inner"><p class="sub">Loading…</p></div>';
      wide.innerHTML = String(await route.screen.render(this, params));
      route.screen.mount?.(this, wide, params);
      return;
    }
    stage.hidden = false;
    wide.hidden = true;
    $('#tabbar').hidden = Boolean(route.bare);
    $('.top-actions').style.visibility = route.bare ? 'hidden' : 'visible';
    $$('#tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === route.tab));
    const screen = $('#screen');
    screen.innerHTML = String(await route.screen.render(this, params));
    route.screen.mount?.(this, screen, params);
    if (route.openMic && !this.convo.isOpen) this.convo.open();
  },
};

function currentRoute() {
  return ROUTES.find((r) => r.re.test(location.pathname)) || ROUTES[0];
}

function workerMenu(anchor) {
  const existing = $('.menu');
  if (existing) { existing.remove(); return; }
  const menu = document.createElement('div');
  menu.className = 'menu';
  const workers = app.config.workers.filter((w) => !['w_bablu', 'w_chhotu', 'w_guddu'].includes(w.id));
  menu.innerHTML = String(html`<div class="menu-head label">किसकी हाज़िरी? · Log as</div>${workers.map((w) => html`
    <button data-action="switch-worker" data-id="${w.id}" class="${w.id === app.workerId ? 'cur' : ''}"><span class="av">${w.name.split(' ').map((p) => p[0]).join('').slice(0, 2)}</span><span class="mtxt"><b>${w.name_hi}</b><span class="en">${w.trade}</span></span></button>`)}
    <div class="menu-foot en">Demo: switch to a co-worker to see their logs verify each other.</div>`);
  $('#phone').appendChild(menu);
  setTimeout(() => document.addEventListener('click', function off(e) { if (!menu.contains(e.target) && e.target !== anchor) { menu.remove(); document.removeEventListener('click', off); } }), 0);
}

function onClick(e) {
  const link = e.target.closest('a[data-link]');
  if (link && link.origin === location.origin && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (link.hasAttribute('data-close-sheet')) app.convo.close();
    app.navigate(link.pathname + link.search);
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  const c = app.convo;
  const handlers = {
    mic: () => c.open(),
    talk: () => c.onTalk(),
    'say-yes': () => c.yes(),
    'say-no': () => c.no(),
    'close-sheet': () => c.close(),
    keypad: () => c.showKeypad(),
    'type-toggle': () => c.showType(),
    choice: () => c.pickChoice(Number(el.dataset.idx)),
    kp: () => c.onKeypad(el.dataset.k, el.dataset.v),
    'kp-done': () => c.keypadDone(),
    'kp-voice': () => c.onTalk(),
    share: () => c.share(el.dataset.text),
    'toggle-mute': () => { app.voice.muted = !app.voice.muted; store.set('haazri.muted', app.voice.muted ? '1' : '0'); if (app.voice.muted) app.voice.stopSpeaking(); app.renderChrome(); toast(app.voice.muted ? 'आवाज़ बंद · Voice off' : 'आवाज़ चालू · Voice on'); },
    'worker-menu': () => workerMenu(el),
    'switch-worker': () => { $('.menu')?.remove(); app.switchWorker(el.dataset.id); },
    'open-console': () => $('#console').classList.add('open'),
    'close-console': () => $('#console').classList.remove('open'),
  };
  const fn = handlers[a] || app.actions[a];
  if (fn) { e.preventDefault(); fn(el, e); }
}

function paintStaticIcons() {
  $$('#tabbar a[data-ic]').forEach((a) => { a.querySelector('.tab-ic').innerHTML = icon(a.dataset.ic, { size: 23, stroke: 1.9 }); });
  $('#micFab').innerHTML = icon('mic', { size: 28, stroke: 2.2 });
  $('#consoleBtn').innerHTML = icon('flask', { size: 18 });
}

async function boot() {
  paintStaticIcons();
  app.config = await api.config();
  app.voice = new Voice(app.config);
  app.voice.workerId = app.workerId;
  app.voice.muted = store.get('haazri.muted') === '1';
  app.voice.lang = store.get('haazri.lang', 'hi-IN');
  if (!app.config.workers.some((w) => w.id === app.workerId)) app.workerId = 'w_ramesh';
  app.convo = new Conversation(app);
  app.console = new ReviewerConsole(app, $('#console'));
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', () => app.render());
  window.addEventListener('online', () => app.updateOffline());
  window.addEventListener('offline', () => app.updateOffline());
  await app.refresh();
  app.convo.flushOutbox();
  app.voice.voicesReady.then(() => app.console.render());
  window.haazri = app; // handy for reviewers poking around in devtools
}

boot().catch((err) => {
  console.error(err);
  $('#screen').innerHTML = String(html`<div class="card"><b>Haazri could not start.</b><div class="sub">${err.message}</div></div>`);
});
