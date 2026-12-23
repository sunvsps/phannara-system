import { $, ACTIONS, CHANGES, FORMS, INPUTS, PAGES, S, T, api, app, btn, dateTH, dlg, esc, fail, field, ic, owner, toast } from './lib.js';
import './shop.js';
import { before, range } from './money.js';
import { loadReport } from './report.js';
import { logPath } from './admin.js';

const TABS = {
  money: ['payments', 'บัญชีร้าน', 'บัญชี', 'บัญชีร้าน'],
  queue: ['format_list_numbered', 'คิวหมอนวด', 'คิว', 'คิวหมอนวด'],
  bed: ['bed', 'ตารางเตียง / เก้าอี้', 'เตียง', 'ตารางเตียง / เก้าอี้'],
  courses: ['card_membership', 'คอร์ส & โปรโมชั่น', 'คอร์ส', 'จัดการคอร์ส & โปรโมชั่น'],
  customers: ['person_search', 'รายชื่อลูกค้า', 'ลูกค้า', 'รายชื่อลูกค้า'],
  staff: ['groups', 'รายชื่อพนักงาน', 'พนักงาน', 'รายชื่อพนักงาน'],
  log: ['history', 'ประวัติการทำงาน', 'ประวัติ', 'ประวัติการทำงาน'],
};
const mine = () => (owner() ? Object.keys(TABS) : ['queue', 'bed', 'money', 'customers']);

app.login = () => {
  $('#app').innerHTML = `<main class="min-h-dvh grid place-items-center p-4 bg-surface-container-low"><form id="login" class="w-full max-w-[420px] rounded-lg border-2 border-shining-gold bg-surface overflow-hidden"><img src="/header.jpg" alt="" class="w-full h-32 object-cover"><div class="p-6 flex flex-col gap-4"><div><h1 class="font-headline text-headline-lg text-primary">Phannara Massage</h1><p class="text-on-surface-variant">เข้าสู่ระบบหลังร้าน</p></div>
    ${field('ชื่อผู้ใช้', '<input name="username" autocomplete="username" autocapitalize="none" required>')}${field('รหัสผ่าน', '<input name="password" type="password" autocomplete="current-password" required>')}<p id="lerr" class="text-error text-label-lg empty:hidden" role="alert"></p><button class="btn p">${ic('login')}เข้าสู่ระบบ</button></div></form></main>`;
};
async function enter() {
  S.tab = owner() ? 'money' : 'queue';
  await app.load();
}

const EXTRA = {
  money: async (d) => { if (!owner()) return; if (S.mv === 'report') return loadReport(d); const r = S.per === 'd' ? null : range(d.day); const p = r && before(r, d.today); const [A, P, was] = await Promise.all([api('GET', `/accounts?day=${d.day}`), r && api('GET', `/period?from=${r.from}&to=${r.to}&by=${r.by}`), p && api('GET', `/period?from=${p.from}&to=${p.to}&by=month`)]); if (P && was) P.prev = { ...p, ...Object.fromEntries(['revenue', 'commission', 'expense'].map((k) => [k, was.rows.reduce((s, x) => s + x[k], 0)])) }; S.A = A; S.P = P; },
  courses: async () => { S.C = await api('GET', '/courses'); },
  customers: async () => { S.U = await api('GET', `/customers?q=${encodeURIComponent(S.q.trim())}`); },
  staff: async () => { S.F = await api('GET', '/staff'); },
  log: async () => { const r = await api('GET', logPath()); S.L = { ...r, more: r.rows.length === 100 }; },
};
let seq = 0;
app.load = async (quiet) => {
  const my = ++seq;
  const d = await api('GET', `/day${S.day ? `?day=${S.day}` : ''}`);
  if (my !== seq || !S.me) return;
  await EXTRA[S.tab]?.(d);
  if (my !== seq || !S.me || (quiet && (dlg.open || typing()))) return;
  S.D = d;
  app.draw();
};

