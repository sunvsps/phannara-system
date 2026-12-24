import { DEFAULT_FLOAT, METHODS, type Method } from '../lib/constants.ts';
import { date } from '../lib/dates.ts';
import type { Tx } from '../lib/db.ts';
import { paidFor } from './payments.ts';

export type ByMethod = Record<Method, number>;
const sum = <T>(list: T[], value: (x: T) => number | null) => list.reduce((s, x) => s + (value(x) ?? 0), 0);
const perMethod = <T>(fn: (m: Method) => T) => Object.fromEntries(METHODS.map((m) => [m, fn(m)])) as Record<Method, T>;

/** บัญชีของวัน: รายรับ ค่ามือ รายจ่าย และเงินที่ควรมีในแต่ละช่องทาง */
export async function dayAccounts(db: Tx, day: string) {
  const at = date(day);
  const expenses = await db.expense.findMany({ where: { day: at }, orderBy: { id: 'asc' }, omit: { day: true } });
  const payouts = (await db.payout.findMany({ where: { day: at }, orderBy: { id: 'asc' }, omit: { day: true }, include: { therapist: { select: { name: true } } } })).map((p) => ({ ...p, therapist: p.therapist.name }));
  const settled = await db.payout.findMany({ where: paidFor(at), select: { therapist_id: true, amount: true } });
  const jobs = await db.job.findMany({ where: { day: at, status: { not: 'cancelled' } }, select: { therapist_id: true, status: true, price: true, net: true, commission: true, pay_method: true } });
  const courseSales = (await db.course.findMany({ where: { sold_day: at, voided: false, pay_method: { not: null }, price: { gt: 0 } }, orderBy: { id: 'asc' }, select: { id: true, package: true, total: true, price: true, pay_method: true, customer: { select: { name: true } } } })).map((k) => ({ ...k, customer: k.customer.name }));
  const closed = await db.closing.findUnique({ where: { day: at }, include: { user: { select: { name: true, username: true } } } });
  const float = (await db.cashFloat.findFirst({ where: { day: { lte: at } }, orderBy: { day: 'desc' } }))?.amount ?? DEFAULT_FLOAT;
  const staff = await db.therapist.findMany({ orderBy: { sort: 'asc' }, select: { id: true, name: true, nick: true } });

  const paid = jobs.filter((j) => j.status === 'paid'), open = jobs.filter((j) => j.status !== 'paid');
  // เงินสดนับจากลิ้นชัก (เงินทอน + เข้า − ออก) ส่วนช่องทางอื่นเทียบกับยอดเงินเข้าในแอป เงินที่โอนออกแสดงแยก
  const flow = perMethod((m) => ({
    in: sum(paid.filter((j) => j.pay_method === m), (j) => j.net) + sum(courseSales.filter((k) => k.pay_method === m), (k) => k.price),
    out: sum([...expenses, ...payouts].filter((x) => x.method === m), (x) => x.amount),
  }));
  const expected = perMethod((m) => (m === 'cash' ? float + flow.cash.in - flow.cash.out : flow[m].in));
  const courseRevenue = sum(courseSales, (k) => k.price);
  const revenue = sum(paid, (j) => j.net) + courseRevenue, commission = sum(paid, (j) => j.commission), expense = sum(expenses, (e) => e.amount);
  const therapists = staff.map((t) => {
    const mine = paid.filter((j) => j.therapist_id === t.id), earned = sum(mine, (j) => j.commission);
    return { ...t, jobs: mine.length, sales: sum(mine, (j) => j.net), earned, owed: earned - sum(settled.filter((p) => p.therapist_id === t.id), (p) => p.amount) };
  });
  return {
    day, revenue, courseRevenue, courseSales, commission, expense, profit: revenue - commission - expense, paidCount: paid.length, openCount: open.length, openAmount: sum(open, (j) => j.price),
    float, flow, expected, expenses, payouts, therapists, backlog: await backlog(db, day), unclosed: await unclosedDays(db, day), who: await recordedBy(db, day),
    closing: closed && { expected: closed.expected as ByMethod, counted: closed.counted as ByMethod, diff: closed.diff, note: closed.note, closed_at: closed.closed_at, closed_by: closed.user.name || closed.user.username },
  };
}

