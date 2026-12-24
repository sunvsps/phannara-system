// งานหนึ่งงาน: เช็คอิน ยกเลิก เก็บเงิน แก้ไข และรูปใบกรอก
import type { App, Context } from '../context.ts';
import { METHODS } from '../lib/constants.ts';
import { date, hhmm } from '../lib/dates.ts';
import { AppError } from '../lib/errors.ts';
import { jpeg } from '../lib/jpeg.ts';
import { day, health, healthValue, id, idParam, minute, money, obj, optional, text, Type, type Health } from '../lib/schema.ts';
import { log } from '../services/audit.ts';
import { afterDiscount, moveCourse, notOverpaid, savePayment, settle, share } from '../services/payments.ts';
import { CLOSE, OPEN } from '../services/queue.ts';
import { isClosed, lockDay } from '../services/store.ts';

const payment = obj({ method: Type.Enum([...METHODS, 'course']), promotionId: optional(id), courseId: optional(id) });

export default function jobRoutes(app: App, { db, clock, store, images, auth, owner }: Context) {
  const { changeJob } = store;

  app.post('/api/jobs/:id/checkin', { preHandler: auth, schema: { ...idParam, body: obj({ health: optional(health), wait: optional(Type.Boolean()) }) } }, (req) => changeJob(req.params.id, async (tx, j) => {
    const now = clock();
    if (j.status !== 'pend') throw new AppError(409, 'คิวนี้เช็คอินหรือยกเลิกไปแล้ว');
    if (j.day !== now.day) throw new AppError(409, 'เช็คอินได้เฉพาะคิวของวันนี้');
    const h = req.body.health ? healthValue(req.body.health) : (j.health as Health | null);
    if (!h) throw new AppError(400, 'กรุณาตอบข้อมูลสุขภาพก่อน');
    if (req.body.health && j.customer_id) await tx.customer.update({ where: { id: j.customer_id }, data: { health: h } });
    const same = { day: date(j.day), id: { not: j.id }, OR: [{ therapist_id: j.therapist_id }, { bed_id: j.bed_id }] };
    // หมอหรือเตียงยังไม่ว่าง: บันทึกว่าลูกค้ามาถึงแล้วพร้อมข้อมูลสุขภาพ ไม่ให้ต้องกรอกใหม่
    const busy = await tx.job.count({ where: { ...same, status: 'in' } });
    if (busy || req.body.wait) {
      await tx.job.update({ where: { id: j.id }, data: { health: h, here_min: j.here_min ?? now.min } });
      if (j.here_min == null) await log(tx, req, 'job.arrive', { jobId: j.id, consent: h.consent });
      return { ok: true, waiting: true, warning: busy ? 'บันทึกว่ามาถึงแล้ว เริ่มนวดได้เมื่อหมอนวดและเตียงว่าง (เก็บเงินงานก่อนหน้าก่อน)' : null };
    }
    // ใช้เวลาที่เริ่มนวดจริง ถ้าไปชนคิวถัดไปให้คงเวลาเดิมไว้และเตือน
    // งานที่เก็บเงินในนาทีเดียวกันกินเวลาถึงนาทีถัดไป จึงลองเลื่อนอีก 1 นาทีก่อน
    const clash = (s: number) => tx.job.count({ where: { ...same, status: { not: 'cancelled' }, start_min: { lt: s + j.minutes }, end_min: { gt: s } } });
    let start: number | undefined;
    for (const s of [now.min, now.min + 1]) if (start === undefined && !(await clash(s))) start = s;
    const warning = start === undefined ? `ถ้านวดครบเวลาจะเสร็จ ${hhmm(now.min + j.minutes)} ซึ่งชนคิวถัดไป` : null;
    start ??= j.start_min;
    await tx.job.update({ where: { id: j.id }, data: { status: 'in', health: h, start_min: start, end_min: start + j.minutes } });
    await log(tx, req, 'job.checkin', { jobId: j.id, consent: h.consent });
    return { ok: true, warning };
  }));

  app.post('/api/jobs/:id/cancel', { preHandler: auth, schema: idParam }, (req) => changeJob(req.params.id, async (tx, j) => {
    if (j.status === 'in' && req.user.role !== 'owner') throw new AppError(403, 'เช็คอินแล้ว ให้เจ้าของร้านเป็นคนยกเลิก');
    if (!['pend', 'in'].includes(j.status)) throw new AppError(409, 'คิวนี้จ่ายเงินหรือยกเลิกไปแล้ว');
    await tx.job.update({ where: { id: j.id }, data: { status: 'cancelled' } });
    await log(tx, req, 'job.cancel', { jobId: j.id, from: j.status });
    return { ok: true };
  }));

  // ---------- เก็บเงิน ----------
  app.post('/api/jobs/:id/pay', { preHandler: auth, schema: { ...idParam, body: payment } }, (req) => changeJob(req.params.id, async (tx, j) => {
    if (j.status !== 'in') throw new AppError(409, j.status === 'paid' ? 'คิวนี้จ่ายเงินแล้ว' : 'ต้องเช็คอินก่อนเก็บเงิน');
    const s = await settle(tx, j, req.body), now = clock();
    // เสร็จก่อนเวลา: คืนเตียงและหมอนวดทันที
    await savePayment(tx, req, j, s, j.day === now.day ? Math.max(j.start_min + 1, Math.min(j.end_min, now.min)) : j.end_min);
    await log(tx, req, 'job.pay', { jobId: j.id, net: s.net, method: s.method, promo: s.promo?.name, courseId: s.courseId ?? undefined });
    return { ok: true, net: s.net, method: s.method };
  }));
  // Reception แก้ได้เฉพาะช่องทางรับเงินของวันนี้ ยอดเงิน ส่วนลด และคอร์ส แก้ได้เฉพาะเจ้าของร้าน
  app.put('/api/jobs/:id/pay', { preHandler: auth, schema: { ...idParam, body: payment } }, (req) => changeJob(req.params.id, async (tx, j) => {
    if (j.status !== 'paid') throw new AppError(409, 'คิวนี้ยังไม่ได้จ่ายเงิน');
    if (req.user.role !== 'owner' && (j.day !== clock().day || j.course_id || req.body.courseId || (req.body.promotionId ?? null) !== j.promo_id)) throw new AppError(403, 'แก้ได้เฉพาะช่องทางรับเงินของวันนี้ เรื่องอื่นให้เจ้าของร้านแก้');
    if (j.course_id) await moveCourse(tx, req, j.course_id, 1, 'คืนสิทธิ์ (แก้การรับเงิน)', j.id);
    const s = await settle(tx, j, req.body);
    await savePayment(tx, req, j, s);
    await notOverpaid(tx, j.day, j.therapist_id);
    await log(tx, req, 'job.editPay', { jobId: j.id, from: { net: j.net, method: j.pay_method }, to: { net: s.net, method: s.method } });
    return { ok: true };
  }));
  app.delete('/api/jobs/:id/pay', { preHandler: owner, schema: idParam }, (req) => changeJob(req.params.id, async (tx, j) => {
    if (j.status !== 'paid') throw new AppError(409, 'คิวนี้ยังไม่ได้จ่ายเงิน');
    await tx.job.update({ where: { id: j.id }, data: { status: 'in', net: null, commission: null, pay_method: null, paid_at: null, discount_pct: 0, promo_id: null, promo_name: '', course_id: null } });
    if (j.course_id) await moveCourse(tx, req, j.course_id, 1, 'คืนสิทธิ์ (ยกเลิกการรับเงิน)', j.id);
    await notOverpaid(tx, j.day, j.therapist_id);
    await log(tx, req, 'job.undoPay', { jobId: j.id, net: j.net, method: j.pay_method });
    return { ok: true };
  }));

  // ---------- แก้ไขรายละเอียด (Session Detail) ราคาแก้ได้เฉพาะเจ้าของร้าน ----------
  const edit = obj({ customer: optional(text(120, 1)), note: optional(text(300)), oil: optional(text(120)), therapistId: optional(id), bedId: optional(id), serviceId: optional(id), start: optional(minute), price: optional(money), health: optional(health), phone: optional(text(60)), day: optional(day) });
  app.put('/api/jobs/:id', { preHandler: auth, schema: { ...idParam, body: edit } }, (req) => changeJob(req.params.id, async (tx, j) => {
    const b = req.body, own = req.user.role === 'owner', now = clock(), paid = j.status === 'paid';
    if (j.status === 'cancelled') throw new AppError(409, 'คิวนี้ยกเลิกไปแล้ว');
    if (!own && (paid || (b.price != null && b.price !== j.price))) throw new AppError(403, 'งานที่จ่ายแล้วและราคา แก้ได้เฉพาะเจ้าของร้าน');
    const n = { customer: b.customer?.trim() || j.customer, note: b.note?.trim() ?? j.note, oil: b.oil?.trim() ?? j.oil, therapist: b.therapistId ?? j.therapist_id, bed: b.bedId ?? j.bed_id, start: b.start ?? j.start_min, service: j.service_name, serviceId: j.service_id, kind: j.kind, minutes: j.minutes, price: b.price ?? j.price };

    if (b.serviceId) {
      const s = await tx.service.findFirst({ where: { id: b.serviceId, active: true } });
      if (!s) throw new AppError(400, 'ไม่พบโปรแกรมนี้');
      if (s.name !== j.service_name || s.minutes !== j.minutes) {
        if (paid) throw new AppError(409, 'งานที่จ่ายแล้วเปลี่ยนโปรแกรมไม่ได้ แก้กลับเป็นยังไม่จ่ายก่อน');
        Object.assign(n, { service: s.name, serviceId: s.id, kind: s.kind, minutes: s.minutes, price: own && b.price != null && b.price !== j.price ? b.price : s.price });
      }
    }
    const to = b.day ?? j.day;
    if (to !== j.day) {
      if (j.status !== 'pend') throw new AppError(409, 'ย้ายวันได้เฉพาะคิวที่ยังไม่เช็คอิน');
      if (to < now.day) throw new AppError(400, 'ย้ายไปวันที่ผ่านมาแล้วไม่ได้');
      await lockDay(tx, to);
      if (await isClosed(tx, to)) throw new AppError(409, 'วันที่เลือกปิดยอดแล้ว');
    }
    if (to === now.day && n.start < now.min && j.status === 'pend' && (to !== j.day || n.start !== j.start_min)) throw new AppError(400, 'เวลานี้ผ่านไปแล้ว');
    const end = n.start + (paid ? j.end_min - j.start_min : n.minutes);
    if ((n.start !== j.start_min || n.minutes !== j.minutes) && (n.start < OPEN || end > CLOSE)) throw new AppError(400, 'เวลาต้องอยู่ในช่วง 11:00–21:00');
    const bed = await tx.bed.findFirst({ where: { id: n.bed, active: true } });
    if (!bed || !(bed.kind === n.kind || (bed.kind === 'spare' && n.kind === 'thai'))) throw new AppError(400, 'จุดบริการนี้ไม่ตรงกับโปรแกรม');
    if (n.therapist !== j.therapist_id && !(await tx.therapist.count({ where: { id: n.therapist, active: true } }))) throw new AppError(400, 'ไม่พบหมอนวดคนนี้');

    const h = b.health && healthValue(b.health);
    // แก้ราคาของงานที่จ่ายแล้ว ยอดรับและค่ามือต้องตามไปด้วย
    const net = afterDiscount(n.price, j.discount_pct);
    await tx.job.update({ where: { id: j.id }, data: {
      customer: n.customer, note: n.note, oil: n.oil, therapist_id: n.therapist, bed_id: n.bed, start_min: n.start, end_min: end, service_name: n.service, service_id: n.serviceId, kind: n.kind, minutes: n.minutes, price: n.price,
      day: date(to), here_min: to === j.day ? j.here_min : null, ...(h && { health: h }), ...(paid && !j.course_id && { net, commission: share(net) }),
    } });
    if (j.customer_id && (b.phone != null || h)) await tx.customer.update({ where: { id: j.customer_id }, data: { ...(b.phone != null && { phone: b.phone.trim() }), ...(h && { health: h }) } });
    if (paid) for (const t of new Set([j.therapist_id, n.therapist])) await notOverpaid(tx, j.day, t);
    const { customer: _name, note: _note, serviceId: _serviceId, ...changes } = n; // ข้อมูลส่วนตัวของลูกค้าไม่เก็บในประวัติ ลบไม่ได้
    await log(tx, req, 'job.edit', { jobId: j.id, from: { therapist: j.therapist_id, bed: j.bed_id, start: j.start_min, day: j.day, service: j.service_name, price: j.price }, to: { ...changes, day: to }, consent: h?.consent });
    return { ok: true };
  }));

  // ---------- รูปใบกรอก (ลายมือ) ----------
  app.put('/api/jobs/:id/form', { preHandler: auth, schema: idParam }, async (req) => {
    const image = jpeg(req.body), jobId = req.params.id;
    if (!(await db.job.count({ where: { id: jobId } }))) throw new AppError(404, 'ไม่พบคิวนี้');
    await images.replace(`job-forms/${jobId}`, image, ({ key, bytes }) => db.$transaction(async (tx) => {
      const old = await tx.jobForm.findUnique({ where: { job_id: jobId }, select: { image_key: true } }), data = { image_key: key, image: bytes };
      await tx.jobForm.upsert({ where: { job_id: jobId }, create: { job_id: jobId, ...data }, update: data });
      await log(tx, req, 'job.form', { jobId });
      return old?.image_key;
    }));
    return { ok: true };
  });
  app.get('/api/jobs/:id/form', { preHandler: auth, schema: idParam }, async (req, reply) => {
    const form = await db.jobForm.findUnique({ where: { job_id: req.params.id } });
    return reply.type('image/jpeg').send(await images.load(form?.image_key, form?.image));
  });
}
