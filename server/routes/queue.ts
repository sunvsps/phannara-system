// หน้าคิว: ข้อมูลของวัน ลงเวลาหมอนวด ดูตัวอย่างการจัดคิว และลงคิว
import type { App, Context } from '../context.ts';
import { CONDITIONS } from '../lib/constants.ts';
import { date } from '../lib/dates.ts';
import type { Tx } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';
import { day, health, id, minute, obj, optional, text, Type, type Static } from '../lib/schema.ts';
import { log } from '../services/audit.ts';
import { customerFor } from '../services/customers.ts';
import { assign, freeBeds, line, ranking, suggest } from '../services/queue.ts';
import { isClosed } from '../services/store.ts';

const item = obj({
  customer: optional(text(120)), gender: Type.Enum(['F', 'M', 'O']), customerId: optional(id), phone: optional(text(60)), note: optional(text(300)), serviceId: id, start: minute,
  therapistId: optional(id), bedId: optional(id), rush: optional(Type.Boolean()), acceptMale: optional(Type.Boolean()), health: optional(health),
});
type Item = Static<typeof item>;
const newJobs = obj({ day, source: Type.Enum(['booking', 'walkin']), items: Type.Array(item, { minItems: 1, maxItems: 8 }) });

export default function queueRoutes(app: App, { db, clock, store, auth }: Context) {
  const { change, dayContext } = store;

  app.get('/api/day', { preHandler: auth, schema: { querystring: obj({ day: optional(day) }) } }, async (req) => {
    const now = clock(), d = req.query.day ?? now.day, ctx = await dayContext(db, d);
    const customers = ctx.jobs.flatMap((j) => j.customer_id ?? []);
    const [services, promotions, courses, closed] = await Promise.all([
      db.service.findMany({ where: { active: true }, orderBy: { sort: 'asc' }, select: { id: true, name: true, kind: true, minutes: true, price: true } }),
      db.promotion.findMany({ where: { type: 'discount' }, orderBy: { id: 'asc' }, select: { id: true, name: true, detail: true, pct: true, tier: true, from_min: true, to_min: true, kinds: true, active: true } }),
      db.course.findMany({ where: { active: true, remaining: { gt: 0 }, expires: { gte: date(d) }, customer_id: { in: customers } }, orderBy: { expires: 'asc' }, select: { id: true, customer_id: true, package: true, remaining: true, total: true, expires: true } }),
      isClosed(db, d),
    ]);
    // ค่ามือเป็นข้อมูลของเจ้าของร้าน ไม่ส่งไปที่เครื่อง Reception
    const jobs = req.user.role === 'owner' ? ctx.jobs : ctx.jobs.map(({ commission: _, ...j }) => j);
    return { ...ctx, jobs, promotions: promotions.map(withKinds), courses, day: d, today: now.day, clock: now.min, ranking: ranking(ctx), services, conditions: CONDITIONS, closed };
  });

  app.put('/api/attendance', { preHandler: auth, schema: { body: obj({ therapistId: id, action: Type.Enum(['arrive', 'leave', 'back', 'undo']) }) } }, async (req) => {
    const now = clock(), { therapistId, action } = req.body;
    const who = { day: date(now.day), therapist_id: therapistId };
    return change(now.day, async (tx) => {
      const has = (status: string[]) => tx.job.count({ where: { ...who, status: { in: status } } });
      if (action === 'arrive') await tx.attendance.createMany({ data: { ...who, arrived: now.min }, skipDuplicates: true });
      if (action === 'leave') {
        if (await has(['pend', 'in'])) throw new AppError(409, 'ยังมีคิวค้างอยู่ จัดการคิวก่อนลงเวลากลับ');
        await tx.attendance.updateMany({ where: who, data: { left_at: now.min } });
      }
      if (action === 'back') await tx.attendance.updateMany({ where: who, data: { left_at: null } });
      if (action === 'undo') {
        if (await has(['in', 'paid'])) throw new AppError(409, 'รับงานไปแล้ว จึงยกเลิกเวลาไม่ได้');
        await tx.attendance.deleteMany({ where: who });
      }
      await log(tx, req, `attendance.${action}`, { day: now.day, therapistId, at: now.min });
      return { ok: true };
    });
  });

  /** เติมโปรแกรม ราคา และเวลาจากฐานข้อมูล ไม่เชื่อราคาที่ส่งมาจากหน้าจอ */
  const prepare = async (tx: Tx, list: Item[]) => {
    const services = await tx.service.findMany({ where: { active: true, id: { in: list.map((x) => x.serviceId) } } });
    return list.map((x) => {
      const s = services.find((r) => r.id === x.serviceId);
      if (!s) throw new AppError(400, 'ไม่พบโปรแกรมนี้');
      return { ...x, kind: s.kind, minutes: s.minutes, price: s.price, name: s.name };
    });
  };
  /** Walk-in ที่กรอกฟอร์มนานจนเลยเวลา ให้เริ่มจากเวลาปัจจุบัน */
  const normalise = (d: string, source: string, list: Item[]) => {
    const now = clock();
    if (d < now.day) throw new AppError(400, 'ลงคิวย้อนหลังไม่ได้');
    if (source === 'walkin' && d !== now.day) throw new AppError(400, 'Walk-in ลงได้เฉพาะวันนี้');
    return list.map((x) => {
      if (d !== now.day || x.start >= now.min) return x;
      if (source === 'booking') throw new AppError(400, 'เวลานี้ผ่านไปแล้ว');
      return { ...x, start: now.min };
    });
  };

  app.post('/api/preview', { preHandler: auth, schema: { body: newJobs } }, async (req) => {
    const { day: d, source, items } = req.body;
    const ctx = await dayContext(db, d), list = await prepare(db, normalise(d, source, items)), last = list.at(-1)!, plan = assign(ctx, list);
    const starts = new Set(plan.map((r) => (r.error === undefined ? r.start : null)));
    return {
      hint: starts.size > 1 || starts.has(null) ? suggest(ctx, list) : null,
      results: plan.map((r, i) => (r.error !== undefined ? { error: r.error } : { therapist: r.therapist.name, bed: r.bed.name, start: r.start, end: r.end, wait: r.wait, ask: r.ask, waitUntil: r.waitUntil, price: list[i].price })),
      line: line(ctx, last).map((q) => ({ id: q.t.id, n: q.n, wait: q.wait })),
      beds: freeBeds(ctx, last.kind, last.start, last.start + last.minutes).map((b) => b.id),
    };
  });

  app.post('/api/jobs', { preHandler: auth, schema: { body: newJobs } }, async (req) => {
    const { day: d, source, items } = req.body, walkin = source === 'walkin';
    for (const x of items) {
      if (!x.customer?.trim()) throw new AppError(400, 'กรุณาใส่ชื่อลูกค้า');
      if (walkin && !x.health) throw new AppError(400, 'กรุณาตอบข้อมูลสุขภาพก่อน');
    }
    return change(d, async (tx) => {
      const ctx = await dayContext(tx, d), list = await prepare(tx, normalise(d, source, items));
      const jobs: object[] = [];
      for (const [i, r] of assign(ctx, list).entries()) {
        const x = list[i], customer = x.customer!.trim();
        if (r.error !== undefined) throw new AppError(409, `${customer}: ${r.error}`);
        if (r.ask && !x.acceptMale) throw new AppError(409, `${customer}: ว่างแค่หมอนวดชาย กรุณาถามลูกค้าก่อน`, 'ASK_MALE');
        const busy = ctx.jobs.some((j) => j.status === 'in' && (j.therapist_id === r.therapist.id || j.bed_id === r.bed.id));
        const status = walkin && !busy && r.start <= ctx.now! + 5 ? 'in' : 'pend';
        const { customerId, health: known } = await customerFor(tx, { ...x, customer }, walkin);
        const j = await tx.job.create({ data: {
          day: date(d), start_min: r.start, end_min: r.end, minutes: x.minutes, service_name: x.name, kind: x.kind, price: x.price, customer, gender: x.gender, customer_id: customerId, note: x.note?.trim() ?? '',
          therapist_id: r.therapist.id, bed_id: r.bed.id, source, requested: Boolean(x.therapistId), status, ...(walkin && { health: known, here_min: ctx.now }),
        } });
        await log(tx, req, 'job.create', { jobId: j.id, source, therapistId: r.therapist.id, price: x.price });
        jobs.push({ id: j.id, customer, status, therapist: r.therapist.name, bed: r.bed.name, start: r.start });
      }
      return { jobs };
    });
  });
}

/** kinds ว่าง = ใช้ได้ทุกโปรแกรม ส่งเป็น null */
export const withKinds = <P extends { kinds: string[] }>(p: P) => ({ ...p, kinds: p.kinds.length ? p.kinds : null });
