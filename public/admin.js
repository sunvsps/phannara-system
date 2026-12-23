// คอร์ส & โปรโมชั่น, รายชื่อลูกค้า, รายชื่อพนักงาน, ประวัติการทำงาน (เฉพาะเจ้าของร้าน)
import { $, ACTIONS, B, CHANGES, FORMS, INPUTS, KIND, PAGES, PAY, PAYALL, S, SEX, T, act, addDays, api, app, btn, confirmBox, dateTH, demo, dlg, empty, esc, field, h2, healthBox, healthForm, healthText, hs, ic, kv, opts, owner, pill, setHealth, short, show, toJpeg, toast } from './lib.js';

const at = (iso) => new Intl.DateTimeFormat('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }).format(new Date(iso));
const numOrNull = (v) => (v === '' || v == null ? null : Number(v));
const tierPill = (t) => `<span class="inline-block px-2 py-0.5 rounded-sm text-label-sm border ${/Gold|VIP/.test(t) ? 'bg-secondary-container border-shining-gold text-on-secondary-container' : /Silver/.test(t) ? 'bg-surface-container-high border-outline' : 'bg-surface-container-low border-outline-variant'}">${esc(t)}</span>`;
const search = (id, ph) => `<label class="relative block w-full sm:w-[320px]"><span class="sr-only">${ph}</span>${ic('search', 'absolute left-3 top-3 text-on-surface-variant')}<input id="${id}" data-i="${id}" type="search" class="!pl-10" value="${esc(S.q)}" placeholder="${ph}"></label>`;
const has = (...x) => x.join(' ').toLowerCase().includes(S.q.trim().toLowerCase());

// ---------- courses & promotions ----------
const coursesList = () => {
  const l = S.C.courses.filter((k) => has(k.customer, k.phone, k.package));
  return l.map((k) => {
    const exp = k.expires < S.D.today, soon = !exp && k.expires <= addDays(S.D.today, 30);
    return `<article class="card p-4 flex flex-col gap-3 ${exp ? 'opacity-75' : ''}"><div class="flex justify-between gap-3"><div class="min-w-0"><h3 class="text-title-md text-primary">${esc(k.customer)} ${k.phone ? `<span class="mut">(${esc(k.phone)})</span>` : ''}</h3><p>${tierPill(k.tier)} ${esc(k.package)}</p><p class="mut mt-1">${exp ? '<b class="text-error">หมดอายุแล้ว</b>' : soon ? '<b class="text-secondary">ใกล้หมดอายุ</b>' : 'หมดอายุ'} ${short(k.expires)} • ${k.pay_method ? `${B(k.price)} ชำระผ่าน ${PAY[k.pay_method]}` : 'คอร์สเดิมก่อนใช้ระบบ'}</p></div>
      <div class="text-right shrink-0"><div class="font-mono text-headline-md tabular-nums ${k.remaining ? 'text-secondary' : 'text-error'}">${k.remaining}<span class="text-label-sm"> / ${k.total}</span></div><div class="mut">ครั้งคงเหลือ</div></div></div>
      <div class="h-2 rounded-full bg-surface-container overflow-hidden"><div class="h-full bg-shining-gold rounded-full" style="width:${k.remaining / k.total * 100}%"></div></div>
      <div class="flex flex-wrap gap-2">${btn('adjust', 'ลด 1 ครั้ง', { id: k.id, v: -1, c: 'sm', i: 'remove', off: !k.remaining })}${btn('adjust', 'เติม 1 ครั้ง', { id: k.id, v: 1, c: 'sm', i: 'add', off: k.remaining >= k.total })}${btn('delcourse', 'ลบ', { id: k.id, c: 'sm red ml-auto', i: 'delete' })}</div></article>`;
  }).join('') || `<div class="card">${empty(S.q ? 'ไม่พบคอร์สที่ค้นหา' : 'ยังไม่มีคอร์ส ขายคอร์สแรกได้จากปุ่มด้านบน')}</div>`;
};
PAGES.courses = () => {
  const { C } = S;
  const rule = (p) => [p.pct && `ลด ${p.pct}%`, p.from_min != null && `เวลา ${T(p.from_min)}–${T(p.to_min)}`, p.kinds && p.kinds.map((k) => ({ thai: 'นวดไทย', oil: 'นวดน้ำมัน', foot: 'นวดเท้า' })[k]).join(', '), p.tier && `เฉพาะ ${p.tier}`].filter(Boolean).join(' • ');
  return `<div class="grid lg:grid-cols-12 gap-4 lg:gap-6 items-start"><div class="lg:col-span-7 flex flex-col gap-4"><div class="flex flex-wrap items-center justify-between gap-3">${h2('card_membership', 'จัดการคอร์สสมาชิก • Course Management', `${C.courses.length} คอร์ส`)}${btn('newcourse', 'ขายคอร์สใหม่', { c: 'p', i: 'add_card' })}</div>${search('cq', 'ค้นหาชื่อ เบอร์ หรือคอร์ส')}<div id="clist" class="flex flex-col gap-3">${coursesList()}</div></div>
  <div class="lg:col-span-5 flex flex-col gap-4"><section class="gold p-4 flex flex-col gap-3"><div class="flex items-center justify-between gap-2">${h2('sell', 'โปรโมชั่น & คูปองร้าน')}${btn('promoform', 'เพิ่ม', { c: 'sm', i: 'add' })}</div>${C.promotions.map((p) => `<div class="card p-3 flex flex-col gap-2 ${p.active ? '' : 'opacity-70'}"><div class="flex items-start justify-between gap-2"><div class="min-w-0"><h3 class="text-label-lg text-primary">${esc(p.name)}</h3><p class="text-body-md text-on-surface-variant">${esc(p.detail)}</p>${rule(p) ? `<p class="mut mt-1">${esc(rule(p))}</p>` : ''}</div>${pill(p.active ? 'in' : 'off', p.active ? 'เปิดใช้งาน' : 'ปิดชั่วคราว')}</div><div class="flex gap-2">${btn('promoon', p.active ? 'ปิดชั่วคราว' : 'เปิดใช้งาน', { id: p.id, v: p.active ? '' : '1', c: 'sm' })}${p.type === 'discount' ? btn('promoform', 'แก้ไข', { id: p.id, c: 'sm', i: 'edit' }) : ''}</div></div>`).join('')}</section>
  <section class="card overflow-hidden"><div class="p-4">${h2('history', 'ประวัติการตัด / คืนสิทธิ์คอร์ส • Usage History')}</div><div class="rows border-t border-outline-variant max-h-[460px] overflow-y-auto">${C.log.map((l) => `<div class="p-3 px-4 flex justify-between gap-2"><div class="min-w-0"><div class="text-label-lg">${esc(l.customer)}</div><div class="mut">${esc(l.action)} • ${esc(l.package)}${l.therapist ? ` • ${esc(l.therapist)}` : ''}</div></div><div class="text-right shrink-0"><div class="num">เหลือ ${l.remaining}/${l.total}</div><div class="mut">${at(l.at)}</div></div></div>`).join('') || empty('ยังไม่มีประวัติ')}</div></section></div></div>`;
};
INPUTS.cq = (v) => { S.q = v; $('#clist').innerHTML = coursesList(); };
let nc = null;
function courseForm() {
  const bonus = S.C.promotions.filter((p) => p.type === 'bonus' && p.active);
  const before = nc.method === 'before';
  show({ sub: 'สร้างคอร์สใหม่ให้ลูกค้า • Create Course', title: 'ขายคอร์ส', body: `<form id="courseform" class="grid sm:grid-cols-2 gap-3">
    <div class="flex flex-col gap-1.5 sm:col-span-2">${nc.customerId ? `<div class="opt">${ic('person', 'text-secondary')}<span>${esc(nc.customer)} <span class="mut">${esc(nc.phone)}</span></span>${nc.fixed ? '' : btn('ncclear', 'เปลี่ยน', { c: 'sm ml-auto' })}</div>` : `${field('ชื่อลูกค้า <b>*</b>', `<input id="ncn" data-i="ncn" maxlength="120" required autocomplete="off" value="${esc(nc.customer)}" placeholder="พิมพ์ชื่อหรือเบอร์เพื่อค้นหาลูกค้าเดิม">`)}<div id="ncsug" class="flex flex-col gap-1"></div>`}</div>
    ${nc.customerId ? '' : field('เบอร์ / Line', `<input data-i="ncp" type="tel" maxlength="60" value="${esc(nc.phone)}">`)}${field('ระดับสมาชิก', `<select data-c="nct">${opts(S.C.tiers.map((t) => [t, t]), nc.tier)}</select>`, nc.customerId ? 'sm:col-span-2' : '')}
    ${field('ชื่อคอร์ส <b>*</b>', `<input name="package" maxlength="160" required placeholder="เช่น นวดไทย 60 นาที 10 ครั้ง">`, 'sm:col-span-2')}
    ${field('จำนวนครั้งที่ซื้อ <b>*</b>', '<input name="total" type="number" inputmode="numeric" min="1" max="100" value="10" required>')}${field('ราคาคอร์ส (บาท) <b>*</b>', '<input name="price" type="number" inputmode="numeric" min="0" step="1" required>')}
    ${field('วันหมดอายุ <b>*</b>', `<input name="expires" type="date" min="${S.D.today}" value="${addDays(S.D.today, 365)}" required>`)}${field('โปรโมชั่น', `<select name="promotionId">${opts([['', 'ไม่ใช้'], ...bonus.map((p) => [p.id, p.name])])}</select>`)}
    ${field('รับชำระทาง <b>*</b>', `<select name="method" id="ncm" data-c="ncm">${opts([...Object.entries(PAY), ['before', 'คอร์สเดิมก่อนใช้ระบบ (ไม่นับรายรับ)']], nc.method)}</select>`)}<div id="ncu" ${before ? '' : 'hidden'}>${field('ใช้ไปแล้วกี่ครั้ง', '<input name="used" type="number" inputmode="numeric" min="0" max="99" value="0">')}</div></form>
    <p class="mut">เงินค่าคอร์สนับเป็นรายรับของวันนี้ทันที วันที่ลูกค้ามาใช้จะไม่มีรายรับซ้ำ แต่หมอนวดยังได้ค่ามือ 40% ของราคาคอร์สต่อครั้ง</p>`, foot: `<button class="btn p max-sm:w-full" form="courseform">${ic('add_card')}สร้างคอร์สใหม่ทันที</button>` });
}
let ncTimer, ncs = [];
INPUTS.ncn = (v) => {
  nc.customer = v;
  clearTimeout(ncTimer);
  ncTimer = setTimeout(async () => {
    const r = v.trim().length < 2 ? { customers: [] } : await api('GET', `/customers?q=${encodeURIComponent(v.trim())}`).catch(() => ({ customers: [] }));
    if (nc.customer !== v || !$('#ncsug')) return;
    ncs = r.customers.slice(0, 5);
    $('#ncsug').innerHTML = ncs.map((c, i) => `<button type="button" data-a="ncpick" data-id="${i}" class="opt text-left">${ic('person', 'text-secondary')}<span>${esc(c.name)} <span class="mut">${[c.phone, c.tier].filter(Boolean).map(esc).join(' • ')}</span></span></button>`).join('');
  }, 250);
};
INPUTS.ncp = (v) => { nc.phone = v; };
CHANGES.nct = (v) => { nc.tier = v; };
CHANGES.ncm = (v) => { nc.method = v; $('#ncu').hidden = v !== 'before'; };
// วาดฟอร์มใหม่โดยไม่ทิ้งค่าที่กรอกไว้
const keep = (fn) => { const f = Object.fromEntries(new FormData($('#courseform'))); fn(); courseForm(); for (const [k, v] of Object.entries(f)) { const el = $('#courseform').elements[k]; if (el) el.value = v; } };
FORMS.courseform = (f) => act(() => api('POST', '/courses', {
  ...(nc.customerId ? { customerId: nc.customerId } : { customer: nc.customer, phone: nc.phone }), tier: nc.tier, package: f.package, total: Number(f.total), price: Number(f.price), expires: f.expires, method: f.method,
  ...(f.promotionId && { promotionId: Number(f.promotionId) }), ...(f.method === 'before' && { used: Number(f.used || 0) }),
}), (r) => `สร้างคอร์ส ${r.total} ครั้งแล้ว`);
function promoForm(p = {}) {
  const times = [['', 'ทั้งวัน'], ...Array.from({ length: 21 }, (_, i) => [660 + i * 30, T(660 + i * 30)])];
  show({ sub: 'โปรโมชั่น & คูปองร้าน', title: p.id ? 'แก้ไขโปรโมชั่น' : 'เพิ่มโปรโมชั่น', size: 's', body: `<form id="promo" data-id="${p.id || ''}" class="grid grid-cols-2 gap-3">${field('ชื่อโปรโมชั่น <b>*</b>', `<input name="name" maxlength="120" required value="${esc(p.name)}">`, 'col-span-2')}${field('รายละเอียด', `<input name="detail" maxlength="300" value="${esc(p.detail)}">`, 'col-span-2')}${field('ส่วนลด (%) <b>*</b>', `<input name="pct" type="number" inputmode="numeric" min="1" max="100" required value="${p.pct ?? 10}">`)}${field('ใช้ได้กับ', `<select name="tier">${opts([['', 'ลูกค้าทุกคน'], ...S.C.tiers.map((t) => [t, t])], p.tier)}</select>`)}${field('ตั้งแต่เวลา', `<select name="from">${opts(times, p.from_min)}</select>`)}${field('ถึงเวลา', `<select name="to">${opts(times, p.to_min)}</select>`)}
    <fieldset class="col-span-2"><legend class="text-label-lg">โปรแกรมที่ใช้ได้</legend><div class="flex flex-wrap gap-x-4">${[['thai', 'นวดไทย'], ['oil', 'นวดน้ำมัน'], ['foot', 'นวดเท้า']].map(([k, n]) => `<label class="ck"><input type="checkbox" class="rounded-sm" name="k_${k}" ${!p.kinds || p.kinds.includes(k) ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset></form>`, foot: '<button class="btn p" form="promo">บันทึก</button>' });
}
FORMS.promo = (f, el) => {
  const kinds = ['thai', 'oil', 'foot'].filter((k) => f[`k_${k}`]);
  if (!kinds.length) return toast('เลือกโปรแกรมอย่างน้อย 1 อย่าง');
  const id = el.dataset.id;
  return act(() => api(id ? 'PUT' : 'POST', `/promotions${id ? `/${id}` : ''}`, { name: f.name, detail: f.detail, pct: Number(f.pct), tier: f.tier || null, fromMin: numOrNull(f.from), toMin: numOrNull(f.to), kinds: kinds.length === 3 ? null : kinds }), 'บันทึกโปรโมชั่นแล้ว');
};

// ---------- customers ----------
const customerRows = () => S.U.customers.map((c) => `<div class="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_190px] gap-x-3 gap-y-2 p-4 items-center max-md:grid-cols-2 md:max-lg:grid-cols-3 hover:bg-surface-container-low">
  <button class="text-left min-w-0 max-md:col-span-2" data-a="customer" data-id="${c.id}"><span class="block text-title-md text-primary break-words">${esc(c.name)}</span><span class="mut">${c.last ? `ล่าสุด ${short(c.last.day)} ${esc(c.last.service)} กับ ${esc(c.last.therapist)}` : 'ยังไม่เคยนวด'}</span>${c.notes ? `<span class="mut block">${esc(c.notes)}</span>` : ''}</button>
  <div>${demo(c)}</div><div class="break-words">${esc(c.phone) || '<span class="mut">ไม่มีเบอร์</span>'}</div><div class="max-md:col-span-2">${tierPill(c.tier)}${c.courses.map((k) => `<div class="mut mt-1">${esc(k.package)} เหลือ ${k.remaining}/${k.total}</div>`).join('')}</div>
  <div class="max-md:col-span-2">${!c.health ? '<span class="mut">ยังไม่เคยกรอก</span>' : c.health.flag ? `<span class="flex items-start gap-1 text-error font-semibold">${ic('warning', 'text-[18px] mt-0.5')}<span>${esc(healthText(c.health))}</span></span>` : `<span class="flex items-center gap-1 text-tertiary font-semibold">${ic('verified_user', 'text-[18px]')}ไม่มีข้อควรระวัง</span>`}</div>
  <div class="flex gap-1.5 max-md:col-span-2">${btn('customer', 'รายละเอียด', { id: c.id, c: 'sm' })}${owner() ? btn('custform', 'แก้ไข', { id: c.id, c: 'sm', i: 'edit' }) : ''}</div></div>`).join('') || empty(S.q ? 'ไม่พบลูกค้าที่ค้นหา' : 'ยังไม่มีลูกค้า ระบบจะเพิ่มให้เองเมื่อลงคิว');
PAGES.customers = () => `<div class="flex flex-wrap items-center justify-between gap-3">${h2('person_search', 'รายชื่อลูกค้า • Customer Directory', 'ข้อมูลสมาชิก ข้อควรระวัง และประวัติการนวด')}<div class="flex flex-wrap gap-2 max-sm:w-full">${search('uq', 'ค้นหาชื่อ เบอร์ หรือประเทศ')}${owner() ? btn('custform', 'เพิ่มลูกค้าใหม่', { c: 'p max-sm:w-full', i: 'person_add' }) : ''}</div></div>
  <section class="card overflow-hidden"><div class="thead hidden lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_190px] gap-x-3 p-4"><div>ชื่อลูกค้า & หมายเหตุ</div><div>เพศ / อายุ / ประเทศ</div><div>ติดต่อ</div><div>ระดับ / คอร์ส</div><div>ข้อควรระวังทางการแพทย์</div><div>จัดการ</div></div><div class="rows" id="ulist">${customerRows()}</div></section>${S.U.customers.length >= 300 ? '<p class="mut">แสดง 300 คนล่าสุด ใช้ช่องค้นหาเพื่อหาคนอื่น</p>' : ''}`;
let uTimer;
INPUTS.uq = (v) => { S.q = v; clearTimeout(uTimer); uTimer = setTimeout(async () => { const r = await api('GET', `/customers?q=${encodeURIComponent(v.trim())}`).catch((e) => { toast(e.message); }); if (r && S.q === v && $('#ulist')) { S.U = r; $('#ulist').innerHTML = customerRows(); } }, 250); };
let cu = null, allVisits = false;
function profile() {
  const c = cu;
  const n = c.history.length;
  show({
    sub: 'โปรไฟล์ลูกค้า • Customer Profile', title: esc(c.name),
    head: !owner() ? '' : btn('custform', '<span class="max-sm:hidden">แก้ไข (Admin)</span>', { id: c.id, i: 'edit', c: '!bg-secondary !text-on-secondary !border-shining-gold' }).replace('<button', '<button aria-label="แก้ไข"'),
    body: `<section class="sec !grid sm:grid-cols-3">${kv('ติดต่อ', esc(c.phone) || 'ไม่มีเบอร์')}${kv('เพศ / อายุ / ประเทศ', demo(c))}${kv('ระดับสมาชิก', tierPill(c.tier))}</section>
      <section class="sec"><div class="flex items-center justify-between gap-2"><h3 class="text-title-md text-primary">คอร์สคงเหลือ</h3>${owner() ? btn('newcourse', 'ขายคอร์ส', { id: c.id, c: 'sm', i: 'add_card' }) : ''}</div>${c.courses.map((k) => `<div class="flex justify-between gap-2"><span>${esc(k.package)}<br><span class="mut">หมดอายุ ${short(k.expires)}</span></span><b class="num">${k.remaining} / ${k.total} ครั้ง</b></div>`).join('') || '<p class="mut">ไม่มีคอร์ส</p>'}</section>
      ${c.notes ? `<section class="sec"><h3 class="text-title-md text-primary">ความชอบส่วนตัว / หมายเหตุ</h3><p>${esc(c.notes)}</p></section>` : ''}
      <section class="sec"><h3 class="text-title-md text-primary">ข้อควรระวังทางการแพทย์</h3>${healthBox(c.health)}</section>
      <section class="sec"><div class="flex flex-wrap items-center justify-between gap-2"><h3 class="text-title-md text-primary">ประวัติการเข้ารับบริการ (Visit History)</h3><span class="px-2.5 py-1 rounded-full bg-secondary-container border border-shining-gold text-label-sm">เคยนวดทั้งหมด ${n} ครั้ง</span></div>
      ${c.history.slice(0, allVisits ? n : 2).map((v, i) => `<div class="card p-3 flex justify-between gap-2"><div><div class="text-label-lg text-primary">#${n - i} ${esc(v.service_name)} (${v.minutes}m)</div><div class="mut">${short(v.day)} ${T(v.start_min)} • ${esc(v.nick)} • ${esc(v.bed)}${v.promo_name ? ` • ${esc(v.promo_name)}` : ''}</div></div><div class="text-right"><b class="num">${v.pay_method === 'course' ? 'คอร์ส' : B(v.net)}</b><div class="mut">${v.pay_method === 'course' ? '' : PAYALL[v.pay_method]}</div></div></div>`).join('') || '<p class="mut">ยังไม่เคยนวด</p>'}${n > 2 ? btn('visits', allVisits ? 'ซ่อนประวัติเก่า' : `ดูประวัตินวดทั้งหมด (${n} ครั้ง)`, { i: allVisits ? 'expand_less' : 'expand_more' }) : ''}</section>`,
  });
}
function customerForm(c) {
  setHealth(c.health);
  show({ sub: c.id ? 'แก้ไขข้อมูลลูกค้า (Admin)' : 'เพิ่มลูกค้าใหม่', title: esc(c.name) || 'ลูกค้าใหม่', body: `<form id="custform" data-id="${c.id || ''}" class="flex flex-col gap-4"><section class="sec !grid sm:grid-cols-2">${field('ชื่อลูกค้า <b>*</b>', `<input name="name" maxlength="120" required value="${esc(c.name)}">`)}${field('เบอร์ / Line / WhatsApp', `<input name="phone" maxlength="60" value="${esc(c.phone)}">`)}<div class="grid grid-cols-2 gap-2">${field('เพศ', `<select name="gender">${opts(Object.entries(SEX), c.gender)}</select>`)}${field('อายุ', `<input name="age" type="number" inputmode="numeric" min="1" max="120" value="${c.age ?? ''}">`)}</div>${field('ประเทศ', `<input name="country" maxlength="60" value="${esc(c.country)}" placeholder="เช่น Thailand">`)}${field('ระดับสมาชิก', `<select name="tier">${opts((S.U?.tiers || S.C?.tiers || cu.tiers).map((t) => [t, t]), c.tier)}</select>`, 'sm:col-span-2')}${field('ความชอบส่วนตัว / หมายเหตุ', `<textarea name="notes" rows="2" maxlength="500" placeholder="เช่น ชอบน้ำหนักมือกลาง ขอห้องเงียบ">${esc(c.notes)}</textarea>`, 'sm:col-span-2')}</section>${healthForm(false)}</form>`, foot: `<button class="btn p max-sm:w-full" form="custform">${ic('save')}บันทึก</button>` });
}
FORMS.custform = (f, el) => {
  const id = el.dataset.id;
  return act(() => api(id ? 'PUT' : 'POST', `/customers${id ? `/${id}` : ''}`, { name: f.name, phone: f.phone, gender: f.gender, age: numOrNull(f.age), country: f.country, tier: f.tier, notes: f.notes, health: hs.flag === null ? null : { ...hs } }), 'บันทึกข้อมูลลูกค้าแล้ว');
};
const TIERS = ['Standard Guest', 'Walk-in Guest', 'Silver Member', 'Gold Member', 'VIP Member'];
const getCustomer = async (id) => { cu = { ...(await api('GET', `/customers/${id}`)), tiers: TIERS }; return cu; };

// ---------- staff ----------
const photo = (t, c) => (t.photo ? `<img src="/api/therapists/${t.id}/photo?v=${t.photo}" alt="${esc(t.name)}" loading="lazy" class="${c} object-cover">` : `<div class="${c} bg-surface-container flex items-center justify-center text-on-surface-variant">${ic('person', '!text-[64px]')}</div>`);
PAGES.staff = () => {
  const { F } = S;
  const here = (t) => (!t.active ? pill('off', 'พักการใช้งาน') : t.left_at != null ? pill('off', `กลับแล้ว ${T(t.left_at)}`) : t.arrived != null ? pill('in', `มาแล้ว ${T(t.arrived)}`) : pill('off', 'วันนี้ยังไม่มา'));
  return `<div class="flex flex-wrap items-center justify-between gap-3">${h2('groups', 'รายชื่อพนักงาน • Staff', `ยอดเดือน ${dateTH(`${F.month}-01`, { month: 'long', year: 'numeric' })}`)}${btn('staffform', 'เพิ่มหมอนวด', { c: 'p', i: 'person_add' })}</div>
  <div class="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-4">${F.therapists.map((t) => `<article class="rounded-lg border-2 border-shining-gold overflow-hidden bg-surface flex flex-col ${t.active ? '' : 'opacity-60'}"><button data-a="staff" data-id="${t.id}" aria-label="ดูประวัติ ${esc(t.name)}">${photo(t, 'w-full aspect-[4/3] min-[480px]:aspect-[3/4]')}</button>
    <div class="bg-primary text-on-primary p-3 flex justify-between items-start gap-2 border-t-2 border-shining-gold"><div class="min-w-0"><h3 class="text-title-lg">${esc(t.name)} (${esc(t.nick)})</h3><p class="text-label-sm text-on-primary/85">${[t.age && `อายุ ${t.age} ปี`, SEX[t.gender]].filter(Boolean).join(' • ')}</p><p class="text-label-sm text-[#F0CF8E]">${esc(t.specialty)}</p></div>${t.years != null ? `<span class="shrink-0 px-2 py-1 rounded-full bg-secondary border border-shining-gold text-label-sm">${t.years} ปี ปสก.</span>` : ''}</div>
    <div class="p-3 flex flex-col gap-3 flex-1">${here(t)}<div class="grid grid-cols-3 gap-2 text-center"><div><div class="mut">งาน</div><b class="num">${t.jobs}</b></div><div><div class="mut">ค่ามือ</div><b class="num">${B(t.earned)}</b></div><div><div class="mut">ค้างจ่าย</div><b class="num ${t.owed > 0 ? 'text-error' : ''}">${B(t.owed)}</b></div></div><div class="grid grid-cols-2 gap-2 mt-auto [&>*:first-child]:col-span-2 [&>*]:!px-2">${btn('work', 'งาน & ค่ามือ', { id: t.id, c: 'g sm' })}${btn('staff', 'ประวัติส่วนตัว', { id: t.id, c: 'sm' })}${btn('staffform', 'แก้ไข', { id: t.id, c: 'sm', i: 'edit' })}</div></div></article>`).join('')}</div>
  <section class="card overflow-hidden"><div class="p-4 flex flex-wrap items-center justify-between gap-2">${h2('badge', 'บัญชีเข้าใช้ระบบ', 'ให้แต่ละคนมีบัญชีของตัวเอง ประวัติการทำงานจะบอกได้ว่าใครทำอะไร')}${btn('userform', 'เพิ่มบัญชี', { i: 'person_add' })}</div><div class="rows border-t border-outline-variant">${F.users.map((u) => `<div class="p-4 flex flex-wrap items-center justify-between gap-2"><div><div class="text-title-md text-primary">${esc(u.name || u.username)}</div><div class="mut">${esc(u.username)} • ${u.role === 'owner' ? 'เจ้าของร้าน' : 'Reception'}</div></div><div class="flex items-center gap-2">${pill(u.active ? 'in' : 'off', u.active ? 'ใช้งานได้' : 'ปิดบัญชี')}${btn('userform', 'แก้ไข', { id: u.id, c: 'sm', i: 'edit' })}</div></div>`).join('')}</div></section>`;
};
const staff = (id) => S.F.therapists.find((t) => t.id === Number(id));
function staffView(t) {
  show({ sub: 'ประวัติหมอนวด', title: `${esc(t.name)} (${esc(t.nick)})`, head: btn('staffform', 'แก้ไข', { id: t.id, i: 'edit', c: '!bg-secondary !text-on-secondary !border-shining-gold' }), body: `<div class="grid sm:grid-cols-[220px_1fr] gap-4 items-start">${photo(t, 'w-full max-sm:max-w-[240px] aspect-[3/4] rounded-lg border-2 border-shining-gold')}<div class="flex flex-col gap-3"><section class="sec !grid grid-cols-2">${kv('อายุ', t.age ? `${t.age} ปี` : '—')}${kv('ประสบการณ์', t.years != null ? `${t.years} ปี` : '—')}${kv('เพศ', SEX[t.gender])}${kv('ภาษา', esc(t.languages) || '—')}${kv('เบอร์โทร', esc(t.phone) || '—')}${kv('ความถนัด', esc(t.specialty) || '—')}</section>${t.cert ? `<section class="gold p-4 flex gap-2">${ic('workspace_premium', 'text-secondary')}<div><b class="text-label-lg">ใบรับรอง</b><p>${esc(t.cert)}</p></div></section>` : ''}</div></div>${t.bio ? `<section class="sec"><h3 class="text-title-md text-primary">เส้นทางและประสบการณ์</h3><p class="text-body-lg whitespace-pre-line">${esc(t.bio)}</p></section>` : ''}`, foot: btn('staffon', t.active ? 'พักการใช้งาน' : 'กลับมาใช้งาน', { id: t.id, v: t.active ? '' : '1', c: t.active ? 'red' : 'p' }) });
}
function staffForm(t = {}) {
  show({ sub: t.id ? 'แก้ไขข้อมูลหมอนวด' : 'เพิ่มหมอนวด', title: esc(t.name) || 'หมอนวดใหม่', body: `<form id="staffform" data-id="${t.id || ''}" class="grid sm:grid-cols-2 gap-3">${field('ชื่อที่ใช้ในร้าน <b>*</b>', `<input name="name" maxlength="60" required value="${esc(t.name)}" placeholder="เช่น P'Som">`)}${field('ชื่อเล่น <b>*</b>', `<input name="nick" maxlength="60" required value="${esc(t.nick)}" placeholder="เช่น พี่ส้ม">`)}${field('เพศ (ใช้จัดคิว)', `<select name="gender">${opts([['F', 'หญิง'], ['M', 'ชาย']], t.gender)}</select>`)}${field('เบอร์โทร', `<input name="phone" type="tel" maxlength="60" value="${esc(t.phone)}">`)}${field('อายุ', `<input name="age" type="number" inputmode="numeric" min="15" max="100" value="${t.age ?? ''}">`)}${field('ประสบการณ์ (ปี)', `<input name="years" type="number" inputmode="numeric" min="0" max="80" value="${t.years ?? ''}">`)}${field('ความถนัด', `<input name="specialty" maxlength="200" value="${esc(t.specialty)}">`)}${field('ภาษา', `<input name="languages" maxlength="120" value="${esc(t.languages)}">`)}${field('ใบรับรอง', `<input name="cert" maxlength="300" value="${esc(t.cert)}">`, 'sm:col-span-2')}${field('เส้นทางและประสบการณ์', `<textarea name="bio" rows="4" maxlength="2000">${esc(t.bio)}</textarea>`, 'sm:col-span-2')}${field(`รูปโปรไฟล์ (แนวตั้ง 3:4)${t.photo ? ' เลือกใหม่เมื่อต้องการเปลี่ยน' : ''}`, '<input name="photo" type="file" accept="image/*" class="py-2">', 'sm:col-span-2')}</form>`, foot: `<button class="btn p max-sm:w-full" form="staffform">${ic('save')}บันทึก</button>` });
}
FORMS.staffform = (f, el) => {
  const id = el.dataset.id;
  const { photo: file, ...b } = f;
  return act(async () => {
    const img = file?.size ? await toJpeg(file, 900) : null;
    const r = await api(id ? 'PUT' : 'POST', `/therapists${id ? `/${id}` : ''}`, { ...b, age: numOrNull(b.age), years: numOrNull(b.years) });
    el.dataset.id = r.id; // ถ้ารูปส่งไม่ผ่าน กดบันทึกซ้ำจะไม่สร้างคนเดิมอีกคน
    if (img) await api('PUT', `/therapists/${r.id}/photo`, img);
    return r;
  }, 'บันทึกข้อมูลหมอนวดแล้ว');
};
function userForm(u) {
  show({ sub: 'บัญชีเข้าใช้ระบบ', title: u ? esc(u.name || u.username) : 'เพิ่มบัญชี', size: 's', body: `<form id="userform" data-id="${u?.id || ''}" class="flex flex-col gap-3">${field('ชื่อที่แสดงในประวัติ <b>*</b>', `<input name="name" maxlength="100" required value="${esc(u?.name)}" placeholder="เช่น นก">`)}${u ? '' : `${field('ชื่อผู้ใช้ (a-z, 0-9) <b>*</b>', '<input name="username" pattern="[a-z0-9._\\-]{3,40}" title="ใช้ตัวอังกฤษเล็กหรือตัวเลข 3 ตัวขึ้นไป" autocapitalize="none" autocomplete="off" required><span class="text-label-sm text-on-surface-variant">ตัวอังกฤษเล็กหรือตัวเลข 3 ตัวขึ้นไป เช่น fon</span>')}${field('สิทธิ์', `<select name="role">${opts([['reception', 'Reception'], ['owner', 'เจ้าของร้าน']])}</select>`)}`}${field(u ? 'ตั้งรหัสผ่านใหม่ (เว้นว่างถ้าไม่เปลี่ยน)' : 'รหัสผ่าน อย่างน้อย 8 ตัว <b>*</b>', `<input name="password" type="password" minlength="8" autocomplete="new-password" ${u ? '' : 'required'}>`)}${u ? `<label class="ck"><input type="checkbox" class="rounded-sm" name="active" ${u.active ? 'checked' : ''}>เข้าใช้ระบบได้</label>` : ''}</form>`, foot: '<button class="btn p" form="userform">บันทึก</button>' });
}
FORMS.userform = (f, el) => {
  const id = el.dataset.id;
  return act(() => (id ? api('PUT', `/users/${id}`, { name: f.name, active: Boolean(f.active), ...(f.password && { password: f.password }) }) : api('POST', '/users', f)), 'บันทึกบัญชีแล้ว');
};

// ---------- activity log ----------
const LOGIC = { 'job.create': 'add_circle', 'job.arrive': 'how_to_reg', 'job.checkin': 'play_arrow', 'job.cancel': 'cancel', 'job.edit': 'edit', 'job.form': 'photo_camera', 'job.pay': 'payments', 'job.editPay': 'edit', 'job.undoPay': 'undo', 'day.close': 'lock', 'day.reopen': 'lock_open' };
const WARN = /cancel|undo|delete|reopen|editPay|expense.edit/;
function said(r) {
  const d = r.detail || {};
  const who = r.customer ? `<b>${esc(r.customer)}</b>` : '';
  const what = [r.service_name && esc(r.service_name), r.job_day && `${dateTH(r.job_day, { day: 'numeric', month: 'short' })} ${T(r.start_min)}`, r.therapist && esc(r.therapist)].filter(Boolean).join(' • ');
  const m = (x) => PAYALL[x] || '';
  const name = (id) => esc(S.D.therapists.find((t) => t.id === id)?.name || `หมอ #${id}`);
  const change = () => {
    const f = d.from || {}, t = d.to || {}, out = [];
    if (f.day && f.day !== t.day) out.push(`ย้ายวัน ${short(f.day)} → ${short(t.day)}`);
    if (f.price != null && f.price !== t.price) out.push(`ราคา ${B(f.price)} → ${B(t.price)}`);
    if (f.start != null && f.start !== t.start) out.push(`เวลา ${T(f.start)} → ${T(t.start)}`);
    if (f.therapist && f.therapist !== t.therapist) out.push(`หมอ ${name(f.therapist)} → ${name(t.therapist)}`);
    if (f.bed && f.bed !== t.bed) out.push(`ย้ายไป ${esc(S.D.beds.find((b) => b.id === t.bed)?.name)}`);
    if (f.service && f.service !== t.service) out.push(`โปรแกรม ${esc(f.service)} → ${esc(t.service)}`);
    return out.join(' • ') || 'แก้รายละเอียด';
  };
  const X = {
    'auth.login': ['เข้าสู่ระบบ', ''], 'auth.logout': ['ออกจากระบบ', ''],
    'job.create': [`ลงคิว${d.source === 'walkin' ? ' Walk-in' : 'ล่วงหน้า'} ${who}`, `${what} • ${B(d.price || 0)}`], 'job.arrive': [`${who} มาถึงร้านแล้ว`, what], 'job.checkin': [`เริ่มนวด ${who}`, what], 'job.cancel': [`ยกเลิกคิว ${who}`, what], 'job.edit': [`แก้ไขงาน ${who}`, change()], 'job.form': [`แนบรูปใบกรอกของ ${who}`, what],
    'job.pay': [`รับเงิน ${who} <b>${d.method === 'course' ? 'ตัดคอร์ส' : `${B(d.net || 0)} ${m(d.method)}`}</b>`, `${what}${d.promo ? ` • ${esc(d.promo)}` : ''}`],
    'job.editPay': [`แก้การรับเงิน ${who}`, `${B(d.from?.net || 0)} ${m(d.from?.method)} → ${B(d.to?.net || 0)} ${m(d.to?.method)}`], 'job.undoPay': [`แก้กลับเป็นยังไม่จ่าย ${who}`, `เดิม ${B(d.net || 0)} ${m(d.method)}`],
    'expense.create': [`บันทึกรายจ่าย <b>${esc(d.title)} ${B(d.amount || 0)}</b>`, `${esc(d.category)} • ${m(d.method)}`], 'expense.edit': [`แก้รายจ่าย <b>${esc(d.to?.title)}</b>`, `${B(d.from?.amount || 0)} ${m(d.from?.method)} → ${B(d.to?.amount || 0)} ${m(d.to?.method)}`], 'expenses.delete': [`ลบรายจ่าย <b>${esc(d.title)} ${B(d.amount || 0)}</b>`, m(d.method)],
    'payout.create': [`จ่ายค่ามือ ${esc(r.therapist)} <b>${B(d.amount || 0)}</b>`, m(d.method)], 'payouts.delete': [`ลบการจ่ายค่ามือ ${esc(r.therapist)} <b>${B(d.amount || 0)}</b>`, m(d.method)],
    'float.set': [`ตั้งเงินทอน <b>${B(d.amount || 0)}</b>`, ''], 'day.close': [`ปิดยอด <b>${d.day ? short(d.day) : ''}</b>`, (Object.keys(d.counted || {}).filter((k) => d.counted[k] !== d.expected[k]).map((k) => `${m(k)} ${d.counted[k] < d.expected[k] ? 'ขาด' : 'เกิน'} ${B(Math.abs(d.counted[k] - d.expected[k]))}`).join(' • ') || (d.diff ? `${d.diff < 0 ? 'เงินขาด' : 'เงินเกิน'} ${B(Math.abs(d.diff))}` : 'ยอดตรงกัน')) + (d.note ? ` • ${esc(d.note)}` : '')], 'day.reopen': [`เปิดยอดเพื่อแก้ <b>${d.day ? short(d.day) : ''}</b>`, ''],
    'attendance.arrive': [`ลงเวลาถึงร้าน ${esc(r.therapist)}`, T(d.at || 0)], 'attendance.leave': [`ลงเวลากลับ ${esc(r.therapist)}`, T(d.at || 0)], 'attendance.back': [`${esc(r.therapist)} กลับมาทำงาน`, ''], 'attendance.undo': [`ยกเลิกเวลาถึงร้าน ${esc(r.therapist)}`, ''],
    'customer.create': [`เพิ่มลูกค้า ${who}`, ''], 'customer.edit': [`แก้ข้อมูลลูกค้า ${who}`, ''],
    'course.create': [`${d.method === 'before' ? 'บันทึกคอร์สเดิม' : `ขายคอร์ส <b>${B(d.price || 0)}</b>`} ให้ ${who}`, `${esc(r.package)} • ${m(d.method)}`], 'course.adjust': [`${d.delta < 0 ? 'ลด' : 'เติม'}สิทธิ์คอร์ส 1 ครั้ง ${who}`, esc(r.package)], 'course.delete': [`${d.voided ? 'ยกเลิกการขายคอร์ส' : 'ปิดคอร์ส'} ${who}`, esc(r.package)],
    'promotion.create': [`เพิ่มโปรโมชั่น ${esc(r.promotion)}`, ''], 'promotion.edit': [`แก้โปรโมชั่น ${esc(r.promotion)}`, ''], 'promotion.active': [`${d.active ? 'เปิด' : 'ปิด'}โปรโมชั่น ${esc(r.promotion)}`, ''],
    'therapist.create': [`เพิ่มหมอนวด ${esc(r.therapist)}`, ''], 'therapist.edit': [`แก้ข้อมูลหมอนวด ${esc(r.therapist)}`, ''], 'therapist.photo': [`เปลี่ยนรูป ${esc(r.therapist)}`, ''], 'therapist.active': [`${d.active ? 'เปิด' : 'พัก'}การใช้งาน ${esc(r.therapist)}`, ''],
    'report.export': [`ดาวน์โหลด Excel <b>${({ all: 'ทุกรายงาน', profit: 'กำไรรายวัน', jobs: 'รายรับทุกงาน', expenses: 'รายจ่ายร้าน', therapists: 'ค่ามือหมอนวด', programs: 'โปรแกรมขายดี', customers: 'ลูกค้า', methods: 'ช่องทางรับเงิน', courses: 'ขายคอร์ส', closings: 'ปิดยอด' })[d.key] || ''}</b>`, d.from ? `${short(d.from)} – ${short(d.to)}` : ''],
    'user.create': [`เพิ่มบัญชี ${esc(r.target)}`, ''], 'user.edit': [`แก้บัญชี ${esc(r.target)}`, [d.passwordChanged && 'เปลี่ยนรหัสผ่าน', d.active === false && 'ปิดบัญชี'].filter(Boolean).join(' • ')],
  };
  return X[r.action] || [esc(r.action), ''];
}
PAGES.log = () => {
  const { L } = S;
  let day = '';
  const f = S.lf;
  return `${h2('history', 'ประวัติการทำงาน', 'ทุกการลงคิว เก็บเงิน แก้ยอด และปิดยอด พร้อมชื่อคนทำและเวลา ลบหรือแก้ไม่ได้')}
  <div class="gold p-3 flex flex-wrap items-center gap-2"><div class="flex flex-wrap gap-1.5">${[['', 'ทั้งหมด'], ['money', 'เรื่องเงิน'], ['queue', 'คิว'], ['admin', 'ข้อมูลร้าน'], ['auth', 'เข้าออกระบบ']].map(([k, n]) => btn('lkind', n, { id: k, c: `sm ${(f.kind || '') === k ? 'on' : ''}` })).join('')}</div><div class="flex gap-2 max-sm:w-full sm:ml-auto"><select data-c="luser" aria-label="คนทำ" class="!w-auto min-w-0 flex-1">${opts([['', 'ทุกคน'], ...L.users.map((u) => [u.id, u.name])], f.user)}</select><input type="date" data-c="lday" aria-label="วันที่" value="${f.day || ''}" class="!w-[172px] max-sm:!w-[150px] shrink-0"></div></div>
  <section class="card overflow-hidden">${L.rows.map((r) => {
    const d = new Date(r.at).toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
    const head = d !== day ? `<h3 class="px-4 py-2 bg-surface-container text-label-lg text-primary border-y border-outline-variant first:border-t-0">${dateTH(d)}</h3>` : '';
    day = d;
    const [t, x] = said(r);
    const warn = WARN.test(r.action);
    return `${head}<div class="px-4 py-3 grid grid-cols-[auto_1fr_auto] gap-3 items-start border-b border-outline-variant last:border-b-0 ${warn ? 'bg-[#FBE9E7]/60' : ''}"><span class="w-9 h-9 rounded-full inline-flex items-center justify-center ${warn ? 'bg-error text-white' : 'bg-secondary-container text-secondary'}">${ic(LOGIC[r.action] || { expense: 'receipt_long', expenses: 'delete', payout: 'diversity_3', payouts: 'delete', attendance: 'schedule', auth: 'login', customer: 'person', course: 'card_membership', promotion: 'sell', therapist: 'groups', user: 'badge', report: 'download', float: 'savings' }[r.action.split('.')[0]] || 'info')}</span><div class="min-w-0"><div class="text-body-lg break-words">${t}</div>${x ? `<div class="mut">${x}</div>` : ''}</div><div class="text-right shrink-0"><div class="text-label-lg text-primary">${esc(r.user || 'ระบบ')}</div><div class="num text-on-surface-variant">${new Date(r.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })}</div></div></div>`;
  }).join('') || empty('ไม่มีรายการ')}</section>${L.more ? `<div class="text-center">${btn('lmore', 'ดูเก่ากว่านี้', { i: 'expand_more' })}</div>` : ''}`;
};
export const logPath = (before) => `/audit?${new URLSearchParams(Object.entries({ ...S.lf, before }).filter(([, v]) => v))}`;

Object.assign(ACTIONS, {
  newcourse: async (id) => { const c = id ? cu : null; nc = { customer: c?.name || '', phone: c?.phone || '', customerId: c?.id, tier: c?.tier || 'Gold Member', method: 'cash', fixed: Boolean(c) }; if (!S.C) S.C = await api('GET', '/courses'); courseForm(); },
  ncpick: (i) => keep(() => { const c = ncs[i]; Object.assign(nc, { customerId: c.id, customer: c.name, phone: c.phone, tier: c.tier }); }),
  ncclear: () => keep(() => { Object.assign(nc, { customerId: undefined, customer: '', phone: '' }); }),
  adjust: (id, v) => { const k = S.C.courses.find((x) => x.id === Number(id)); confirmBox(v < 0 ? 'ลดสิทธิ์ 1 ครั้งไหม' : 'เติมสิทธิ์ 1 ครั้งไหม', `${esc(k.customer)} ${esc(k.package)} จะเหลือ ${k.remaining + Number(v)} ครั้ง${v < 0 ? '<br><span class="mut">ถ้าลูกค้ามานวดวันนี้ ให้ตัดคอร์สตอนเก็บเงินแทน หมอนวดจะได้ค่ามือด้วย</span>' : ''}`, v < 0 ? 'ลด 1 ครั้ง' : 'เติม 1 ครั้ง', () => act(() => api('POST', `/courses/${id}/adjust`, { delta: Number(v) }), (r) => `เหลือ ${r.remaining} ครั้ง`)); },
  delcourse: (id) => { const k = S.C.courses.find((x) => x.id === Number(id)); confirmBox('ลบคอร์สนี้ไหม', `${esc(k.customer)} ${esc(k.package)}<br>${k.pay_method && k.remaining === k.total ? `ยังไม่เคยใช้ ถ้าวันที่ขายยังไม่ปิดยอด รายรับ ${B(k.price)} จะถูกตัดออกด้วย` : 'รายรับที่บันทึกไว้แล้วยังอยู่ แต่ลูกค้าจะใช้คอร์สนี้ไม่ได้อีก'}`, 'ลบคอร์ส', () => act(() => api('DELETE', `/courses/${id}`), (r) => (r.voided ? 'ยกเลิกการขายแล้ว รายรับถูกตัดออก' : 'ปิดคอร์สแล้ว')), 'red'); },
  promoon: (id, v) => act(() => api('PUT', `/promotions/${id}/active`, { active: Boolean(v) }), v ? 'เปิดโปรโมชั่นแล้ว' : 'ปิดโปรโมชั่นแล้ว'),
  promoform: (id) => promoForm(S.C.promotions.find((p) => p.id === Number(id))),
  customer: async (id) => { await getCustomer(id); allVisits = false; profile(); dlg.scrollTop = 0; },
  visits: () => { allVisits = !allVisits; profile(); },
  custform: async (id) => { if (id) await getCustomer(id); else cu = { tiers: TIERS }; customerForm(id ? cu : { gender: 'F', tier: TIERS[0], country: '' }); dlg.scrollTop = 0; },
  staff: (id) => staffView(staff(id)),
  staffform: (id) => staffForm(staff(id)),
  staffon: (id, v) => { const t = staff(id); confirmBox(v ? 'กลับมาใช้งานไหม' : 'พักการใช้งานไหม', `${esc(t.name)} ${v ? 'จะกลับเข้าระบบจัดคิว' : 'จะไม่ขึ้นในคิว แต่ประวัติงานและค่ามือยังอยู่ครบ'}`, 'ยืนยัน', () => act(() => api('PUT', `/therapists/${id}/active`, { active: Boolean(v) }), 'บันทึกแล้ว')); },
  userform: (id) => userForm(S.F.users.find((u) => u.id === Number(id))),
  lkind: (id) => { S.lf.kind = id; return app.load(); },
  lmore: async () => { const r = await api('GET', logPath(S.L.rows.at(-1).id)); S.L.rows.push(...r.rows); S.L.more = r.rows.length === 100; app.draw(); },
});
CHANGES.luser = (v) => { S.lf.user = v; app.load().catch((e) => toast(e.message)); };
CHANGES.lday = (v) => { S.lf.day = v; app.load().catch((e) => toast(e.message)); };
