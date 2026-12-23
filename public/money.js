// สรุปยอดรายรับ & ชำระเงิน, รายจ่าย, ค่ามือ, กระทบยอดและปิดวัน
import { $, ACTIONS, B, CHANGES, FORMS, INPUTS, PAGES, PAY, PAYALL, PAYIC, S, ST, T, act, addBtns, addDays, addMonths, api, app, btn, closedNote, confirmBox, dateTH, dayPick, dlg, empty, esc, fail, field, h2, ic, isToday, net, opts, owner, pill, short, show, sum, toast } from './lib.js';
import { mainBtn, stat } from './shop.js';
import { chart, reportPage } from './report.js';

const CATS = ['สมุนไพรและน้ำมัน', 'ซักรีด', 'ค่าน้ำ / ค่าไฟ', 'ซ่อมบำรุง / อื่นๆ'];
export const PERIODS = [['1', '1 เดือน'], ['3', '3 เดือน'], ['6', '6 เดือน'], ['12', '1 ปี'], ['all', 'ตลอดชีพ']];
export const range = (day) => {
  if (S.per === 'all') return { from: '2020-01-01', to: '2099-12-31', by: 'month' };
  const n = Number(S.per);
  return { from: addMonths(day, 1 - n), to: addDays(addMonths(day, 1), -1), by: n === 1 ? 'day' : 'month' };
};
const month = (d, m = 'short') => dateTH(d, { month: m, year: 'numeric' });

function ledger() {
  const o = owner();
  const { D } = S;
  const rank = { in: 0, pend: 1, paid: 2 }; // งานที่ต้องเก็บเงินอยู่บน
  const l = D.jobs.filter((j) => S.flt === 'all' || j.status === S.flt).sort((a, b) => rank[a.status] - rank[b.status]);
  const got = l.filter((j) => j.status === 'paid'), wait = l.filter((j) => j.status !== 'paid');
  const com = (j) => j.commission ?? Math.round(j.price * 0.4);
  const cols = 'md:grid md:grid-cols-[minmax(0,1.4fr)_minmax(0,.9fr)_minmax(0,1.05fr)_minmax(0,.85fr)_minmax(0,1.75fr)]';
  return `<section class="card overflow-hidden"><div class="p-4 flex flex-wrap items-center justify-between gap-3">${h2('receipt', 'รายการรับชำระเงิน', 'กดที่รายการเพื่อดูรายละเอียดงาน')}<div class="flex flex-wrap gap-1.5">${[['all', 'ทั้งหมด'], ...Object.entries(ST)].map(([k, n]) => btn('flt', `${n} ${k === 'all' ? D.jobs.length : D.jobs.filter((j) => j.status === k).length}`, { id: k, c: `sm ${S.flt === k ? 'on' : ''}` })).join('')}</div></div>
  <div class="thead hidden ${cols}"><div class="p-3 pl-4">เวลา / โปรแกรม</div><div class="p-3">หมอนวด</div><div class="p-3">ลูกค้า & สมาชิก</div><div class="p-3">ราคาอ้างอิง → สุทธิ</div><div class="p-3">สถานะ / รับชำระ</div></div>
  <div class="rows">${l.map((j) => `<div data-a="info" data-id="${j.id}" class="${cols} cursor-pointer hover:bg-surface-container-low max-md:p-4 max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1.5 items-center ${j.status === 'paid' ? '' : 'bg-secondary-container/40'}">
    <button class="md:p-3 md:pl-4 text-left max-md:order-3 max-md:col-span-2" data-a="info" data-id="${j.id}"><span class="block text-label-lg text-primary">${esc(j.service_name)} (${j.minutes}m)</span><span class="mut">${T(j.start_min)}–${T(j.end_min)} • ${esc(j.bed)}</span></button>
    <div class="md:p-3 max-md:order-4">${esc(j.therapist)}${o ? `<div class="mut">ค่ามือ ${B(com(j))}${j.status === 'paid' ? '' : ' (รอ)'}</div>` : ''}</div><div class="md:p-3 min-w-0 max-md:order-1"><div class="truncate max-md:text-title-md">${esc(j.customer)}</div><div class="mut">${esc(j.tier || '')}</div></div>
    <div class="md:p-3 num max-md:order-2 max-md:text-right">${j.status === 'paid' && j.net !== j.price ? `<s class="text-on-surface-variant">${B(j.price)}</s> → ` : ''}<b>${j.pay_method === 'course' ? 'ใช้คอร์ส' : B(net(j))}</b>${j.promo_name ? `<div class="mut font-body">${esc(j.promo_name)}</div>` : ''}</div>
    <div class="md:p-3 flex flex-wrap items-center gap-2 max-md:order-5 max-md:flex-col max-md:items-end max-md:gap-1">${j.status === 'paid' ? (o && !D.closed ? `<button class="pill in min-h-[40px]" data-a="collect" data-id="${j.id}" aria-label="แก้การรับเงินของ ${esc(j.customer)}">จ่ายแล้ว • ${PAYALL[j.pay_method]}${ic('edit', '!text-[16px]')}</button>` : `<span class="pill in">จ่ายแล้ว • ${PAYALL[j.pay_method]}</span>`) : `${pill(j.status, stat(j))}${mainBtn(j, 'sm')}`}</div></div>`).join('') || empty('ไม่มีรายการ')}</div>
  <div class="border-t border-shining-gold bg-surface-container-low p-4 flex flex-wrap gap-2 justify-between text-title-md"><span>เก็บได้แล้ว ${got.length} งาน <b class="num !text-[16px]">${B(sum(got, net))}</b></span>${wait.length ? `<span class="text-on-surface-variant">รอเก็บ ${wait.length} งาน <b class="num !text-[16px]">${B(sum(wait, net))}</b></span>` : ''}</div></section>`;
}

