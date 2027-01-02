'use strict';
/* Ogun Election Watch. No server: reports stay in this browser unless they are shared by link, file or the team form. */
(() => {
const D = window.OGUN, CFG = window.WATCH || {};
const $ = s => document.querySelector(s);
const el = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
};
const num = n => n.toLocaleString('en-NG');
const many = (n, one, more) => num(n) + ' ' + (n === 1 ? one : more || one + 's');
const css = getComputedStyle(document.documentElement);

const ST = [
  { k: 'none', n: 'No report yet' },
  { k: 'open', n: 'Voting is going well' },
  { k: 'late', n: 'Not opened yet' },
  { k: 'kit', n: 'BVAS or materials problem' },
  { k: 'trouble', n: 'Trouble at the unit' },
  { k: 'count', n: 'Voting closed, counting' },
  { k: 'posted', n: 'Result sheet pasted' }
].map((s, i) => ({ ...s, c: css.getPropertyValue('--s' + i).trim() }));
const URGENT = [4, 3, 2];
const DAYS = [
  { id: 'd1', date: '2027-01-16', n: 'President and National Assembly, 16 Jan 2027' },
  { id: 'd2', date: '2027-02-06', n: 'Governor and House of Assembly, 6 Feb 2027' }
];

/* ---------- places ---------- */
const L = D.l.map((l, i) => ({ i, name: l[0], alias: l[1], zone: l[2], at: l[3][0], rings: l[4], wards: [], a: 0, b: 0 }));
const W = [], U = [];
D.w.forEach((w, i) => {
  const o = { i, l: w[0], name: w[1], no: +w[2], x: w[3], y: w[4], approx: !!w[5], a: U.length };
  w[6].forEach(u => U.push({ i: U.length, l: w[0], w: i, name: u[0], no: u[1], reg: u[2], acc: u[3], cancelled: !!u[4], x: u[5], y: u[6] }));
  o.b = U.length; W.push(o); L[o.l].wards.push(o);
});
L.forEach(l => { l.a = l.wards[0].a; l.b = l.wards[l.wards.length - 1].b; });
const N = U.length;
const p2 = n => String(n).padStart(2, '0');
const code = u => `27/${p2(u.l + 1)}/${p2(W[u.w].no)}/${String(u.no).padStart(3, '0')}`;
const byCode = new Map(U.map(u => [code(u), u]));
const sumReg = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += U[i].reg; return s; };
[...L, ...W].forEach(o => { o.reg = sumReg(o.a, o.b); });
const STATE = { a: 0, b: N, reg: sumReg(0, N), name: 'Ogun State' };

/* ---------- reports ---------- */
const nowMin = () => Math.floor(Date.now() / 60000);
const lagosDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
const clock = m => new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(m * 60000));
/* An election counts its own day and the day after, for late counting. Before it, only today's reports show, as tests. */
const daysOff = d => Math.round((Date.parse(d.date) - Date.parse(lagosDate())) / 864e5);
const open = d => daysOff(d) <= 0 && daysOff(d) >= -1;
let day = DAYS.find(d => daysOff(d) >= -1) || DAYS[1];
const testing = () => daysOff(day) > 0 && !DAYS.some(open);
/* The reports that belong to an election now, in minutes, or null. Anything else is cleared by itself. */
function span(d) {
  const from = x => Math.floor(Date.parse(x + 'T00:00:00+01:00') / 60000);
  if (daysOff(d) > 0) return DAYS.some(open) ? null : [from(lagosDate()), from(lagosDate()) + 1440];
  return [from(d.date), from(d.date) + 2880];
}
const inSpan = (d, t) => { const p = span(d); return !!p && t >= p[0] && t < p[1]; };
const canMark = () => inSpan(day, nowMin());
let R = {};                       // made or added on this device: code -> { s, t, n }
let TEAM = {}, form = '', heard = 0, deaf = false;   // what the team has accepted, never stored here
/* Two sources: our own server answers within seconds, and the Google form stays as the spare. */
let fast = {}, slow = {}, fastOK = false, slowOK = false, slowTried = false, seq = -1;
const LIVE = /^(https:\/\/script\.google\.com\/.+|http:\/\/localhost:\d+)\/exec$/.test((CFG.live || '').trim()) ? CFG.live.trim() : '';
/* With the team form on, the picture shows only what the shared list accepted. Reports on this device wait apart. */
const FAST = /^(https:\/\/[a-z0-9.-]+|http:\/\/localhost:\d+)$/i.test((CFG.server || '').trim()) ? CFG.server.trim() : '';
const TEAMED = !!(LIVE || FAST);
const seen = c => TEAMED ? TEAM[c] : R[c];
const known = () => Object.keys(TEAMED ? TEAM : R);
const mine = c => { const a = R[c], b = TEAM[c]; return a && b ? (a.t >= b.t ? a : b) : a || b; };
const S = new Uint8Array(N);      // status shown now
const key = d => 'ogun-watch:' + d.id;
let saveOK = true;
const valid = r => r && Number.isInteger(r.s) && r.s >= 1 && r.s < ST.length && Number.isFinite(r.t);
function read(d) {
  const out = {}; let gone = 0;
  try {
    const raw = JSON.parse(localStorage.getItem(key(d)) || '{}');
    for (const c in raw) {
      if (!byCode.has(c) || !valid(raw[c]) || !inSpan(d, raw[c].t)) { gone++; continue; }
      out[c] = { s: raw[c].s, t: raw[c].t, n: String(raw[c].n || '').slice(0, 140) };
      if (Number.isFinite(raw[c].o)) out[c].o = raw[c].o;
      if (typeof raw[c].k === 'string') { out[c].k = raw[c].k; out[c].q = !!raw[c].q; }
    }
    if (gone) localStorage.setItem(key(d), JSON.stringify(out));
  } catch (e) { saveOK = false; }
  return out;
}
function save() {
  try { localStorage.setItem(key(day), JSON.stringify(R)); saveOK = true; }
  catch (e) { saveOK = false; toast('This browser could not save the report. Save a file before you close the page.'); }
}
function paint() { if (practice) return; tallies.clear(); S.fill(0); for (const c of known()) S[byCode.get(c).i] = seen(c).s; }
function mark(u, s, note) {
  const c = code(u), old = R[c], was = mine(c);
  if (s === 0) delete R[c]; else R[c] = { s, t: nowMin(), n: (note ?? was?.n ?? '').trim().slice(0, 140) };
  save(); paint(); render();
  return old;
}
function merge(rows) {            // newest report wins
  let added = 0; const max = nowMin() + 10;
  for (const [c, r] of rows) {
    if (!byCode.has(c) || !valid(r) || r.t > max || !inSpan(day, r.t)) continue;
    if (!R[c] || r.t > R[c].t) { R[c] = { s: r.s, t: r.t, n: String(r.n || '').slice(0, 140) }; added++; }
  }
  if (added) { save(); paint(); render(); }
  return added;
}
const tallies = new Map();       // counted once after each change, then reused by every frame
const tally = (a, b) => {
  const k = a * 8192 + b; let t = tallies.get(k);
  if (!t) { t = new Array(ST.length).fill(0); for (let i = a; i < b; i++) t[S[i]]++; tallies.set(k, t); }
  return t;
};
const urgentOf = t => t[2] + t[3] + t[4];

/* ---------- practice run ---------- */
let practice = null;
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function startPractice() {
  const r = rng(Date.now());
  const plan = U.map(() => {
    if (r() < .05) return [];
    const open = 505 + (r() + r() + r()) * 40, end = 870 + r() * 45, ev = [];
    if (r() < .06) ev.push([500 + r() * 50, 2], [open + 60 + r() * 90, 1]); else ev.push([open, 1]);
    if (r() < .045) { const t = 620 + r() * 200; ev.push([t, 3], [t + 25 + r() * 60, 1]); }
    if (r() < .008) { const t = 640 + r() * 200; ev.push([t, 4], [t + 40 + r() * 60, 1]); }
    ev.sort((a, b) => a[0] - b[0]);
    ev.push([end, 5]); if (r() < .9) ev.push([end + 40 + r() * 140, 6]);
    return ev;
  });
  practice = { plan, t: 495, last: performance.now() };
  $('#practice').hidden = false; filter = null; stepPractice(); render(); resize();
}
function stepPractice() {
  const t = practice.t;
  for (let i = 0; i < N; i++) { let s = 0; for (const e of practice.plan[i]) { if (e[0] > t) break; s = e[1]; } S[i] = s; }
  tallies.clear();
  const h = Math.floor(t / 60), m = Math.floor(t % 60);
  $('#pclock').textContent = `${(h + 11) % 12 + 1}:${p2(m)} ${h < 12 ? 'am' : 'pm'}`;
}
function endPractice() { practice = null; $('#practice').hidden = true; filter = null; paint(); render(); resize(); }
setInterval(() => {
  if (!practice || document.hidden || paused) return;
  practice.t = Math.min(1080, practice.t + 5);
  stepPractice(); render(true);
}, 1000);
$('#pstop').onclick = endPractice;

