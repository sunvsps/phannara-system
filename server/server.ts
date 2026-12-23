import { seed } from '../prisma/seed.ts';
import { buildApp } from './app.ts';
import { bangkokClock, fixedClock } from './lib/dates.ts';
import { createDb } from './lib/db.ts';

const env = process.env, production = env.NODE_ENV === 'production';
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const db = createDb(env.DATABASE_URL);
await seed(db, env);
const app = await buildApp({ db, clock: env.FAKE_NOW && !production ? fixedClock(env.FAKE_NOW) : bangkokClock, secure: production, logger: { level: production ? 'info' : 'warn' } });
const port = Number(env.PORT) || 3000;
await app.listen({ port, host: production ? '::' : '127.0.0.1' });
console.log(`Phannara: http://127.0.0.1:${port}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => { await app.close(); await db.$disconnect(); process.exit(0); });
