import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../generated/prisma/client.ts';
import { ymd } from './dates.ts';

/** วันที่อ่านออกมาเป็น 'YYYY-MM-DD' เสมอ ตอนค้นหรือบันทึกใช้ date('YYYY-MM-DD') */
const dates = Prisma.defineExtension({
  result: {
    job: { day: { needs: { day: true }, compute: (r) => ymd(r.day) } },
    expense: { day: { needs: { day: true }, compute: (r) => ymd(r.day) } },
    closing: { day: { needs: { day: true }, compute: (r) => ymd(r.day) } },
    payout: { day: { needs: { day: true }, compute: (r) => ymd(r.day) }, for_day: { needs: { for_day: true }, compute: (r) => r.for_day && ymd(r.for_day) } },
    course: { sold_day: { needs: { sold_day: true }, compute: (r) => ymd(r.sold_day) }, expires: { needs: { expires: true }, compute: (r) => ymd(r.expires) } },
  },
});

export const createDb = (url: string) => new PrismaClient({
  adapter: new PrismaPg({ connectionString: url, max: 10 }, { onPoolError: (e) => console.error('db', e.message) }),
  transactionOptions: { maxWait: 10_000, timeout: 20_000 },
}).$extends(dates);

export type Db = ReturnType<typeof createDb>;
/** ใช้ได้ทั้งใน transaction และนอก transaction */
export type Tx = Parameters<Parameters<Db['$transaction']>[0]>[0];
export type Job = Prisma.Result<Db['job'], object, 'findFirstOrThrow'>;
export { Prisma };

/** รหัส error ของ Postgres และชื่อ constraint ที่ชน */
export function pgError(e: unknown): { code?: string; constraint?: string } {
  if (!(e instanceof Prisma.PrismaClientKnownRequestError)) return {};
  const cause = (e.meta?.driverAdapterError as { cause?: { originalCode?: string; constraint?: { index?: string } } } | undefined)?.cause;
  return { code: cause?.originalCode, constraint: cause?.constraint?.index };
}
