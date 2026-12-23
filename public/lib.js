// ตัวช่วยและสถานะที่ทุกหน้าใช้ร่วมกัน
export const OPEN = 660, CLOSE = 1260;
export const PAY = { cash: 'เงินสด', promptpay: 'PromptPay', card: 'บัตร', alipay: 'Alipay' };
export const PAYALL = { ...PAY, course: 'ตัดคอร์ส' };
export const PAYIC = { cash: 'payments', promptpay: 'qr_code_2', card: 'credit_card', alipay: 'account_balance_wallet', course: 'card_membership' };
export const ST = { pend: 'รอยืนยัน', in: 'กำลังนวดอยู่', paid: 'จ่ายแล้ว' };
export const SEX = { F: 'หญิง', M: 'ชาย', O: 'อื่นๆ' };
export const KIND = { thai: 'เตียงไทย', oil: 'เตียง Oil', foot: 'เก้าอี้นวดเท้า', spare: 'ฟูกสำรอง' };

export const S = { me: null, day: null, D: null, A: null, P: null, C: null, U: null, F: null, L: null, tab: 'queue', mv: 'day', step: null, bf: 'all', rp: null, R: null, per: 'd', flt: 'all', counts: {}, bedView: 'now', q: '', lf: {} };
export const PAGES = {}, ACTIONS = {}, CHANGES = {}, INPUTS = {}, FORMS = {};

export const $ = (q) => document.querySelector(q);
export const dlg = $('#dlg');
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
export const T = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const B = (n) => `${n < 0 ? '-' : ''}฿${Math.abs(n).toLocaleString('en-US')}`;
export const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
export const dateTH = (d, o = { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) => new Intl.DateTimeFormat('th-TH-u-ca-gregory', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
export const short = (d) => dateTH(d, { day: 'numeric', month: 'short', year: 'numeric' });
export const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const addMonths = (d, n) => { const x = new Date(`${d.slice(0, 7)}-01T00:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 10); };
export const opts = (list, v) => list.map(([k, l]) => `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
export const ic = (n, c = '') => `<span class="ic ${c}" aria-hidden="true">${n}</span>`;
export const btn = (action, label, o = {}) => `<button type="button" class="btn ${o.c || ''}" data-a="${action}" ${o.id != null ? `data-id="${esc(o.id)}"` : ''} ${o.v != null ? `data-v="${esc(o.v)}"` : ''} ${o.off ? 'disabled' : ''}>${o.i ? ic(o.i) : ''}${label}</button>`;
export const pill = (c, label) => `<span class="pill ${c}">${label}</span>`;
export const kv = (k, v, c = '') => `<div class="kv ${c}"><span>${k}</span><div>${v}</div></div>`;
export const h2 = (icon, text, sub) => `<div class="flex items-start gap-2">${ic(icon, 'text-secondary mt-0.5')}<div><h2 class="h2">${text}</h2>${sub ? `<p class="mut">${sub}</p>` : ''}</div></div>`;
export const field = (label, input, c = '') => `<label class="fld ${c}"><span>${label}</span>${input}</label>`;
export const empty = (text) => `<p class="p-6 text-center text-on-surface-variant">${text}</p>`;

export const owner = () => S.me?.role === 'owner';
export const job = (id) => S.D.jobs.find((j) => j.id === Number(id));
export const th = (id) => S.D.therapists.find((t) => t.id === id);
export const isToday = () => S.D.day === S.D.today;
export const badPhone = (v) => { const n = (v || '').replace(/\D/g, '').length; return n > 0 && n < 9 && !/[a-zก-๙_.@]/i.test(v); };
export const net = (j) => j.net ?? j.price;
export const healthText = (h) => (!h?.flag ? '' : [...h.conditions, h.note].filter(Boolean).join(', ') || 'มีข้อควรระวังด้านสุขภาพ (กรุณาสอบถามเพิ่มเติม)');
export const face = (t, c) => (t.photo ? `<img src="/api/therapists/${t.id}/photo?v=${t.photo}" alt="" class="${c} object-cover object-top">` : `<span class="${c} bg-surface-container text-on-surface-variant inline-flex items-center justify-center">${ic('person', '!text-[28px]')}</span>`);
export const demo = (x) => [SEX[x.gender], x.age && `${x.age} ปี`, x.country].filter(Boolean).map(esc).join(' • ');

let toastTimer;
// มีหน้าต่างเปิดอยู่ให้ขึ้นข้อความในหน้าต่าง เพราะแถบล่างจอถูกบังไว้
export function toast(m, bad) {
  const box = dlg.open && $('#derr');
  if (box) { box.textContent = m; box.className = `derr ${bad ? 'bad' : ''}`; return; }
  $('#toast').textContent = m;
  $('#toast').className = 's';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').className = ''; }, 4500);
}

export async function api(method, path, body) {
  let r;
  const file = body instanceof Blob;
  try {
    r = await fetch(`/api${path}`, { method, ...(body && { headers: { 'Content-Type': file ? 'image/jpeg' : 'application/json' }, body: file ? body : JSON.stringify(body) }) });
  } catch {
    $('#offline').hidden = false;
    throw new Error('เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่');
  }
  $('#offline').hidden = true;
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { S.me = null; dlg.close(); app.login(); }
  if (!r.ok) throw Object.assign(new Error(data.error || (r.status === 429 ? 'ลองหลายครั้งเกินไป รอสักครู่' : 'ระบบขัดข้อง กรุณาลองใหม่')), { code: data.code });
  return data;
}
export const fail = (e) => toast(e.message || e, true);
export const app = {}; // login, load, draw ใส่จาก app.js

// ทำรายการแล้วดึงข้อมูลใหม่เสมอ ถ้าไม่สำเร็จให้ฟอร์มค้างไว้ ไม่ต้องกรอกใหม่
export const act = async (fn, msg) => {
  let ok = false;
  try {
    const r = await fn();
    ok = true;
    dlg.close();
    toast(r?.warning || (typeof msg === 'function' ? msg(r) : msg));
  } catch (e) { fail(e); }
  if (S.me) await app.load().catch(fail);
  return ok;
};

// รูปจากกล้องใหญ่มาก ย่อก่อนส่ง
export async function toJpeg(file, max = 1400) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองใช้รูป JPEG หรือ PNG'); }
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.8); });
}

