// สิ่งที่คนอื่นเพิ่งทำ ให้หน้าจอเด้งบอก อ่านจากประวัติการทำงาน (audit)
import type { App, Context } from '../context.ts';
import { id, obj, optional } from '../lib/schema.ts';

/** แต่ละบทบาทได้รับเฉพาะเรื่องที่ต้องรู้ เรื่องเงินไปที่เจ้าของร้านเท่านั้น */
const ACTIONS: Record<string, string[]> = {
  owner: ['job.create', 'job.cancel', 'job.edit', 'job.pay', 'job.editPay'],
  reception: ['job.create', 'job.cancel', 'job.edit', 'job.undoPay', 'day.close', 'day.reopen'],
};

export default function alertRoutes(app: App, { db, auth }: Context) {
  /** ไม่ส่ง after = เพิ่งเปิดหน้าจอ ตอบแค่จุดเริ่มต้น ไม่ย้อนแจ้งเรื่องเก่า */
  app.get('/api/alerts', { preHandler: auth, schema: { querystring: obj({ after: optional(id) }) } }, async (req) => {
    const newest = (await db.audit.findFirst({ orderBy: { id: 'desc' }, select: { id: true } }))?.id ?? '00000000-0000-0000-0000-000000000000';
    if (req.query.after === undefined) return { last: newest, rows: [] };
    const after = req.query.after, actions = ACTIONS[req.user.role] ?? [];
    const rows = await db.$queryRaw<object[]>`SELECT a.id, a.action, coalesce(nullif(u.name,''), u.username) AS user, j.customer, coalesce(j.day::text, a.detail->>'day') AS day, j.start_min, t.name AS therapist, j.source,
        CASE a.action WHEN 'job.pay' THEN (a.detail->>'net')::int WHEN 'job.editPay' THEN (a.detail->'to'->>'net')::int END AS net
      FROM audit a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN jobs j ON j.id = (a.detail->>'jobId')::uuid LEFT JOIN therapists t ON t.id = j.therapist_id
      WHERE a.id > ${after}::uuid AND a.id <= ${newest}::uuid AND a.user_id IS DISTINCT FROM ${req.user.id}::uuid AND a.action = ANY(${actions}::text[])
      ORDER BY a.id DESC LIMIT 20`;
    return { last: newest, rows: rows.reverse() };
  });
}
