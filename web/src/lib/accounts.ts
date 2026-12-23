import { METHODS } from './constants';
import { addDays, addMonths, sum } from './format';
import type { Accounts, Method, PeriodRow } from '../types';

/** ช่วงเวลาที่ดูย้อนหลัง นับเป็นจำนวนเดือน */
export type Span = '1' | '3' | '6' | '12' | 'all';
export const SPANS: [Span, string][] = [['1', '1 เดือน'], ['3', '3 เดือน'], ['6', '6 เดือน'], ['12', '1 ปี'], ['all', 'ตลอดชีพ']];
export interface Range { from: string; to: string }

export const profitOf = (x: { revenue: number; commission: number; expense: number }) => x.revenue - x.commission - x.expense;
export const totals = (rows: Pick<PeriodRow, 'revenue' | 'commission' | 'expense'>[]) => ({ revenue: sum(rows, (r) => r.revenue), commission: sum(rows, (r) => r.commission), expense: sum(rows, (r) => r.expense) });

export function rangeOf(day: string, span: Span): Range & { by: 'day' | 'month' } {
  if (span === 'all') return { from: '2020-01-01', to: '2099-12-31', by: 'month' };
  const n = Number(span);
  return { from: addMonths(day, 1 - n), to: addDays(addMonths(day, 1), -1), by: n === 1 ? 'day' : 'month' };
}
/** ช่วงก่อนหน้าที่จำนวนวันเท่ากัน ไม่เอาครึ่งเดือนไปเทียบทั้งเดือน */
export function previousRange(r: Range, span: Span, today: string): Range | null {
  if (span === 'all') return null;
  const n = Number(span), from = addMonths(r.from, -n);
  if (today >= r.to || today < r.from) return { from, to: addDays(r.from, -1) };
  const month = addMonths(today, -n), to = addDays(month, Number(today.slice(8)) - 1), last = addDays(addMonths(month, 1), -1);
  return { from, to: to < last ? to : last };
}

/** ยอดที่นับได้: undefined = ยังไม่แตะ, null = ลบทิ้ง */
export type Counts = Partial<Record<Method, number | null>>;
export type Notes = Record<number, string>;
export const NOTE_VALUES = [1000, 500, 100, 50, 20, 1];
/** รวมแบงก์และเหรียญ คืน null ถ้ายังไม่ได้ใส่อะไรเลย */
export const notesTotal = (n: Notes) => { const used = NOTE_VALUES.filter((v) => n[v]); return used.length ? sum(used, (v) => v * Number(n[v])) : null; };

/** ช่องทางที่วันนั้นไม่มีเงินเข้า ถือว่านับได้ 0 ให้เลย ยกเว้นเงินสดที่ต้องนับเสมอ */
export function countedOf(a: Accounts, counts: Counts, m: Method): number | null {
  if (a.closing) return a.closing.counted[m];
  return counts[m] ?? (m !== 'cash' && !a.expected[m] && counts[m] !== null ? 0 : null);
}
export function countSummary(a: Accounts, counts: Counts) {
  const got = METHODS.map((m) => ({ m, n: countedOf(a, counts, m) }));
  return { missing: got.filter((x) => x.n == null).map((x) => x.m), off: got.filter((x) => x.n != null && x.n !== a.expected[x.m]).map((x) => ({ m: x.m, diff: x.n! - a.expected[x.m] })) };
}
export const owedTotal = (a: Accounts) => sum(a.therapists, (t) => Math.max(0, t.owed));
