import type { AlertRow, Day, Job } from '../types';
import { baht, shortDate, time } from './format';

/** เลยเวลานัดกี่นาทีจึงเตือน */
export const LATE_AFTER = 5;
const MAX_LINES = 4;

const lines = (list: string[]) => [...list.slice(0, MAX_LINES), ...(list.length > MAX_LINES ? [`และอีก ${list.length - MAX_LINES} รายการ`] : [])].join('\n');
const where = (j: Job) => `${j.customer} • ${j.therapist} • ${j.bed}`;

export interface Due { key: string; kind: 'end' | 'late'; job: Job }
/** งานที่ถึงเวลาต้องเตือน key มีเวลาอยู่ด้วย เลื่อนเวลาแล้วจึงเตือนใหม่ได้ */
export function dueJobs(d: Day): Due[] {
  if (d.day !== d.today) return [];
  return d.jobs.flatMap((job): Due[] => {
    if (job.status === 'in' && job.end_min <= d.clock) return [{ key: `end:${job.id}:${job.end_min}`, kind: 'end', job }];
    if (job.status === 'pend' && job.here_min == null && d.clock - job.start_min >= LATE_AFTER) return [{ key: `late:${job.id}:${job.start_min}`, kind: 'late', job }];
    return [];
  });
}
/** รวมงานแบบเดียวกันเป็นแจ้งเตือนเดียว */
export function dueTexts(due: Due[]) {
  const text = (kind: Due['kind'], title: string, line: (j: Job) => string) => {
    const jobs = due.filter((x) => x.kind === kind).map((x) => x.job);
    return jobs.length ? [`${title}${jobs.length > 1 ? ` ${jobs.length} คน` : ''}\n${lines(jobs.map(line))}`] : [];
  };
  return [...text('end', 'นวดครบเวลาแล้ว', where), ...text('late', 'ลูกค้าเลยเวลานัด ยังไม่เช็คอิน', (j) => `${time(j.start_min)} ${where(j)}`)];
}

const TITLE: Record<string, string> = { 'job.create': 'ลงคิวใหม่', 'job.cancel': 'ยกเลิกคิว', 'job.edit': 'แก้ไขคิว', 'job.pay': 'เก็บเงินแล้ว', 'job.editPay': 'แก้การรับเงิน', 'job.undoPay': 'แก้กลับเป็นยังไม่จ่าย', 'day.close': 'ปิดยอดแล้ว', 'day.reopen': 'เปิดยอดให้แก้ไขได้แล้ว' };
const did = (r: AlertRow) => (r.action === 'job.create' && r.source === 'walkin' ? 'รับลูกค้า Walk-in' : TITLE[r.action] ?? '');
const about = (r: AlertRow, today: string) => [
  r.customer && `${r.customer} ${time(r.start_min ?? 0)} กับ ${r.therapist}`, r.net != null && baht(r.net), r.day && (r.day !== today || !r.customer) && `วันที่ ${shortDate(r.day)}`,
].filter(Boolean).join(' • ');

/** สิ่งที่คนอื่นทำ หลายรายการรวมเป็นแจ้งเตือนเดียว */
export function remoteText(rows: AlertRow[], today: string) {
  if (!rows.length) return null;
  if (rows.length === 1) return `${rows[0].user ?? 'ระบบ'} ${did(rows[0])}\n${about(rows[0], today)}`;
  return `มี ${rows.length} รายการใหม่จากเครื่องอื่น\n${lines(rows.map((r) => `${did(r)}: ${about(r, today)}`))}`;
}