/** ค่ามือของวันก่อนๆ ที่ยังไม่จ่าย ต้องไม่หายไปเงียบๆ */
const backlog = (db: Tx, day: string) => db.$queryRaw<{ day: string; id: string; name: string; owed: number }[]>`
  SELECT x.day::text AS day, x.therapist_id AS id, t.name, sum(x.n)::int AS owed FROM (
    SELECT day, therapist_id, commission AS n FROM jobs WHERE status = 'paid' AND day < ${day}::date
    UNION ALL SELECT coalesce(for_day, day), therapist_id, -amount FROM payouts WHERE coalesce(for_day, day) < ${day}::date) x
  JOIN therapists t ON t.id = x.therapist_id GROUP BY x.day, x.therapist_id, t.name HAVING sum(x.n) > 0 ORDER BY x.day, x.therapist_id`;

/** วันที่มีงานใน 60 วันล่าสุดแต่ยังไม่ได้ปิดยอด */
const unclosedDays = async (db: Tx, day: string) => (await db.$queryRaw<{ day: string }[]>`
  SELECT DISTINCT j.day::text AS day FROM jobs j WHERE j.day < ${day}::date AND j.day > ${day}::date - 60 AND status <> 'cancelled' AND NOT EXISTS (SELECT 1 FROM closings k WHERE k.day = j.day) ORDER BY 1`).map((r) => r.day);

/** ใครบันทึกรายการไหน (j = งาน, e = รายจ่าย, k = คอร์ส) เอาจากประวัติการทำงาน */
const recordedBy = async (db: Tx, day: string) => Object.fromEntries((await db.$queryRaw<{ k: string; name: string }[]>`
  SELECT DISTINCT ON (k) k, name FROM (
    SELECT a.id, coalesce(nullif(u.name, ''), u.username) AS name, CASE WHEN a.action IN ('job.pay','job.past','job.editPay') THEN 'j' || (a.detail->>'jobId') WHEN a.action LIKE 'expense.%' THEN 'e' || (a.detail->>'id') ELSE 'k' || (a.detail->>'id') END AS k
    FROM audit a JOIN users u ON u.id = a.user_id WHERE a.action IN ('job.pay','job.past','job.editPay','expense.create','expense.edit','course.create') AND a.at >= ${day}::date - 1) x
  WHERE k IN (SELECT 'j' || id FROM jobs WHERE day = ${day}::date UNION ALL SELECT 'e' || id FROM expenses WHERE day = ${day}::date UNION ALL SELECT 'k' || id FROM courses WHERE sold_day = ${day}::date) ORDER BY k, x.id DESC`).map((r) => [r.k, r.name])) as Record<string, string>;

/** สรุปย้อนหลังรายวันหรือรายเดือน */
export async function periodAccounts(db: Tx, from: string, to: string, by: 'day' | 'month') {
  const range = { gte: date(from), lte: date(to) };
  const rows = await db.$queryRaw<{ day: string; revenue: number; commission: number; expense: number; jobs: number; open: number; diff: number | null; days: number; closed: number }[]>`WITH
      j AS (SELECT day, coalesce(sum(net) FILTER (WHERE status = 'paid'), 0) AS revenue, coalesce(sum(commission), 0) AS commission, count(*) FILTER (WHERE status = 'paid') AS jobs, count(*) FILTER (WHERE status IN ('pend','in')) AS open
        FROM jobs WHERE day BETWEEN ${from}::date AND ${to}::date AND status <> 'cancelled' GROUP BY day),
      s AS (SELECT sold_day AS day, sum(price) AS courses FROM courses WHERE sold_day BETWEEN ${from}::date AND ${to}::date AND NOT voided AND pay_method IS NOT NULL GROUP BY sold_day),
      e AS (SELECT day, sum(amount) AS expense FROM expenses WHERE day BETWEEN ${from}::date AND ${to}::date GROUP BY day)
    SELECT date_trunc(${by}::text, day)::date::text AS day, (sum(coalesce(revenue,0)) + sum(coalesce(courses,0)))::int AS revenue, sum(coalesce(commission,0))::int AS commission, sum(coalesce(expense,0))::int AS expense,
      sum(coalesce(jobs,0))::int AS jobs, sum(coalesce(open,0))::int AS open, coalesce(nullif(sum(least(k.diff,0)),0), sum(k.diff))::int AS diff, count(*)::int AS days, count(k.day)::int AS closed
    FROM j FULL JOIN s USING (day) FULL JOIN e USING (day) LEFT JOIN closings k USING (day) GROUP BY 1 ORDER BY 1 DESC`;
  const groups = await db.expense.groupBy({ by: ['category'], where: { day: range }, _sum: { amount: true }, _count: true, orderBy: { _sum: { amount: 'desc' } } });
  const expenses = await db.expense.findMany({ where: { day: range }, orderBy: [{ day: 'desc' }, { id: 'desc' }], take: 300 });
  return { rows, cats: groups.map((g) => ({ category: g.category, amount: g._sum.amount ?? 0, n: g._count })), expenses };
}
