// คิวหมอนวด, ตารางเตียง, Session Detail, เช็คอิน, เก็บเงิน, ลงคิว
import { $, ACTIONS, B, CHANGES, CLOSE, FORMS, INPUTS, KIND, OPEN, PAGES, PAY, PAYALL, PAYIC, S, SEX, ST, T, act, addBtns, api, app, btn, closedNote, confirmBox, dayPick, demo, dlg, empty, esc, face, fail, badPhone, short,  field, healthBox, healthForm, healthText, hs, ic, isToday, job, kv, net, opts, owner, pill, setHealth, show, sum, th, toJpeg, toast } from './lib.js';

export const mainBtn = (j, c = '') => (S.D.closed ? '' : j.status === 'pend' && isToday() ? btn('checkin', j.here_min != null ? 'เริ่มนวด' : 'เช็คอิน', { id: j.id, i: j.here_min != null ? 'play_arrow' : 'how_to_reg', c: `g ${c}` }) : j.status === 'in' ? btn('collect', 'เก็บเงิน', { id: j.id, i: 'payments', c: `p ${c}` }) : '');
export const stat = (j) => (j.status === 'pend' && j.here_min != null ? 'มาถึงแล้ว รอเริ่ม' : ST[j.status]);
const nextEnd = () => Math.min(...S.D.jobs.filter((j) => j.status === 'in').map((j) => j.end_min));

// ---------- queue ----------
// ใครคิวถัดไป และตอนนี้ต้องทำอะไรก่อน
function nextUp(rows) {
  const { D } = S;
  const line = rows.filter((r) => !r.off).map((r) => ({ ...r, wait: r.cur ? Math.max(1, r.cur.end_min - D.clock) : 0, book: r.jobs.find((j) => j.status === 'pend') }));
  // มีคิวจองใกล้จนรับโปรแกรมสั้นสุดไม่ได้ ไม่นับเป็นคิวถัดไป
  const least = Math.min(...D.services.map((s) => s.minutes));
  line.forEach((r, i) => { r.no = i + 1; r.room = r.book ? r.book.start_min - D.clock - r.wait : 999; });
  const ready = line.filter((r) => r.wait <= 10 && r.room >= least);
  const [one] = ready;
  const woman = one?.t.gender === 'M' && ready.find((r) => r.t.gender === 'F');
  const when = (r) => (r.room < least ? `มีคิว ${T(r.book.start_min)}` : r.wait ? (r.cur.end_min <= D.clock ? 'รอเก็บเงินงานก่อน' : `ว่างอีก ${r.wait} นาที`) : 'ว่างพร้อมรับงาน');
  const todo = [
    ...D.jobs.filter((j) => j.status === 'in' && j.end_min - D.clock <= 10).map((j) => ({ j, at: j.end_min, hot: j.end_min < D.clock, t: j.end_min < D.clock ? `เกินเวลา ${D.clock - j.end_min} นาที` : j.end_min === D.clock ? 'ครบเวลาแล้ว' : `เสร็จในอีก ${j.end_min - D.clock} นาที` })),
    ...D.jobs.filter((j) => j.status === 'pend').map((j) => ({ j, at: j.start_min, hot: j.start_min < D.clock, t: j.here_min != null ? `มาถึงแล้ว ${T(j.here_min)}` : j.start_min < D.clock ? `เลยเวลานัด ${D.clock - j.start_min} นาที` : `นัด ${T(j.start_min)}` })),
  ].sort((a, b) => a.at - b.at);
  return `<div class="grid lg:grid-cols-12 gap-4"><section class="lg:col-span-7 rounded-lg bg-primary text-on-primary border border-shining-gold p-4 sm:p-5 flex flex-col gap-4">
    ${one ? `<div class="flex items-center gap-4">${face(one.t, 'w-20 h-20 sm:w-24 sm:h-24 rounded-full border-2 border-shining-gold shrink-0')}<div class="min-w-0"><p class="text-label-lg text-[#F0CF8E]">คิวถัดไป</p><h2 class="text-[26px] leading-9 font-semibold">${esc(one.t.name)} (${esc(one.t.nick)})</h2><p class="text-body-lg">${when(one)} • รับแล้ว ${one.n} งาน</p>${one.book ? `<p class="text-label-lg text-[#F0CF8E]">มีคิวจอง ${T(one.book.start_min)} รับงานได้ไม่เกิน ${one.room} นาที</p>` : ''}</div></div>
      ${one.t.gender === 'M' ? `<p class="flex items-center gap-2 rounded bg-white/10 px-3 py-2 text-body-md">${ic('woman', 'text-shining-gold')}<span>ลูกค้าผู้หญิง: ${woman ? `<b>${esc(woman.t.name)}</b> ${when(woman)}` : 'ยังไม่มีหมอหญิงว่าง ถามลูกค้าก่อน'}</span></p>` : ''}`
    : `<div><p class="text-label-lg text-[#F0CF8E]">คิวถัดไป</p><h2 class="text-[26px] leading-9 font-semibold">ยังไม่มีหมอนวดว่าง</h2><p class="text-body-lg">${line.length ? `${line.map((r) => `${esc(r.t.name)} ${when(r)}`).slice(0, 2).join(' • ')}` : 'กดลงเวลาถึงร้านในตารางด้านล่างก่อน'}</p></div>`}
    ${line.length > (one ? 1 : 0) ? `<div class="flex flex-wrap gap-2">${line.filter((r) => r !== one).map((r) => `<span class="inline-flex items-center gap-2 rounded-full bg-white/10 pl-1 pr-3 py-1 text-label-sm">${face(r.t, 'w-8 h-8 rounded-full')}<span><b>${r.no}. ${esc(r.t.name)}</b> ${when(r)}</span></span>`).join('')}</div>` : ''}
    <div class="grid sm:grid-cols-2 gap-2 mt-auto">${btn('book', 'รับลูกค้า Walk-in', { v: 'walkin', c: '!bg-shining-gold !text-on-primary-container !border-shining-gold !min-h-[52px] text-title-md', i: 'person_add' })}${btn('book', 'ลงคิวล่วงหน้า', { v: 'booking', c: '!bg-transparent !text-on-primary !border-shining-gold !min-h-[52px]', i: 'event' })}</div></section>
  <section class="lg:col-span-5 gold p-4 flex flex-col gap-2"><h2 class="h2 flex items-center gap-2">${ic('notifications_active', 'text-secondary')}ต้องทำต่อไป${todo.length ? ` (${todo.length})` : ''}</h2>${todo.slice(0, S.allTodo ? 99 : 4).map(({ j, hot, t }) => `<div class="rounded border bg-surface p-3 flex items-center justify-between gap-2 ${hot ? 'border-error' : 'border-outline-variant'}"><button class="text-left min-w-0 flex-1 min-h-[40px]" data-a="info" data-id="${j.id}"><span class="block text-label-lg text-primary truncate">${esc(j.customer)}</span><span class="block text-label-sm ${hot ? 'text-error font-semibold' : 'text-on-surface-variant'}">${t} • ${esc(j.therapist)} • ${esc(j.bed)}</span></button>${mainBtn(j, 'sm')}</div>`).join('') || '<p class="text-on-surface-variant py-4 text-center">ไม่มีงานค้าง</p>'}${todo.length > 4 ? btn('alltodo', S.allTodo ? 'ย่อรายการ' : `ดูอีก ${todo.length - 4} คิว`, { c: 'sm', i: S.allTodo ? 'expand_less' : 'expand_more' }) : ''}</section></div>`;
}