// เทียบกับช่วงก่อนหน้าที่จำนวนวันเท่ากัน ไม่เอาครึ่งเดือนไปเทียบทั้งเดือน
const versus = (now, p) => { const was = p.revenue - p.commission - p.expense; if (!p.revenue) return 'ช่วงก่อนหน้าไม่มีข้อมูล'; const d = now - was; return `${d < 0 ? 'น้อยกว่า' : 'มากกว่า'}ช่วงก่อน ${B(Math.abs(d))} (${dateTH(p.from, { day: 'numeric', month: 'short' })}–${dateTH(p.to, { day: 'numeric', month: 'short' })} เหลือ ${B(was)})`; };
export const before = (r, today) => {
  if (S.per === 'all') return null;
  const n = Number(S.per), from = addMonths(r.from, -n), end = addDays(r.from, -1);
  if (today >= r.to || today < r.from) return { from, to: end };
  const m = addMonths(today, -n), to = addDays(m, Number(today.slice(8)) - 1), last = addDays(addMonths(m, 1), -1);
  return { from, to: to < last ? to : last };
};
PAGES.money = () => {
  if (!owner()) return `${closedNote()}<div class="flex flex-wrap items-center justify-between gap-3">${dayPick()}${addBtns()}</div>${ledger()}`;
  const { A, P } = S;
  const nav = `<nav class="grid grid-cols-4 gap-1.5 sm:gap-2 sm:max-w-[620px]" aria-label="หน้าบัญชี">${[['day', 'today', 'วันนี้'], ['close', 'lock', 'ปิดร้าน'], ['past', 'bar_chart', 'ดูย้อนหลัง'], ['report', 'table_view', 'รายงาน']].map(([k, i, n]) => `<button data-a="mv" data-id="${k}" class="btn max-sm:flex-col max-sm:!gap-0.5 max-sm:!px-1 ${S.mv === k ? 'on' : ''}" ${S.mv === k ? 'aria-current="page"' : ''}>${ic(i)}${n}</button>`).join('')}</nav>`;
  if (S.mv === 'report') return nav + reportPage();
  const many = S.mv === 'past';
  const t = many ? { revenue: sum(P.rows, (d) => d.revenue), commission: sum(P.rows, (d) => d.commission), expense: sum(P.rows, (d) => d.expense) } : A;
  const profit = t.revenue - t.commission - t.expense;
  const r = many && range(S.D.day);
  const label = !many ? dateTH(S.D.day) : S.per === 'all' ? 'ตลอดชีพ' : S.per === '1' ? month(r.from, 'long') : `${month(r.from)} – ${month(r.to)}`;
  const kpi = (icon, name, v, note, c) => `<div class="p-4 rounded-lg border flex flex-col gap-1 ${c}"><div class="flex items-center justify-between gap-2"><span class="text-label-lg">${name}</span>${ic(icon)}</div><div class="font-mono text-headline-md tabular-nums max-sm:text-[20px]">${B(v)}</div><div class="text-label-sm opacity-85">${note}</div></div>`;
  const head = `<div class="gold p-3 flex flex-wrap items-center justify-between gap-3">${`<div class="flex items-center gap-1.5">${S.per === 'all' ? '' : btn('shift', '', { v: -1, i: 'chevron_left', c: '!px-2.5' }).replace('<button', '<button aria-label="ช่วงก่อนหน้า"')}<span class="px-3 text-title-md text-primary">${label}</span>${S.per === 'all' ? '' : btn('shift', '', { v: 1, i: 'chevron_right', c: '!px-2.5' }).replace('<button', '<button aria-label="ช่วงถัดไป"')}</div>`}<div class="flex flex-wrap gap-1.5">${PERIODS.map(([k, n]) => btn('per', n, { id: k, c: `sm ${S.per === k ? 'on' : ''}` })).join('')}</div></div>
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">${kpi('account_balance_wallet', 'เงินที่เก็บได้แล้ว', t.revenue, many ? label : `${A.paidCount} งาน${A.courseRevenue ? ` + ขายคอร์ส ${B(A.courseRevenue)}` : ''} • รออีก ${B(A.openAmount)}`, 'bg-primary text-on-primary border-shining-gold')}${kpi('diversity_3', 'ค่ามือหมอนวด 40%', -t.commission, many ? 'รวมงานตัดคอร์ส' : A.therapists.some((x) => x.owed > 0) ? `ยังไม่ได้จ่ายหมอ ${B(sum(A.therapists, (x) => Math.max(0, x.owed)))}` : 'รวมงานตัดคอร์ส', 'bg-surface-container-low border-outline-variant')}${kpi('receipt_long', 'รายจ่ายร้าน', -t.expense, 'ไม่รวมค่ามือ', 'bg-surface-container-low border-outline-variant text-error')}${kpi(profit < 0 ? 'trending_down' : 'trending_up', profit < 0 ? 'ขาดทุน' : 'ร้านเหลือจริง', profit, many && S.P.prev ? versus(profit, S.P.prev) : 'เงินที่เก็บได้ − ค่ามือ − รายจ่าย', profit < 0 ? 'bg-[#FBE9E7] text-error border-error/50' : 'bg-tertiary-container text-on-tertiary-container border-tertiary/40')}</div>`;
  if (many) {
    const byDay = r.by === 'day';
    const rows = P.rows.filter((d) => !byDay || d.day <= S.D.today);
    const max = Math.max(1, ...rows.map((d) => d.revenue));
    const left = (d) => d.revenue - d.commission - d.expense;
    const best = rows.length > 1 ? rows.reduce((a, d) => (left(d) > left(a) ? d : a)) : null;
    const cm = Math.max(1, ...P.cats.map((c) => c.amount));
    const spent = `<section class="card overflow-hidden"><div class="p-4 flex justify-between gap-2">${h2('receipt_long', 'เงินจ่ายไปกับอะไร', 'รายจ่ายร้าน ไม่รวมค่ามือ')}<b class="num text-error">${B(-t.expense)}</b></div><div class="p-4 pt-0 flex flex-col gap-3">${P.cats.map((c) => `<div><div class="flex justify-between gap-2"><span>${esc(c.category)} <span class="mut">${c.n} ครั้ง</span></span><b class="num">${B(c.amount)}</b></div><span class="block h-2 mt-1 rounded-full bg-surface-container"><span class="block h-full rounded-full bg-shining-gold" style="width:${c.amount / cm * 100}%"></span></span></div>`).join('') || '<p class="mut">ยังไม่มีรายจ่ายในช่วงนี้</p>'}</div>${P.expenses.length ? `<details class="border-t border-outline-variant"><summary class="p-4 text-label-lg cursor-pointer">ดูทุกรายการ (${P.expenses.length})</summary><div class="rows border-t border-outline-variant">${P.expenses.map((x) => `<button class="w-full text-left p-3 px-4 flex justify-between gap-2 hover:bg-surface-container-low" data-a="lookday" data-id="${x.day}"><span class="min-w-0"><span class="block text-label-lg break-words">${esc(x.title)}</span><span class="mut">${short(x.day)} • ${esc(x.category)} • ${PAY[x.method]}</span></span><b class="num">${B(x.amount)}</b></button>`).join('')}</div></details>` : ''}</section>`;
    const cols = 'md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]';
    const graph = chart([...rows].reverse(), byDay);
    return `${nav}${head}<div class="grid lg:grid-cols-12 gap-4 items-start">${graph ? `<section class="card p-4 flex flex-col gap-3 lg:col-span-8">${h2('bar_chart', 'เงินเข้า เงินออก', byDay ? 'รายวัน' : 'รายเดือน')}${graph}</section>` : ''}<div class="${graph ? 'lg:col-span-4' : 'lg:col-span-12'}">${spent}</div></div><section class="card overflow-hidden"><div class="thead hidden ${cols}"><div class="p-3 pl-4">${byDay ? 'วันที่' : 'เดือน'}</div><div class="p-3">รายรับ</div><div class="p-3 text-right">ค่ามือ</div><div class="p-3 text-right">รายจ่าย</div><div class="p-3 text-right">กำไร</div><div class="p-3">ตรวจยอด</div></div><div class="rows">
      ${rows.map((d) => `<button data-a="goday" data-id="${d.day}" class="${cols} w-full text-left items-center hover:bg-surface-container-low max-md:p-4 max-md:grid max-md:grid-cols-2 max-md:gap-1"><div class="md:p-3 md:pl-4 text-label-lg text-primary">${byDay ? dateTH(d.day, { weekday: 'short', day: 'numeric', month: 'short' }) : month(d.day)}${d === best ? ` <span class="inline-block px-2 rounded-full bg-secondary text-on-secondary text-label-sm">${byDay ? 'วัน' : 'เดือน'}ที่เหลือมากสุด</span>` : ''}<div class="mut">${d.jobs} งาน</div></div><div class="md:p-3 max-md:text-right"><span class="num">${B(d.revenue)}</span><span class="block h-1.5 mt-1 rounded-full bg-surface-container"><span class="block h-full rounded-full bg-shining-gold" style="width:${d.revenue / max * 100}%"></span></span></div>
        <div class="md:p-3 num md:text-right"><span class="mut md:hidden">ค่ามือ </span>${B(d.commission)}</div><div class="md:p-3 num text-right"><span class="mut md:hidden">รายจ่าย </span>${B(d.expense)}</div><div class="md:p-3 num font-bold md:text-right"><span class="mut md:hidden">กำไร </span>${B(d.revenue - d.commission - d.expense)}</div>
        <div class="md:p-3 text-label-sm max-md:text-right">${d.diff ? `<b class="text-error">${d.diff < 0 ? 'เงินขาด' : 'เงินเกิน'} ${B(Math.abs(d.diff))}</b>` : d.closed === d.days ? '<b class="text-tertiary">ปิดยอดแล้ว ตรงกัน</b>' : `<span class="text-on-surface-variant">ยังไม่ปิดยอด${byDay ? '' : ` ${d.days - d.closed} วัน`}${d.open ? ` • ค้าง ${d.open} งาน` : ''}</span>`}</div></button>`).join('') || empty('ยังไม่มีข้อมูลในช่วงนี้')}</div></section>`;
  }

  const done = A.closing;
  const today = isToday();
  const dn = today ? 'วันนี้' : ' ' + dateTH(A.day, { day: 'numeric', month: 'short' });
  const future = A.day > S.D.today;
  const edit = !done && !future;
  const exp = done ? done.expected : A.expected;
  const inout = (k) => (k === 'cash' ? '' : A.flow[k].in || A.flow[k].out ? `<div class="mut">ดูยอดเงินเข้าในแอป${A.flow[k].out ? ` (โอนออก ${B(A.flow[k].out)} ไม่ต้องหักเอง)` : ''}</div>` : `<div class="mut">${dn}ไม่มีรายการ</div>`);
  const openJobs = S.D.jobs.filter((j) => j.status !== 'paid');
  const rec = `<section class="card overflow-hidden" id="recon"><div class="p-4 flex justify-between items-start gap-2">${h2('balance', `นับเงิน${dn}`, 'ใส่ยอดที่นับได้จริง ระบบเทียบกับที่บันทึกไว้ให้ทันที')}</div>
    <div class="rows border-t border-outline-variant">${Object.entries(PAY).map(([k, n]) => `<div class="p-4 grid grid-cols-[minmax(0,1fr)_136px] gap-x-3 gap-y-1 items-center"><div class="flex items-center gap-2 text-title-md">${ic(PAYIC[k], 'text-secondary')}${n}</div><input type="text" inputmode="numeric" id="cnt-${k}" data-i="count" data-id="${k}" aria-label="ยอดนับจริง ${n}" value="${counted(k) ?? ''}" placeholder="นับได้" class="text-right font-mono" ${edit ? '' : 'disabled'}>
        <div class="text-body-md">ควรมี <span class="num">${B(exp[k])}</span>${k === 'cash' ? `<div class="mut">เงินทอน ${B(A.float)} + เข้า ${B(A.flow.cash.in)} − จ่ายออก ${B(A.flow.cash.out)}${edit ? ` <button type="button" tabindex="-1" data-a="float" class="underline text-secondary min-h-[40px]">แก้เงินทอน</button>` : ''}</div>` : inout(k)}</div><div class="flex flex-col items-end gap-1 self-start"><span id="cs-${k}" class="text-label-lg">${countSays(k)}</span>${edit && exp[k] ? btn('same', 'นับได้เท่านี้', { id: k, c: 'sm' }).replace('<button', `<button tabindex="-1" aria-label="${PAY[k]} นับได้เท่าที่ควรมี"`) : ''}</div></div>`).join('')}</div>
    <div id="cfoot" class="p-4 border-t border-shining-gold bg-secondary-container flex flex-col gap-3">${closeFoot()}</div></section>`;
  const back = edit && today && A.backlog.length ? `<div class="p-4 border-b border-outline-variant bg-secondary-container/60 flex flex-col gap-2"><b class="text-label-lg">ค้างจากวันก่อน ${B(sum(A.backlog, (x) => x.owed))}</b>${A.backlog.slice(0, 12).map((x) => `<div class="flex items-center justify-between gap-2"><span>${esc(x.name)} <span class="mut">งานวันที่ ${dateTH(x.day, { day: 'numeric', month: 'short' })}</span></span><span class="flex items-center gap-2"><b class="num">${B(x.owed)}</b>${btn('payout', 'จ่าย', { id: x.id, v: x.day, c: 'g sm' })}</span></div>`).join('')}</div>` : '';
  const commissions = `<section class="card overflow-hidden"><div class="p-4">${h2('diversity_3', `ค่ามือรายคน ${dn}`, 'กดชื่อเพื่อดูว่ามาจากงานไหน • งานตัดคอร์สมีค่ามือแม้ไม่ได้รับเงินวันนั้น')}</div>${back}<div class="rows ${back ? '' : 'border-t border-outline-variant'}">
    ${A.therapists.filter((x) => x.jobs || x.owed || S.D.therapists.some((q) => q.id === x.id)).map((x) => `<div class="p-4 flex items-center justify-between gap-3"><button class="text-left min-h-[44px]" data-a="work" data-id="${x.id}"><span class="block text-title-md text-primary underline decoration-outline-variant underline-offset-4">${esc(x.name)}</span><span class="mut">${x.jobs} งาน • ค่ามือ ${B(x.earned)}</span></button>${x.owed > 0 ? `<div class="flex items-center gap-3"><div class="text-right"><div class="mut">ค้างจ่าย</div><b class="num">${B(x.owed)}</b></div>${edit ? btn('payout', 'จ่าย', { id: x.id, c: 'g' }) : done ? '<span class="mut">จ่ายได้ในหน้าของวันนี้</span>' : ''}</div>` : x.earned ? pill('in', 'จ่ายครบ') : '<span class="mut">ยังไม่มีงาน</span>'}</div>`).join('')}</div>
    ${A.payouts.length ? `<div class="p-4 border-t border-outline-variant bg-surface-container-low"><b class="text-label-lg">จ่ายไปแล้ว</b>${A.payouts.map((p) => `<div class="flex items-center justify-between gap-2 py-1"><span>${esc(p.therapist)} <span class="mut">${PAY[p.method]}${p.for_day ? ` • งานวันที่ ${dateTH(p.for_day, { day: 'numeric', month: 'short' })}` : ''}</span></span><span class="flex items-center gap-2"><b class="num">${B(p.amount)}</b>${edit ? btn('del', 'ลบ', { id: p.id, v: 'payouts', c: 'sm' }) : ''}</span></div>`).join('')}</div>` : ''}</section>`;
  const log = `<section class="card overflow-hidden"><div class="p-4 flex flex-wrap items-center justify-between gap-2">${h2('receipt_long', `รายจ่าย ${dn}`, edit && A.expenses.length ? 'กดที่รายการเพื่อแก้' : '')}<div class="flex items-center gap-3"><b class="num text-error">${B(-A.expense)}</b>${edit ? btn('spend', 'เพิ่ม', { c: 'g sm', i: 'add' }) : ''}</div></div><div class="rows border-t border-outline-variant">${A.expenses.map((x) => `<div class="p-4 flex items-center justify-between gap-2"><button class="text-left min-w-0 flex-1 min-h-[44px]" data-a="spend" data-id="${x.id}" ${edit ? '' : 'disabled'}><span class="block text-label-lg break-words">${esc(x.title)}</span><span class="mut">${esc(x.category)} • ${PAY[x.method]}</span></button><div class="flex items-center gap-2"><b class="num text-error">${B(-x.amount)}</b>${edit ? btn('del', 'ลบ', { id: x.id, v: 'expenses', c: 'sm' }) : ''}</div></div>`).join('') || empty('ยังไม่มีรายจ่าย')}</div></section>`;
  const alerts = `${done ? `<div class="rounded-lg border border-tertiary/40 bg-tertiary-container p-3 px-4 flex flex-wrap items-center gap-2 text-label-lg text-on-tertiary-container">${ic('lock')}<span>ปิดยอด${dn} แล้ว โดย ${esc(done.closed_by)} ${new Date(done.closed_at).toLocaleString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' })} น. • ${Object.keys(PAY).filter((k) => done.counted[k] !== done.expected[k]).map((k) => `<b class="text-error">${PAY[k]}${done.counted[k] < done.expected[k] ? 'ขาด' : 'เกิน'} ${B(Math.abs(done.counted[k] - done.expected[k]))}</b>`).join(' • ') || 'เงินตรงทุกช่องทาง'}${done.note ? ` • ${esc(done.note)}` : ''}</span></div>` : ''}
    ${today && A.unclosed.length ? `<div class="gold p-3 px-4 flex flex-wrap items-center gap-2 text-label-lg">${ic('warning', 'text-secondary')}<span>ยังไม่ได้ปิดยอด</span>${A.unclosed.slice(-5).map((d) => btn('lookday', dateTH(d, { day: 'numeric', month: 'short' }), { id: d, c: 'sm' })).join('')}${A.unclosed.length > 5 ? `<span class="mut">และอีก ${A.unclosed.length - 5} วัน</span>` : ''}</div>` : ''}`;
  const bar = `<div class="gold p-3 flex flex-wrap items-center justify-between gap-3">${dayPick()}</div>`;
  const owed = A.therapists.filter((x) => x.owed > 0), old = today ? sum(A.backlog, (x) => x.owed) : 0;

  if (S.mv === 'close') {
    if (done) return `${nav}${bar}${alerts}<section class="rounded-lg border border-shining-gold bg-primary text-on-primary p-6 text-center flex flex-col items-center gap-2">${ic('task_alt', 'text-shining-gold !text-[40px]')}<span class="text-title-md">${profit < 0 ? 'ขาดทุน' : 'ร้านเหลือจริง'}${dn}</span><b class="font-mono tabular-nums text-[40px] leading-tight">${B(profit)}</b>${btn('reopen', 'เปิดยอดเพื่อแก้', { i: 'lock_open' })}</section><div class="grid lg:grid-cols-2 gap-4 items-start"><div class="flex flex-col gap-4">${commissions}${log}</div>${rec}</div>`;
    if (future) return `${nav}${bar}${empty('ยังไม่ถึงวันนี้ จึงยังปิดร้านไม่ได้')}`;
    const ok = [!openJobs.length, Boolean(S.exOk?.[A.day]), !owed.length && !old, Object.keys(PAY).every((k) => counted(k) != null)];
    const names = ['เก็บเงินให้ครบ', 'เช็ครายจ่าย', 'จ่ายค่ามือ', 'นับเงิน'];
    S.step ??= Math.max(0, ok.indexOf(false));
    const s = S.step;
    const collect = `<section class="card overflow-hidden"><div class="p-4">${h2('payments', 'งานที่ยังไม่ได้เก็บเงิน', 'เก็บเงิน หรือกดไม่มา จนไม่เหลืองานค้าง')}</div><div class="rows border-t border-outline-variant">${openJobs.map((j) => `<div class="p-4 flex flex-wrap items-center justify-between gap-3"><span class="min-w-0"><b class="text-title-md">${esc(j.customer)}</b> <span class="num">${B(j.price)}</span><br><span class="mut">${T(j.start_min)} • ${esc(j.service_name)} • ${esc(j.therapist)} • ${stat(j)}</span></span><span class="flex gap-2">${btn('cancel', j.status === 'in' ? 'ยกเลิก' : 'ไม่มา', { id: j.id })}${mainBtn(j)}</span></div>`).join('') || `<p class="p-6 text-title-md text-tertiary">${ic('check_circle')} เก็บครบทุกงานแล้ว รวม ${B(A.revenue)}</p>`}</div></section>`;
    const cash = `<section class="card overflow-hidden"><div class="p-4">${h2('savings', 'นับเงินสดเป็นใบ', 'ใส่จำนวนใบ ระบบรวมใส่ช่องเงินสดให้ หรือข้ามไปใส่ยอดรวมเองก็ได้')}</div><div class="rows border-t border-outline-variant">${NOTES.map((n) => `<label class="px-4 py-2 grid grid-cols-[88px_minmax(0,1fr)_96px] items-center gap-3"><b class="num">${n === 1 ? 'เหรียญรวม' : B(n)}</b><input type="text" inputmode="numeric" id="note-${n}" data-i="note" data-id="${n}" value="${notes()[n] ?? ''}" placeholder="${n === 1 ? 'บาท' : 'กี่ใบ'}" class="text-right font-mono"><span class="num text-right" id="nt-${n}">${notes()[n] ? B(notes()[n] * n) : ''}</span></label>`).join('')}</div></section>`;
    const body = [collect, `${log}<div>${btn('exok', ok[1] ? 'เช็คบิลครบแล้ว' : 'กดเมื่อเช็คบิลครบ', { i: ok[1] ? 'check_circle' : 'radio_button_unchecked', c: `max-sm:w-full ${ok[1] ? 'g' : ''}` })}</div>`, commissions, `<div class="grid lg:grid-cols-2 gap-4 items-start">${cash}${rec}</div>`][s];
    return `${nav}${bar}<div id="steps" class="grid grid-cols-4 gap-2" role="group" aria-label="ขั้นตอนปิดร้าน">${names.map((n, i) => `<button data-a="step" data-id="${i}" ${i === s ? 'aria-current="step"' : ''} class="text-left min-h-[52px] flex flex-col justify-start"><span class="block w-full h-2 rounded-full mb-1.5 ${ok[i] ? 'bg-[#137C52]' : i === s ? 'bg-shining-gold' : 'bg-surface-container-high'}"></span><span class="text-label-lg leading-tight ${i === s ? 'text-primary font-bold' : 'text-on-surface-variant'}">${i + 1}. ${n}${ok[i] ? ' ✓' : ''}</span></button>`).join('')}</div>
      ${body}<div class="flex justify-between gap-2">${btn('step', 'ย้อนกลับ', { id: s - 1, i: 'chevron_left', off: !s })}${s < 3 ? btn('step', ok[s] ? `ต่อไป: ${names[s + 1]}` : 'ไว้ก่อน ไปขั้นถัดไป', { id: s + 1, c: ok[s] ? 'p' : '' }) : ''}</div>
      <section class="gold p-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1"><span class="mut">ตัวเลขถึงตอนนี้</span><span>เงินเข้า <b class="num">${B(A.revenue)}</b></span><span>ค่ามือ <b class="num">${B(A.commission)}</b></span><span>รายจ่าย <b class="num">${B(A.expense)}</b></span><span>${profit < 0 ? 'ขาดทุน' : 'ร้านเหลือ'} <b class="num">${B(profit)}</b></span></section>`;
  }

  // ---------- วันนี้: สมุดรายวัน ----------
  const live = S.D.jobs.filter((j) => j.status === 'in');
  const booked = openJobs.length - live.length;
  const todo = edit ? [
    live.length && ['payments', `รอเก็บเงิน ${live.length} งาน`, `รวม ${B(sum(live, (j) => j.price))}`, btn('pick', 'เก็บ', { c: 'p' })],
    old > 0 && ['history', 'ค่ามือค้างจากวันก่อน', `รวม ${B(old)}`, btn('gostep', 'จ่าย', { id: 2, c: 'p' })],
    owed.length && ['diversity_3', `ค่ามือค้างจ่าย ${owed.length} คน`, `รวม ${B(sum(owed, (x) => x.owed))}`, btn('gostep', 'จ่าย', { id: 2, c: 'p' })],
    ['lock_clock', `ยังไม่ได้ปิดร้าน${dn}`, 'ทำทีละขั้น 4 ขั้น', btn('mv', 'ปิดร้าน', { id: 'close', c: 'p' })],
    ...(today ? A.unclosed.slice(-3) : []).map((d) => ['warning', `วันที่ ${dateTH(d, { day: 'numeric', month: 'short' })} ยังไม่ได้ปิดยอด`, 'แตะเพื่อไปดูวันนั้น', btn('lookday', 'ไปดู', { id: d })]),
  ].filter(Boolean) : [];
  const who = (k) => (A.who[k] ? `<div class="mut">บันทึกโดย ${esc(A.who[k])}</div>` : '');
  const paid = S.D.jobs.filter((j) => j.status === 'paid').map((j) => ({ io: 'in', at: j.start_min, a: 'info', id: j.id, t: j.customer, s: `${T(j.start_min)} • ${esc(j.service_name)} ${j.minutes} นาที • ${PAYALL[j.pay_method]}${j.promo_name ? ` • ${esc(j.promo_name)}` : ''}`, n: `ค่ามือ ${esc(j.therapist)} ${B(j.commission)}${j.pay_method === 'course' ? ' • ลูกค้าจ่ายเงินไปแล้วตอนซื้อคอร์ส' : ` • ร้านได้ ${B(j.net - j.commission)}`}`, v: j.net, by: who(`j${j.id}`) }));
  const buys = A.courseSales.map((k) => ({ io: 'in', at: 1500, t: k.customer, s: `ขายคอร์ส • ${esc(k.package)} ${k.total} ครั้ง • ${PAY[k.pay_method]}`, n: 'รับเงินแล้วทั้งก้อน ยังต้องนวดให้ตามจำนวนครั้ง', v: k.price, by: who(`k${k.id}`) }));
  const outs = A.expenses.map((x) => ({ io: 'out', at: 1501, a: edit ? 'spend' : '', id: x.id, t: x.title, s: `${esc(x.category)} • ${PAY[x.method]}`, n: 'รายจ่ายร้าน', v: -x.amount, by: who(`e${x.id}`) }));
  const bf = S.bf || 'all';
  const list = [...outs.reverse(), ...buys, ...paid.sort((x, y) => y.at - x.at)].filter((x) => bf === 'all' || x.io === bf);
  const line = (x) => `<${x.a ? `button data-a="${x.a}" data-id="${x.id}"` : 'div'} class="w-full text-left p-4 grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3 items-start ${x.a ? 'hover:bg-surface-container-low' : ''}"><span class="w-10 h-10 rounded-full inline-flex items-center justify-center ${x.io === 'in' ? 'bg-tertiary-container text-[#137C52]' : 'bg-secondary-container text-secondary'}">${ic(x.io === 'in' ? 'south_west' : 'north_east')}</span><span class="min-w-0"><b class="block text-title-md text-primary break-words">${esc(x.t)}</b><span class="mut block">${x.s}</span><span class="mut block">${x.n}</span>${x.by}</span><b class="num !text-[18px] ${x.v > 0 ? 'text-[#137C52]' : x.v < 0 ? 'text-error' : ''}">${x.v > 0 ? '+' : ''}${x.v ? B(x.v) : 'ตัดคอร์ส'}</b></${x.a ? 'button' : 'div'}>`;
  const waiting = openJobs.map((j) => `<div class="p-4 flex flex-wrap items-center justify-between gap-3"><button class="text-left min-w-0 min-h-[44px]" data-a="info" data-id="${j.id}"><b class="text-title-md text-primary">${esc(j.customer)}</b> <span class="num">${B(j.price)}</span><span class="mut block">${T(j.start_min)} • ${esc(j.service_name)} • ${esc(j.therapist)} • ${stat(j)}</span></button>${mainBtn(j)}</div>`).join('');
  return `${nav}${bar}${done ? alerts : ''}<div class="grid lg:grid-cols-12 gap-4 items-start"><div class="lg:col-span-5 flex flex-col gap-4">
    <section class="rounded-lg border border-shining-gold bg-primary text-on-primary p-5 flex flex-col gap-1"><span class="text-title-md">${profit < 0 ? `${dn.trim()} ร้านขาดทุน` : `${dn.trim()} ร้านเหลือจริง`}</span><b class="font-mono tabular-nums text-[44px] leading-tight ${profit < 0 ? 'text-[#FFB4A9]' : ''}">${B(profit)}</b><div class="grid grid-cols-2 gap-2 mt-2">${[['เงินเข้า', A.revenue, `${A.paidCount} งาน${A.courseRevenue ? `<br>รวมขายคอร์ส ${B(A.courseRevenue)}` : ''}`], ['เงินออก', A.commission + A.expense, `ค่ามือ ${B(A.commission)}<br>รายจ่าย ${B(A.expense)}`]].map(([n, v, x]) => `<div class="rounded bg-white/10 p-3"><span class="text-label-lg">${n}</span><b class="block font-mono tabular-nums text-headline-sm">${B(v)}</b><span class="text-label-sm text-on-primary/85">${x}</span></div>`).join('')}</div></section>
    ${edit ? `<div class="grid grid-cols-2 gap-2">${btn('pick', 'รับเงิน', { c: '!bg-shining-gold !text-on-primary-fixed !border-shining-gold !min-h-[60px] !text-[18px]', i: 'add' })}${btn('spend', 'จ่ายเงิน', { c: 'p !min-h-[60px] !text-[18px]', i: 'remove' })}</div>` : ''}
    ${todo.length ? `<section class="gold overflow-hidden"><div class="p-4 pb-3">${h2('notifications_active', `ต้องทำ ${todo.length} เรื่อง`)}</div><div class="rows border-t border-outline-variant">${todo.map(([i, n, x, b]) => `<div class="p-3 px-4 flex items-center gap-3">${ic(i, 'text-secondary')}<span class="flex-1 min-w-0"><b>${n}</b><br><span class="mut">${x}</span></span>${b}</div>`).join('')}</div></section>` : ''}</div>
    <section class="card overflow-hidden lg:col-span-7"><div class="p-4 flex flex-wrap items-center justify-between gap-3">${h2('menu_book', `รายการ${dn}`, 'แตะรายการเพื่อดูหรือแก้')}<div class="flex flex-wrap gap-1.5">${[['all', 'ทั้งหมด'], ['in', 'เงินเข้า'], ['out', 'เงินออก'], ['wait', `ยังไม่จ่าย ${openJobs.length}`]].map(([k, n]) => btn('bflt', n, { id: k, c: `sm ${bf === k ? 'on' : ''}` })).join('')}</div></div><div class="rows border-t border-outline-variant">${(bf === 'wait' ? waiting : list.map(line).join('')) || empty(bf === 'wait' ? 'เก็บเงินครบทุกงานแล้ว' : 'ยังไม่มีรายการ')}</div>${bf === 'all' && booked && edit ? `<p class="p-4 mut border-t border-outline-variant">มีคิวจองที่ยังไม่เช็คอินอีก ${booked} งาน</p>` : ''}</section></div>`;
};

// ---------- นับเงิน: อัปเดตเฉพาะข้อความ ไม่วาดหน้าใหม่ ช่องที่พิมพ์อยู่จึงไม่หลุด ----------
const counted = (k) => { const { A } = S; if (A.closing) return A.closing.counted[k]; const c = (S.counts[A.day] ??= {}); return c[k] ?? (k !== 'cash' && !A.expected[k] && c[k] !== null ? 0 : undefined); };
function countSays(k) {
  const v = counted(k), d = v - (S.A.closing?.expected ?? S.A.expected)[k];
  return v == null ? '<span class="mut">ยังไม่ได้นับ</span>' : d ? `<span class="text-error">${d < 0 ? 'ขาด' : 'เกิน'} ${B(Math.abs(d))}</span>` : '<span class="text-tertiary">ตรงกัน</span>';
}
function closeFoot() {
  const { A } = S;
  const future = A.day > S.D.today;
  const left = Object.keys(PAY).filter((k) => counted(k) == null);
  const off = Object.keys(PAY).filter((k) => counted(k) != null && counted(k) !== A.expected[k]);
  const owed = sum(A.therapists, (x) => Math.max(0, x.owed));
  const msg = A.closing ? 'ปิดยอดเรียบร้อย' : future ? 'ยังไม่ถึงวันนี้' : A.openCount ? `ยังมี ${A.openCount} งานที่ยังไม่จ่าย เก็บเงินหรือกดไม่มาก่อน` : left.length ? `ยังไม่ได้นับ ${left.map((k) => PAY[k]).join(', ')}` : off.length ? 'ยอดไม่ตรง ตรวจรายการก่อน หรือปิดโดยบันทึกส่วนต่างไว้' : 'ทุกช่องทางตรงกัน ปิดยอดได้เลย';
  return `<p class="text-label-lg">${msg}${owed > 0 && !A.closing ? `<br><span class="text-error">ค่ามือค้างจ่าย ${B(owed)} ถ้าจะจ่ายวันนี้ ให้จ่ายก่อนปิดยอด</span>` : ''}</p>${A.closing ? '' : btn('close', off.length && !left.length ? 'ปิดยอดพร้อมส่วนต่าง' : 'ปิดยอด', { c: 'p', i: 'lock', off: future || A.openCount || left.length })}`;
}
INPUTS.count = (v, el, notes) => {
  const k = el.dataset.id;
  if (k === 'cash' && !notes) { S.notes = {}; document.querySelectorAll('[data-i=note]').forEach((x) => { x.value = ''; }); }
  const n = v.replace(/\D/g, '');
  if (n !== v) el.value = n;
  (S.counts[S.A.day] ??= {})[k] = n === '' ? null : Number(n);
  $(`#cs-${k}`).innerHTML = countSays(k);
  $('#cfoot').innerHTML = closeFoot();
};

// นับเป็นใบ แล้วรวมใส่ช่องเงินสดให้
const NOTES = [1000, 500, 100, 50, 20, 1];
const notes = () => (S.notes?.day === S.A.day ? S.notes : (S.notes = { day: S.A.day }));
INPUTS.note = (v, el) => {
  const n = v.replace(/\D/g, '').slice(0, 5);
  if (n !== v) el.value = n;
  notes()[el.dataset.id] = n;
  const used = NOTES.filter((k) => notes()[k]), c = $('#cnt-cash');
  c.value = used.length ? sum(used, (k) => k * Number(notes()[k])) : '';
  $(`#nt-${el.dataset.id}`).textContent = n ? B(n * el.dataset.id) : '';
  INPUTS.count(c.value, c, true);
};

// ---------- รายจ่าย ----------
let sp = null;
function spend() {
  const x = sp;
  show({ sub: x.id ? 'แก้รายจ่าย' : `บันทึกรายจ่าย ${short(S.A.day)}`, title: 'จ่ายเงินค่าอะไร', size: 's', body: `<form id="expense" class="flex flex-col gap-4"><fieldset><legend class="text-label-lg mb-2">หมวด <b class="text-error">*</b></legend><div class="grid grid-cols-2 gap-2">${[...new Set([...CATS, ...(x.category ? [x.category] : [])])].map((c, i) => `<label class="opt"><input type="radio" name="category" id="ec${i}" value="${esc(c)}" ${x.category === c ? 'checked' : ''}>${esc(c)}</label>`).join('')}</div></fieldset>
    ${field('จำนวนเงิน (บาท) <b>*</b>', `<input name="amount" type="number" inputmode="numeric" min="1" step="1" value="${x.amount ?? ''}" placeholder="0" class="!text-[24px]">`)}${field('รายละเอียด (ไม่ใส่ก็ได้)', `<input name="title" maxlength="200" value="${esc(x.title)}" placeholder="เช่น ลูกประคบ 10 ลูก">`)}
    <fieldset><legend class="text-label-lg mb-2">จ่ายโดย <b class="text-error">*</b></legend><div class="grid grid-cols-3 gap-2">${[['cash', 'เงินสด'], ['promptpay', 'โอน'], ['card', 'บัตร']].map(([k, n]) => `<label class="opt"><input type="radio" name="method" id="em-${k}" value="${k}" ${x.method === k ? 'checked' : ''}>${n}</label>`).join('')}</div></fieldset></form>`,
    foot: `<button class="btn p w-full" form="expense">${ic('save')}บันทึก</button>` });
}
// งานและค่ามือของหมอนวดรายเดือน
let wk = null;
async function work(id, month) {
  const from = `${month}-01`;
  const r = await api('GET', `/therapists/${id}/jobs?from=${from}&to=${addDays(addMonths(from, 1), -1)}`);
  wk = { id: Number(id), from };
  const t = S.A?.therapists.find((x) => x.id === wk.id) || S.F?.therapists.find((x) => x.id === wk.id) || S.D.therapists.find((x) => x.id === wk.id);
  const earned = sum(r.jobs, (j) => j.commission);
  let d = '';
  show({ sub: 'งานและค่ามือ', title: `${esc(t.name)} (${esc(t.nick)})`, body: `<div class="flex items-center justify-between gap-2">${btn('workgo', 'เดือนก่อน', { v: -1, c: 'sm', i: 'chevron_left' })}<b class="text-title-md">${month_(from)}</b>${btn('workgo', 'เดือนถัดไป', { v: 1, c: 'sm', i: 'chevron_right', off: addMonths(from, 1) > S.D.today })}</div>
    <div class="grid grid-cols-3 gap-2 text-center gold p-3"><div><div class="mut">งาน</div><b class="num">${r.jobs.length}</b></div><div><div class="mut">ค่ามือ</div><b class="num">${B(earned)}</b></div><div><div class="mut">ค้างจ่าย</div><b class="num ${earned > r.paid ? 'text-error' : ''}">${B(earned - r.paid)}</b></div></div>
    <div class="card overflow-hidden">${r.jobs.map((j) => { const h = j.day === d ? '' : `<h3 class="px-4 py-2 bg-surface-container text-label-lg">${dateTH(j.day, { weekday: 'short', day: 'numeric', month: 'short' })}</h3>`; d = j.day; return `${h}<div class="px-4 py-3 flex justify-between gap-3 border-b border-outline-variant"><div class="min-w-0"><div class="text-label-lg">${esc(j.service_name)} (${j.minutes} นาที)</div><div class="mut">${T(j.start_min)} • ${esc(j.customer)} • ${j.pay_method === 'course' ? 'ตัดคอร์ส' : `ลูกค้าจ่าย ${B(j.net)}`}</div></div><div class="text-right"><div class="mut">ค่ามือ</div><b class="num">${B(j.commission)}</b></div></div>`; }).join('') || empty('เดือนนี้ยังไม่มีงาน')}</div>` });
}
const month_ = (d) => month(d, 'long');

Object.assign(ACTIONS, {
  flt: (id) => { S.flt = id; app.draw(); },
  mv: (id) => { S.mv = id; S.per = id === 'past' ? '1' : 'd'; if (id === 'close') S.step = null; scrollTo(0, 0); return app.load(); },
  step: (id) => { S.step = Number(id); app.draw(); $('#steps')?.scrollIntoView({ block: 'nearest' }); },
  gostep: (id) => { S.mv = 'close'; S.step = Number(id); app.draw(); scrollTo(0, 0); },
  exok: () => { (S.exOk ??= {})[S.A.day] = !S.exOk?.[S.A.day]; app.draw(); },
  bflt: (id) => { S.bf = id; app.draw(); },
  pick: () => {
    const l = S.D.jobs.filter((j) => j.status === 'in');
    show({ sub: 'แตะลูกค้าที่จะจ่ายเงิน', title: 'รับเงินจากใคร', size: 's', body: l.map((j) => `<button class="card p-4 text-left flex items-center justify-between gap-3 hover:bg-surface-container-low" data-a="collect" data-id="${j.id}"><span class="min-w-0"><b class="text-title-md">${esc(j.customer)}</b><br><span class="mut">${T(j.start_min)} • ${esc(j.service_name)} • ${esc(j.therapist)}</span></span><b class="num">${B(j.price)}</b></button>`).join('') || '<p class="text-body-lg">ตอนนี้ไม่มีงานที่รอเก็บเงิน งานที่จองไว้ต้องเช็คอินก่อน</p>' });
  },
  per: (id) => { S.per = id; return app.load(); },
  shift: (_, v) => { S.day = S.tab === 'money' && S.per !== 'd' ? addMonths(S.D.day, Number(v) * Number(S.per)) : addDays(S.D.day, Number(v)); return app.load(); },
  today: () => { S.day = null; return app.load(); },
  lookday: (id) => { S.day = id; S.per = 'd'; S.mv = 'day'; scrollTo(0, 0); return app.load(); },
  same: (id) => { const el = $(`#cnt-${id}`); el.value = S.A.expected[id]; INPUTS.count(el.value, el); },
  spend: (id) => { sp = id ? { ...S.A.expenses.find((x) => x.id === Number(id)) } : { title: '' }; spend(); },
  work: (id) => work(id, S.D.today.slice(0, 7)),
  workgo: (_, v) => work(wk.id, addMonths(wk.from, Number(v)).slice(0, 7)),
  goday: (id) => { S.day = id; S.per = S.per === '1' ? 'd' : '1'; if (S.per === 'd') S.mv = 'day'; scrollTo(0, 0); return app.load(); },
  payout: (id, from) => {
    const t = from ? S.A.backlog.find((v) => v.id === Number(id) && v.day === from) : S.A.therapists.find((v) => v.id === Number(id));
    show({ sub: `ค่ามืองานวันที่ ${short(from || S.A.day)}`, title: `จ่ายค่ามือ ${esc(t.name)}`, size: 's', body: `<div class="p-4 rounded-lg bg-secondary-container border border-shining-gold flex items-center justify-between"><span class="text-title-md">ค้างจ่าย</span><span class="font-mono text-headline-lg tabular-nums">${B(t.owed)}</span></div><p>บันทึกหลังจากจ่ายเงินให้หมอนวดแล้ว ปุ่มนี้ไม่ได้โอนเงินให้</p><div class="grid gap-2">${btn('payoutgo', 'จ่ายเงินสดแล้ว', { id, v: 'cash', c: 'p', i: 'payments' })}${btn('payoutgo', 'โอน PromptPay แล้ว', { id, v: 'promptpay', i: 'qr_code_2' })}</div>` });
    dlg.dataset.day = S.A.day; dlg.dataset.amount = t.owed; dlg.dataset.from = from || '';
  },
  payoutgo: (id, v) => act(() => api('POST', '/payouts', { day: dlg.dataset.day, ...(dlg.dataset.from && { forDay: dlg.dataset.from }), therapistId: Number(id), amount: Number(dlg.dataset.amount), method: v }), 'บันทึกการจ่ายค่ามือแล้ว'),
  del: (id, v) => {
    const r = S.A[v].find((q) => q.id === Number(id));
    confirmBox('ลบรายการนี้ไหม', `${esc(r.title || `ค่ามือ ${r.therapist}`)} ${B(r.amount)}`, 'ลบรายการ', () => act(() => api('DELETE', `/${v}/${id}`), 'ลบรายการแล้ว'), 'red');
  },
  float: () => show({ title: 'เงินทอนตั้งต้น', size: 's', body: `<form id="floatform" class="flex flex-col gap-3">${field('เงินสดในลิ้นชักตอนเปิดร้าน (บาท)', `<input name="amount" type="number" inputmode="numeric" min="0" step="1" value="${S.A.float}" required>`)}<p class="mut">ใช้กับวันนี้และวันถัดไป จนกว่าจะแก้อีกครั้ง</p></form>`, foot: '<button class="btn p" form="floatform">บันทึก</button>' }),
  close: () => {
    const { A } = S;
    const c = Object.fromEntries(Object.keys(PAY).map((k) => [k, counted(k)])), e = A.expected, d = A.day;
    const owed = sum(A.therapists, (x) => Math.max(0, x.owed));
    const parts = Object.keys(PAY).filter((k) => c[k] !== e[k]).map((k) => `${PAY[k]} ${c[k] < e[k] ? 'ขาด' : 'เกิน'} ${B(Math.abs(c[k] - e[k]))}`);
    confirmBox(`ปิดยอด ${dateTH(d, { day: 'numeric', month: 'short' })}`, `${parts.length ? `<b class="text-error">ยอดไม่ตรง: ${parts.join(', ')}</b>` : 'ทุกช่องทางตรงกัน'}${owed ? `<br>ค่ามือค้างจ่าย ${B(owed)} จะไปขึ้นเป็นยอดค้างของวันถัดไป` : ''}<br>ปิดแล้วจะแก้รายการของวันนั้นไม่ได้ จนกว่าเจ้าของร้านจะเปิดยอด${parts.length ? `<label class="fld mt-4"><span>หมายเหตุ (ไม่ใส่ก็ได้)</span><input id="cnote" maxlength="300" placeholder="เช่น ทอนเงินผิด"></label>` : ''}`, 'ปิดยอด', () => { const note = $('#cnote')?.value || ''; return act(() => api('POST', '/close', { day: d, counted: c, expected: e, note }), 'ปิดยอดแล้ว'); });
  },
  reopen: () => confirmBox('เปิดยอดเพื่อแก้ไหม', 'ผลการปิดยอดของวันนี้จะถูกยกเลิก และต้องปิดยอดใหม่หลังแก้เสร็จ', 'เปิดยอด', () => { S.counts[S.A.day] = { ...S.A.closing.counted }; return act(() => api('DELETE', `/close?day=${S.A.day}`), 'เปิดยอดแล้ว'); }),
});
CHANGES.day = (v) => { if (v) { S.day = v; app.load().catch((e) => toast(e.message)); } };
FORMS.expense = (f) => {
  if (!f.category) return fail('เลือกหมวดก่อน');
  if (!(Number(f.amount) > 0)) return fail('ใส่จำนวนเงินก่อน');
  if (!f.method) return fail('เลือกว่าจ่ายด้วยอะไร');
  const b = { title: f.title.trim() || f.category, category: f.category, amount: Number(f.amount), method: f.method };
  return act(() => (sp.id ? api('PUT', `/expenses/${sp.id}`, b) : api('POST', '/expenses', { ...b, day: S.A.day })), `บันทึกรายจ่าย ${B(b.amount)} แล้ว`);
};
FORMS.floatform = (f) => act(() => api('PUT', '/float', { day: S.A.day, amount: Number(f.amount) }), 'บันทึกเงินทอนแล้ว');
