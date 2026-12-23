import { addDays, dayMonth, formatDate } from './format';

export interface FlowRow { day: string; revenue: number; commission: number; expense: number }
export interface Point { label: string; income: number; outgo: number }

/** รวมรายวันเป็นรายเดือน */
export function byMonth(rows: FlowRow[]): FlowRow[] {
  const months = new Map<string, FlowRow>();
  for (const r of rows) {
    const day = `${r.day.slice(0, 7)}-01`, m = months.get(day) ?? { day, revenue: 0, commission: 0, expense: 0 };
    months.set(day, { day, revenue: m.revenue + r.revenue, commission: m.commission + r.commission, expense: m.expense + r.expense });
  }
  return [...months.values()];
}
/** วันที่ไม่มีรายการต้องเห็นเป็นช่องว่าง ไม่ใช่หายไป */
export function fillDays(rows: FlowRow[]): FlowRow[] {
  const at = new Map(rows.map((r) => [r.day, r])), all: FlowRow[] = [];
  if (rows.length) for (let d = rows[0].day; d <= rows.at(-1)!.day; d = addDays(d, 1)) all.push(at.get(d) ?? { day: d, revenue: 0, commission: 0, expense: 0 });
  return all;
}
export const toPoints = (rows: FlowRow[], daily: boolean, today: string): Point[] => (daily ? fillDays(rows) : rows).map((r) => ({
  label: !daily ? formatDate(r.day, { month: 'short', year: '2-digit' }) : r.day === today ? 'วันนี้' : dayMonth(r.day), income: r.revenue, outgo: r.commission + r.expense,
}));
/** ค่าสูงสุดของแกนที่เป็นเลขกลมๆ */
export function niceMax(top: number) {
  const unit = 10 ** Math.floor(Math.log10(Math.max(1, top)));
  return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((x) => x * unit).find((x) => x >= top)!;
}
