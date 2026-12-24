import type { Clock } from '../lib/dates.ts';
import type { Db } from '../lib/db.ts';
import { CLOSE } from './queue.ts';

/** ข้ามวันแล้วยังไม่ตอกออก ใส่เวลาร้านปิดให้ หรือเวลาจบงานสุดท้ายถ้าช้ากว่า คืนจำนวนรายการที่ตอกให้ */
export const autoLeave = (db: Db, today: string) => db.$transaction(async (tx) => {
  const rows = await tx.$queryRaw<{ day: string; therapistId: string; at: number }[]>`UPDATE attendance a SET auto_left = true,
      left_at = greatest(${CLOSE}::int, a.arrived, (SELECT max(j.end_min) FROM jobs j WHERE j.day = a.day AND j.therapist_id = a.therapist_id AND j.status IN ('in', 'paid')))
    WHERE a.left_at IS NULL AND a.day < ${today}::date RETURNING a.day::text AS day, a.therapist_id AS "therapistId", a.left_at AS at`;
  await tx.audit.createMany({ data: rows.map((detail) => ({ action: 'attendance.auto', detail })) });
  return rows.length;
});

/** ทำตอนเปิดเซิร์ฟเวอร์และทุกครั้งที่ขึ้นวันใหม่ ถ้าทำไม่สำเร็จจะลองใหม่ในนาทีถัดไป คืนฟังก์ชันสำหรับหยุด */
export function startAutoLeave(db: Db, clock: Clock) {
  let done = '', busy = false;
  const run = async () => {
    const { day } = clock();
    if (busy || day === done) return;
    busy = true;
    try { await autoLeave(db, day); done = day; } catch (e) { console.error('Auto clock-out failed', e); } finally { busy = false; }
  };
  void run();
  const timer = setInterval(run, 60_000);
  return () => clearInterval(timer);
}