PAGES.queue = () => {
  const { D } = S;
  const rows = D.ranking.map((r) => ({ ...r, t: th(r.id), jobs: D.jobs.filter((j) => j.therapist_id === r.id) }));
  rows.forEach((r) => { r.cur = r.jobs.find((j) => j.status === 'in'); });
  const next = nextEnd();
  const can = isToday() && !D.closed;
  const status = (r) => {
    if (r.cur) {
      const late = isToday() ? D.clock - r.cur.end_min : 0;
      return pill('in', `กำลังนวดอยู่ ถึง ${T(r.cur.end_min)}`) + (late > 0 ? pill('bad', `เกินเวลา ${late} นาที`) : r.cur.end_min === next ? pill('next', `จะเสร็จต่อไป (${T(next)})`) : '');
    }
    if (!isToday()) return '<span class="mut">ดูตามคิวจอง</span>';
    if (r.t.left_at != null) return pill('off', `กลับแล้ว ${T(r.t.left_at)}`) + (can ? btn('att', 'กลับมาทำงาน', { id: r.id, v: 'back', c: 'sm' }) : '');
    if (r.t.arrived == null) return pill('off', 'ยังไม่มา') + (can ? btn('att', 'ลงเวลาถึงร้าน', { id: r.id, v: 'arrive', c: 'p sm', i: 'login' }) : '');
    return pill('', 'ว่างพร้อมรับคิว') + (can ? btn('att', 'ลงเวลากลับ', { id: r.id, v: 'leave', c: 'sm' }) : '');
  };
  const card = (j) => `<button class="jb ${j.status === 'in' && j.end_min === next ? 'next' : j.status}" data-a="info" data-id="${j.id}"><span class="flex items-start justify-between gap-1"><span class="text-label-lg text-primary">${esc(j.service_name)} (${j.minutes}m)</span><span class="num text-secondary">${j.pay_method === 'course' ? 'คอร์ส' : B(net(j))}</span></span>
    <span class="mut">${T(j.start_min)}–${T(j.end_min)} • ${j.status === 'paid' ? 'นวดเสร็จแล้ว' : stat(j)}</span><span class="mut truncate">${esc(j.customer)}</span>${j.health?.flag ? `<span class="flex items-center gap-1 text-label-sm text-error font-semibold">${ic('warning', 'text-[14px]')}มีข้อควรระวัง</span>` : ''}</button>`;
  const rule = (i, t, x) => `<div class="flex items-start gap-2">${ic(i, 'text-secondary')}<div><div class="text-label-lg text-primary">${t}</div><p class="text-body-md text-on-surface-variant">${x}</p></div></div>`;
  let no = 0;
  return `${closedNote()}<div class="flex flex-wrap items-center justify-between gap-3">${dayPick()}${can ? '' : addBtns()}</div>
  ${can ? nextUp(rows) : ''}
  <section class="card overflow-hidden"><div class="thead hidden md:grid md:grid-cols-[230px_1fr] lg:grid-cols-[250px_200px_1fr]"><div class="p-4">หมอนวด (เรียงตามลำดับคิว)</div><div class="p-4 hidden lg:block">สถานะปัจจุบัน</div><div class="grid grid-cols-3"><div class="p-4">งานที่ 1</div><div class="p-4">งานที่ 2</div><div class="p-4">งานที่ 3 ขึ้นไป</div></div></div>
  <div class="rows">${rows.map((r) => `<article class="grid md:grid-cols-[230px_1fr] lg:grid-cols-[250px_200px_1fr] ${r.cur?.end_min === next ? 'bg-secondary-container/40' : r.off ? '' : 'bg-surface-container-low'}">
    <div class="p-4 relative flex flex-col gap-1.5 md:row-start-1 md:border-r border-outline-variant"><span class="absolute top-3 right-3 w-8 h-8 rounded-full ${r.off ? 'bg-surface-container-high text-on-surface-variant border-outline-variant' : 'bg-secondary text-on-secondary border-shining-gold'} border inline-flex items-center justify-center num font-bold">${r.off ? '–' : ++no}</span>
      <h3 class="text-title-md text-primary pr-10">${esc(r.t.name)} (${esc(r.t.nick)}${r.t.gender === 'M' ? ' • ชาย' : ''})</h3><p class="mut">${r.t.arrived != null ? `Check-in ${T(r.t.arrived)} • ` : ''}รับแล้ว ${r.n} งาน</p><div class="flex flex-wrap gap-1.5 items-center lg:hidden">${status(r)}</div></div>
    <div class="p-4 hidden lg:flex flex-col gap-1.5 items-start border-r border-outline-variant">${status(r)}</div>
    <div class="p-2 max-md:pt-0 max-md:px-4 max-md:pb-4 grid sm:grid-cols-3 gap-2 items-start content-start">${r.jobs.slice(0, 2).map(card).join('')}${r.jobs.length > 2 ? `<div class="grid gap-2">${r.jobs.slice(2).map(card).join('')}</div>` : ''}${r.jobs.length < 3 && !r.off && can && !r.jobs.some((j) => j.status === 'pend') ? `<div class="p-3 rounded border border-dashed border-outline-variant text-center mut self-start">รอรับงานถัดไป (คิว ${no})</div>` : !r.jobs.length ? '<span class="p-2 text-on-surface-variant max-md:hidden">—</span>' : ''}</div></article>`).join('')}</div></section>
  <p class="mut">กดที่ช่องงานเพื่อดูรายละเอียด เช็คอิน หรือเก็บเงิน</p><details class="gold"><summary class="p-4 text-label-lg text-primary cursor-pointer">กติกาจัดคิว 4 ข้อ</summary><div class="p-4 pt-0 grid md:grid-cols-2 lg:grid-cols-4 gap-4">
    ${rule('login', '1. ลำดับเข้างาน & จำนวนรอบ', 'งานน้อยกว่าขึ้นคิวบน เท่ากันดูเวลาถึงร้าน นับคนที่เสร็จใน 10 นาทีด้วย')}${rule('payments', '2. สิทธิ์งานราคาสูงกว่า', 'ลูกค้ามาพร้อมกัน คิวต้นได้โปรแกรมราคาสูงกว่าก่อน')}${rule('woman', '3. หญิงคู่หญิง', 'ลูกค้าผู้หญิงจัดคู่กับหมอนวดหญิงเป็นหลัก')}${rule('bolt', '4. ข้อยกเว้นคิว', 'ลูกค้าระบุหมอ (นับเป็นรอบ) รอนานเกิน 10 นาที หรือลูกค้ารีบ')}</div></details>`;
};