/* ---------- where we are ---------- */
let at = { l: null, w: null, u: null }, filter = null, view = 'flow', sort = 'most';
const place = () => at.w != null ? W[at.w] : at.l != null ? L[at.l] : STATE;
function hashOf(a) {
  if (a.u != null) { const u = U[a.u]; return `#/${u.l + 1}/${W[u.w].no}/${u.no}`; }
  if (a.w != null) return `#/${W[a.w].l + 1}/${W[a.w].no}`;
  return a.l != null ? `#/${a.l + 1}` : '#/';
}
function go(a, quiet) {
  if (!quiet) stopTour();
  at = { l: a.l ?? null, w: a.w ?? null, u: a.u ?? null };
  if (at.u != null) at.w = U[at.u].w;
  if (at.w != null) at.l = W[at.w].l;
  filter = null;
  const h = hashOf(at);
  if (h !== (location.hash || '#/')) history[quiet ? 'replaceState' : 'pushState'](null, '', h);
  relayout(); render(); if (quiet) return;
  const P = $('#panel'); P.scrollTop = 0;
  if (innerWidth <= 860 && (at.u != null || P.getBoundingClientRect().top < 0)) P.scrollIntoView();
}
function fromHash() {
  const m = /^#\/(\d+)(?:\/(\d+)(?:\/(\d+))?)?$/.exec(location.hash); let a = {};
  if (m) {
    const l = L[m[1] - 1], w = l && l.wards.find(x => x.no === +m[2]);
    const u = w && U.slice(w.a, w.b).find(x => x.no === +m[3]);
    if (u) a = { u: u.i }; else if (w) a = { w: w.i }; else if (l) a = { l: l.i };
  }
  go(a, true);
}
addEventListener('popstate', () => { if (!location.hash.startsWith('#r=')) { stopTour(); fromHash(); } });
addEventListener('hashchange', () => { if (location.hash.startsWith('#r=')) openLink(); });

/* ---------- panel ---------- */
const dot = s => el('span', { class: 'dot', style: 'background:' + ST[s].c });
function bar(t) { const n = t.reduce((a, b) => a + b, 0); return el('div', { class: 'bar', 'aria-hidden': 'true' }, [1, 5, 6, 2, 3, 4].filter(s => t[s]).map(s => el('i', { style: `width:${t[s] / n * 100}%;background:${ST[s].c}` }))); }
function unitRow(u, extra) {
  return el('li', {}, el('button', { type: 'button', onclick: () => go({ u: u.i }) },
    el('span', { class: 'n' }, u.name, el('br'), el('small', {}, extra || code(u))),
    S[u.i] ? el('small', { class: 'r tag' }, dot(S[u.i]), short(S[u.i])) : el('small', { class: 'r' }, num(u.reg) + ' voters')));
}
const short = s => ['No report', 'Going well', 'Not opened', 'BVAS/materials', 'Trouble', 'Counting', 'Result pasted'][s];
const whereIs = u => `${W[u.w].name} ward, ${L[u.l].name}`;
function overview(p, title, sub) {
  const t = tally(p.a, p.b), n = p.b - p.a, done = n - t[0];
  return [
    el('h2', {}, title), sub && el('p', { class: 'sub' }, sub),
    el('p', { style: 'margin-top:10px' }, el('b', {}, done ? many(done, 'unit') + ' reported' : 'No reports yet'), ` out of ${num(n)}.`),
    liveLine(), bar(t),
    el('ul', { class: 'keys' }, [1, 2, 3, 4, 5, 6, 0].map(s => el('li', {}, el('button', { type: 'button', 'data-k': 'f' + s, 'aria-pressed': String(filter === s), onclick: () => { filter = filter === s ? null : s; render(); } }, dot(s), el('span', {}, ST[s].n), el('b', {}, num(t[s])))))),
    filter != null && filtered(p)
  ];
}
function filtered(p) {
  const all = U.slice(p.a, p.b).filter(u => S[u.i] === filter);
  return [el('h3', {}, `${ST[filter].n}: ${num(all.length)}`), all.length ? el('ul', { class: 'rows' }, all.slice(0, 40).map(u => unitRow(u, whereIs(u)))) : el('p', { class: 'sub' }, 'No unit here has this report.'), all.length > 40 && el('p', { class: 'fine' }, 'Showing the first 40. Open a local government or ward to narrow the list.')];
}
function attention(p) {
  const hot = [];
  for (const s of URGENT) for (let i = p.a; i < p.b; i++) if (S[i] === s) hot.push(U[i]);
  const quiet = U.slice(p.a, p.b).filter(u => !S[u.i]).sort((a, b) => b.reg - a.reg).slice(0, 5);
  return [
    hot.length > 0 && filter == null && [el('h3', {}, 'Needs attention now'), el('ul', { class: 'rows' }, hot.slice(0, 6).map(u => unitRow(u, whereIs(u))))],
    quiet.length > 0 && filter == null && [el('h3', {}, 'Biggest units with no report'), el('ul', { class: 'rows' }, quiet.map(u => unitRow(u, whereIs(u))))]
  ];
}
function groupRows(list, kind) {
  const rows = list.map(o => ({ o, t: tally(o.a, o.b) }));
  const by = { most: r => -(r.o.b - r.o.a), voters: r => -r.o.reg, problems: r => -urgentOf(r.t), quiet: r => -r.t[0] };
  if (sort === 'name') rows.sort((a, b) => a.o.name.localeCompare(b.o.name)); else rows.sort((a, b) => by[sort](a) - by[sort](b));
  return [
    el('div', { class: 'head' }, el('h3', {}, kind === 'l' ? 'Local governments' : 'Wards'),
      el('select', { 'aria-label': 'Sort by', 'data-k': 'sort', onchange: e => { sort = e.target.value; render(); } },
        [['most', 'Most units'], ['voters', 'Most voters'], ['problems', 'Most problems'], ['quiet', 'Most units not heard from'], ['name', 'Name']].map(([v, n]) => el('option', { value: v, selected: v === sort }, n)))),
    el('ul', { class: 'rows' }, rows.map(({ o, t }) => {
      const n = o.b - o.a, bad = urgentOf(t);
      return el('li', {}, el('button', { type: 'button', 'data-k': kind + o.i, onclick: () => go(kind === 'l' ? { l: o.i } : { w: o.i }) },
        el('span', { class: 'n' }, o.name, el('br'), el('small', {}, (kind === 'l' ? many(o.wards.length, 'ward') + ', ' : '') + many(n, 'unit'))),
        el('small', { class: 'r' }, sort === 'voters' ? num(o.reg) + ' voters' : bad ? el('span', { class: 'tag' }, dot(t[4] ? 4 : t[3] ? 3 : 2), many(bad, 'problem')) : `${num(n - t[0])} reported`),
        n > t[0] && bar(t)));
    }))
  ];
}
function facts(p) {
  let a = 0, r = 0; for (let i = p.a; i < p.b; i++) if (U[i].acc >= 0) { a += U[i].acc; r += U[i].reg; }
  return el('dl', { class: 'facts' },
    el('div', {}, el('dt', {}, 'Registered in 2023'), el('dd', {}, num(p.reg))),
    el('div', {}, el('dt', {}, 'Polling units'), el('dd', {}, num(p.b - p.a))),
    el('div', {}, el('dt', {}, '2023 turnout'), el('dd', {}, r ? (a / r * 100).toFixed(1) + '%' : 'Not known')));
}
function sharing(p) {
  if (practice || TEAMED && !known().length) return null;
  const n = known().filter(c => { const i = byCode.get(c).i; return i >= p.a && i < p.b; }).length;
  return [
    el('h3', {}, TEAMED ? 'Keep a copy' : 'Share reports'),
    el('p', {}, TEAMED ? 'Save the team’s reports as a spreadsheet file.' : 'Reports stay on this device until you send them. Anyone who opens your link can add them to their own screen.'),
    el('div', { class: 'acts' },
      !TEAMED && n > 0 && el('button', { type: 'button', class: 'btn go', onclick: () => share(p) }, `Send ${many(n, 'report')}`),
      n > 0 && el('button', { type: 'button', class: 'btn', onclick: () => saveFile(p) }, 'Save as a file'),
      !TEAMED && el('button', { type: 'button', class: 'btn', onclick: openFile }, 'Add from a file'))
  ];
}
const SOURCES = () => el('p', { class: 'fine' }, 'This is an independent monitoring tool, not an INEC website, and reports here are not official results. Unit names, registered voters and turnout are from INEC’s 2023 records, as collected by volunteers. Election dates are from INEC’s revised timetable of February 2026.');

