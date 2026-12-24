import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { App, Context, SessionUser } from './context.ts';
import { bangkokClock, type Clock } from './lib/dates.ts';
import type { Db } from './lib/db.ts';
import { AppError, handleErrors } from './lib/errors.ts';
import { sha } from './lib/password.ts';
import type { R2 } from './lib/r2.ts';
import accountRoutes from './routes/accounts.ts';
import alertRoutes from './routes/alerts.ts';
import auditRoutes from './routes/audit.ts';
import authRoutes, { COOKIE } from './routes/auth.ts';
import courseRoutes from './routes/courses.ts';
import attendanceRoutes from './routes/attendance.ts';
import programRoutes from './routes/programs.ts';
import customerRoutes from './routes/customers.ts';
import jobRoutes from './routes/jobs.ts';
import queueRoutes from './routes/queue.ts';
import reportRoutes from './routes/reports.ts';
import staffRoutes from './routes/staff.ts';
import { createImages } from './services/images.ts';
import { createStore } from './services/store.ts';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'";

/** คนที่ร้านติดต่อเมื่อระบบมีปัญหา แสดงท้ายคู่มือ อยู่ในค่าตั้ง ไม่อยู่ในโค้ด เพราะ repo เป็นสาธารณะ */
export interface Support { name: string; phone: string }
interface Options { db: Db; support?: Support | null; r2?: R2 | null; clock?: Clock; secure?: boolean; logger?: FastifyServerOptions['logger'] }

export async function buildApp({ db, support = null, r2 = null, clock = bangkokClock, secure = false, logger = false }: Options) {
  const app: App = Fastify({ logger, trustProxy: secure, ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } }).withTypeProvider<TypeBoxTypeProvider>();
  app.removeContentTypeParser('text/plain'); // ฟอร์มธรรมดาจากเว็บอื่นส่งเข้า API ไม่ได้
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: 3 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  app.decorateRequest('user', null as unknown as SessionUser);
  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY').header('Referrer-Policy', 'same-origin').header('Content-Security-Policy', CSP);
    if (req.url.startsWith('/api/') && !reply.hasHeader('Cache-Control')) reply.header('Cache-Control', 'no-store');
  });
  handleErrors(app);
  await serveWeb(app);

  const auth: Context['auth'] = async (req) => {
    const token = req.cookies[COOKIE];
    const session = token ? await db.session.findFirst({ where: { token_hash: sha(token), expires_at: { gt: new Date() }, user: { active: true } }, select: { user: { select: { id: true, username: true, name: true, role: true } } } }) : null;
    if (!session) throw new AppError(401, 'กรุณาเข้าสู่ระบบ');
    req.user = session.user;
  };
  const owner: Context['owner'] = async (req) => {
    await auth(req);
    if (req.user.role !== 'owner') throw new AppError(403, 'หน้านี้สำหรับเจ้าของร้านเท่านั้น');
  };
  const context: Context = { db, clock, secure, auth, owner, store: createStore(db, clock), images: createImages(r2) };
  for (const register of [authRoutes, queueRoutes, attendanceRoutes, jobRoutes, accountRoutes, customerRoutes, courseRoutes, programRoutes, staffRoutes, auditRoutes, alertRoutes, reportRoutes]) register(app, context);
  app.get('/api/support', { preHandler: auth }, async () => ({ support }));
  app.get('/healthz', async () => { await db.$queryRaw`SELECT 1`; return { ok: true }; });
  return app;
}

/** ส่งหน้าเว็บที่ build แล้ว ทุก route ของหน้าเว็บใช้ index.html เดียวกัน */
async function serveWeb(app: App) {
  const built = existsSync(DIST);
  if (built) await app.register(fastifyStatic, { root: DIST, preCompressed: true, cacheControl: false, setHeaders: (res, path) => { res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'); } });
  app.setNotFoundHandler((req, reply) => {
    const page = built && req.method === 'GET' && !req.url.startsWith('/api/') && !/\.\w+$/.test(req.url.split('?')[0]);
    return page ? reply.sendFile('index.html') : reply.code(404).send({ error: 'ไม่พบหน้านี้' });
  });
}
