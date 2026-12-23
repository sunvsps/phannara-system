import type { Range } from './accounts';
import { addDays, addMonths, baht, shortDate, time } from './format';
import type { ReportColumn } from '../types';

export const REPORTS: [key: string, label: string, icon: string][] = [['profit', 'กำไรรายวัน', 'trending_up'], ['jobs', 'รายรับทุกงาน', 'receipt'], ['expenses', 'รายจ่าย', 'receipt_long'], ['therapists', 'ค่ามือหมอนวด', 'diversity_3'], ['programs', 'โปรแกรมขายดี', 'spa'], ['customers', 'ลูกค้า', 'person_search'], ['methods', 'ช่องทางรับเงิน', 'payments'], ['courses', 'ขายคอร์ส', 'card_membership'], ['closings', 'เงินขาด / เกิน', 'balance']];

export const PRESETS: [key: string, label: string, range: (today: string) => Range][] = [
  ['today', 'วันนี้', (t) => ({ from: t, to: t })], ['week', '7 วัน', (t) => ({ from: addDays(t, -6), to: t })], ['month', 'เดือนนี้', (t) => ({ from: addMonths(t, 0), to: t })],
  ['last', 'เดือนที่แล้ว', (t) => ({ from: addMonths(t, -1), to: addDays(addMonths(t, 0), -1) })], ['quarter', '3 เดือน', (t) => ({ from: addMonths(t, -2), to: t })], ['half', '6 เดือน', (t) => ({ from: addMonths(t, -5), to: t })], ['year', 'ปีนี้', (t) => ({ from: `${t.slice(0, 4)}-01-01`, to: t })],
];
const isDate = (v: string | null): v is string => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '');
/** ช่วงวันที่ของรายงานจาก URL: from/to ที่เลือกเอง หรือปุ่มลัด (ปกติ = เดือนนี้) */
export function reportRange(p: URLSearchParams, today: string): Range & { preset: string | null } {
  const from = p.get('from'), to = p.get('to');
  if (isDate(from) && isDate(to)) return { from, to, preset: null };
  const [preset, , range] = PRESETS.find(([k]) => k === p.get('range')) ?? PRESETS[2];
  return { ...range(today), preset };
}

export const isNumeric = (c: ReportColumn) => c.t === 'money' || c.t === 'int';
export const formatCell = (c: ReportColumn, v: string | number) => (c.t === 'money' ? baht(Number(v)) : c.t === 'int' ? Number(v).toLocaleString('en-US') : c.t === 'day' ? shortDate(String(v)) : c.t === 'time' ? time(Number(v)) : String(v));