function unitPanel(u) {
  const w = W[u.w], r = practice ? (S[u.i] ? { s: S[u.i], n: '' } : null) : mine(code(u));
  const next = () => { for (let k = 1; k <= w.b - w.a; k++) { const v = w.a + (u.i - w.a + k) % (w.b - w.a); if (!S[v] && v !== u.i) return v; } return null; };
  const nx = next();
  return [
    el('h2', {}, u.name), el('p', { class: 'sub' }, `${whereIs(u)}. Code ${code(u)}`),
    el('dl', { class: 'facts' },
      el('div', {}, el('dt', {}, 'Registered in 2023'), el('dd', {}, num(u.reg))),
      el('div', {}, el('dt', {}, 'Accredited in 2023'), el('dd', {}, u.acc < 0 ? 'Not known' : num(u.acc))),
      el('div', {}, el('dt', {}, '2023 turnout'), el('dd', {}, u.acc < 0 || !u.reg ? 'Not known' : (u.acc / u.reg * 100).toFixed(1) + '%'))),
    u.cancelled && el('p', { class: 'note' }, 'In 2023 the form uploaded for this unit said voting was not held or was cancelled. Check on it early.'),
    el('h3', {}, 'What is happening here?'),
    !practice && !canMark() ? el('p', {}, daysOff(day) > 0 ? 'Reports for this election open after the other one is finished.' : 'This election is over, so no new reports can be added.') : practice ? el('p', {}, 'Practice says: ', el('b', {}, ST[S[u.i]].n), '. End the practice run to make a real report.') : [
      el('div', { class: 'mark' }, [1, 2, 3, 4, 5, 6].map(s => el('button', { type: 'button', 'data-k': 'm' + s, 'aria-pressed': String(r?.s === s), onclick: () => {
        const c = code(u), old = R[c] && { ...R[c] }; mark(u, s, $('#note')?.value);
        if (direct() && pin()) return send(c);
        toast(TEAMED ? 'Now send it to the team' : `Saved: ${ST[s].n}`, 'Undo', () => { if (old) R[c] = old; else delete R[c]; save(); paint(); render(); });
      } }, dot(s), ST[s].n))),
      r && el('p', { class: 'fine' }, `Reported ${clock(r.t)}`),
      TEAMED && r && el('div', { id: 'send' }, sendBox(u, r)),
      el('label', { for: 'note', style: 'display:block;margin-top:16px;font-weight:600' }, 'Note'),
      el('textarea', { id: 'note', maxlength: 140, 'data-k': 'note', placeholder: 'For example: BVAS stopped at 10:20, waiting for a replacement', oninput: e => { const c = code(u), v = mine(c); if (!v) return; R[c] = { s: v.s, t: nowMin(), n: e.target.value.trim().slice(0, 140) }; save(); if (TEAMED) $('#send').replaceChildren(...[sendBox(u, R[c])].flat().filter(Boolean)); } }, r?.n || ''),
      el('p', { class: 'fine' }, r ? 'Leave out people’s names and phone numbers. Notes travel with shared reports.' : 'The note is saved when you choose what is happening above. Leave out people’s names and phone numbers.'),
      R[code(u)] && el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn', onclick: () => { const c = code(u), old = R[c]; mark(u, 0); toast('Report removed', 'Undo', () => { R[c] = old; save(); paint(); render(); }); } }, TEAMED ? 'Remove from this device' : 'Remove this report'))
    ],
    el('div', { class: 'acts' }, nx != null && el('button', { type: 'button', class: 'btn go', 'data-k': 'next', onclick: () => go({ u: nx }) }, 'Next unit with no report'), el('button', { type: 'button', class: 'btn', onclick: () => go({ w: w.i }) }, 'Back to the ward'))
  ];
}
/* The team form opens with this unit already filled in. */
function formLink(u, r) {
  try {
    const url = new URL(form); if (url.protocol !== 'https:' || url.hostname !== 'docs.google.com') return null;
    for (const [k, v] of [...url.searchParams]) {
      if (v === '27/01/01/001') url.searchParams.set(k, code(u));
      else if (v === ST[1].n) url.searchParams.set(k, ST[r.s].n);
      else if (v === 'NOTE') url.searchParams.set(k, r.n || '');
    }
    return url.href;
  } catch (e) { return null; }
}
const waited = r => r.bad || r.o && slowOK && heard / 60000 - r.o >= 4;
const direct = () => !!FAST && fastOK;
const PIN = 'ogun-watch:pin'; let pinNow = '';
const pin = () => { try { return localStorage.getItem(PIN) || pinNow; } catch (e) { return pinNow; } };
const setPin = v => { pinNow = v; try { v ? localStorage.setItem(PIN, v) : localStorage.removeItem(PIN); } catch (e) { /* kept for this visit only */ } };
const sending = new Set();
function sendBox(u, r) {
  const c = code(u), a = R[c], href = formLink(u, r);
  if (!a) return [el('p', { class: 'fine' }, 'The team has this report. Everyone can see it.'), direct() && pin() && el('p', { class: 'fine' }, 'Your next reports go out as soon as you tap. ', el('button', { type: 'button', class: 'link', onclick: () => { setPin(''); render(); } }, 'Forget the PIN on this phone'))];
  if (sending.has(c)) return el('p', { class: 'note', role: 'status' }, 'Sending to everyone.');
  const spare = href && el('a', { class: direct() ? 'btn' : 'btn go', href, target: '_blank', rel: 'noopener', onclick: () => { if (R[c]) { R[c].o = nowMin(); save(); setTimeout(() => render(true), 500); } } }, direct() || a.q ? 'Use the Google form' : a.o ? 'Send it again' : 'Send to everyone');
  if (direct()) {
    const submit = e => { e.preventDefault(); const f = $('#pin'); if (f) { const v = f.value.trim(); if (!v) return f.focus(); setPin(v); } send(c); };
    return el('form', { class: 'note', onsubmit: submit },
      el('p', { role: 'status' }, a.bad ? 'Wrong PIN. This report was not accepted. Only you can see it.' : a.q ? 'The network failed. It will send by itself when the network is back.' : 'Not sent yet. Only you can see this report.'),
      !pin() && el('label', { for: 'pin' }, 'Team PIN'), !pin() && el('input', { id: 'pin', 'data-k': 'pin', inputmode: 'numeric', autocomplete: 'off', maxlength: 12 }),
      el('div', { class: 'acts' }, el('button', { type: 'submit', class: 'btn go', 'data-k': 'go' }, 'Send to everyone'), a.q && spare));
  }
  const say = waited(a) ? 'This report was not accepted. Either the PIN was wrong or the form was not submitted. Only you can see it.'
    : a.o ? 'Checking that the team received it. This can take a few minutes.' : a.q ? 'Waiting for the network. It will send by itself when the network is back.' : 'Not sent yet. Only you can see this report.';
  return el('div', { class: 'note' }, el('p', {}, say), spare ? el('div', { class: 'acts' }, spare) : !a.q && el('p', {}, 'The team cannot be reached yet.'));
}
/* Straight to the server. The same report sent twice is kept once. */
async function send(c) {
  const a = R[c]; if (!a || !pin() || sending.has(c)) return;
  const again = () => render(document.activeElement?.id !== 'pin');
  a.k ||= Array.from(crypto.getRandomValues(new Uint8Array(8)), x => x.toString(16).padStart(2, '0')).join('');
  a.q = true; a.bad = false; save(); sending.add(c); again();
  let j = null;
  try {
    const r = await fetch(FAST + '/?ogun-watch=report', { method: 'POST', body: JSON.stringify({ pin: pin(), code: c, s: a.s, t: a.t, n: a.n, k: a.k }), signal: AbortSignal.timeout(15000) });
    j = await r.json();
  } catch (e) { /* it stays in the queue */ }
  sending.delete(c);
  if (j?.ok) {
    if (/^[0-9a-f]{32}$/.test(j.pass || '')) setPin(j.pass);     // kept instead of the PIN
    if (R[c] === a) delete R[c];
    if (!(fast[c]?.t > j.t)) fast[c] = { s: a.s, t: j.t, n: a.n };
    save(); toast('Sent. Everyone can see it now.'); gather(true);
  } else if (j?.error) {
    const why = { pin: 'Wrong PIN. The report was not accepted.', old: 'This report is too old to send. Tap what is happening now.', setup: 'The coordinator has not set the PIN yet.', wait: 'Too many wrong PINs from this network. Try again in 10 minutes.', form: 'This report could not be read. Tap what is happening now.' }[j.error];
    if (why) { a.q = false; toast(why); }
    if (j.error === 'pin') { a.bad = true; setPin(''); }
    save();
  }
  again();
}
setInterval(() => { if (FAST && !practice && pin()) for (const c of Object.keys(R).filter(c => R[c].q).slice(0, 4)) send(c); }, 8000);
/* Reports on this device that the shared list has not accepted. */
function waiting() {
  const list = TEAMED && !practice ? Object.keys(R) : []; if (!list.length) return null;
  return [el('h3', {}, 'Not accepted yet, only on this device'),
    el('ul', { class: 'rows' }, list.slice(0, 20).map(c => { const u = byCode.get(c), v = R[c]; return el('li', {}, el('button', { type: 'button', onclick: () => go({ u: u.i }) }, el('span', { class: 'n' }, u.name, el('br'), el('small', {}, short(v.s))), el('small', { class: 'r' }, waited(v) ? 'Not accepted' : v.q ? 'Waiting for network' : v.o ? 'Checking' : 'Not sent'))); })),
    el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn', onclick: () => { const old = R; R = {}; save(); paint(); render(); toast('Removed from this device', 'Undo', () => { R = old; save(); paint(); render(); }); } }, 'Remove them'))];
}
function liveLine() {
  if (CFG.live && !LIVE) return el('p', { class: 'note' }, 'The web app address in config.js is not right. It must start with https://script.google.com/ and end with /exec');
  if (!TEAMED || practice) return null;
  return el('p', { class: 'fine', id: 'live' }, liveText());
}
function liveText() {
  const when = heard ? new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(heard) : '';
  return deaf ? `Shared reports cannot be reached. ${when ? 'Last read at ' + when + '.' : ''} Trying again.` : !heard ? 'Reading shared reports.' : `Live. Last checked at ${when}.` + (testing() ? ' These are today’s test reports. They clear by themselves at midnight.' : '');
}
/* The newest reports first, so a control room sees each one as it lands. */
function newestList(p) {
  if (!TEAMED || practice || filter != null) return null;
  const list = Object.entries(TEAM).map(([c, r]) => [byCode.get(c), r]).filter(([u]) => u.i >= p.a && u.i < p.b).sort((a, b) => b[1].t - a[1].t).slice(0, 6);
  if (!list.length) return null;
  const hm = new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: '2-digit' });
  return [el('h3', {}, 'Latest reports'), el('ul', { class: 'rows' }, list.map(([u, r]) => unitRow(u, `${hm.format(r.t * 60000)}, ${whereIs(u)}${r.n ? '. ' + r.n : ''}`)))];
}
function render(tick) {
  const P = $('#panel'), act = document.activeElement;
  if (tick && P.contains(act) && /TEXTAREA|SELECT|INPUT/.test(act.tagName)) return;
  const k = P.contains(act) && act.dataset.k, y = P.scrollTop;
  let kids;
  if (at.u != null) kids = unitPanel(U[at.u]);
  else if (at.w != null) {
    const w = W[at.w];
    kids = [overview(w, w.name + ' ward', L[w.l].name + ' Local Government'), w.approx && el('p', { class: 'fine' }, 'The place of this ward on the map is approximate.'), facts(w), filter == null && [el('h3', {}, 'Polling units'), el('ul', { class: 'rows' }, U.slice(w.a, w.b).map(u => unitRow(u)))], sharing(w)];
  } else if (at.l != null) {
    const l = L[at.l];
    kids = [overview(l, l.name, [l.alias && 'Also called ' + l.alias + '.', l.zone + ' senatorial district'].filter(Boolean).join(' ')), newestList(l), attention(l), facts(l), groupRows(l.wards, 'w'), sharing(l)];
  } else {
    kids = [overview(STATE, 'Ogun State', `${L.length} local governments, ${W.length} wards`),
      !practice && !known().length && !(TEAMED && Object.keys(R).length) && el('div', { class: 'note' }, el('p', {}, 'Open any polling unit and tap what is happening there. To see how election day will look, start a practice run.'), el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn', onclick: startPractice }, 'Start a practice run'))),
      waiting(), newestList(STATE), attention(STATE), groupRows(L, 'l'), facts(STATE), sharing(STATE),
      !practice && known().length > 0 && el('div', { class: 'acts' }, el('button', { type: 'button', class: 'btn', onclick: startPractice }, 'Start a practice run')), SOURCES()];
  }
  P.replaceChildren(...[kids].flat(9).filter(x => x != null && x !== false));
  P.scrollTop = y;
  if (k) P.querySelector(`[data-k="${k}"]`)?.focus({ preventScroll: true });
  crumbs(); $('#maphint').hidden = view !== 'map';
}
function crumbs() {
  const c = [], sep = () => el('i', { 'aria-hidden': 'true' }, '/');
  const b = (t, a) => el('button', { type: 'button', onclick: () => go(a) }, t);
  if (at.l != null) c.push(b('Ogun State', {}), sep());
  if (at.w != null) c.push(b(L[at.l].name, { l: at.l }), sep());
  if (at.u != null) c.push(b(W[at.w].name, { w: at.w }), sep());
  c.push(el('b', {}, at.u != null ? U[at.u].name : place().name));
  $('#crumbs').replaceChildren(...c);
}

/* ---------- moving picture ---------- */
const cv = $('#c'), g = cv.getContext('2d');
let cw = 1, ch = 1, dpr = 1, sharp = 2, paused = false, mix = 1, mixTo = 1, born = 0, hover = null;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const y0 = new Float32Array(N), y1 = new Float32Array(N), y2 = new Float32Array(N), t0 = new Float32Array(N), t1 = new Float32Array(N), t2 = new Float32Array(N);
const phase = new Float32Array(N), pace = new Float32Array(N), sx = new Float32Array(N), sy = new Float32Array(N);
{ const r = rng(7); for (let i = 0; i < N; i++) { phase[i] = r(); pace[i] = .8 + r() * .4; } }
let F = { kids: [], x: [0, 0, 0, 0] }, cam = null, camTo = null, time = 0;
const brief = s => { const t = s.replace(/^Open (Space|Sapce)( (at|in|on))?[ ,.]+/i, ''); return t[0].toUpperCase() + t.slice(1); };
const zones = ['Ogun West', 'Ogun Central', 'Ogun East'];
const flowOrder = zones.flatMap(z => L.filter(l => l.zone === z));

function relayout() {
  const top = at.l == null ? 62 : 74, bot = ch - 74, H = Math.max(80, bot - top), narrow = cw < 620;
  const lvl = at.w != null ? 2 : at.l != null ? 1 : 0;
  const kids = lvl === 0 ? flowOrder.map(l => ({ o: l, name: l.name, a: l.a, b: l.b, zone: l.zone, go: { l: l.i } }))
    : lvl === 1 ? L[at.l].wards.map(w => ({ o: w, name: w.name, a: w.a, b: w.b, go: { w: w.i } }))
    : U.slice(W[at.w].a, W[at.w].b).map(u => ({ o: u, name: brief(u.name), a: u.i, b: u.i + 1, go: { u: u.i } }));
  const n = kids.reduce((s, k) => s + k.b - k.a, 0);
  const gap = lvl === 2 ? (kids.length > 60 ? 0 : 2) : 3, zg = lvl === 0 ? 21 : 0;
  const free = H - gap * (kids.length - 1) - zg * 3, min = lvl === 2 ? 0 : Math.min(17, free / kids.length * .8);
  const spare = free - min * kids.length, maxBand = lvl === 2 ? 44 : 1e9;
  let y = top; const trunk = Math.min(H * .3, 150), ty = top + H / 2 - trunk / 2;
  let used = 0; kids.forEach(k => { k.h = Math.min(maxBand, min + spare * (k.b - k.a) / n); used += k.h + gap; });
  if (lvl === 2) y += Math.max(0, (H - used) / 2);
  let done = 0;
  kids.forEach((k, j) => {
    if (zg && k.zone !== kids[j - 1]?.zone) { y += zg; k.head = k.zone; }
    k.ya = y; k.yb = y + k.h; y += k.h + gap;
    k.ta = ty + trunk * done / n; k.tb = ty + trunk * (done + k.b - k.a) / n;
    for (let i = k.a; i < k.b; i++) {
      const f = (i - k.a + .5) / (k.b - k.a);
      t0[i] = ty + trunk * (done + i - k.a + .5) / n;
      t1[i] = k.ya + k.h * (.12 + .76 * f);
      t2[i] = lvl === 2 ? t1[i] : k.ya + k.h * f;
    }
    done += k.b - k.a;
  });
  const lab = lvl === 2 ? 0 : narrow ? 118 : 172;
  const x0 = -8, bare = lvl === 2 && narrow && H / kids.length < 14.5;
  const xa = cw * (bare ? .92 : lvl === 2 ? (narrow ? .3 : .42) : narrow ? .27 : .34);
  F = { lvl, kids, x: [x0, xa, xa + lab, cw + 8], lab };
  if (lvl === 2) {              // unit names, in as many columns as they need
    const rows = Math.floor(H / 15.5), cols = Math.ceil(kids.length / rows), cwid = (cw - xa - 24) / cols;
    F.grid = cols > 1 && cwid > 150;
    if (F.grid) kids.forEach((k, j) => { k.lx = xa + 20 + Math.floor(j / rows) * cwid; k.ly = top + (j % rows + .5) * H / rows; k.lw = cwid - 14; });
  }
  const pl = place(); let bx;
  if (at.w != null) { bx = [1e9, 1e9, -1e9, -1e9]; for (let i = pl.a; i < pl.b; i++) { const u = U[i]; bx = [Math.min(bx[0], u.x), Math.min(bx[1], u.y), Math.max(bx[2], u.x), Math.max(bx[3], u.y)]; } bx = [bx[0] - 6, bx[1] - 6, bx[2] + 6, bx[3] + 6]; }
  else if (at.l != null) { bx = [1e9, 1e9, -1e9, -1e9]; L[at.l].rings.forEach(r => r.forEach(p => { bx = [Math.min(bx[0], p[0]), Math.min(bx[1], p[1]), Math.max(bx[2], p[0]), Math.max(bx[3], p[1])]; })); }
  else bx = [0, 0, 1000, D.h];
  const k = Math.min((cw - 36) / (bx[2] - bx[0]), H / (bx[3] - bx[1]), 16);
  camTo = { x: (bx[0] + bx[2]) / 2, y: (bx[1] + bx[3]) / 2, k, oy: (top + bot) / 2 };
  if (!cam) { cam = { ...camTo }; y0.set(t0); y1.set(t1); y2.set(t2); }
  born = performance.now(); hover = null; $('#tip').hidden = true;
}
function resize() {
  const r = $('#stage').getBoundingClientRect(); if (!r.width) return;
  cw = r.width; ch = r.height; dpr = Math.min(sharp, devicePixelRatio || 1);
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  relayout(); draw();
}
new ResizeObserver(resize).observe($('#stage'));

const paths = L.map(l => { const p = new Path2D(); l.rings.forEach(r => { r.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); }); return p; });
/* Motifs in the manner of adire, the indigo resist cloth of Abeokuta. */
const motifs = [
  c => { for (const [x, y] of [[6, 6], [18, 18]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.stroke(); } },
  c => { for (let y = 4; y < 24; y += 8) { c.beginPath(); c.moveTo(0, y); c.lineTo(24, y); c.stroke(); } },
  c => { c.beginPath(); c.moveTo(0, 12); c.lineTo(12, 0); c.lineTo(24, 12); c.lineTo(12, 24); c.closePath(); c.stroke(); },
  c => { c.beginPath(); for (const x of [6, 18]) { c.moveTo(x, 2); c.lineTo(x, 10); c.moveTo(x - 4, 18); c.lineTo(x + 4, 18); } c.stroke(); },
  c => { for (const y of [0, 12]) { c.beginPath(); c.arc(6, y + 10, 6, Math.PI, 0); c.arc(18, y + 10, 6, Math.PI, 0); c.stroke(); } },
  c => { c.beginPath(); for (let y = -24; y < 24; y += 12) { c.moveTo(0, y); c.lineTo(24, y + 24); } c.stroke(); }
].map(f => { const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.strokeStyle = '#eef0fb'; x.lineWidth = 1.5; f(x); return g.createPattern(c, 'repeat'); });
const motifOf = [0, 2, 1, 3, 4, 5, 2, 1, 0, 4, 3, 5, 0, 2, 4, 1, 1, 3, 2, 0];
const ease = t => t * t * (3 - 2 * t);
const C = { deep: '#161c52', mid: '#232c7a', lift: '#3a46a8', thread: '#c3c9f2', resist: '#eef0fb' };

function ribbon(xa, xb, a1, b1, a2, b2) {
  const m = (xa + xb) / 2;
  g.moveTo(xa, a1); g.bezierCurveTo(m, a1, m, a2, xb, a2); g.lineTo(xb, b2); g.bezierCurveTo(m, b2, m, b1, xa, b1); g.closePath();
}
const font = (s, w) => `${w} ${s}px Schibsted, system-ui, sans-serif`;
function fit(t, w) { if (g.measureText(t).width <= w) return t; let a = 0, b = t.length; while (a < b) { const m = (a + b + 1) >> 1; if (g.measureText(t.slice(0, m).trimEnd() + '…').width <= w) a = m; else b = m - 1; } return t.slice(0, a).trimEnd() + '…'; }

function draw() {
  const now = performance.now(), calm = still.matches;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.deep; g.fillRect(0, 0, cw, ch);
  const fa = ease(Math.max(0, mix * 2 - 1)) * Math.min(1, (now - born) / 500 + (calm ? 1 : 0)), ma = ease(Math.max(0, 1 - mix * 2)), pl = place();
  const X = x => (x - cam.x) * cam.k + cw / 2, Y = y => (y - cam.y) * cam.k + cam.oy;

  if (ma > .01) {
    g.save(); g.translate(cw / 2 - cam.x * cam.k, cam.oy - cam.y * cam.k); g.scale(cam.k, cam.k);
    L.forEach((l, i) => {
      const on = at.l == null || at.l === i;
      g.globalAlpha = ma * (on ? 1 : .4); g.fillStyle = hover?.l === i && at.l == null ? C.lift : C.mid; g.fill(paths[i]);
      g.globalAlpha = ma * (on ? .15 : .05); g.fillStyle = motifs[motifOf[i]]; g.fill(paths[i]);
      g.globalAlpha = ma * (on ? 1 : .5); g.strokeStyle = C.deep; g.lineWidth = 3 / cam.k; g.stroke(paths[i]);
    });
    if (at.l != null) { g.globalAlpha = ma; g.strokeStyle = C.thread; g.lineWidth = 1.5 / cam.k; g.stroke(paths[at.l]); }
    g.restore();
  }
  if (fa > .01) {
    const [a, b, c, d] = F.x;
    F.kids.forEach((k, j) => {
      const hot = hover && hover.kid === j || at.u === k.a && F.lvl === 2;
      g.globalAlpha = fa * (hot ? 1 : F.lvl === 2 ? .55 : .8); g.fillStyle = hot ? C.lift : C.mid;
      g.beginPath(); ribbon(a, b, k.ta, k.tb, k.ya, k.yb); if (F.lvl < 2) ribbon(c, d, k.ya, k.yb, k.ya, k.yb); g.fill();
    });
  }

  /* dots */
  const B = {}, pulses = [], lo = pl.a, hi = pl.b, tm = ease(mix);
  const copies = F.lvl === 0 ? 1 : F.lvl === 1 ? 2 : 4, [xa, xb, xc, xd] = F.x, span = xd - xa;
  const rMap = Math.max(1.15, Math.min(6, cam.k * .85)), rFlow = F.lvl === 0 ? (cw < 620 ? 1.25 : 1.7) : F.lvl === 1 ? 2.4 : 3.2;
  const rad = rMap + (rFlow - rMap) * tm;
  const put = (i, x, y, dim) => { const s = S[i], q = s * 2 + (dim ? 1 : 0); (B[q] ||= []).push(x, y); if (s === 4 && !dim && pulses.length < 120) pulses.push(x, y, phase[i]); };
  for (let i = 0; i < N; i++) {
    const inn = i >= lo && i < hi, dimF = filter != null && S[i] !== filter;
    if (!inn && mix > .6) continue;
    const u = U[i], wob = calm ? 0 : Math.sin(time * 1.3 + u.x * .03 + u.y * .02) * .6;
    const mx = X(u.x), my = Y(u.y) + wob;
    if (mix < .02) { sx[i] = mx; sy[i] = my; if (mx > -9 && mx < cw + 9 && my > -9 && my < ch + 9) put(i, mx, my, !inn || dimF); continue; }
    for (let c = 0; c < (mix > .98 ? copies : 1); c++) {
      const f = (phase[i] + c / copies + time * .042 * pace[i]) % 1, x = xa + f * span;
      let y;
      if (x < xb) y = y0[i] + (y1[i] - y0[i]) * ease((x - xa) / (xb - xa)); else if (x < xc) y = y1[i]; else y = y1[i] + (y2[i] - y1[i]) * ease(Math.min(1, (x - xc) / Math.min(120, xd - xc)));
      const px = mx + (x - mx) * tm, py = my + (y - my) * tm;
      if (!c) { sx[i] = px; sy[i] = py; }
      if (mix > .98 && F.lvl === 2 && x > xb) continue;
      put(i, px, py, dimF);
    }
  }
  for (const q of Object.keys(B).sort((a, b) => a - b)) {
    const s = q >> 1, dim = q & 1, r = s ? rad * 1.35 + .3 : rad, a = B[q];
    g.globalAlpha = dim ? .13 : s ? 1 : .8; g.fillStyle = s ? ST[s].c : C.thread; g.beginPath();
    if (r < 1.5) for (let j = 0; j < a.length; j += 2) g.rect(a[j] - r, a[j + 1] - r, r * 2, r * 2);
    else for (let j = 0; j < a.length; j += 2) { g.moveTo(a[j] + r, a[j + 1]); g.arc(a[j], a[j + 1], r, 0, 6.283); }
    g.fill();
  }
  g.strokeStyle = ST[4].c; g.lineWidth = 1.5;
  for (let j = 0; j < pulses.length; j += 3) { const f = calm ? .5 : (time * .7 + pulses[j + 2]) % 1; g.globalAlpha = 1 - f; g.beginPath(); g.arc(pulses[j], pulses[j + 1], rad + 2 + f * 13, 0, 6.283); g.stroke(); }

  for (const [i, t] of flash) {                 // a ring where a new report just landed
    const f = Math.max(0, now - t) / 2600; if (f >= 1) { flash.delete(i); continue; }
    if (i < lo || i >= hi) continue;
    g.globalAlpha = 1 - f; g.strokeStyle = ST[S[i]].c; g.lineWidth = 2; g.beginPath(); g.arc(sx[i], sy[i], rad + 3 + f * 22, 0, 6.283); g.stroke();
  }
  if (fa > .01) gates(fa);
  if (ma > .01) names(ma, X, Y);
  g.globalAlpha = 1;
}
function gates(a) {
  const [, xb, xc] = F.x; g.textBaseline = 'middle';
  F.kids.forEach((k, j) => {
    const h = k.yb - k.ya, my = (k.ya + k.yb) / 2, t = tally(k.a, k.b), hot = hover && hover.kid === j || at.u === k.a && F.lvl === 2;
    g.globalAlpha = a;
    if (F.lvl === 2) {
      const s = S[k.a], r = Math.min(6, h * .4); g.fillStyle = s ? ST[s].c : C.thread; g.beginPath(); g.arc(xb + 6, my, Math.max(1.6, r), 0, 6.283); g.fill();
      if (F.grid) {
        g.fillStyle = s ? ST[s].c : C.thread; g.beginPath(); g.arc(k.lx + 4, k.ly, 3.5, 0, 6.283); g.fill();
        g.font = font(12, hot ? 700 : 450); g.fillStyle = hot ? '#fff' : C.resist; g.fillText(fit(k.name, k.lw - 14), k.lx + 13, k.ly + .5);
      } else if (h >= 12.5 || hot) { const fs = Math.min(14, Math.max(11.5, h * .85)); g.font = font(fs, hot ? 700 : 450); const tx = fit(k.name, cw - xb - 26); if (hot && h < 12.5) { g.fillStyle = C.deep; g.fillRect(xb + 14, my - 9, g.measureText(tx).width + 10, 18); } g.fillStyle = hot ? '#fff' : C.resist; g.fillText(tx, xb + 18, my + .5); }
      return;
    }
    if (k.head) { g.font = font(12.5, 500); g.fillStyle = C.thread; g.fillText(k.head, xb + 1, k.ya - 9); }
    g.fillStyle = hot ? C.resist : C.deep; g.fillRect(xb, k.ya, xc - xb, h);
    g.strokeStyle = hot ? C.resist : C.lift; g.lineWidth = 1; g.strokeRect(xb + .5, k.ya + .5, xc - xb - 1, h - 1);
    const n = k.b - k.a; let x = xb + 1; const bw = xc - xb - 2, bh = Math.min(4, Math.max(2, h * .16));
    for (const s of [1, 5, 6, 2, 3, 4]) if (t[s]) { const w = bw * t[s] / n; g.fillStyle = ST[s].c; g.fillRect(x, k.yb - 1 - bh, w, bh); x += w; }
    if (h >= 10.5) {
      const fs = Math.min(14.5, Math.max(11, h * .62)), num2 = cw >= 620 ? String(n) : '';
      const ty = my + .5 - (n > t[0] && h > 20 ? 1 : 0);
      g.font = font(fs, 450); const nw = num2 ? g.measureText(num2).width + 10 : 0;
      g.fillStyle = hot ? C.mid : C.thread; if (num2) { g.textAlign = 'right'; g.fillText(num2, xc - 8, ty); g.textAlign = 'left'; }
      g.font = font(fs, 620); g.fillStyle = hot ? C.deep : C.resist; g.fillText(fit(k.name, xc - xb - 16 - nw), xb + 8, ty);
    }
  });
}
function names(a, X, Y) {
  const boxes = []; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
  const list = at.l == null ? L.map(l => ({ n: l.name, x: l.at[0], y: l.at[1], r: l.b - l.a })) : at.w == null ? L[at.l].wards.map(w => ({ n: w.name, x: w.x, y: w.y, r: w.b - w.a })) : at.u != null ? [{ n: U[at.u].name, x: U[at.u].x, y: U[at.u].y - 5, r: 1 }] : [];
  list.sort((p, q) => q.r - p.r); g.font = font(cw < 620 ? 12 : 14, 700);
  for (const p of list) {
    const x = X(p.x), y = Y(p.y), w = g.measureText(p.n).width / 2 + 3;
    if (boxes.some(b => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < 17)) continue;
    boxes.push([x, y, w]); g.globalAlpha = a; g.strokeStyle = C.deep; g.lineWidth = 4.5; g.strokeText(p.n, x, y); g.fillStyle = '#fff'; g.fillText(p.n, x, y);
  }
  g.textAlign = 'left';
}
let last = 0, rest = 0, cost = 0, drawn = 0, onScreen = true;
new IntersectionObserver(e => { onScreen = e[e.length - 1].isIntersecting; }).observe($('#stage'));
/* A slow phone gets a plainer picture and fewer frames, so taps and reports always come first. */
function tune(ms) {
  cost += ms; if (++drawn < 20) return;
  const avg = cost / drawn; cost = drawn = 0;
  if (avg > 9 && sharp > 1) { sharp = 1; resize(); }
  else if (avg > 9) rest = Math.min(100, Math.max(rest, avg * 4));
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!cam || !onScreen || document.hidden) { last = now; return; }
  if (now - last < rest - 3) return;
  const dt = Math.min(.12, (now - last) / 1000); last = now;
  const calm = still.matches, e = calm ? 1 : 1 - Math.exp(-dt * 6);
  if (mix !== mixTo) mix = calm ? mixTo : mixTo > mix ? Math.min(mixTo, mix + dt / 1.5) : Math.max(mixTo, mix - dt / 1.5);
  for (const k in cam) cam[k] += (camTo[k] - cam[k]) * e;
  if (now - born < 2500) for (let i = 0; i < N; i++) { y0[i] += (t0[i] - y0[i]) * e; y1[i] += (t1[i] - y1[i]) * e; y2[i] += (t2[i] - y2[i]) * e; }
  if (!paused && !calm) time += dt;
  const a = performance.now(); draw(); tune(performance.now() - a);
}

