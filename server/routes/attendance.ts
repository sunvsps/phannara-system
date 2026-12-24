// ตอกบัตรเข้าและออกงานของหมอนวด เวลาเข้าใช้เรียงคิวของวันด้วย
import type { App, Context } from '../context.ts';
import { date, hhmm, ymd } from '../lib/dates.ts';
import type { Tx } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';
import { day, id, minute, nullable, obj, Type } from '../lib/schema.ts';
import { log } from '../services/audit.ts';
import { lockDay } from '../services/store.ts';

const punch = obj({ therapistId: id, action: Type.Enum(['arrive', 'leave', 'back', 'undo']) });
const fixed = obj({ day, therapistId: id, arrived: minute, left_at: nullable(minute) });

export default function attendanceRoutes(app: App, { db, clock, store, auth, owner }: Context) {
  /** หมอกลับบ้านหลังเจ้าของร้านปิดยอดได้ เวลาเข้าออกไม่เกี่ยวกับเงิน จึงไม่ล็อกตามการปิดยอด */
  const anytime = <T>(d: string, work: (tx: Tx) => Promise<T>) => db.$transaction(async (tx) => { await lockDay(tx, d); return work(tx); });
  const count = (tx: Tx, d: string, therapist_id: string, status: string[]) => tx.job.count({ where: { day: date(d), therapist_id, status: { in: status } } });

  app.put('/api/attendance', { preHandler: auth, schema: { body: punch } }, async (req) => {
    const now = clock(), { therapistId, action } = req.body;
    const who = { day: date(now.day), therapist_id: therapistId };
    const run = action === 'leave' || action === 'back' ? anytime : store.change;
    return run(now.day, async (tx) => {
      if (action === 'arrive') await tx.attendance.createMany({ data: { ...who, arrived: now.min }, skipDuplicates: true });
      if (action === 'leave') {
        if (await count(tx, now.day, therapistId, ['pend', 'in'])) throw new AppError(409, 'ยังมีคิวค้างอยู่ จัดการคิวก่อนลงเวลากลับ');
        await tx.attendance.updateMany({ where: who, data: { left_at: now.min } });
      }
      if (action === 'back') await tx.attendance.updateMany({ where: who, data: { left_at: null } });
      if (action === 'undo') {
        if (await count(tx, now.day, therapistId, ['in', 'paid'])) throw new AppError(409, 'รับงานไปแล้ว จึงยกเลิกเวลาไม่ได้');
        await tx.attendance.deleteMany({ where: who });
      }
      await log(tx, req, `attendance.${action}`, { day: now.day, therapistId, at: now.min });
      return { ok: true };
    });
  });

  app.get('/api/attendance', { preHandler: owner, schema: { querystring: obj({ month: Type.String({ pattern: '^20[0-9]{2}-(0[1-9]|1[0-2])$' }) }) } }, async (req) => {
    const from = date(`${req.query.month}-01`), to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 1);
    const rows = await db.attendance.findMany({ where: { day: { gte: from, lt: to } }, orderBy: [{ day: 'desc' }, { arrived: 'asc' }], include: { therapist: { select: { name: true, nick: true } } } });
    const therapists = await db.therapist.findMany({ where: { active: true }, orderBy: { sort: 'asc' }, select: { id: true, name: true, nick: true } });
    return { month: req.query.month, therapists, rows: rows.map(({ therapist, day: d, ...r }) => ({ ...r, ...therapist, day: typeof d === 'string' ? d : ymd(d) })) };
  });

  /** เจ้าของร้านแก้เวลาที่ลืมตอกหรือตอกผิด ย้อนหลังได้ */
  app.put('/api/attendance/fix', { preHandler: owner, schema: { body: fixed } }, async (req) => {
    const now = clock(), { day: d, therapistId, arrived, left_at } = req.body;
    if (d > now.day || (d === now.day && Math.max(arrived, left_at ?? 0) > now.min)) throw new AppError(400, 'ใส่เวลาล่วงหน้าไม่ได้');
    if (left_at != null && left_at <= arrived) throw new AppError(400, 'เวลาออกต้องหลังเวลาเข้า');
    return anytime(d, async (tx) => {
      const key = { day: date(d), therapist_id: therapistId };
      if (!(await tx.therapist.count({ where: { id: therapistId } }))) throw new AppError(404, 'ไม่พบหมอนวดคนนี้');
      if (d === now.day && left_at != null && (await count(tx, d, therapistId, ['pend', 'in']))) throw new AppError(409, 'ยังมีคิวค้างอยู่ จัดการคิวก่อนลงเวลากลับ');
      const old = await tx.attendance.findUnique({ where: { day_therapist_id: key } });
      await tx.attendance.upsert({ where: { day_therapist_id: key }, create: { ...key, arrived, left_at }, update: { arrived, left_at, auto_left: false } });
      const says = (x: { arrived: number; left_at: number | null } | null) => (x ? `${hhmm(x.arrived)}–${x.left_at == null ? 'ยังไม่ออก' : hhmm(x.left_at)}` : 'ไม่มีเวลา');
      await log(tx, req, 'attendance.fix', { day: d, therapistId, from: says(old), to: says({ arrived, left_at }) });
      return { ok: true };
    });
  });
}
