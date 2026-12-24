import type { App, Context } from '../context.ts';
import { KINDS, METHODS, TIERS } from '../lib/constants.ts';
import { date } from '../lib/dates.ts';
import type { Tx } from '../lib/db.ts';
import { AppError, need } from '../lib/errors.ts';
import { activeBody, day, id, idParam, int, nullable, obj, optional, text, Type, type Static } from '../lib/schema.ts';
import { log } from '../services/audit.ts';
import { moveCourse } from '../services/payments.ts';
import { isClosed } from '../services/store.ts';
import { withKinds } from './queue.ts';

const sale = obj({ customerId: optional(id), customer: optional(text(120)), phone: optional(text(60)), tier: optional(Type.Enum(TIERS)), serviceId: id, total: int(1, 100), price: int(0, 10_000_000), expires: day, method: Type.Enum([...METHODS, 'before']), used: optional(int(0, 99)), promotionId: optional(id) });
const promotion = obj({ name: text(120, 1), detail: text(300), pct: int(1, 100), tier: nullable(Type.Enum(TIERS)), fromMin: nullable(int(0, 1440)), toMin: nullable(int(0, 1440)), kinds: nullable(Type.Array(Type.Enum(KINDS), { minItems: 1, uniqueItems: true })) });
const toData = (b: Static<typeof promotion>) => {
  if ((b.fromMin == null) !== (b.toMin == null) || (b.fromMin != null && b.fromMin >= b.toMin!)) throw new AppError(400, 'ช่วงเวลาโปรโมชั่นไม่ถูกต้อง');
  return { name: need(b.name, 'กรุณาใส่ชื่อโปรโมชั่น'), detail: b.detail.trim(), pct: b.pct, tier: b.tier, from_min: b.fromMin, to_min: b.toMin, kinds: b.kinds ?? [] };
};

