// เซิร์ฟเวอร์จริง + ฐานข้อมูลทดสอบที่ล้างใหม่ทุกครั้ง เวลาหยุดที่ 14:15 ของวันสาธิต
import { demo } from '../prisma/demo.ts';
import { buildApp } from '../server/app.ts';
import { fixedClock } from '../server/lib/dates.ts';
import { createDb } from '../server/lib/db.ts';
import { resetDatabase, testDatabaseUrl } from '../test/setup.ts';
import { NOW, PASSWORD, PORT } from './settings.ts';

// ใช้ฐานข้อมูลของตัวเอง จะได้รันพร้อมกับ npm run test:api ได้
const url = new URL(testDatabaseUrl()), name = `${url.pathname.slice(1)}_e2e`;
const admin = createDb(url.href);
const [{ found }] = await admin.$queryRaw<[{ found: boolean }]>`SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = ${name}) AS found`;
if (!found) await admin.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
await admin.$disconnect();
url.pathname = `/${name}`;
const db = await resetDatabase(url.href, { OWNER_PASSWORD: PASSWORD, RECEPTION_PASSWORD: PASSWORD });
await demo(db, NOW.slice(0, 10));
const app = await buildApp({ db, support: { name: 'ผู้ดูแล', phone: '000-000-0000' }, clock: fixedClock(NOW) });
await app.listen({ port: PORT, host: '127.0.0.1' });
