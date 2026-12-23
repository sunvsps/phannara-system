// กราฟเงินเข้าออก และรายงานที่ส่งออกเป็น Excel
import { $, ACTIONS, B, CHANGES, S, T, addDays, addMonths, api, app, btn, dateTH, empty, esc, fail, h2, ic, opts, short, sum, toast } from './lib.js';

// ---------- กราฟแท่ง: rows เรียงเก่าไปใหม่ [{ day, revenue, commission, expense }] ----------
let points = [];
export function chart(rows, byDay) {
  if (rows.length < 2) return '';
  if (byDay) { // วันที่ไม่มีรายการต้องเห็นเป็นช่องว่าง ไม่ใช่หายไป
    const at = Object.fromEntries(rows.map((r) => [r.day, r])), all = [];
    for (let d = rows[0].day; d <= rows.at(-1).day; d = addDays(d, 1)) all.push(at[d] || { day: d, revenue: 0, commission: 0, expense: 0 });
    rows = all;
  }
  points = rows.map((r) => ({ k: byDay ? (r.day === S.D.today ? 'วันนี้' : dateTH(r.day, { day: 'numeric', month: 'short' })) : dateTH(r.day, { month: 'short', year: '2-digit' }), r: r.revenue, o: r.commission + r.expense }));
  const phone = innerWidth < 640, w = phone ? 380 : 760, h = 230, l = 44, foot = 24, plot = h - foot - 14, step = (w - l) / points.length;
  const top = Math.max(1, ...points.map((p) => Math.max(p.r, p.o))), e = 10 ** Math.floor(Math.log10(top)), max = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((x) => x * e).find((x) => x >= top);
  const y = (v) => 14 + plot * (1 - v / max), bw = Math.max(2, Math.min(20, (step - Math.min(8, step / 3)) / 2)), lab = (v) => (v >= 1000 ? `${v / 1000}k` : v);
  const bar = (x, v, c) => { const H = plot * v / max, r = Math.min(4, H, bw / 2); return v > 0 ? `<path fill="${c}" d="M${x} ${h - foot}v${-(H - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${H - r}z"/>` : ''; };
  const every = Math.ceil(points.length / (phone ? 6 : 15));
  return `<div class="flex flex-wrap items-center justify-between gap-2"><span>ร้านเหลือช่วงนี้ <b class="num !text-[20px]">${B(sum(points, (p) => p.r - p.o))}</b></span><span class="flex gap-4 text-label-lg"><span class="inline-flex items-center gap-1.5"><i class="w-3 h-3 rounded-sm" style="background:#137C52"></i>เงินเข้า</span><span class="inline-flex items-center gap-1.5"><i class="w-3 h-3 rounded-sm" style="background:#C27A1E"></i>เงินออก</span></span></div>
  <div class="chart relative"><svg viewBox="0 0 ${w} ${h}" class="block w-full h-auto" role="group" aria-label="กราฟเงินเข้าและเงินออก">${[0, 0.5, 1].map((q) => `<line x1="${l}" x2="${w}" y1="${y(max * q)}" y2="${y(max * q)}" stroke="#E6D9C4"/><text x="${l - 6}" y="${y(max * q) + 4}" text-anchor="end">${lab(max * q)}</text>`).join('')}${points.map((p, i) => {
    const c = l + step * (i + 0.5);
    return `${bar(c - bw - 1, p.r, '#137C52')}${bar(c + 1, p.o, '#C27A1E')}${(points.length - 1 - i) % every ? '' : `<text x="${c}" y="${h - 6}" text-anchor="middle">${p.k}</text>`}<rect class="hit" tabindex="0" data-n="${i}" x="${l + step * i}" y="0" width="${step}" height="${h - foot}" aria-label="${p.k} เงินเข้า ${B(p.r)} เงินออก ${B(p.o)} เหลือ ${B(p.r - p.o)}"/>`;
  }).join('')}</svg><div id="tip" class="tip"></div></div><p class="mut">เงินออก = ค่ามือหมอนวด + รายจ่ายร้าน</p>`;
}
const tip = (e) => {
  const t = $('#tip');
  if (!t) return;
  const r = e.target.closest?.('.hit');
  if (!r) { t.style.opacity = 0; return; }
  const p = points[r.dataset.n], box = t.parentNode.getBoundingClientRect(), q = r.getBoundingClientRect();
  t.innerHTML = `<b>${p.k}</b><br>เงินเข้า ${B(p.r)}<br>เงินออก ${B(p.o)}<br>เหลือ ${B(p.r - p.o)}`;
  t.style.left = `${Math.max(0, Math.min(box.width - t.offsetWidth, q.left - box.left + q.width / 2 - t.offsetWidth / 2))}px`;
  t.style.opacity = 1;
};
document.addEventListener('pointerover', tip);
document.addEventListener('focusin', tip);
let wide = innerWidth >= 640;
addEventListener('resize', () => { if (wide !== innerWidth >= 640) { wide = !wide; if ($('.chart')) app.draw(); } });

