import { GENDER_LABEL } from './constants';
import type { Gender } from '../types';

/** 875 → "14:35" */
export const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
/** 215 → "3 ชม. 35 นาที" */
export const duration = (m: number) => [m >= 60 && `${Math.floor(m / 60)} ชม.`, (m % 60 || m < 60) && `${m % 60} นาที`].filter(Boolean).join(' ');
export const baht = (n: number) => `${n < 0 ? '-' : ''}฿${Math.abs(n).toLocaleString('en-US')}`;
export const sum = <T,>(list: T[], pick: (x: T) => number) => list.reduce((total, x) => total + pick(x), 0);

export const formatDate = (d: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('th-TH-u-ca-gregory', { ...o, timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`));
export const shortDate = (d: string) => formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' });
export const dayMonth = (d: string) => formatDate(d, { day: 'numeric', month: 'short' });
export const monthYear = (d: string, month: 'short' | 'long' = 'short') => formatDate(d, { month, year: 'numeric' });
/** เวลาจริงของเหตุการณ์ แสดงตามเวลาไทยเสมอ */
export const timestamp = (iso: string) => new Intl.DateTimeFormat('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' }).format(new Date(iso));

const shift = (d: string, change: (x: Date) => void) => { const x = new Date(`${d}T00:00:00Z`); change(x); return x.toISOString().slice(0, 10); };
export const addDays = (d: string, n: number) => shift(d, (x) => x.setUTCDate(x.getUTCDate() + n));
/** วันที่ 1 ของเดือนที่ห่างไป n เดือน */
export const addMonths = (d: string, n: number) => shift(`${d.slice(0, 7)}-01`, (x) => x.setUTCMonth(x.getUTCMonth() + n));

export const demographics = (x: { gender: Gender; age: number | null; country: string | null }) =>
  [GENDER_LABEL[x.gender], x.age && `${x.age} ปี`, x.country].filter(Boolean).join(' • ');
/** เบอร์ที่พิมพ์ไม่ครบ ส่วน Line ID หรืออีเมลไม่ตรวจ */
export const isPartialPhone = (v: string) => { const n = v.replace(/\D/g, '').length; return n > 0 && n < 9 && !/[a-zก-๙_.@]/i.test(v); };
export const numberOrNull = (v: string) => (v === '' ? null : Number(v));
export const coursesText = (courses: { package: string; remaining: number }[]) => courses.map((c) => `${c.package} เหลือ ${c.remaining} ครั้ง`).join(' • ');