app.draw = () => {
  const { D } = S;
  const el = document.activeElement;
  const { a, id, v } = el?.dataset || {};
  const focus = el?.id ? `#${CSS.escape(el.id)}` : a ? `[data-a="${a}"]${id ? `[data-id="${CSS.escape(id)}"]` : ''}${v ? `[data-v="${CSS.escape(v)}"]` : ''}` : null;
  $('#app').innerHTML = `<header class="border-b border-outline-variant bg-surface-container-low"><div class="wrap py-3 md:py-6 grid md:grid-cols-12 gap-4 items-center"><div class="md:col-span-8 lg:col-span-7 flex flex-col gap-1.5 md:gap-2 min-w-0">
    <div class="flex items-center justify-between gap-2"><span class="inline-flex items-center gap-1.5 px-3 md:px-4 py-1 rounded-full bg-primary text-on-primary border border-shining-gold text-label-sm min-w-0">${ic('admin_panel_settings', 'text-shining-gold')}<span class="truncate">${owner() ? 'เจ้าของร้าน' : 'Reception'} • ${esc(S.me.name || S.me.username)}</span></span>${btn('logout', 'ออกจากระบบ', { c: 'sm', i: 'logout' })}</div>
    <h1 class="font-headline text-headline-sm md:text-headline-lg text-primary">${S.tab === 'money' && !owner() ? 'เก็บเงิน' : TABS[S.tab][3]}</h1><div class="flex flex-wrap items-center gap-2"><span class="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-secondary-container text-on-secondary-container border border-shining-gold num">${ic('schedule')}${T(D.clock)} น.</span><span class="text-on-surface-variant">${dateTH(D.today)}<span class="max-sm:hidden"> • เปิด 11:00–21:00 น.</span></span></div></div>
    <div class="hidden md:block md:col-span-4 lg:col-span-5 rounded-lg overflow-hidden border border-outline-variant bg-surface p-1"><img src="/header.jpg" alt="ภาพวาดริมแม่น้ำปิง" class="w-full h-32 object-cover rounded"></div></div></header>
    <div class="wrap py-4 md:py-6 max-md:pb-28 flex flex-col gap-4 md:gap-6"><nav class="hidden md:flex flex-wrap gap-2" aria-label="เมนูหลัก">${mine().map((k) => `<button data-a="tab" data-id="${k}" class="tab ${S.tab === k ? 'on' : ''}" ${S.tab === k ? 'aria-current="page"' : ''}>${ic(TABS[k][0])}${k === 'money' && !owner() ? 'เก็บเงิน' : TABS[k][1]}</button>`).join('')}</nav><main class="flex flex-col gap-4 md:gap-6 min-w-0">${PAGES[S.tab]()}</main></div>
    <nav class="nav" aria-label="เมนูหลัก">${mine().map((k) => `<button data-a="tab" data-id="${k}" class="${S.tab === k ? 'on' : ''}" ${S.tab === k ? 'aria-current="page"' : ''}>${ic(TABS[k][0])}${k === 'money' && !owner() ? 'เก็บเงิน' : TABS[k][2]}</button>`).join('')}</nav>`;
  if (focus) { const n = $(focus); n?.focus({ preventScroll: true }); if (n?.type === 'text' || n?.type === 'search') n.setSelectionRange(n.value.length, n.value.length); }
};
Object.assign(ACTIONS, {
  logout: async () => { await api('POST', '/logout').catch(() => {}); Object.assign(S, { me: null, day: null, counts: {}, A: null, P: null, C: null, U: null, F: null, L: null, q: '', lf: {}, per: 'd', mv: 'day', step: null, rp: null, R: null, exOk: {}, notes: null }); app.login(); },
  tab: async (id) => { const old = S.tab; if (id !== old) { S.day = null; S.per = 'd'; S.mv = 'day'; S.bf = 'all'; } S.tab = id; S.q = ''; try { await app.load(); scrollTo(0, 0); } catch (e) { S.tab = old; throw e; } },
});
FORMS.login = async (f) => {
  try { S.me = await api('POST', '/login', f); await enter(); } catch (err) { if ($('#lerr')) $('#lerr').textContent = err.message; else toast(err.message); }
};

let working = false; // กันกดซ้ำระหว่างรอระบบ
const once = async (fn) => {
  if (working) return;
  working = true;
  try { await fn(); } catch (err) { fail(err); } finally { working = false; }
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) once(() => ACTIONS[b.dataset.a](b.dataset.id, b.dataset.v)); });
document.addEventListener('change', (e) => { const el = e.target; CHANGES[el.dataset?.c]?.(el.value, el.dataset.id, el); });
document.addEventListener('input', (e) => { if (dlg.open && $('#derr')) $('#derr').textContent = ''; INPUTS[e.target.dataset?.i]?.(e.target.value, e.target); });
// Enter ในช่องนับเงินไปช่องถัดไป
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.target.dataset?.i !== 'count') return; const l = [...document.querySelectorAll('[data-i=count]')]; (l[l.indexOf(e.target) + 1] || $('#cfoot button'))?.focus(); e.preventDefault(); });
document.addEventListener('submit', (e) => { e.preventDefault(); once(() => FORMS[e.target.id](Object.fromEntries(new FormData(e.target)), e.target)); });

// อีกเครื่องอาจแก้ข้อมูล จึงดึงใหม่เป็นระยะ แต่ไม่รบกวนตอนกำลังกรอก
const typing = () => /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName);
const refresh = () => { if (S.me && !document.hidden && !dlg.open && !working && !typing() && !(S.tab === 'log' && S.L?.rows.length > 100)) app.load(true).catch(() => {}); };
setInterval(refresh, 15000);
document.addEventListener('visibilitychange', refresh);

try { S.me = await api('GET', '/me'); await enter(); } catch (e) { if (S.me) toast(e.message); else app.login(); }
