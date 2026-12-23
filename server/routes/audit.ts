import type { App, Context } from '../context.ts';
import { day, obj, optional, Type } from '../lib/schema.ts';

const KINDS = {
  money: '^(job\\.(pay|editPay|undoPay)|expense|payout|float|day\\.)',
  queue: '^(job\\.(create|arrive|checkin|cancel|edit|form)$|attendance)',
  admin: '^(customer|course|promotion|therapist|user|report)\\.',
  auth: '^auth\\.',
};
const number = Type.String({ pattern: '^[1-9][0-9]{0,8}$' });

export default function auditRoutes(app: App, { db, owner }: Context) {
  app.get('/api/audit', { preHandler: owner, schema: { querystring: obj({ day: optional(day), kind: optional(Type.Enum(['money', 'queue', 'admin', 'auth'])), user: optional(number), before: optional(number) }) } }, async (req) => {
    const { day: d = null, kind, user, before } = req.query;
    const pattern = kind ? KINDS[kind] : null, userId = user ? Number(user) : null, beforeId = before ? Number(before) : null;
    const rows = await db.$queryRaw<object[]>`SELECT a.id, a.at, a.action, a.detail, u.role, coalesce(nullif(u.name,''), u.username) AS user,
        coalesce(j.customer, cu.name, kc.name) AS customer, j.service_name, j.day::text AS job_day, j.start_min, coalesce(t.name, jt.name) AS therapist, k.package, p.name AS promotion, tu.username AS target
      FROM audit a LEFT JOIN users u ON u.id = a.user_id
        LEFT JOIN jobs j ON j.id = (a.detail->>'jobId')::int LEFT JOIN therapists jt ON jt.id = j.therapist_id
        LEFT JOIN therapists t ON t.id = CASE WHEN a.action LIKE 'therapist.%' THEN (a.detail->>'id')::int ELSE coalesce(a.detail->>'therapistId', a.detail->>'therapist_id')::int END
        LEFT JOIN customers cu ON a.action LIKE 'customer.%' AND cu.id = (a.detail->>'id')::int
        LEFT JOIN courses k ON a.action LIKE 'course.%' AND k.id = (a.detail->>'id')::int LEFT JOIN customers kc ON kc.id = k.customer_id
        LEFT JOIN promotions p ON a.action LIKE 'promotion.%' AND p.id = (a.detail->>'id')::int
        LEFT JOIN users tu ON a.action LIKE 'user.%' AND tu.id = (a.detail->>'id')::int
      WHERE (${d}::date IS NULL OR (a.at AT TIME ZONE 'Asia/Bangkok')::date = ${d}::date) AND (${pattern}::text IS NULL OR a.action ~ ${pattern}::text)
        AND (${userId}::int IS NULL OR a.user_id = ${userId}::int) AND (${beforeId}::int IS NULL OR a.id < ${beforeId}::int)
      ORDER BY a.id DESC LIMIT 100`;
    const users = (await db.user.findMany({ orderBy: [{ role: 'asc' }, { id: 'asc' }] })).map((u) => ({ id: u.id, role: u.role, name: u.name || u.username }));
    return { rows, users };
  });
}