/* ---------- pointing ---------- */
function hit(x, y) {
  let best = -1, bd = 81; const p = place();
  if (mix < .5 || F.lvl < 2) for (let i = p.a; i < p.b; i++) { const d = (sx[i] - x) ** 2 + (sy[i] - y) ** 2; if (d < bd) { bd = d; best = i; } }
  if (mix > .5) {
    if (F.grid && F.lvl === 2 && x > F.x[1] + 14) { const j = F.kids.findIndex(k => x >= k.lx - 4 && x < k.lx + k.lw + 8 && Math.abs(y - k.ly) < 8); return j >= 0 ? { kid: j, u: F.kids[j].a } : null; }
    const j = F.kids.findIndex(k => y >= k.ya - 1.5 && y <= k.yb + 1.5);
    const kid = x > F.x[1] ? j : -1;
    if (F.lvl === 2) return j >= 0 ? { kid: j, u: F.kids[j].a } : null;
    if (kid >= 0 && x <= F.x[2]) return { kid };
    if (best >= 0) return { u: best };
    return kid >= 0 ? { kid } : null;
  }
  if (best >= 0 && at.l != null) return { u: best, l: U[best].l };
  const wx = (x - cw / 2) / cam.k + cam.x, wy = (y - cam.oy) / cam.k + cam.y;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const l = paths.findIndex(q => g.isPointInPath(q, wx, wy)); g.restore();
  return l >= 0 ? { l } : null;
}
const spot = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'touch') return;
  const [x, y] = spot(e); hover = hit(x, y); cv.style.cursor = hover ? 'pointer' : '';
  const T = $('#tip'); T.hidden = !hover; if (!hover) return;
  if (hover.u != null) { const u = U[hover.u]; T.replaceChildren(u.name, el('small', {}, `${whereIs(u)}. ${ST[S[u.i]].n}`)); }
  else { const o = hover.kid != null ? F.kids[hover.kid].o : L[hover.l], t = tally(o.a, o.b); T.replaceChildren(o.name, el('small', {}, `${many(o.b - o.a, 'polling unit')}, ${num(o.b - o.a - t[0])} reported${urgentOf(t) ? ', ' + many(urgentOf(t), 'problem') : ''}`)); }
  T.style.left = Math.max(8, Math.min(cw - T.offsetWidth - 8, x + 14)) + 'px'; T.style.top = (y + T.offsetHeight + 24 > ch ? y - T.offsetHeight - 10 : y + 16) + 'px';
});
cv.addEventListener('pointerleave', () => { hover = null; $('#tip').hidden = true; });
cv.addEventListener('click', e => {
  const h = hit(...spot(e)); if (!h) return;
  if (mix > .5 && h.kid != null) go(F.kids[h.kid].go);
  else if (h.u != null) go(F.lvl === 0 ? { l: U[h.u].l } : F.lvl === 1 && mix < .5 ? { w: U[h.u].w } : { u: h.u });
  else if (h.l != null) go({ l: h.l });
});

