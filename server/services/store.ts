import { date, type Clock } from '../lib/dates.ts';
import type { Db, Job, Tx } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';
import type { Health } from '../lib/schema.ts';

export const lockDay = (tx: Tx, day: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(19, ${day}::date - date '2000-01-01')`;
export const isClosed = async (db: Tx, day: string) => (await db.closing.count({ where: { day: date(day) } })) > 0;

export interface DayTherapist { id: string; name: string; nick: string; gender: string; sort: number; photo: string | null; arrived: number | null; left_at: number | null }

export function createStore(db: Db, clock: Clock) {
  /** ทุกการแก้ไขของวันเดียวกันเข้าคิวกัน สองเครื่องกดพร้อมกันจึงไม่ชนกัน และวันที่ปิดยอดแล้วแก้ไม่ได้ */
  const change = <T>(day: string, fn: (tx: Tx) => Promise<T>) => db.$transaction(async (tx) => {
    await lockDay(tx, day);
    if (await isClosed(tx, day)) throw new AppError(409, 'ปิดยอดวันนี้แล้ว เจ้าของร้านต้องเปิดยอดก่อนแก้ไข');
    return fn(tx);
  });

  const changeJob = async <T>(id: string, fn: (tx: Tx, job: Job) => Promise<T>) => {
    const found = await db.job.findUnique({ where: { id }, select: { day: true } });
    if (!found) throw new AppError(404, 'ไม่พบคิวนี้');
    return change(found.day, async (tx) => {
      const job = await tx.job.findUniqueOrThrow({ where: { id } });
      if (job.day !== found.day) throw new AppError(409, 'คิวนี้เพิ่งถูกย้ายวัน กรุณาลองใหม่');
      return fn(tx, job);
    });
  };

  /** หมอนวด เตียง และงานทั้งหมดของวัน ใช้จัดคิวและแสดงบนหน้าคิว */
  const dayContext = async (tx: Tx, day: string) => {
    const now = clock();
    const therapists = await tx.$queryRaw<DayTherapist[]>`SELECT t.id, t.name, t.nick, t.gender, t.sort, coalesce(t.photo_key, md5(t.photo)) AS photo, a.arrived, a.left_at
      FROM therapists t LEFT JOIN attendance a ON a.therapist_id = t.id AND a.day = ${day}::date WHERE t.active ORDER BY t.sort`;
    const beds = await tx.bed.findMany({ where: { active: true }, orderBy: { sort: 'asc' }, select: { id: true, name: true, kind: true } });
    const rows = await tx.job.findMany({
      where: { day: date(day), status: { not: 'cancelled' } }, orderBy: [{ start_min: 'asc' }, { id: 'asc' }], omit: { paid_at: true },
      include: { therapist: { select: { name: true, nick: true } }, bed: { select: { name: true } }, course: { select: { package: true } }, form: { select: { job_id: true } }, profile: { select: { phone: true, tier: true, age: true, country: true, notes: true, health: true } } },
    });
    const jobs = rows.map(({ therapist, bed, course, form, profile, ...j }) => ({
      ...j, health: j.health as Health | null, therapist: therapist.name, therapist_nick: therapist.nick, bed: bed.name, course_package: course?.package ?? null, has_form: form !== null,
      phone: profile?.phone ?? null, tier: profile?.tier ?? null, age: profile?.age ?? null, country: profile?.country ?? null, customer_notes: profile?.notes ?? null, known_health: (profile?.health ?? null) as Health | null,
    }));
    return { therapists, beds, jobs, now: day === now.day ? now.min : null };
  };
  return { change, changeJob, dayContext };
}
export type Store = ReturnType<typeof createStore>;
