import { bangkokClock, buildApp } from './app.js';
import { createPool, setup } from './db.js';

const env = process.env;
if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const production = env.NODE_ENV === 'production';
let clock = bangkokClock;
if (env.FAKE_NOW && !production) {
  const [day, t] = env.FAKE_NOW.split('T');
  const [h, m] = t.split(':').map(Number);
  clock = () => ({ day, min: h * 60 + m });
}
const pool = createPool(env.DATABASE_URL);
pool.on('error', (e) => console.error('db', e.message));
await setup(pool, env);
const app = await buildApp({ pool, clock, secure: production, logger: { level: production ? 'info' : 'warn' } });
await app.listen({ port: Number(env.PORT) || 3000, host: production ? '::' : '127.0.0.1' });
console.log(`Phannara: http://127.0.0.1:${env.PORT || 3000}`);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, async () => { await app.close(); await pool.end(); process.exit(0); });