/* ---------- controls ---------- */
function setView(v) { view = v; mixTo = v === 'flow' ? 1 : 0; hover = null; $('#tip').hidden = true; document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v))); $('#maphint').hidden = v !== 'map'; }
document.querySelectorAll('[data-view]').forEach(b => { b.onclick = () => setView(b.dataset.view); });
$('#pause').onclick = e => { paused = !paused; e.target.textContent = paused ? 'Play' : 'Pause'; };
let tour = null, stop = 0;
function stopTour() { if (tour) { clearInterval(tour); tour = null; $('#tour').textContent = 'Tour the state'; } }
$('#tour').onclick = () => {
  if (tour) return stopTour();
  const step = () => { stop % 21 === 20 ? go({}, true) : go({ l: flowOrder[stop % 21].i }, true); stop++; };
  $('#tour').textContent = 'Stop the tour'; tour = setInterval(step, 6000); step();
};
$('#day').append(...DAYS.map(d => el('option', { value: d.id, selected: d === day }, d.n)));
function setDay(d) { day = d; $('#day').value = d.id; R = read(d); forget(); count(); render(); listen(); }
$('#day').onchange = e => setDay(DAYS.find(d => d.id === e.target.value));
function count() { const n = Math.round((Date.parse(day.date) - Date.parse(lagosDate())) / 864e5); $('#count').textContent = n > 1 ? `${n} days to go` : n === 1 ? 'Tomorrow' : n === 0 ? 'Today' : n === -1 ? 'Yesterday' : `${-n} days ago`; }
let today = lagosDate();
setInterval(() => { count(); if (today !== lagosDate()) { today = lagosDate(); setDay(day); } }, 30000);
let tt;
function toast(msg, act, fn) {
  const T = $('#toast'); T.replaceChildren(el('span', {}, msg), act ? el('button', { type: 'button', onclick: () => { T.hidden = true; fn(); } }, act) : '');
  T.hidden = false; clearTimeout(tt); tt = setTimeout(() => { T.hidden = true; }, act ? 7000 : 4000);
}

