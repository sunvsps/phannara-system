import type { FastifyRequest } from 'fastify';
import { RATE, type Method } from '../lib/constants.ts';
import { date } from '../lib/dates.ts';
import type { Job, Tx } from '../lib/db.ts';
import { AppError } from '../lib/errors.ts';

export const share = (n: number) => Math.round(n * RATE / 100);
export const afterDiscount = (price: number, pct: number) => Math.round(price * (100 - pct) / 100);

/** ตัดหรือคืนสิทธิ์คอร์สทีละ 1 ครั้ง ไม่มีทางติดลบหรือเกินจำนวนที่ซื้อ */
export async function moveCourse(tx: Tx, req: FastifyRequest, courseId: string, delta: 1 | -1, action: string, jobId?: string) {
  const room = delta < 0 ? { gte: 1 } : { lt: tx.course.fields.total };
  const [course] = await tx.course.updateManyAndReturn({ where: { id: courseId, remaining: room }, data: { remaining: { increment: delta } }, select: { remaining: true } });
  if (!course) throw new AppError(409, 'จำนวนครั้งในคอร์สไม่พอ หรือเต็มแล้ว');
  await tx.courseLog.create({ data: { course_id: courseId, delta, remaining: course.remaining, action, job_id: jobId, user_id: req.user.id } });
  return course.remaining;
}

export interface Payment { method: Method | 'course'; promotionId?: string; courseId?: string }
interface Settlement { method: Payment['method']; net: number; commission: number; pct: number; promo: { id: string; name: string } | null; courseId: string | null }

/** คอร์สตัดได้เฉพาะโปรแกรมและเวลาที่ขาย คอร์สเก่าที่ไม่ได้ผูกโปรแกรมตัดได้ทุกงาน (หน้าจอใช้กฎเดียวกันใน web/src/lib/jobs.ts) */
type CourseProgram = { service_id: string | null; service_name: string | null; minutes: number | null };
const covers = (k: CourseProgram, j: Job) => k.service_name === null || (k.service_id !== null && k.service_id === j.service_id) || (k.service_name === j.service_name && k.minutes === j.minutes);

/** คิดยอดและค่ามือ: จ่ายปกติ = 40% ของยอดหลังลด, ตัดคอร์ส = 40% ของมูลค่าคอร์สต่อครั้ง */
export async function settle(tx: Tx, j: Job, { method, promotionId, courseId }: Payment): Promise<Settlement> {
  if ((method === 'course') !== Boolean(courseId)) throw new AppError(400, 'กรุณาเลือกคอร์สที่จะตัด');
  if (courseId) {
    if (promotionId) throw new AppError(400, 'ตัดคอร์สใช้ร่วมกับโปรโมชั่นไม่ได้');
    const k = await tx.course.findUnique({ where: { id: courseId } });
    if (!k || k.customer_id !== j.customer_id) throw new AppError(400, 'คอร์สนี้ไม่ใช่ของลูกค้าคนนี้');
    if (!k.active || k.expires < j.day) throw new AppError(409, 'คอร์สนี้หมดอายุหรือปิดไปแล้ว');
    if (k.remaining < 1) throw new AppError(409, 'คอร์สนี้ใช้ครบแล้ว');
    if (!covers(k, j)) throw new AppError(409, `คอร์สนี้ใช้ได้กับ ${k.service_name} ${k.minutes} นาที เท่านั้น`);
    return { method, net: 0, commission: share(k.price / k.total), pct: 0, promo: null, courseId };
  }
  const promo = promotionId ? await promotionFor(tx, j, promotionId) : null;
  const net = afterDiscount(j.price, promo?.pct ?? 0);
  return { method, net, commission: share(net), pct: promo?.pct ?? 0, promo, courseId: null };
}

async function promotionFor(tx: Tx, j: Job, id: string) {
  const p = await tx.promotion.findFirst({ where: { id, type: 'discount' } });
  const tier = j.customer_id && (await tx.customer.findUnique({ where: { id: j.customer_id }, select: { tier: true } }))?.tier;
  const inTime = p && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min!));
  const allowed = p && (p.id === j.promo_id || (p.active && inTime && (!p.tier || p.tier === tier) && (!p.kinds.length || p.kinds.includes(j.kind))));
  if (!allowed) throw new AppError(409, 'โปรโมชั่นนี้ใช้กับงานนี้ไม่ได้');
  return p;
}

export async function savePayment(tx: Tx, req: FastifyRequest, j: Job, s: Settlement, end = j.end_min) {
  await tx.job.update({ where: { id: j.id }, data: { status: 'paid', end_min: end, discount_pct: s.pct, net: s.net, commission: s.commission, pay_method: s.method, promo_id: s.promo?.id ?? null, promo_name: s.promo?.name ?? '', course_id: s.courseId, paid_at: j.paid_at ?? new Date() } });
  if (s.courseId) await moveCourse(tx, req, s.courseId, -1, 'ตัดคอร์ส 1 ครั้ง', j.id);
}

/** ค่ามือที่ได้และที่จ่ายไปแล้วของหมอหนึ่งคนในวันทำงานหนึ่งวัน */
export async function balance(tx: Tx, day: string, therapistId: string) {
  const at = date(day);
  const jobs = await tx.job.aggregate({ where: { day: at, therapist_id: therapistId, status: 'paid' }, _sum: { commission: true } });
  const payouts = await tx.payout.aggregate({ where: { therapist_id: therapistId, ...paidFor(at) }, _sum: { amount: true } });
  return { earned: jobs._sum.commission ?? 0, paid: payouts._sum.amount ?? 0 };
}
/** การจ่ายค่ามือของวันทำงานนั้น ไม่ว่าจะจ่ายวันไหน */
export const paidFor = (at: Date) => ({ OR: [{ for_day: at }, { for_day: null, day: at }] });

export async function notOverpaid(tx: Tx, day: string, therapistId: string) {
  const { earned, paid } = await balance(tx, day, therapistId);
  if (paid > earned) throw new AppError(409, 'จ่ายค่ามือไปแล้วมากกว่ายอดใหม่ ลบรายการจ่ายค่ามือก่อน');
}
