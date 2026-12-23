import type { App, Context } from '../context.ts';
import { AppError } from '../lib/errors.ts';
import { checkPassword, newToken, sha } from '../lib/password.ts';
import { obj, text } from '../lib/schema.ts';
import { log } from '../services/audit.ts';

export const COOKIE = 'sid';
const SESSION_HOURS = 16;

export default function authRoutes(app: App, { db, auth, secure }: Context) {
  const cookie = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure };

  app.post('/api/login', { config: { rateLimit: { max: 10, timeWindow: '5 minutes' } }, schema: { body: obj({ username: text(60), password: text(200) }) } }, async (req, reply) => {
    const user = await db.user.findFirst({ where: { username: req.body.username.trim().toLowerCase(), active: true } });
    if (!(await checkPassword(req.body.password, user?.pass_hash)) || !user) throw new AppError(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    const token = newToken();
    await db.session.deleteMany({ where: { expires_at: { lt: new Date() } } });
    await db.session.create({ data: { token_hash: sha(token), user_id: user.id, expires_at: new Date(Date.now() + SESSION_HOURS * 3600e3) } });
    reply.setCookie(COOKIE, token, { ...cookie, maxAge: SESSION_HOURS * 3600 });
    req.user = user;
    await log(db, req, 'auth.login');
    return { username: user.username, name: user.name, role: user.role };
  });

  app.post('/api/logout', async (req, reply) => {
    const token = req.cookies[COOKIE];
    const session = token ? await db.session.findUnique({ where: { token_hash: sha(token) } }) : null;
    if (session) {
      await db.session.deleteMany({ where: { token_hash: session.token_hash } });
      await db.audit.create({ data: { user_id: session.user_id, action: 'auth.logout', detail: {} } });
    }
    reply.clearCookie(COOKIE, cookie);
    return { ok: true };
  });

  app.get('/api/me', { preHandler: auth }, async ({ user }) => ({ username: user.username, name: user.name, role: user.role }));
}