// ---------- รายงาน ----------
const LIST = [['profit', 'กำไรรายวัน', 'trending_up'], ['jobs', 'รายรับทุกงาน', 'receipt'], ['expenses', 'รายจ่าย', 'receipt_long'], ['therapists', 'ค่ามือหมอนวด', 'diversity_3'], ['programs', 'โปรแกรมขายดี', 'spa'], ['customers', 'ลูกค้า', 'person_search'], ['methods', 'ช่องทางรับเงิน', 'payments'], ['courses', 'ขายคอร์ส', 'card_membership'], ['closings', 'เงินขาด / เกิน', 'balance']];
const PRE = {
  today: ['วันนี้', (t) => [t, t]], week: ['7 วัน', (t) => [addDays(t, -6), t]], month: ['เดือนนี้', (t) => [addMonths(t, 0), t]],
  last: ['เดือนที่แล้ว', (t) => [addMonths(t, -1), addDays(addMonths(t, 0), -1)]], q: ['3 เดือน', (t) => [addMonths(t, -2), t]], h: ['6 เดือน', (t) => [addMonths(t, -5), t]], year: ['ปีนี้', (t) => [`${t.slice(0, 4)}-01-01`, t]],
};
const state = () => (S.rp ??= { key: 'profit', pre: 'month' });
const span = (t) => (state().pre ? PRE[S.rp.pre][1](t) : [S.rp.from, S.rp.to]);
export const loadReport = async (d) => {
  const { key } = state(), [from, to] = span(d.today);
  S.R = { ...(await api('GET', `/reports/${key}?from=${from}&to=${to}`)), from, to };
};
const LIMIT = 200;
export function reportPage() {
  const { R } = S, rp = state();
  const show = (c, v) => (v == null || v === '' ? '<span class="mut">-</span>' : c.t === 'money' ? B(v) : c.t === 'int' ? v.toLocaleString('en-US') : c.t === 'day' ? short(v) : c.t === 'time' ? T(v) : esc(v));
  const right = (c) => (['money', 'int'].includes(c.t) ? 'text-right num' : 'whitespace-nowrap');
  let graph = '';
  if (R.key === 'profit') {
    let rows = R.rows, byDay = true;
    if (rows.length && Date.parse(rows.at(-1).day) - Date.parse(rows[0].day) > 31 * 864e5) {
      byDay = false;
      const m = {};
      rows.forEach((r) => { const k = `${r.day.slice(0, 7)}-01`; m[k] ??= { day: k, revenue: 0, commission: 0, expense: 0 }; for (const f of ['revenue', 'commission', 'expense']) m[k][f] += r[f]; });
      rows = Object.values(m);
    }
    const g = chart(rows, byDay);
    if (g) graph = `<section class="card p-4 flex flex-col gap-3">${h2('bar_chart', 'เงินเข้า เงินออก', byDay ? 'รายวัน' : 'รายเดือน')}${g}</section>`;
  }
  const range = R.from === R.to ? short(R.from) : `${short(R.from)} – ${short(R.to)}`;
  const rows = R.key === 'profit' ? [...R.rows].reverse() : R.rows;
  return `<section class="gold p-3 sm:p-4 flex flex-col gap-3"><div class="flex flex-wrap gap-1.5">${Object.entries(PRE).map(([k, [n]]) => btn('rpre', n, { id: k, c: `sm ${rp.pre === k ? 'on' : ''}` })).join('')}</div>
    <div class="flex flex-wrap items-center gap-2"><label class="inline-flex items-center gap-2 text-label-lg">ตั้งแต่<input type="date" id="rfrom" data-c="rfrom" max="${R.to}" value="${R.from}" class="!w-[160px]"></label><label class="inline-flex items-center gap-2 text-label-lg">ถึง<input type="date" id="rto" data-c="rto" min="${R.from}" value="${R.to}" class="!w-[160px]"></label>${btn('rexport', 'Excel ทุกรายงาน', { id: 'all', i: 'folder_zip', c: 'g max-sm:w-full sm:ml-auto' })}</div></section>
  <div class="sm:hidden">${`<select data-c="rkey" id="rkey" aria-label="เลือกรายงาน">${opts(LIST.map(([k, n]) => [k, n]), rp.key)}</select>`}</div>
  <div class="hidden sm:flex flex-wrap gap-2" role="group" aria-label="เลือกรายงาน">${LIST.map(([k, n, i]) => btn('rkey', n, { id: k, i, c: rp.key === k ? 'on' : '' })).join('')}</div>
  ${graph}<section class="card overflow-hidden"><div class="p-4 flex flex-wrap items-center justify-between gap-3">${h2('table_view', R.title, `${range} • ${R.rows.length.toLocaleString('en-US')} แถว`)}${btn('rexport', 'ดาวน์โหลด Excel', { id: R.key, i: 'download', c: 'p max-sm:w-full' })}</div>
  ${R.rows.length ? `<div class="overflow-x-auto" tabindex="0" role="region" aria-label="ตาราง${R.title} เลื่อนซ้ายขวาได้"><table class="w-full text-body-md"><thead class="thead"><tr>${R.cols.map((c) => `<th class="p-3 font-semibold whitespace-nowrap ${c.t === 'money' || c.t === 'int' ? 'text-right' : 'text-left'}">${c.h}</th>`).join('')}</tr></thead>
    <tbody>${rows.slice(0, LIMIT).map((r) => `<tr class="border-b border-outline-variant">${R.cols.map((c) => `<td class="p-3 ${right(c)} ${r[c.k] < 0 ? 'text-error' : ''}">${show(c, r[c.k])}</td>`).join('')}</tr>`).join('')}</tbody>
    ${R.cols.some((c) => c.sum) ? `<tfoot class="bg-secondary-container font-bold"><tr>${R.cols.map((c, i) => `<td class="p-3 ${right(c)}">${c.sum ? show(c, sum(R.rows, (r) => r[c.k] || 0)) : i ? '' : 'รวม'}</td>`).join('')}</tr></tfoot>` : ''}</table></div>${rows.length > LIMIT ? `<p class="p-4 mut">แสดง ${LIMIT} แถวแรก ยอดรวมคิดจากทุกแถว ดูครบได้ในไฟล์ Excel</p>` : ''}` : empty('ไม่มีข้อมูลในช่วงนี้')}</section>`;
}
const go = (o) => { S.rp = { ...state(), ...o }; return app.load(); };
Object.assign(ACTIONS, {
  rpre: (id) => go({ pre: id }),
  rkey: (id) => go({ key: id }),
  rexport: async (id) => {
    const r = await fetch(`/api/export/${id}?from=${S.R.from}&to=${S.R.to}`);
    if (!r.ok) return fail((await r.json().catch(() => ({}))).error || 'สร้างไฟล์ไม่สำเร็จ กรุณาลองใหม่');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await r.blob());
    a.download = decodeURIComponent(r.headers.get('Content-Disposition').split("UTF-8''")[1]);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast(`ดาวน์โหลด ${a.download} แล้ว`);
  },
});
CHANGES.rkey = (v) => go({ key: v }).catch(fail);
CHANGES.rfrom = (v) => v && go({ pre: null, from: v, to: v > S.R.to ? v : S.R.to }).catch(fail);
CHANGES.rto = (v) => v && go({ pre: null, from: v < S.R.from ? v : S.R.from, to: v }).catch(fail);