/* search */
const flat = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const index = [...L.map(l => ({ n: l.name, sub: 'Local government', t: flat(l.name + ' ' + l.alias), g: { l: l.i } })), ...W.map(w => ({ n: w.name, sub: `Ward in ${L[w.l].name}`, t: flat(w.name), g: { w: w.i } })), ...U.map(u => ({ n: u.name, sub: whereIs(u), t: flat(u.name + ' ' + code(u)), g: { u: u.i } }))];
const Q = $('#q'), HT = $('#hits'); let sel = -1, found = [];
function look() {
  const q = flat(Q.value).split(' ').filter(Boolean); sel = -1;
  found = []; if (q.join('').length > 1) for (const it of index) { if (q.every(w => it.t.includes(w))) { found.push(it); if (found.length === 40) break; } }
  HT.replaceChildren(...(found.length ? found.map((f, i) => el('li', { role: 'option', id: 'h' + i, 'aria-selected': 'false', onmousedown: e => { e.preventDefault(); pick(i); } }, f.n, el('small', {}, f.sub))) : [el('li', {}, 'Nothing found. Try fewer letters.')]));
  HT.hidden = q.join('').length < 2; Q.setAttribute('aria-expanded', String(!HT.hidden));
}
function pick(i) { const f = found[i]; if (!f) return; Q.value = ''; HT.hidden = true; Q.setAttribute('aria-expanded', 'false'); Q.blur(); go(f.g); }
Q.oninput = look; Q.onblur = () => { HT.hidden = true; }; Q.onfocus = () => { if (Q.value) look(); };
Q.onkeydown = e => {
  if (e.key === 'Escape') { HT.hidden = true; return; }
  if (e.key === 'Enter') return pick(Math.max(0, sel));
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault(); if (!found.length) return; sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
  [...HT.children].forEach((c, i) => c.setAttribute('aria-selected', String(i === sel))); HT.children[sel].scrollIntoView({ block: 'nearest' }); Q.setAttribute('aria-activedescendant', 'h' + sel);
};

