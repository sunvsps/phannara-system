// บัญชีของเจ้าของร้าน: รายจ่าย ค่ามือ เงินทอน และปิดยอด
import type { FastifyRequest } from 'fastify';
import type { App, Context } from '../context.ts';
import { METHODS } from '../lib/constants.ts';
import { date } from '../lib/dates.ts';
import { AppError, need } from '../lib/errors.ts';
import { day, id, idParam, int, money, obj, optional, text, Type } from '../lib/schema.ts';
import { dayAccounts, periodAccounts } from '../services/accounts.ts';
import { log } from '../services/audit.ts';
import { balance } from '../services/payments.ts';
import { lockDay } from '../services/store.ts';

const dayQuery = { querystring: obj({ day }) };
const expense = { title: text(200, 1), category: text(80, 1), amount: money, method: Type.Enum(['cash', 'promptpay', 'card']) };
const count = int(-10_000_000, 10_000_000);
const counts = obj({ cash: count, promptpay: count, card: count, alipay: count });

export default function accountRoutes(app: App, { db, clock, store, owner }: Context) {
  const { change } = store;
  const notFuture = (d: string) => { if (d > clock().day) throw new AppError(400, 'บันทึกล่วงหน้าไม่ได้'); };

  app.get('/api/accounts', { preHandler: owner, schema: dayQuery }, (req) => dayAccounts(db, req.query.day));
  app.get('/api/period', { preHandler: owner, schema: { querystring: obj({ from: day, to: day, by: Type.Enum(['day', 'month']) }) } }, (req) => periodAccounts(db, req.query.from, req.query.to, req.query.by));

  // ---------- รายจ่าย ----------
  app.post('/api/expenses', { preHandler: owner, schema: { body: obj({ day, ...expense }) } }, async (req) => {
    const b = { ...req.body, title: need(req.body.title, 'กรุณาใส่รายการ') };
    notFuture(b.day);
    return change(b.day, async (tx) => {
      const { id: created } = await tx.expense.create({ data: { ...b, day: date(b.day) } });
      await log(tx, req, 'expense.create', { id: created, ...b });
      return { id: created };
    });
  });
  app.put('/api/expenses/:id', { preHandler: owner, schema: { ...idParam, body: obj(expense) } }, async (req) => {
    const b = { ...req.body, title: need(req.body.title, 'กรุณาใส่รายการ') }, where = { id: Number(req.params.id) };
    const found = await db.expense.findUniqueOrThrow({ where });
    return change(found.day, async (tx) => {
      const { title, category, amount, method } = await tx.expense.findUniqueOrThrow({ where });
      await tx.expense.update({ where, data: b });
      await log(tx, req, 'expense.edit', { id: where.id, day: found.day, from: { title, category, amount, method }, to: b });
      return { ok: true };
    });
  });
  app.delete('/api/expenses/:id', { preHandler: owner, schema: idParam }, async (req) => {
    const where = { id: Number(req.params.id) }, found = await db.expense.findUniqueOrThrow({ where });
    return change(found.day, async (tx) => {
      await log(tx, req, 'expenses.delete', await tx.expense.delete({ where }));
      return { ok: true };
    });
  });

  // ---------- จ่ายค่ามือ ----------
  app.post('/api/payouts', { preHandler: owner, schema: { body: obj({ day, forDay: optional(day), therapistId: id, amount: money, method: Type.Enum(['cash', 'promptpay']) }) } }, async (req) => {
    const b = req.body, work = b.forDay ?? b.day;
    notFuture(b.day);
    if (work > b.day) throw new AppError(400, 'จ่ายค่ามือล่วงหน้าไม่ได้');
    return change(b.day, async (tx) => {
      if (work !== b.day) await lockDay(tx, work);
      const { earned, paid } = await balance(tx, work, b.therapistId);
      if (b.amount > earned - paid) throw new AppError(409, 'ยอดจ่ายมากกว่าค่ามือที่ค้าง กรุณารีเฟรชแล้วลองใหม่');
      const { id: created } = await tx.payout.create({ data: { day: date(b.day), therapist_id: b.therapistId, amount: b.amount, method: b.method, for_day: work === b.day ? null : date(work) } });
      await log(tx, req, 'payout.create', { id: created, ...b });
      return { id: created };
    });
  });
  app.delete('/api/payouts/:id', { preHandler: owner, schema: idParam }, async (req) => {
    const where = { id: Number(req.params.id) }, found = await db.payout.findUniqueOrThrow({ where });
    return change(found.day, async (tx) => {
      await log(tx, req, 'payouts.delete', await tx.payout.delete({ where }));
      return { ok: true };
    });
  });

  // ---------- เงินทอนและปิดยอด ----------
  app.put('/api/float', { preHandler: owner, schema: { body: obj({ day, amount: int(0, 10_000_000) }) } }, (req) => change(req.body.day, async (tx) => {
    const { day: d, amount } = req.body;
    await tx.cashFloat.upsert({ where: { day: date(d) }, create: { day: date(d), amount }, update: { amount } });
    await log(tx, req, 'float.set', req.body);
    return { ok: true };
  }));

  app.post('/api/close', { preHandler: owner, schema: { body: obj({ day, counted: counts, expected: counts, note: optional(text(300)) }) } }, async (req) => {
    const { day: d, counted, expected } = req.body, note = req.body.note?.trim() ?? '';
    notFuture(d);
    return change(d, async (tx) => {
      const a = await dayAccounts(tx, d);
      if (a.openCount) throw new AppError(409, `ยังมี ${a.openCount} งานที่ยังไม่จ่าย`);
      if (METHODS.some((m) => a.expected[m] !== expected[m])) throw new AppError(409, 'ยอดในระบบเปลี่ยนไประหว่างที่นับ กรุณาตรวจอีกครั้ง');
      const diff = closingDiff(counted, a.expected);
      // ตรึงเงินทอนของวันนี้ไว้ ไม่ให้การแก้ของวันก่อนหน้ามากระทบ
      await tx.cashFloat.createMany({ data: { day: date(d), amount: a.float }, skipDuplicates: true });
      await tx.closing.create({ data: { day: date(d), expected: a.expected, counted, diff, closed_by: req.user.id, note } });
      await log(tx, req, 'day.close', { day: d, counted, expected: a.expected, diff, note });
      return { ok: true, diff };
    });
  });
  app.delete('/api/close', { preHandler: owner, schema: dayQuery }, (req) => reopen(req, req.query.day));
  const reopen = (req: FastifyRequest, d: string) => db.$transaction(async (tx) => {
    await lockDay(tx, d);
    const [closing] = await tx.closing.findMany({ where: { day: date(d) } });
    if (closing) {
      await tx.closing.delete({ where: { day: date(d) } });
      await log(tx, req, 'day.reopen', { day: d, counted: closing.counted, diff: closing.diff });
    }
    return { ok: true };
  });
}

/** เงินขาดช่องทางหนึ่งต้องไม่ถูกเงินเกินอีกช่องทางกลบ: มีขาดให้บันทึกยอดที่ขาด */
export function closingDiff(counted: Record<string, number>, expected: Record<string, number>) {
  const gaps = METHODS.map((m) => counted[m] - expected[m]), total = (l: number[]) => l.reduce((s, x) => s + x, 0);
  return total(gaps.filter((x) => x < 0)) || total(gaps);
}
