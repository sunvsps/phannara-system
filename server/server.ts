import { seed } from '../prisma/seed.ts';
import { buildApp } from './app.ts';
import { bangkokClock, fixedClock } from './lib/dates.ts';
import { createDb } from './lib/db.ts';
import { r2FromEnv } from './lib/r2.ts';
import { startAutoLeave } from './services/attendance.ts';
import { moveImagesToR2 } from './services/images.ts';

const env = process.env, production = env.NODE_ENV === 'production';
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const r2 = r2FromEnv(env);
if (production && !r2) throw new Error('R2 settings are required in production');
const support = env.SUPPORT_PHONE ? { name: env.SUPPORT_NAME ?? '', phone: env.SUPPORT_PHONE } : null;
const db = createDb(env.DATABASE_URL);
await seed(db, env);
const clock = env.FAKE_NOW && !production ? fixedClock(env.FAKE_NOW) : bangkokClock;
const app = await buildApp({ db, r2, support, clock, secure: production, logger: { level: production ? 'info' : 'warn' } });
const port = Number(env.PORT) || 3000;
await app.listen({ port, host: production ? '::' : '127.0.0.1' });
console.log(`Phannara: http://127.0.0.1:${port}`);
// ย้ายไม่สำเร็จก็ยังเปิดร้านได้ รูปเดิมยังอยู่ในฐานข้อมูล และจะลองใหม่เมื่อเปิดครั้งถัดไป
if (r2) moveImagesToR2(db, r2).then((n) => { if (n) console.log(`Moved ${n} images to R2`); }, (e) => console.error('Moving images to R2 failed', e));
const stopAutoLeave = startAutoLeave(db, clock);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { stopAutoLeave(); await app.close(); await db.$disconnect(); process.exit(0); });
