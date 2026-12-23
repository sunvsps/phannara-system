import type { FastifyRequest } from 'fastify';
import type { Tx } from '../lib/db.ts';

/** บันทึกว่าใครทำอะไร อยู่ใน transaction เดียวกับงานที่ทำ */
export const log = (db: Tx, req: FastifyRequest, action: string, detail: object = {}) =>
  db.audit.create({ data: { user_id: req.user.id, action, detail: JSON.parse(JSON.stringify(detail)) } });