// ---------- dialogs ----------
export function show({ title, sub = '', body, foot = '', size = '', head = '' }) {
  const focus = dlg.open ? document.activeElement?.id : null;
  const top = dlg.scrollTop;
  const said = dlg.open && dlg.dataset.t === `${sub}|${title}` ? $('#derr') : null; // วาดหน้าต่างเดิมซ้ำ ข้อความต้องไม่หาย
  dlg.dataset.t = `${sub}|${title}`;
  dlg.className = size;
  dlg.innerHTML = `<div class="sticky top-0 z-10 bg-primary text-on-primary border-b border-shining-gold px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
    <div class="min-w-0">${sub ? `<p class="text-label-sm text-on-primary/85">${sub}</p>` : ''}<h2 class="font-headline text-headline-md max-sm:text-[20px] max-sm:leading-7 break-words">${title}</h2></div>
    <div class="flex items-center gap-2 shrink-0">${head}<button type="button" data-a="x" aria-label="ปิด" class="w-11 h-11 rounded-full border border-shining-gold inline-flex items-center justify-center hover:bg-secondary">${ic('close')}</button></div></div>
    <div class="p-4 sm:p-6 flex flex-col gap-4">${body}</div>
    <div class="sticky bottom-0 z-[5] bg-surface"><p id="derr" role="alert" class="derr"></p>${foot ? `<div class="border-t border-outline-variant px-4 sm:px-6 py-3 flex flex-wrap gap-2 justify-end">${foot}</div>` : ''}</div>`;
  if (said?.textContent) $('#derr').replaceWith(said);
  if (!dlg.open) { dlg.showModal(); dlg.scrollTop = 0; } else { dlg.scrollTop = top; if (focus) document.getElementById(focus)?.focus(); }
}
let confirmFn = null;
export function confirmBox(title, text, label, fn, c = 'p') {
  confirmFn = fn;
  show({ title, size: 's', body: `<p class="text-body-lg">${text}</p>`, foot: btn('x', 'ไม่ทำ') + btn('yes', label, { c }) });
}
Object.assign(ACTIONS, { x: () => dlg.close(), yes: () => confirmFn() });