export default function courseRoutes(app: App, { db, clock, store, auth, owner }: Context) {
  const { change } = store;

  // Reception ดูได้อย่างเดียว ทุกอย่างที่แก้ข้อมูลเป็นของเจ้าของร้าน
  app.get('/api/courses', { preHandler: auth }, async () => {
    const [courses, log, promotions] = await Promise.all([
      db.course.findMany({ where: { active: true }, orderBy: { id: 'desc' }, include: { customer: { select: { name: true, phone: true, tier: true } } } }),
      db.courseLog.findMany({ orderBy: { id: 'desc' }, take: 100, select: { id: true, at: true, action: true, remaining: true, course: { select: { total: true, package: true, customer: { select: { name: true } } } }, job: { select: { therapist: { select: { nick: true } } } } } }),
      db.promotion.findMany({ orderBy: { id: 'asc' } }),
    ]);
    return {
      courses: courses.map((k) => ({ ...k, customer: k.customer.name, phone: k.customer.phone, tier: k.customer.tier })),
      log: log.map(({ course, job, ...l }) => ({ ...l, total: course.total, package: course.package, customer: course.customer.name, therapist: job?.therapist.nick ?? null })),
      promotions: promotions.map(withKinds), tiers: TIERS,
    };
  });

  /** ขายคอร์ส: รายรับเข้าวันที่ขาย, method 'before' = คอร์สเดิมก่อนใช้ระบบ ไม่นับรายรับ */
  app.post('/api/courses', { preHandler: owner, schema: { body: sale } }, async (req) => {
    const b = req.body, today = clock().day, before = b.method === 'before';
    if (b.expires < today) throw new AppError(400, 'วันหมดอายุผ่านไปแล้ว');
    if (!before && b.price < 1) throw new AppError(400, 'กรุณาใส่ราคาคอร์ส');
    return change(today, async (tx) => {
      const s = await tx.service.findFirst({ where: { id: b.serviceId, active: true } });
      if (!s) throw new AppError(400, 'ไม่พบโปรแกรมนี้');
      const customerId = await buyer(tx, b);
      let total = b.total;
      if (b.promotionId) {
        const p = await tx.promotion.findFirst({ where: { id: b.promotionId, active: true, type: 'bonus' } });
        if (!p) throw new AppError(404, 'โปรโมชั่นนี้ปิดอยู่');
        if (b.total < p.buy!) throw new AppError(400, `โปรนี้ต้องซื้ออย่างน้อย ${p.buy} ครั้ง`);
        total += p.free!;
      }
      const used = before ? b.used ?? 0 : 0;
      if (used >= total) throw new AppError(400, 'ใช้ไปแล้วต้องน้อยกว่าจำนวนครั้งทั้งหมด');
      const remaining = total - used;
      const k = await tx.course.create({ data: { customer_id: customerId, package: `${s.name} ${s.minutes} นาที`, service_id: s.id, service_name: s.name, minutes: s.minutes, total, remaining, price: b.price, sold_day: date(today), expires: date(b.expires), pay_method: before ? null : b.method } });
      await tx.courseLog.create({ data: { course_id: k.id, delta: remaining, remaining, action: before ? 'บันทึกคอร์สเดิม' : `ซื้อคอร์ส ฿${b.price.toLocaleString('en-US')}`, user_id: req.user.id } });
      await log(tx, req, 'course.create', { id: k.id, price: b.price, method: b.method });
      return { id: k.id, total };
    });
  });
  const buyer = async (tx: Tx, b: Static<typeof sale>) => {
    if (!b.customerId) return (await tx.customer.create({ data: { name: need(b.customer, 'กรุณาใส่ชื่อลูกค้า'), phone: b.phone?.trim() ?? '', tier: b.tier ?? TIERS[0] } })).id;
    if (!(await tx.customer.count({ where: { id: b.customerId } }))) throw new AppError(404, 'ไม่พบลูกค้าคนนี้');
    if (b.tier) await tx.customer.update({ where: { id: b.customerId }, data: { tier: b.tier } });
    return b.customerId;
  };

  app.post('/api/courses/:id/adjust', { preHandler: owner, schema: { ...idParam, body: obj({ delta: Type.Enum([-1, 1]) }) } }, (req) => db.$transaction(async (tx) => {
    const { id: courseId } = await tx.course.findFirstOrThrow({ where: { id: req.params.id, active: true } }), { delta } = req.body;
    const remaining = await moveCourse(tx, req, courseId, delta, delta < 0 ? 'ปรับลด 1 ครั้ง' : 'เติมสิทธิ์ 1 ครั้ง');
    await log(tx, req, 'course.adjust', { id: courseId, delta });
    return { remaining };
  }));

  // ยังไม่เคยใช้และวันที่ขายยังไม่ปิดยอด = ยกเลิกการขาย เอารายรับออก, นอกนั้นปิดคอร์สแต่คงรายรับไว้
  app.delete('/api/courses/:id', { preHandler: owner, schema: idParam }, async (req) => {
    const where = { id: req.params.id, active: true };
    const { sold_day: sold } = await db.course.findFirstOrThrow({ where });
    const remove = async (tx: Tx, open: boolean) => {
      const k = await tx.course.findFirstOrThrow({ where }), voided = open && k.pay_method != null && k.remaining === k.total;
      const { count } = await tx.course.updateMany({ where: { ...where, remaining: k.remaining }, data: { active: false, voided } });
      if (!count) throw new AppError(409, 'คอร์สนี้เพิ่งถูกใช้ไป กรุณาลองใหม่');
      await tx.courseLog.create({ data: { course_id: k.id, delta: 0, remaining: k.remaining, action: voided ? 'ยกเลิกการขายคอร์ส' : 'ปิดคอร์ส', user_id: req.user.id } });
      await log(tx, req, 'course.delete', { id: k.id, voided });
      return { voided };
    };
    return (await isClosed(db, sold)) ? db.$transaction((tx) => remove(tx, false)) : change(sold, (tx) => remove(tx, true));
  });

  // ---------- โปรโมชั่น ----------
  app.post('/api/promotions', { preHandler: owner, schema: { body: promotion } }, (req) => db.$transaction(async (tx) => {
    const p = await tx.promotion.create({ data: { type: 'discount', ...toData(req.body) } });
    await log(tx, req, 'promotion.create', { id: p.id, ...req.body });
    return { id: p.id };
  }));
  app.put('/api/promotions/:id', { preHandler: owner, schema: { ...idParam, body: promotion } }, (req) => db.$transaction(async (tx) => {
    const p = await tx.promotion.update({ where: { id: req.params.id, type: 'discount' }, data: toData(req.body) });
    await log(tx, req, 'promotion.edit', { id: p.id, ...req.body });
    return { id: p.id };
  }));
  app.put('/api/promotions/:id/active', { preHandler: owner, schema: { ...idParam, body: activeBody } }, (req) => db.$transaction(async (tx) => {
    const p = await tx.promotion.update({ where: { id: req.params.id }, data: { active: req.body.active }, select: { id: true, active: true } });
    await log(tx, req, 'promotion.active', p);
    return p;
  }));
}