// ---------- beds: มองปราดเดียวรู้ว่าจุดไหนว่าง จุดไหนเสร็จกี่โมง ----------
PAGES.bed = () => {
  const { D } = S;
  const live = isToday() && S.bedView === 'now';
  const now = D.clock;
  const list = D.beds.map((b) => {
    const jobs = D.jobs.filter((j) => j.bed_id === b.id);
    return { ...b, jobs, cur: jobs.find((j) => j.status === 'in'), nxt: jobs.find((j) => j.status === 'pend') };
  });
  const used = list.filter((b) => b.cur);
  const late = (b) => now - b.cur.end_min;
  const bed = (b) => {
    const then = b.nxt ? `<span class="mt-auto pt-1 flex items-center gap-1 text-label-sm opacity-90">${ic('event', 'text-[15px]')}<span class="truncate">${b.cur ? 'ต่อไป' : 'จอง'} ${T(b.nxt.start_min)} ${esc(b.nxt.customer)}</span></span>` : '';
    if (!b.cur) return `<button class="bedc free" data-a="bed" data-id="${b.id}"><span class="flex justify-between items-center gap-1"><b class="text-title-md text-primary">${esc(b.name)}</b>${ic('add_circle', 'text-secondary')}</span><span class="text-headline-md text-tertiary">ว่าง</span><span class="mut">${b.nxt ? `ว่างถึง ${T(b.nxt.start_min)}` : 'ว่างถึงปิดร้าน'}</span>${then}</button>`;
    const j = b.cur, l = late(b), left = -l;
    const done = Math.min(100, Math.max(4, (now - j.start_min) / (j.end_min - j.start_min) * 100));
    const c = l > 0 ? 'late' : left <= 10 ? 'next' : 'in';
    return `<button class="bedc ${c}" data-a="info" data-id="${j.id}"><span class="flex justify-between items-center gap-1"><b class="text-title-md">${esc(b.name)}</b>${j.health?.flag ? ic('warning', c === 'in' ? 'text-[#FFC9C2]' : 'text-error') : ''}</span>
      <span class="text-headline-md ${c === 'late' ? 'text-error' : ''}">${l > 0 ? `เกิน ${l} นาที` : `เสร็จ ${T(j.end_min)}`}</span><span class="h-1.5 rounded-full ${c === 'in' ? 'bg-white/25' : 'bg-black/10'} overflow-hidden"><span class="block h-full rounded-full ${c === 'late' ? 'bg-error' : 'bg-shining-gold'}" style="width:${done}%"></span></span>
      <span class="text-label-sm truncate">${esc(j.customer)} • ${esc(j.therapist)}</span>${then}</button>`;
  };
  const stat = (n, label, icon, c) => `<div class="rounded-lg border p-3 sm:p-4 flex items-center justify-between gap-2 ${c}"><div><div class="text-label-sm sm:text-label-lg">${label}</div><div class="font-mono text-headline-md tabular-nums">${n}<span class="text-label-sm"> จุด</span></div></div>${ic(icon, '!text-[28px] max-sm:!hidden opacity-80')}</div>`;
  const nowView = () => `<div class="grid grid-cols-3 gap-2 sm:gap-4">${stat(list.length - used.length, 'ว่างตอนนี้', 'event_available', 'bg-secondary-container border-shining-gold')}${stat(used.length, 'กำลังใช้งาน', 'person_check', 'bg-tertiary-container border-transparent')}${stat(used.filter((b) => late(b) >= -10).length, 'ใกล้เสร็จ / เกินเวลา', 'timer', 'bg-surface-container-low border-outline-variant')}</div>
    ${Object.entries(KIND).map(([k, n]) => {
      const l = list.filter((b) => b.kind === k);
      const free = l.filter((b) => !b.cur).length;
      return l.length ? `<section class="flex flex-col gap-2"><div class="flex items-baseline justify-between gap-2"><h2 class="h2">${n}</h2><span class="text-label-lg ${free ? 'text-tertiary' : 'text-error'}">${free ? `ว่าง ${free} จาก ${l.length}` : 'เต็มทุกจุด'}</span></div><div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-3">${l.map(bed).join('')}</div></section>` : '';
    }).join('')}`;
  const x = (m) => (m - OPEN) / (CLOSE - OPEN) * 100;
  const dayView = () => `<section class="card overflow-x-auto"><div class="min-w-[1000px]"><div class="flex thead !text-label-sm"><div class="sticky left-0 z-[3] w-[112px] sm:w-[140px] shrink-0 bg-primary p-3">จุดบริการ</div><div class="relative flex-1 h-11">${Array.from({ length: 10 }, (_, i) => `<span class="absolute top-3 num !text-[12px] pl-1" style="left:${i * 10}%">${T(OPEN + i * 60)}</span>`).join('')}</div></div>
    <div class="rows">${list.map((b) => `<div class="flex"><div class="sticky left-0 z-[3] w-[112px] sm:w-[140px] shrink-0 bg-surface-container-low border-r border-outline-variant p-3 text-label-lg text-primary">${esc(b.name)}</div><div class="relative flex-1 h-[60px]">${Array.from({ length: 9 }, (_, i) => `<i class="absolute inset-y-0 border-l border-outline-variant/60" style="left:${(i + 1) * 10}%"></i>`).join('')}
      ${b.jobs.map((j) => `<button data-a="info" data-id="${j.id}" aria-label="${esc(`${j.customer} ${T(j.start_min)} ${ST[j.status]}`)}" class="absolute inset-y-1.5 rounded-sm border px-1.5 text-left text-label-sm overflow-hidden ${j.status === 'in' ? 'bg-tertiary text-white border-tertiary' : j.status === 'pend' ? 'bg-primary-container border-outline border-dashed' : 'bg-surface-container-high border-outline-variant text-on-surface-variant'}" style="left:${x(j.start_min)}%;width:${Math.max(1.5, x(j.end_min) - x(j.start_min))}%"><span class="block truncate font-semibold">${esc(j.customer)}</span><span class="block truncate">${T(j.start_min)} ${esc(j.therapist)}</span></button>`).join('')}
      ${isToday() && now >= OPEN && now <= CLOSE ? `<i class="absolute inset-y-0 z-[2] border-l-2 border-error pointer-events-none" style="left:${x(now)}%"></i>` : ''}</div></div>`).join('')}</div></div></section>
    <div class="flex flex-wrap gap-2">${pill('pend', 'จองไว้')}${pill('in', 'กำลังนวดอยู่')}${pill('off', 'เสร็จแล้ว')}<span class="mut self-center">เส้นแดงคือเวลาตอนนี้ เลื่อนตารางไปด้านข้างได้</span></div>`;
  return `${closedNote()}<div class="flex flex-wrap items-center justify-between gap-3"><div class="flex flex-wrap gap-2">${isToday() ? `<div class="flex">${btn('bedview', 'ตอนนี้', { id: 'now', i: 'grid_view', c: `!rounded-r-none ${live ? 'on' : ''}` })}${btn('bedview', 'ทั้งวัน', { id: 'day', i: 'calendar_view_day', c: `!rounded-l-none ${live ? '' : 'on'}` })}</div>` : ''}${dayPick()}</div>${addBtns()}</div>${live ? nowView() : dayView()}`;
};
ACTIONS.bedview = (id) => { S.bedView = id; app.draw(); };
ACTIONS.bed = (id) => {
  if (S.D.closed) return toast('ปิดยอดวันนี้แล้ว');
  const b = S.D.beds.find((v) => v.id === Number(id));
  openBook('walkin', { bedId: b.id, serviceId: S.D.services.find((s) => s.kind === (b.kind === 'spare' ? 'thai' : b.kind)).id });
};

// ---------- Session Detail ----------
function detail(j) {
  const o = owner(), open = !S.D.closed;
  const late = j.status === 'in' && isToday() && S.D.clock > j.end_min;
  const status = { pend: stat(j), in: late ? 'กำลังนวดอยู่ (เกินเวลา)' : j.end_min === nextEnd() ? 'กำลังนวดอยู่ (จะเสร็จต่อไป)' : 'กำลังนวดอยู่', paid: 'นวดเสร็จแล้ว' }[j.status];
  const course = S.D.courses.filter((c) => c.customer_id === j.customer_id);
  const canEdit = open && (o || j.status !== 'paid');
  show({
    sub: 'รายละเอียดงานนวด • Session Detail', title: `${esc(j.service_name)} (${j.minutes} นาที)`,
    head: canEdit ? btn('edit', '<span class="max-sm:hidden">แก้ไขข้อมูล</span>', { id: j.id, i: 'edit', c: '!bg-secondary !text-on-secondary !border-shining-gold' }).replace('<button', '<button aria-label="แก้ไขข้อมูล"') : '',
    body: `<section class="sec !grid grid-cols-2 sm:grid-cols-3">${kv('หมอนวด (Therapist)', `<b class="text-title-md text-primary">${esc(j.therapist)} (${esc(j.therapist_nick)})</b>${j.requested ? '<br><span class="mut">ลูกค้าระบุ</span>' : ''}`)}${kv('ระยะเวลา / เวลา', `<span class="num">${j.minutes} นาที (${T(j.start_min)}–${T(j.end_min)})</span>`)}${kv('สถานะงาน', `<b class="${late ? 'text-error' : 'text-secondary'}">${status}</b>`)}${j.oil || j.kind === 'oil' ? kv('น้ำมันที่ใช้ (Oil Used)', esc(j.oil) || '<span class="mut">ยังไม่ได้ระบุ</span>', 'col-span-2 sm:col-span-3') : ''}</section>
    <section class="sec"><h3 class="text-title-md text-primary">ข้อมูลลูกค้า • Customer Details</h3><div class="grid sm:grid-cols-2 gap-3">${kv('ชื่อ & หมายเหตุ', `<b>${esc(j.customer)}</b>${j.note ? ` (${esc(j.note)})` : ''}${j.phone ? `<br><span class="mut">${esc(j.phone)}</span>` : ''}`)}${kv('Member Tier / คอร์ส', `<b class="text-secondary">${esc(j.tier || (j.source === 'walkin' ? 'Walk-in Guest' : 'Standard Guest'))}</b>${course.map((c) => `<br>${esc(c.package)} (เหลือ ${c.remaining} ครั้ง)`).join('')}`)}${kv('เพศ / อายุ / ประเทศ', demo(j))}${kv('เตียง / เก้าอี้', esc(j.bed))}</div>
      ${j.customer_id ? `<div>${btn('customer', 'ดูประวัติลูกค้า', { id: j.customer_id, i: 'person', c: 'sm' })}</div>` : ''}</section>
    <section class="sec"><h3 class="text-title-md text-primary">ข้อควรระวังทางการแพทย์ • Health & Medical Alerts</h3><div class="flex flex-col sm:flex-row justify-between gap-4">${healthBox(j.health)}<div class="shrink-0 flex flex-col gap-1.5 sm:w-[170px]"><span class="mut">ใบกรอกข้อมูลลูกค้า (ลายมือ)</span>${j.has_form ? `<a href="/api/jobs/${j.id}/form" target="_blank" rel="noopener"><img src="/api/jobs/${j.id}/form" alt="ใบกรอกข้อมูลของ ${esc(j.customer)}" class="w-full h-28 object-cover rounded border border-shining-gold"></a>` : ''}<label class="btn sm cursor-pointer">${ic('photo_camera')}${j.has_form ? 'เปลี่ยนรูป' : 'ถ่าย / แนบรูป'}<input type="file" accept="image/*" class="sr-only" data-c="form" data-id="${j.id}"></label></div></div></section>
    <section class="p-4 rounded-lg bg-secondary-container border border-shining-gold grid grid-cols-2 sm:grid-cols-3 gap-3">${kv('ราคาอ้างอิง / ราคาจริง', `<span class="num">${B(j.price)}${j.status === 'paid' && j.net !== j.price ? ` → <b>${B(j.net)}</b>` : ''}</span>${j.promo_name ? `<br><span class="mut">${esc(j.promo_name)}</span>` : ''}`)}${kv('สถานะการจ่าย', `<b>${j.status === 'paid' ? 'จ่ายแล้ว' : 'ยังไม่ได้จ่าย'}</b>`)}${kv('วิธีชำระเงิน', j.pay_method ? `${PAYALL[j.pay_method]}${j.course_package ? `<br><span class="mut">${esc(j.course_package)}</span>` : ''}` : 'รอชำระหลังนวด')}</section>`,
    foot: `${open && (j.status === 'pend' || (j.status === 'in' && o)) ? btn('cancel', 'ยกเลิกคิว', { id: j.id, c: 'red' }) : ''}${open && j.status === 'paid' && o ? btn('undo', 'แก้กลับเป็นยังไม่จ่าย', { id: j.id, c: 'red' }) + btn('collect', 'แก้การรับเงิน', { id: j.id, i: 'payments' }) : ''}${open && j.status === 'paid' && !o ? (isToday() && !j.course_id ? btn('fixpay', 'แก้ช่องทางรับเงิน', { id: j.id, i: 'payments' }) : '<p class="mut">ถ้าต้องแก้ ให้เจ้าของร้านแก้</p>') : ''}${mainBtn(j)}`,
  });
}
const hours = (v) => [...new Set([...Array.from({ length: 10 }, (_, i) => i + 11), v])].sort((a, b) => a - b).map((h) => [h, `${h} น.`]);
const mins = (v) => [...new Set([...Array.from({ length: 12 }, (_, i) => i * 5), v])].sort((a, b) => a - b).map((m) => [m, `${String(m).padStart(2, '0')} นาที`]);
const bedsFor = (kind) => S.D.beds.filter((b) => b.kind === kind || (kind === 'thai' && b.kind === 'spare'));
function edit(j) {
  setHealth(j.health);
  const paid = j.status === 'paid';
  const cur = S.D.services.find((s) => s.name === j.service_name && s.minutes === j.minutes);
  show({
    sub: 'แก้ไขข้อมูล • Session Detail', title: `${esc(j.customer)} ${T(j.start_min)}`,
    body: `<form id="jobedit" data-id="${j.id}" class="flex flex-col gap-4"><section class="sec !grid sm:grid-cols-2">
      ${field('ชื่อลูกค้า <b>*</b>', `<input name="customer" maxlength="120" required value="${esc(j.customer)}">`)}${field('หมายเหตุ', `<input name="note" maxlength="300" value="${esc(j.note)}" placeholder="เช่น ขอเน้นสะบักขวา">`)}
      ${field('เบอร์ / Line', `<input name="phone" maxlength="60" value="${esc(j.phone)}">`)}${j.status === 'pend' ? field('วันที่นัด', `<input type="date" name="day" min="${S.D.today}" value="${j.day}" required>`) : kv('วันที่', short(j.day))}
      ${field('โปรแกรมนวด', `<select name="serviceId" data-c="editsvc" ${paid ? 'disabled' : ''}>${cur ? '' : `<option value="">${esc(j.service_name)} (${j.minutes} นาที)</option>`}${opts(S.D.services.map((v) => [v.id, `${v.name} (${v.minutes} นาที) ${B(v.price)}`]), cur?.id)}</select>`)}
      ${owner() ? field('ราคาเต็ม (บาท)', `<input name="price" id="eprice" type="number" inputmode="numeric" min="1" step="1" required value="${j.price}">`) : kv('ราคาเต็ม (แก้ได้เฉพาะเจ้าของร้าน)', `<span id="eprice" class="num">${B(j.price)}</span>`)}
      ${field('หมอนวด', `<select name="therapistId">${opts([...(th(j.therapist_id) ? [] : [[j.therapist_id, j.therapist]]), ...S.D.therapists.map((t) => [t.id, `${t.name} (${t.nick})`])], j.therapist_id)}</select>`)}${field('เตียง / เก้าอี้', `<select name="bedId" id="ebed">${opts(bedsFor(j.kind).map((b) => [b.id, b.name]), j.bed_id)}</select>`)}
      <div class="grid grid-cols-2 gap-2">${field('เวลาเริ่ม', `<select name="h">${opts(hours(Math.floor(j.start_min / 60)), Math.floor(j.start_min / 60))}</select>`)}${field('นาที', `<select name="m">${opts(mins(j.start_min % 60), j.start_min % 60)}</select>`)}</div>${field('น้ำมันที่ใช้ (Oil Used)', `<input name="oil" maxlength="120" value="${esc(j.oil)}" placeholder="เช่น Lavender">`)}</section>${healthForm(false)}</form>`,
    foot: btn('info', 'ยกเลิก', { id: j.id }) + `<button class="btn p" form="jobedit">${ic('save')}บันทึกการแก้ไข</button>`,
  });
}
CHANGES.editsvc = (v) => {
  const s = S.D.services.find((x) => x.id === Number(v));
  if (!s) return;
  $('#ebed').innerHTML = opts(bedsFor(s.kind).map((b) => [b.id, b.name]), $('#ebed').value);
  if (owner()) $('#eprice').value = s.price; else $('#eprice').textContent = B(s.price);
};
FORMS.jobedit = (f, el) => act(() => api('PUT', `/jobs/${el.dataset.id}`, {
  customer: f.customer, ...(f.phone !== (job(el.dataset.id).phone || '') && { phone: f.phone }), ...(f.day && { day: f.day }), note: f.note, oil: f.oil, therapistId: Number(f.therapistId), bedId: Number(f.bedId), start: Number(f.h) * 60 + Number(f.m),
  ...(f.serviceId && { serviceId: Number(f.serviceId) }), ...(f.price && { price: Number(f.price) }), ...(hs.flag !== null && { health: { ...hs } }),
}), f.day && f.day !== S.D.day ? `ย้ายไป ${short(f.day)} แล้ว` : 'บันทึกการแก้ไขแล้ว');
CHANGES.form = async (_, id, el) => {
  if (!el.files[0]) return;
  try {
    toast('กำลังบันทึกรูป');
    await api('PUT', `/jobs/${id}/form`, await toJpeg(el.files[0]));
    await app.load();
    detail(job(id));
    toast('บันทึกรูปแล้ว');
  } catch (e) { fail(e); }
};

// ---------- check-in & payment ----------
let ci = null, pay = null;
function checkin(j) {
  ci = j; setHealth(null);
  const busy = S.D.jobs.find((x) => x.status === 'in' && (x.therapist_id === j.therapist_id || x.bed_id === j.bed_id));
  if (busy && j.here_min != null) return toast(`${busy.therapist_id === j.therapist_id ? busy.therapist : busy.bed} ยังมีงานของ ${busy.customer} อยู่ เก็บเงินงานนั้นก่อน แล้วค่อยเริ่มนวด`, true);
  if (j.health) return act(() => api('POST', `/jobs/${j.id}/checkin`, {}), `${j.customer} เริ่มนวดแล้ว`);
  show({ sub: 'เช็คอินลูกค้า', title: esc(j.customer), body: `<p class="text-body-lg">${esc(j.service_name)} (${j.minutes} นาที) • ${T(j.start_min)} • ${esc(j.therapist)} • ${esc(j.bed)}</p>${busy ? `<p class="gold p-3 text-label-lg">${esc(busy.therapist_id === j.therapist_id ? busy.therapist : busy.bed)} ยังมีงานของ ${esc(busy.customer)} ถึง ${T(busy.end_min)} บันทึกว่าลูกค้ามาถึงแล้วไว้ก่อนได้</p>` : ''}${healthForm()}`, foot: (busy ? '' : btn('startjob', 'มาถึงแล้ว ยังไม่เริ่ม', { v: 'wait' })) + btn('startjob', busy ? 'บันทึกว่ามาถึงแล้ว' : 'บันทึกและเริ่มนวด', { v: busy ? 'wait' : '', c: 'p max-sm:flex-1', i: busy ? 'how_to_reg' : 'play_arrow' }) });
}
function collect() {
  const { j, promo, method, course } = pay;
  const paid = j.status === 'paid';
  const promos = S.D.promotions.filter((p) => p.id === j.promo_id || (p.active && (!p.tier || p.tier === j.tier) && (!p.kinds || p.kinds.includes(j.kind)) && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min))));
  const courses = S.D.courses.filter((c) => c.customer_id === j.customer_id).map((c) => [c.id, `${c.package} (เหลือ ${c.remaining})`]);
  if (j.course_id && !courses.some(([id]) => id === j.course_id)) courses.push([j.course_id, j.course_package]);
  const pct = promos.find((p) => p.id === promo)?.pct || 0;
  const total = method === 'course' ? 0 : Math.round(j.price * (100 - pct) / 100);
  const radio = (name, id, on, label, i) => `<label class="opt"><input type="radio" name="${name}" id="${name}-${id}" data-c="${name}" data-id="${id}" ${on ? 'checked' : ''}>${i ? ic(i, 'text-secondary') : ''}<span class="min-w-0">${label}</span></label>`;
  show({
    sub: paid ? 'แก้การรับเงิน' : 'เก็บเงิน', title: esc(j.customer), size: 's',
    body: `<div class="flex justify-between gap-3"><span>${esc(j.service_name)} (${j.minutes} นาที)<br><span class="mut">${esc(j.therapist)} • ${esc(j.bed)} • ${esc(j.tier || '')}</span></span><span class="num">${B(j.price)}</span></div>
      ${method === 'course' || !promos.length ? '' : `<fieldset class="flex flex-col gap-2"><legend class="text-label-lg mb-2">โปรโมชั่น / ส่วนลด</legend>${radio('promo', 0, !promo, 'ไม่ใช้ส่วนลด')}${promos.map((p) => radio('promo', p.id, promo === p.id, `${esc(p.name)} <span class="mut">ลด ${B(j.price - Math.round(j.price * (100 - p.pct) / 100))}</span>`)).join('')}</fieldset>`}
      <div class="p-4 rounded-lg bg-secondary-container border border-shining-gold flex items-center justify-between"><span class="text-title-md">ต้องเก็บ</span><span class="font-mono text-headline-lg tabular-nums">${B(total)}</span></div>
      <fieldset><legend class="text-label-lg mb-2">รับชำระทาง</legend><div class="grid grid-cols-2 gap-2">${Object.entries(PAY).map(([k, n]) => radio('pm', k, method === k, n, PAYIC[k])).join('')}</div>${courses.length ? `<div class="grid gap-2 mt-2">${courses.map(([id, n]) => radio('pc', id, method === 'course' && course === id, `ตัดคอร์ส 1 ครั้ง<br><span class="mut">${esc(n)}</span>`, PAYIC.course)).join('')}</div>` : ''}</fieldset>`,
    foot: btn('paynow', paid ? 'บันทึกการแก้ไข' : 'ยืนยันรับชำระ', { c: 'p w-full', i: 'check_circle', off: !method }),
  });
}
Object.assign(CHANGES, {
  promo: (_, id) => { pay.promo = Number(id) || null; collect(); },
  pm: (_, id) => { pay.method = id; pay.course = null; collect(); },
  pc: (_, id) => { pay.method = 'course'; pay.course = Number(id); pay.promo = null; collect(); },
});
Object.assign(ACTIONS, {
  info: (id) => detail(job(id)),
  edit: (id) => edit(job(id)),
  checkin: (id) => checkin(job(id)),
  alltodo: () => { S.allTodo = !S.allTodo; app.draw(); },
  fixpay: (id) => { const j = job(id); show({ sub: 'กดผิดช่องทาง แก้ได้จนกว่าจะปิดยอด', title: 'แก้ช่องทางรับเงิน', size: 's', body: `<p class="text-body-lg">${esc(j.customer)} จ่าย <b>${B(j.net)}</b> ทาง</p><div class="grid grid-cols-2 gap-2">${Object.entries(PAY).map(([k, n]) => btn('fixgo', n, { id, v: k, i: PAYIC[k], c: k === j.pay_method ? 'on' : '' })).join('')}</div><p class="mut">ระบบบันทึกชื่อคนแก้ไว้ให้เจ้าของร้านเห็น</p>` }); },
  fixgo: (id, v) => act(() => api('PUT', `/jobs/${id}/pay`, { method: v, ...(job(id).promo_id && { promotionId: job(id).promo_id }) }), `แก้เป็น ${PAY[v]} แล้ว`),
  startjob: (_, v) => {
    if (hs.flag === null) { $('#hy').focus(); return toast('เลือกก่อนว่ามีหรือไม่มีข้อควรระวัง', true); }
    return act(() => api('POST', `/jobs/${ci.id}/checkin`, { health: { ...hs }, ...(v && { wait: true }) }), `${ci.customer} ${v ? 'มาถึงแล้ว' : 'เริ่มนวดแล้ว'}${hs.flag ? ' มีข้อควรระวัง' : ''}`);
  },
  // สมาชิกมีส่วนลดของระดับตัวเอง เลือกไว้ให้ก่อน เปลี่ยนได้
  collect: (id) => { const j = job(id); pay = { j, promo: j.status === 'paid' ? j.promo_id : S.D.promotions.find((p) => p.active && p.tier && p.tier === j.tier && (!p.kinds || p.kinds.includes(j.kind)) && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min)))?.id ?? null, method: j.pay_method, course: j.course_id }; collect(); },
  paynow: () => act(() => api(pay.j.status === 'paid' ? 'PUT' : 'POST', `/jobs/${pay.j.id}/pay`, { method: pay.method, ...(pay.promo && { promotionId: pay.promo }), ...(pay.course && { courseId: pay.course }) }), pay.j.status === 'paid' ? 'แก้การรับเงินแล้ว' : (r) => (r.method === 'course' ? 'ตัดคอร์ส 1 ครั้งแล้ว' : `รับเงิน ${B(r.net)} เข้าบัญชีแล้ว`)),
  cancel: (id) => confirmBox('ยกเลิกคิวนี้ไหม', `${esc(job(id).customer)} ${T(job(id).start_min)} ยอด ${B(job(id).price)} จะถูกตัดออกจากยอดรอเก็บ`, 'ยกเลิกคิว', () => act(() => api('POST', `/jobs/${id}/cancel`), 'ยกเลิกคิวแล้ว'), 'red'),
  undo: (id) => confirmBox('แก้กลับเป็นยังไม่จ่ายไหม', `ยอด ${B(net(job(id)))} และค่ามือของ ${esc(job(id).therapist)} จะถูกตัดออกจากบัญชี${job(id).course_id ? ' และคืนสิทธิ์คอร์ส 1 ครั้ง' : ''}`, 'แก้กลับ', () => act(() => api('DELETE', `/jobs/${id}/pay`), 'แก้กลับแล้ว'), 'red'),
  att: (id, v) => act(() => api('PUT', '/attendance', { therapistId: Number(id), action: v }), `บันทึกเวลา ${th(Number(id)).name} แล้ว`),
});

// ---------- booking form ----------
let bk = null;
const newItem = () => {
  const { D } = S;
  return { customer: '', phone: '', note: '', gender: 'F', serviceId: D.services[0].id, start: bk.source === 'walkin' ? Math.max(OPEN, D.clock) : bk.day === D.today ? Math.min(CLOSE - 60, Math.max(OPEN, Math.ceil((D.clock + 15) / 15) * 15)) : OPEN };
};
function openBook(source, preset) {
  bk = { source, day: S.D.day, group: [], pv: null, err: '' };
  bk.cur = { ...newItem(), ...preset };
  setHealth(null);
  book();
  preview();
}
const cleanItem = (x) => ({ ...x, customer: x.customer.trim(), therapistId: x.therapistId || undefined, bedId: x.bedId || undefined });
let pvSeq = 0;
async function preview() {
  const seq = ++pvSeq;
  const mine = bk;
  const items = [...bk.group, bk.cur].map((x) => { const { health, known, ...r } = cleanItem(x); return r; });
  try {
    const r = await api('POST', '/preview', { day: bk.day, source: bk.source, items });
    if (seq !== pvSeq || bk !== mine) return;
    bk.pv = r; bk.err = '';
  } catch (e) {
    if (seq !== pvSeq || bk !== mine) return;
    bk.pv = null; bk.err = e.message;
  }
  if (dlg.open && dlg.querySelector('#bookform')) book();
}
function book() {
  const { D } = S;
  const w = bk.source === 'walkin';
  const x = bk.cur;
  const s = D.services.find((v) => v.id === x.serviceId);
  const pv = bk.pv;
  const res = pv?.results || [];
  const all = [...bk.group, x];
  const mine = res[all.length - 1];
  const h = Math.floor(x.start / 60), m = x.start % 60;
  const line = pv?.line || [];
  const ths = [['', `ตามลำดับคิว${!x.therapistId && mine?.therapist ? `: ${mine.therapist}` : ''}`],
    ...line.map((q, i) => [q.id, `ลูกค้าขอ ${th(q.id).name} (คิวที่ ${i + 1} • ${q.n} งาน • ${q.wait ? `รอ ${q.wait} นาที` : 'ว่าง'})`]),
    ...D.therapists.filter((t) => !line.some((q) => q.id === t.id)).map((t) => [t.id, `ลูกค้าขอ ${t.name} (ไม่ว่างเวลานี้)`])];
  const bad = !pv || res.some((r) => r.error);
  const ask = res.some((r, i) => r.ask && !all[i].acceptMale);
  const row = (r, i) => `<div class="flex items-start justify-between gap-3 py-1"><div>${all.length > 1 ? `<b>${esc(all[i].customer || `ลูกค้าคนที่ ${i + 1}`)}</b><br>` : ''}${r.error ? `<b class="text-error">${esc(r.error)}</b>` : `<b class="text-title-md">${esc(r.therapist)} • ${esc(r.bed)}</b><br><span class="num">${T(r.start)}–${T(r.end)}</span>${r.wait ? ` <span class="mut">รอ ${r.wait} นาที เพราะ ${esc(r.therapist)} ถึงคิวก่อน</span>` : ''}`}
    ${r.ask ? `<p class="text-error font-semibold mt-1">ไม่มีหมอนวดหญิงว่างเวลานี้${r.waitUntil ? ` หรือรอถึง ${T(r.waitUntil)}` : ''}</p><label class="ck"><input type="checkbox" class="rounded-sm" id="am${i}" data-c="male" data-id="${i}" ${all[i].acceptMale ? 'checked' : ''}>ถามแล้ว ลูกค้ารับหมอนวดชายได้</label>` : ''}</div><div class="flex items-center gap-2">${r.error ? '' : `<span class="num text-title-md">${B(r.price)}</span>`}${i < bk.group.length ? btn('regroup', 'แก้', { id: i, c: 'sm' }) + btn('ungroup', 'ลบ', { id: i, c: 'sm' }) : ''}</div></div>`;
  const hint = (q) => (!q ? '' : `<div class="flex flex-col items-start gap-2 pt-3 mt-2 border-t border-shining-gold/60">${q.short ? `<p class="text-label-lg">${esc(q.short.name)} ว่างอยู่ แต่รับได้ไม่เกิน ${q.short.minutes} นาที ลองเลือกโปรแกรมที่สั้นลง</p>` : ''}${q.earliest ? btn('hint', `${all.length > 1 ? 'เริ่มพร้อมกัน' : 'เร็วสุด'} ${T(q.earliest.start)} กับ ${q.earliest.therapists.map(esc).join(', ')}`, { id: q.earliest.start, c: 'g', i: 'schedule' }) : `<p class="mut">${all.length > 1 ? 'วันนี้ไม่มีช่วงที่เริ่มพร้อมกันได้' : 'วันนี้ไม่มีช่วงว่างพอสำหรับโปรแกรมนี้'}</p>`}</div>`);
  const known = x.customerId ? `<p class="flex items-center gap-1.5 text-label-sm text-tertiary">${ic('verified', 'text-[16px]')}ลูกค้าเดิม${x.known.visits ? ` เคยนวด ${x.known.visits} ครั้ง` : ''}${x.known.last ? ` ล่าสุด ${short(x.known.last.day)} ${esc(x.known.last.service)} กับ ${esc(x.known.last.therapist)}` : ''} • ${esc(x.known.tier)}${x.known.courses.map((c) => ` • ${esc(c.package)} เหลือ ${c.remaining}`).join('')}</p>` : '';
  show({
    size: w ? 'l' : '', sub: w ? 'Walk-in Guest Intake • กรอกคนต่อคน' : 'ลงคิวล่วงหน้า • ข้อมูลสุขภาพถามตอนเช็คอิน', title: `${w ? 'ลงทะเบียนลูกค้า Walk-in' : 'ลงคิวให้ลูกค้า'}${bk.group.length ? ` คนที่ ${all.length}` : ''}`,
    body: `<div id="bookform" class="grid ${w ? 'md:grid-cols-2' : ''} gap-4"><div class="grid grid-cols-2 gap-3 content-start">
      <div class="col-span-2 flex flex-col gap-1.5">${field('ชื่อลูกค้า <b>*</b>', `<input id="bn" data-i="bn" maxlength="120" autocomplete="off" value="${esc(x.customer)}" placeholder="เช่น คุณสมหวัง">`)}<div id="sug" class="flex flex-col gap-1"></div>${known}</div>
      ${field('เบอร์ / Line', `<input id="bp" data-i="bp" data-c="bp" maxlength="60" autocomplete="off" value="${esc(x.phone)}" placeholder="ไม่บังคับ"><span id="bpw" class="text-label-sm text-error empty:hidden">${badPhone(x.phone) ? 'เบอร์ไม่ครบ ตรวจอีกครั้ง' : ''}</span>`)}${field('เพศลูกค้า', `<select id="bg" data-c="bg">${opts([['F', 'หญิง (หมอหญิงก่อน)'], ['M', 'ชาย'], ['O', 'อื่นๆ']], x.gender)}</select>`)}
      ${w ? '' : field('วันที่ <b>*</b>', `<input type="date" id="bd" data-c="bd" min="${D.today}" value="${bk.day}">`, 'col-span-2')}
      ${field('โปรแกรมนวด <b>*</b>', `<select id="bs" data-c="bs">${opts(D.services.map((v) => [v.id, `${v.name} (${v.minutes} นาที) ${B(v.price)}`]), x.serviceId)}</select><span class="text-label-sm text-on-surface-variant sm:hidden">${s.minutes} นาที • ${B(s.price)}</span>`, 'col-span-2')}
      ${field('เวลา <b>*</b>', `<select id="bh" data-c="bh">${opts(hours(h), h)}</select>`)}${field('นาที', `<select id="bm" data-c="bm">${opts(mins(m), m)}</select>`)}
      ${field('หมอนวด', `<select id="bt" data-c="bt">${opts(ths, x.therapistId || '')}</select>`, 'max-sm:col-span-2')}${field('จุดบริการ', `<select id="bb" data-c="bb">${opts([['', `จัดอัตโนมัติ${!x.bedId && mine?.bed ? `: ${mine.bed}` : ''}`], ...bedsFor(s.kind).map((b) => [b.id, `${b.name}${pv ? (pv.beds.includes(b.id) ? ' (ว่าง)' : ' (ไม่ว่าง)') : ''}`])], x.bedId || '')}</select>`, 'max-sm:col-span-2')}
      <label class="ck col-span-2"><input type="checkbox" class="rounded-sm" id="br" data-c="br" ${x.rush ? 'checked' : ''}>ลูกค้ารีบ เอาเฉพาะหมอที่ว่างทันที</label>
      ${field('หมายเหตุ', `<input id="bo" data-i="bo" maxlength="300" value="${esc(x.note)}" placeholder="เช่น ขอเน้นสะบักขวา">`, 'col-span-2')}</div>
      <div class="flex flex-col gap-4">${w ? healthForm() : ''}<div class="p-4 rounded-lg bg-secondary-container border border-shining-gold" aria-live="polite"><p class="mut mb-1">ระบบจัดคิวให้</p>${bk.err ? `<b class="text-error">${esc(bk.err)}</b>` : pv ? res.map(row).join('') + hint(pv.hint) : '<span class="mut">กำลังจัดคิว</span>'}</div></div></div>`,
    foot: `${mine && !mine.error ? `<p class="sm:hidden w-full text-label-lg text-primary">${esc(mine.therapist)} • ${esc(mine.bed)} • ${T(mine.start)}–${T(mine.end)}</p>` : ''}${all.length < 8 ? btn('group', 'ลูกค้าที่มาพร้อมกัน', { i: 'group_add' }) : ''}${btn('save', `${w ? 'บันทึก Walk-in' : 'ลงคิว'}${all.length > 1 ? ` ${all.length} คน` : ''}${bad ? '' : ` ${B(sum(res, (r) => r.price))}`}`, { c: 'p max-sm:flex-1', off: bad || ask, i: 'bolt' })}`,
  });
}
const change = () => { book(); preview(); };
const together = (s) => { [...bk.group, bk.cur].forEach((x) => { x.start = s; }); change(); }; // มาพร้อมกันใช้เวลาเดียวกัน
let sugTimer, sug = [];
INPUTS.bn = (v) => {
  bk.cur.customer = v;
  if (bk.cur.customerId) { delete bk.cur.customerId; delete bk.cur.known; }
  clearTimeout(sugTimer);
  const mine = bk.cur;
  sugTimer = setTimeout(async () => {
    const r = v.trim().length < 2 ? { customers: [] } : await api('GET', `/customers?q=${encodeURIComponent(v.trim())}`).catch(() => ({ customers: [] }));
    if (bk?.cur !== mine || mine.customer !== v || mine.customerId || !$('#sug')) return;
    sug = r.customers.slice(0, 4);
    $('#sug').innerHTML = sug.map((c, i) => `<button type="button" data-a="pick" data-id="${i}" class="opt text-left !min-h-[44px]">${ic('person', 'text-secondary')}<span class="min-w-0 truncate">${esc(c.name)} <span class="mut">${[c.phone, c.tier].filter(Boolean).map(esc).join(' • ')}</span></span></button>`).join('');
  }, 250);
};
INPUTS.bp = (v) => { bk.cur.phone = v; if (!badPhone(v)) $('#bpw').textContent = ''; };
CHANGES.bp = (v) => { $('#bpw').textContent = badPhone(v) ? 'เบอร์ไม่ครบ ตรวจอีกครั้ง' : ''; };
INPUTS.bo = (v) => { bk.cur.note = v; };
function ready() {
  if (!bk.cur.customer.trim()) { toast('ใส่ชื่อลูกค้าก่อน', true); $('#bn').focus(); return null; }
  if (bk.source === 'walkin' && hs.flag === null) { toast('เลือกก่อนว่ามีหรือไม่มีข้อควรระวัง', true); $('#hy').focus(); return null; }
  return bk.source === 'walkin' ? { ...bk.cur, health: { ...hs, conditions: [...hs.conditions] } } : { ...bk.cur };
}
const wire = ({ known, ...x }) => cleanItem(x);
Object.assign(ACTIONS, {
  book: (_, v) => openBook(v),
  pick: (i) => { const c = sug[i]; Object.assign(bk.cur, { customerId: c.id, customer: c.name, phone: c.phone, gender: c.gender, known: c, acceptMale: false }); if (c.health && bk.source === 'walkin') setHealth(c.health); change(); },
  group: () => { const x = ready(); if (!x) return; bk.group.push(x); bk.cur = { ...newItem(), start: x.start, serviceId: x.serviceId, rush: x.rush }; setHealth(null); change(); $('#bn').focus(); },
  regroup: (id) => { // สลับคนที่เลือกขึ้นมาแก้ คนที่กรอกอยู่ถ้ามีชื่อแล้วเก็บเข้ากลุ่มไว้
    const x = bk.cur.customer.trim() ? ready() : null;
    if (bk.cur.customer.trim() && !x) return;
    const [y] = bk.group.splice(Number(id), 1, ...(x ? [x] : []));
    setHealth(y.health);
    bk.cur = y;
    change();
  },
  hint: (s) => { [...bk.group, bk.cur].forEach((x) => { x.start = Number(s); x.rush = false; }); change(); },
  ungroup: (id) => { bk.group.splice(Number(id), 1); change(); },
  save: async () => {
    const x = ready();
    if (!x) return;
    try {
      const { jobs } = await api('POST', '/jobs', { day: bk.day, source: bk.source, items: [...bk.group, x].map(wire) });
      dlg.close();
      toast(`${jobs.map((j) => `${j.customer} ${j.status === 'in' ? `เริ่มนวดกับ ${j.therapist} แล้ว` : `${T(j.start)} กับ ${j.therapist}`}`).join(', ')}${bk.day === S.D.today ? '' : ` วันที่ ${short(bk.day)}`}`);
      await app.load();
    } catch (e) { fail(e); if (S.me) preview(); }
  },
});
Object.assign(CHANGES, {
  bd: (v) => { if (v) { bk.day = v; change(); } },
  bh: (v) => together(Number(v) * 60 + bk.cur.start % 60),
  bm: (v) => together(Math.floor(bk.cur.start / 60) * 60 + Number(v)),
  bs: (v) => { bk.cur.serviceId = Number(v); bk.cur.bedId = 0; change(); },
  bg: (v) => { bk.cur.gender = v; bk.cur.acceptMale = false; change(); },
  br: (_, __, el) => { bk.cur.rush = el.checked; change(); },
  bt: (v) => { bk.cur.therapistId = Number(v); change(); },
  bb: (v) => { bk.cur.bedId = Number(v); change(); },
  male: (_, id, el) => { [...bk.group, bk.cur][id].acceptMale = el.checked; book(); },
});
