import type { FastifyInstance } from 'fastify';
import { pgError, Prisma } from './db.ts';

/** ข้อผิดพลาดที่บอกผู้ใช้ได้ตรงๆ */
export class AppError extends Error {
  statusCode: number;
  code?: string;
  constructor(statusCode: number, message: string, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function need(value: string | undefined, message: string) {
  const s = value?.trim();
  if (!s) throw new AppError(400, message);
  return s;
}
/** ใช้กับ .catch() เมื่อชื่อที่ห้ามซ้ำถูกใช้ไปแล้ว */
export const onDuplicate = (message: string) => (e: unknown): never => { throw pgError(e).code === '23505' ? new AppError(409, message) : e; };

function translate(e: unknown): AppError | null {
  if (e instanceof AppError) return e;
  const { code, constraint } = pgError(e);
  if (code === '23P01' || (code === '23505' && constraint?.includes('one_active'))) return new AppError(409, 'หมอนวดหรือจุดบริการนี้มีงานอยู่ในเวลานั้นแล้ว');
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return null;
  if (code === '40P01' || e.code === 'P2034' || e.code === 'P2028') return new AppError(409, 'มีอีกเครื่องกำลังแก้คิวเดียวกัน กรุณาลองใหม่');
  return e.code === 'P2025' ? new AppError(404, 'ไม่พบรายการนี้') : null;
}

export function handleErrors(app: FastifyInstance) {
  app.setErrorHandler((e: Error & { statusCode?: number; validation?: unknown }, req, reply) => {
    if (e.validation) return reply.code(400).send({ error: 'ข้อมูลไม่ถูกต้อง กรุณาตรวจอีกครั้ง' });
    const known = translate(e), status = known?.statusCode ?? e.statusCode ?? 500;
    if (status === 429 && !known) return reply.code(429).send({ error: 'ลองหลายครั้งเกินไป รอ 5 นาทีแล้วลองใหม่' });
    if (status >= 500) req.log.error(e);
    return reply.code(status).send({ error: status >= 500 ? 'ระบบขัดข้อง กรุณาลองใหม่' : (known ?? e).message, code: known?.code });
  });
}
