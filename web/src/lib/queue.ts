import { time } from './format';
import type { Day, Job, Therapist } from '../types';

/** หมอนวดหนึ่งคนในตารางคิว */
export interface QueueRow { therapist: Therapist; count: number; off: boolean; jobs: Job[]; current?: Job }
/** คนที่อยู่ในคิวตอนนี้: wait = ว่างในอีกกี่นาที, room = รับงานได้นานสุดกี่นาทีก่อนถึงคิวจอง */
export interface InLine extends QueueRow { no: number; wait: number; room: number; booked?: Job; says: string }
export interface Todo { job: Job; urgent: boolean; says: string }

export const queueRows = (d: Day): QueueRow[] => d.ranking.map((r) => {
  const jobs = d.jobs.filter((j) => j.therapist_id === r.id);
  return { therapist: d.therapists.find((t) => t.id === r.id)!, count: r.n, off: r.off, jobs, current: jobs.find((j) => j.status === 'in') };
});

/** แถวในตารางเรียงตามเวลาถึงร้าน คนที่ยังไม่มาหรือกลับแล้วอยู่ท้าย ส่วน no คือลำดับคิวจริงตามกติกา */
export const byCheckIn = (rows: QueueRow[]) => {
  let no = 0;
  return rows.map((row) => ({ row, no: row.off ? null : ++no }))
    .sort((a, b) => Number(a.row.off) - Number(b.row.off) || (a.row.therapist.arrived ?? 9999) - (b.row.therapist.arrived ?? 9999));
};

/** ใครคิวถัดไป และถ้าลูกค้าเป็นผู้หญิงใครคือหมอหญิงคนถัดไป */
export function nextUp(d: Day, rows: QueueRow[]) {
  const shortest = Math.min(...d.services.map((s) => s.minutes));
  const line: InLine[] = rows.filter((r) => !r.off).map((r, i) => {
    const wait = r.current ? Math.max(1, r.current.end_min - d.clock) : 0;
    const booked = r.jobs.find((j) => j.status === 'pend');
    const room = booked ? booked.start_min - d.clock - wait : 999;
    const says = room < shortest ? `มีคิว ${time(booked!.start_min)}` : !wait ? 'ว่างพร้อมรับงาน' : r.current!.end_min <= d.clock ? 'รอเก็บเงินงานก่อน' : `ว่างอีก ${wait} นาที`;
    return { ...r, no: i + 1, wait, booked, room, says };
  });
  // มีคิวจองใกล้จนรับโปรแกรมสั้นสุดไม่ได้ ไม่นับเป็นคิวถัดไป
  const ready = line.filter((r) => r.wait <= 10 && r.room >= shortest);
  const first = ready[0] as InLine | undefined;
  return { line, first, woman: first?.therapist.gender === 'M' ? ready.find((r) => r.therapist.gender === 'F') : undefined };
}

/** งานที่ Reception ต้องทำต่อ เรียงตามเวลา */
export const todoList = (d: Day): Todo[] => d.jobs.flatMap((job) => {
  if (job.status === 'in' && job.end_min - d.clock <= 10) {
    const left = job.end_min - d.clock;
    return [{ job, at: job.end_min, urgent: left < 0, says: left < 0 ? `เกินเวลา ${-left} นาที` : left === 0 ? 'ครบเวลาแล้ว' : `เสร็จในอีก ${left} นาที` }];
  }
  if (job.status !== 'pend') return [];
  const late = d.clock - job.start_min;
  return [{ job, at: job.start_min, urgent: late > 0, says: job.here_min != null ? `มาถึงแล้ว ${time(job.here_min)}` : late > 0 ? `เลยเวลานัด ${late} นาที` : `นัด ${time(job.start_min)}` }];
}).sort((a, b) => a.at - b.at);