/* ---------- sending and receiving ---------- */
const rowsOf = p => known().map(c => [c, seen(c)]).filter(([c]) => { const i = byCode.get(c).i; return i >= p.a && i < p.b; });
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u8, st) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(st)).arrayBuffer());
async function pack(rows) {
  const raw = new TextEncoder().encode(JSON.stringify([1, day.id, rows.map(([c, r]) => [c.slice(3).replace(/\//g, ''), r.s, r.t, r.n])]));
  try { return 'z' + b64(await pipe(raw, new CompressionStream('deflate-raw'))); } catch (e) { return 'p' + b64(raw); }
}
async function unpack(s) {
  let u8 = un64(s.slice(1)); if (s[0] === 'z') u8 = await pipe(u8, new DecompressionStream('deflate-raw'));
  const [v, d, rows] = JSON.parse(new TextDecoder().decode(u8)); const dd = DAYS.find(x => x.id === d);
  if (v !== 1 || !dd || !Array.isArray(rows)) throw new Error('bad link');
  return { day: dd, rows: rows.map(r => [`27/${String(r[0]).slice(0, 2)}/${String(r[0]).slice(2, 4)}/${String(r[0]).slice(4)}`, { s: r[1], t: r[2], n: r[3] }]).filter(([c, r]) => byCode.has(c) && valid(r)) };
}
function ask(title, body, ...btns) {
  const d = $('#dlg'); d.replaceChildren(el('h2', {}, title), ...[body].flat().map(b => typeof b === 'string' ? el('p', {}, b) : b), el('div', { class: 'acts' }, btns.map(([t, fn, main]) => el(typeof fn === 'string' ? 'a' : 'button', { class: 'btn' + (main ? ' go' : ''), ...(typeof fn === 'string' ? { href: fn, target: '_blank', rel: 'noopener', onclick: () => d.close() } : { type: 'button', onclick: () => { d.close(); fn && fn(); } }) }, t))));
  if (!d.open) d.showModal();
}
async function share(p) {
  const rows = rowsOf(p), url = location.href.split('#')[0] + '#r=' + await pack(rows), t = tally(p.a, p.b);
  if (url.length > 7000) return ask('Too many reports for one link', 'Save them as a file and send the file, or open one local government or ward and send that part.', ['Save as a file', () => saveFile(p), true], ['Close', null]);
  const text = `${p.name}: ${many(rows.length, 'report')} from Ogun Election Watch.\n` + [1, 2, 3, 4, 5, 6].filter(s => t[s]).map(s => `${ST[s].n}: ${t[s]}`).join('\n') + '\n\nOpen to add them to your screen:\n' + url;
  ask(`Send ${many(rows.length, 'report')}`, `For ${p.name}, ${day.n}. Notes are included, so check them first.`, ['WhatsApp', 'https://wa.me/?text=' + encodeURIComponent(text), true], ['Copy the link', async () => { try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) { ask('Copy this link', el('textarea', { readonly: true, 'aria-label': 'Link' }, url), ['Close', null]); } }], ['Close', null]);
}
async function openLink() {
  const s = location.hash.slice(3); history.replaceState(null, '', '#/');
  if (TEAMED) return toast('Reports now come only through the team form, so this link was not added.');
  try {
    const got = await unpack(s);
    ask(`Add ${many(got.rows.length, 'report')}?`, [`Someone shared these for ${got.day.n}. If you already have a newer report for a unit, yours is kept.`, 'Only add reports from people you trust. They have not been checked.'], ['Add them', () => { if (practice) endPractice(); if (day !== got.day) setDay(got.day); const n = merge(got.rows); toast(n ? `${many(n, 'report')} added` : 'You already have these reports'); }, true], ['Do not add', null]);
  } catch (e) { toast('This link is damaged or incomplete. Ask for it again.'); }
}
const cell = v => { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
function saveFile(p) {
  const out = [['Timestamp', 'Unit code', 'Status', 'Note', 'Local government', 'Ward', 'Polling unit']];
  rowsOf(p).sort((a, b) => b[1].t - a[1].t).forEach(([c, r]) => { const u = byCode.get(c); out.push([new Date(r.t * 60000).toISOString(), c, ST[r.s].n, r.n, L[u.l].name, W[u.w].name, u.name]); });
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + out.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `ogun-reports-${day.date}-${flat(p.name).replace(/ /g, '-')}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function parseCSV(t) {
  const rows = [[]]; let v = '', q = false; t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(v); v = ''; }
    else if (c === '\n') { rows.at(-1).push(v.replace(/\r$/, '')); v = ''; rows.push([]); }
    else v += c;
  }
  rows.at(-1).push(v.replace(/\r$/, '')); return rows.filter(r => r.length > 1);
}
function reportsIn(t) {
  const [head = [], ...rows] = parseCSV(t), col = n => head.findIndex(h => flat(h).includes(n));
  const [ct, cu, cs, cn] = ['timestamp', 'unit code', 'status', 'note'].map(col); if (cu < 0 || cs < 0) return null;
  const newest = new Map();
  for (const r of rows) {
    const m = /27\D?(\d{2})\D?(\d{2})\D?(\d{3})/.exec(r[cu] || ''); if (!m) continue;
    const s = ST.findIndex((x, i) => i && (flat(x.n) === flat(r[cs] || '') || x.k === flat(r[cs] || ''))), tm = Math.floor(Date.parse(r[ct]) / 60000);
    if (s < 1 || !Number.isFinite(tm)) continue;
    const c = `27/${m[1]}/${m[2]}/${m[3]}`; if (!newest.has(c) || newest.get(c).t < tm) newest.set(c, { s, t: tm, n: (r[cn] || '').replace(/^'(?=[=+\-@])/, '') });
  }
  return [...newest];
}
function openFile() {
  const f = el('input', { type: 'file', accept: '.csv,text/csv' });
  f.onchange = async () => {
    const got = f.files[0] && reportsIn(await f.files[0].text());
    if (!got) return toast('This file has no "Unit code" and "Status" columns.');
    ask(`Add ${many(got.length, 'report')}?`, `They will go under ${day.n}. The newest report for each unit is kept.`, ['Add them', () => toast(`${many(merge(got), 'report')} added`), true], ['Do not add', null]);
  };
  f.click();
}
/* ---------- hearing from the team ---------- */
const wanted = () => testing() ? lagosDate() : day.date;
const clean = (s, t, n) => ({ s, t, n: String(n || '').slice(0, 140) });
const flash = new Map();                       // unit -> when its new report landed
let lateNow = 0;
function gather(good) {
  const max = nowMin() + 10, was = TEAM, next = {}, first = !heard, fresh = []; let changed = false, arrived = false;
  for (const src of [slow, fast]) for (const c in src) { const v = src[c]; if (byCode.has(c) && valid(v) && v.t <= max && (!next[c] || v.t >= next[c].t)) next[c] = v; }
  for (const c in next) { const o = was[c], v = next[c]; if (!o || o.s !== v.s || o.t !== v.t || o.n !== v.n) { changed = true; if (!o || o.s !== v.s) fresh.push(c); } }
  for (const c in was) if (!next[c]) changed = true;
  // Times are whole minutes, so a second report in the same minute must not be taken for the first. A queued one leaves only when the server answers.
  for (const c in R) {
    const a = R[c], b = next[c]; if (!b || a.q || sending.has(c)) continue;
    if (b.t > a.t || (b.t === a.t && (a.o || (b.s === a.s && b.n === a.n)))) { delete R[c]; arrived = true; }
  }
  if (arrived) save();
  const wasDeaf = deaf;
  TEAM = next; deaf = !fastOK && !slowOK && (!LIVE || slowTried); if (good) heard = Date.now();
  if (changed) {
    paint();
    if (!first && !practice) {
      const now = performance.now(); fresh.slice(0, 200).forEach(c => flash.set(byCode.get(c).i, now));
      const bad = fresh.find(c => next[c].s === 4); if (bad) toast(`Trouble at ${byCode.get(bad).name}`, 'Open', () => go({ u: byCode.get(bad).i }));
    }
  }
  const late = Object.keys(R).filter(c => waited(R[c])).length, turned = late !== lateNow; lateNow = late;
  if (changed || arrived || first || turned || wasDeaf !== deaf) render(true);
  const l = $('#live'); if (l) l.textContent = liveText();
}
function forget() { fast = {}; slow = {}; TEAM = {}; seq = -1; heard = 0; turn++; flash.clear(); paint(); }

/* Our server: a small file with the latest changes, and the full list only when this screen is behind. */
let turn = 0, reads = 0, fastEvery = 5, misses = 0, fastTimer = 0;
const FILES = FAST + '/wp-content/uploads/ogun-watch/';
async function grab(name) { const r = await fetch(FILES + name, { cache: 'no-cache', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); return r.json(); }
async function readFast() {
  clearTimeout(fastTimer); if (!FAST) return;
  const me = ++reads, at0 = turn, d = wanted(), stale = () => at0 !== turn || me !== reads;
  const whole = async v => { const f = await grab(`full-${d}.json?v=${v}`); if (stale()) return false; fast = {}; f.r.forEach(([c, s, t, n]) => { fast[c] = clean(s, t, n); }); seq = f.q; return true; };
  try {
    if (span(day)) {
      const j = await grab('latest.json'); if (stale()) return;
      if (!Array.isArray(j.r)) throw new Error('shape');
      fastEvery = Math.max(3, Math.min(60, +j.every || 5));
      if (j.d === d) {
        if ((seq < 0 ? j.p > 0 : seq < j.p || seq > j.q) && !await whole(j.f)) return;
        for (const [q, c, s, t, n] of j.r) if (q > seq) { if (s) fast[c] = clean(s, t, n); else delete fast[c]; }
        seq = j.q;
      } else if (daysOff(day) < -1) { if (seq < 0 && !await whole(0)) return; }
      else { fast = {}; seq = -1; }              // nobody has reported today yet
    }
    fastOK = true; misses = 0;
  } catch (e) {
    if (stale()) return;
    if (++misses > 2 || !heard) { if (fastOK) slowDue = Math.min(slowDue, Date.now() + Math.random() * 5000); fastOK = false; }
  }
  gather(!misses);
  fastTimer = setTimeout(beat, Math.min(20, fastEvery * (misses ? 2 ** Math.min(misses, 4) : 1)) * 1000 * (.9 + Math.random() * .2));
}
const beat = () => { fastTimer = 0; if (!document.hidden) readFast(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) { readFast(); if (slowDue && Date.now() >= slowDue) readSlow(); } });
addEventListener('online', readFast);

/* The Google form and sheet. Google answers only 30 readers at the same moment, so it is read rarely while our server works. */
let slowDue = 0;
async function readSlow() {
  if (!LIVE) return;
  slowDue = Date.now() + (fastOK ? 180 : Math.max(30, +CFG.every || 30)) * 1000 * (.85 + Math.random() * .3);
  const at0 = turn;
  try {
    if (span(day)) {
      const r = await fetch(`${LIVE}?day=${wanted()}`, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(r.status);
      const j = await r.json(); if (at0 !== turn) return;
      if (!Array.isArray(j.rows)) throw new Error(j.error);
      slow = {}; for (const [c, s, t, n] of j.rows) slow[c] = clean(s, t, n);
      form = String(j.form || '');
    }
    slowOK = true;
  } catch (e) { if (at0 !== turn) return; slowOK = false; }
  slowTried = true; gather(slowOK);
}
async function listen() { await readFast(); if (fastOK) slowDue = Date.now() + 1500 + Math.random() * 15000; else readSlow(); }

/* ---------- start ---------- */
R = read(day); count(); paint();
const linked = location.hash.startsWith('#r=');
if (linked) { render(); openLink(); } else fromHash();
addEventListener('storage', e => { if (e.key === key(day)) { R = read(day); paint(); render(); } });
if (!linked && at.l == null && !still.matches) { mix = mixTo = 0; setTimeout(() => { if (view === 'flow') mixTo = 1; }, 1800); }
requestAnimationFrame(frame);
listen();
setInterval(() => { if (!document.hidden && slowDue && Date.now() >= slowDue) readSlow(); }, 2000);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