// ---------- health form ----------
export const hs = { flag: null, conditions: [], note: '' };
export const setHealth = (h) => Object.assign(hs, { flag: null, conditions: [], note: '' }, h && { flag: h.flag, conditions: [...h.conditions], note: h.note });
export const healthForm = (must = true) => `<div class="sec"><b class="text-title-md">ข้อมูลสุขภาพและข้อควรระวัง (Health Screening)${must ? ' <span class="req">*</span>' : ''}</b>
  <div class="grid sm:grid-cols-2 gap-2"><label class="opt"><input type="radio" name="hf" id="hy" data-c="hf" data-id="y" ${hs.flag === true ? 'checked' : ''}>มีข้อควรระวัง</label><label class="opt"><input type="radio" name="hf" id="hn" data-c="hf" data-id="n" ${hs.flag === false ? 'checked' : ''}>ไม่มีข้อควรระวัง</label></div>
  <div id="hb" class="flex flex-col gap-2 pt-2 border-t border-outline-variant" ${hs.flag ? '' : 'hidden'}><div class="grid sm:grid-cols-2 gap-x-3">${S.D.conditions.map((h, i) => `<label class="ck text-body-md font-normal"><input type="checkbox" class="rounded-sm" id="hc${i}" data-c="hc" data-id="${i}" ${hs.conditions.includes(h) ? 'checked' : ''}>${h}</label>`).join('')}</div><input id="hnote" data-i="hnote" maxlength="500" aria-label="รายละเอียดเพิ่มเติม" value="${esc(hs.note)}" placeholder="เช่น น้ำหนักมือกลาง / เลี่ยงไหล่ซ้าย"></div></div>`;
export const healthBox = (h) => (!h ? `<p class="text-body-md text-on-surface-variant">ยังไม่ได้กรอก ระบบจะถามตอนเช็คอิน</p>`
  : h.flag ? `<div class="flex flex-col gap-1.5"><span class="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-sm bg-error text-white text-label-sm">${ic('warning', 'text-[16px]')}พบข้อควรระวังเฉพาะจุด</span><p class="text-body-lg text-error font-semibold">${esc(healthText(h))}</p></div>`
    : `<span class="inline-flex items-center gap-1.5 self-start px-3 py-1.5 rounded-full bg-tertiary-container text-on-tertiary-container text-label-lg">${ic('verified_user', 'text-[18px]')}ไม่มีข้อควรระวัง</span>`);
Object.assign(CHANGES, {
  hf: (_, id) => { hs.flag = id === 'y'; if (!hs.flag) { hs.conditions = []; hs.note = ''; } $('#hb').hidden = !hs.flag; },
  hc: (_, id, el) => { const h = S.D.conditions[id]; hs.conditions = el.checked ? [...hs.conditions, h] : hs.conditions.filter((z) => z !== h); },
});
INPUTS.hnote = (v) => { hs.note = v; };

export const dayPick = () => `<div class="flex flex-wrap items-center gap-1.5">${btn('shift', '', { v: -1, i: 'chevron_left', c: '!px-2.5' }).replace('<button', '<button aria-label="วันก่อนหน้า"')}<input type="date" id="day" aria-label="วันที่" data-c="day" value="${S.D.day}" class="!w-[150px]">${btn('shift', '', { v: 1, i: 'chevron_right', c: '!px-2.5' }).replace('<button', '<button aria-label="วันถัดไป"')}${isToday() ? '' : `${btn('today', 'กลับมาวันนี้', { i: 'today', c: 'p' })}<b class="px-3 py-2 rounded bg-error text-white text-label-lg">กำลังดู ${dateTH(S.D.day, { weekday: 'short', day: 'numeric', month: 'short' })} ไม่ใช่วันนี้</b>`}</div>`;
export const addBtns = () => (S.D.day < S.D.today || S.D.closed ? '' : `<div class="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">${btn('book', 'ลงคิวล่วงหน้า', { v: 'booking', i: 'event' })}${isToday() ? btn('book', 'ลูกค้า Walk-in', { v: 'walkin', c: 'p', i: 'person_add' }) : ''}</div>`);
export const closedNote = () => (S.D.closed ? `<div class="gold p-3 flex items-center gap-2 text-label-lg">${ic('lock', 'text-secondary')}ปิดยอดของวันนี้แล้ว แก้ไขไม่ได้จนกว่าเจ้าของร้านจะเปิดยอด</div>` : '');
