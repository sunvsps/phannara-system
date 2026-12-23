import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { fileURLToPath } from 'node:url';
import { checkPassword, newToken, sha } from './auth.js';
import { tx } from './db.js';
import { CLOSE, OPEN, assign, freeBeds, line, ranking, suggest } from './queue.js';
import adminRoutes from './admin.js';
import reportRoutes from './reports.js';

const RATE = 40; // ค่ามือ % ของราคาหลังหักส่วนลด
const METHODS = ['cash', 'promptpay', 'card', 'alipay'];
const DEFAULT_FLOAT = 1000;
const SESSION_HOURS = 16;
export const CONDITIONS = ['ความดันสูง / ต่ำเกินเกณฑ์', 'โรคผิวหนัง / แพ้ผลิตภัณฑ์', 'ปัญหาหัวใจ', 'อาการทางสมอง / ระบบประสาท', 'เส้นเลือดขอด / ปัญหาเส้นเลือด', 'ปัญหาเอ็น ข้อ กระดูก', 'ผ่าตัดภายใน 6 เดือนที่ผ่านมา', 'ตั้งครรภ์', 'ประจำเดือน', 'เจ็บปวดหรือมีจุดที่ต้องเลี่ยง'];

export class Err extends Error {
  constructor(status, msg, code) { super(msg); this.statusCode = status; this.code = code; }
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function bangkokClock() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}

const id = { type: 'integer', minimum: 1, maximum: 2147483647 };
const day = { type: 'string', format: 'date' };
const money = { type: 'integer', minimum: 1, maximum: 10000000 };
const minute = { type: 'integer', minimum: 0, maximum: 1439 };
export const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
export const health = obj({ flag: { type: 'boolean' }, conditions: { type: 'array', maxItems: 10, uniqueItems: true, items: { enum: CONDITIONS } }, note: { type: 'string', maxLength: 500 } });
const item = obj({
  customer: { type: 'string', maxLength: 120 }, gender: { enum: ['F', 'M', 'O'] }, customerId: id, phone: { type: 'string', maxLength: 60 }, note: { type: 'string', maxLength: 300 }, serviceId: id, start: minute,
  therapistId: id, bedId: id, rush: { type: 'boolean' }, acceptMale: { type: 'boolean' }, health,
}, ['gender', 'serviceId', 'start']);
const items = { type: 'array', minItems: 1, maxItems: 8, items: item };
const pay = obj({ method: { enum: [...METHODS, 'course'] }, promotionId: id, courseId: id }, ['method']);

export async function buildApp({ pool, clock = bangkokClock, secure = false, logger = false }) {
  const app = Fastify({ logger, trustProxy: secure, ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } });
  app.removeContentTypeParser('text/plain'); // a plain cross-site form cannot reach the API
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer', bodyLimit: 3 * 1024 * 1024 }, (req, body, done) => done(null, body));
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(fastifyStatic, { root: fileURLToPath(new URL('../public', import.meta.url)), cacheControl: false });

  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY').header('Referrer-Policy', 'same-origin')
      .header('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'");
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });
  app.setErrorHandler((e, req, reply) => {
    if (e.code === '23P01' || (e.code === '23505' && /one_active/.test(e.constraint))) return reply.code(409).send({ error: 'หมอนวดหรือจุดบริการนี้มีงานอยู่ในเวลานั้นแล้ว' });
    if (e.code === '40P01') return reply.code(409).send({ error: 'มีอีกเครื่องกำลังแก้คิวเดียวกัน กรุณาลองใหม่' });
    if (e.validation) return reply.code(400).send({ error: 'ข้อมูลไม่ถูกต้อง กรุณาตรวจอีกครั้ง' });
    const status = e.statusCode || 500;
    if (status >= 500) req.log.error(e);
    return reply.code(status).send({ error: status >= 500 ? 'ระบบขัดข้อง กรุณาลองใหม่' : e.message, code: e instanceof Err ? e.code : undefined });
  });

  // ---------- login ----------
  const COOKIE = 'sid';
  const cookieOpts = { path: '/', httpOnly: true, sameSite: 'lax', secure };
  app.decorateRequest('user', null);
  const auth = async (req) => {
    const token = req.cookies[COOKIE];
    const { rows } = token ? await pool.query('SELECT u.id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() AND u.active', [sha(token)]) : { rows: [] };
    if (!rows[0]) throw new Err(401, 'กรุณาเข้าสู่ระบบ');
    req.user = rows[0];
  };
  const owner = async (req) => {
    await auth(req);
    if (req.user.role !== 'owner') throw new Err(403, 'หน้านี้สำหรับเจ้าของร้านเท่านั้น');
  };
  app.post('/api/login', { config: { rateLimit: { max: 10, timeWindow: '5 minutes' } }, schema: { body: obj({ username: { type: 'string', maxLength: 60 }, password: { type: 'string', maxLength: 200 } }) } }, async (req, reply) => {
    const { rows: [u] } = await pool.query('SELECT * FROM users WHERE username = $1 AND active', [req.body.username.trim().toLowerCase()]);
    if (!(await checkPassword(req.body.password, u?.pass_hash))) throw new Err(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    const token = newToken();
    await pool.query('DELETE FROM sessions WHERE expires_at < now()');
    await pool.query(`INSERT INTO sessions VALUES ($1, $2, now() + $3 * interval '1 hour')`, [sha(token), u.id, SESSION_HOURS]);
    reply.setCookie(COOKIE, token, { ...cookieOpts, maxAge: SESSION_HOURS * 3600 });
    req.user = u;
    await log(pool, req, 'auth.login', {});
    return { username: u.username, name: u.name, role: u.role };
  });
  app.post('/api/logout', async (req, reply) => {
    if (req.cookies[COOKIE]) {
      const { rows: [s] } = await pool.query('DELETE FROM sessions WHERE token_hash = $1 RETURNING user_id', [sha(req.cookies[COOKIE])]);
      if (s) await pool.query(`INSERT INTO audit(user_id, action, detail) VALUES ($1, 'auth.logout', '{}')`, [s.user_id]);
    }
    reply.clearCookie(COOKIE, cookieOpts);
    return { ok: true };
  });
  app.get('/api/me', { preHandler: auth }, async (req) => ({ username: req.user.username, name: req.user.name, role: req.user.role }));
  app.get('/healthz', async () => { await pool.query('SELECT 1'); return { ok: true }; });

  // ---------- shared ----------
  const log = (c, req, action, detail) => c.query('INSERT INTO audit(user_id, action, detail) VALUES ($1, $2, $3)', [req.user.id, action, JSON.stringify(detail)]);
  const isClosed = async (c, d) => (await c.query('SELECT 1 FROM closings WHERE day = $1', [d])).rowCount > 0;
  // ทุกการแก้ไขของวันเดียวกันเข้าคิวกัน สองเครื่องกดพร้อมกันจึงไม่ชนกัน
  const change = (d, fn) => tx(pool, async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(19, $1::date - date \'2000-01-01\')', [d]);
    if (await isClosed(c, d)) throw new Err(409, 'ปิดยอดวันนี้แล้ว เจ้าของร้านต้องเปิดยอดก่อนแก้ไข');
    return fn(c);
  });
  const changeJob = async (jobId, fn) => {
    const { rows: [r] } = await pool.query('SELECT day FROM jobs WHERE id = $1', [jobId]);
    if (!r) throw new Err(404, 'ไม่พบคิวนี้');
    return change(r.day, async (c) => fn(c, (await c.query('SELECT * FROM jobs WHERE id = $1 FOR UPDATE', [jobId])).rows[0]));
  };
  const context = async (c, d) => {
    const t = clock();
    const therapists = (await c.query('SELECT t.id, t.name, t.nick, t.gender, t.sort, md5(t.photo) AS photo, a.arrived, a.left_at FROM therapists t LEFT JOIN attendance a ON a.therapist_id = t.id AND a.day = $1 WHERE t.active ORDER BY t.sort', [d])).rows;
    const beds = (await c.query('SELECT id, name, kind FROM beds WHERE active ORDER BY sort')).rows;
    const jobs = (await c.query(`SELECT j.id, j.day, j.start_min, j.end_min, j.minutes, j.service_name, j.price, j.customer, j.gender, j.therapist_id, j.bed_id, j.source, j.requested, j.status, j.health, j.discount_pct, j.net, j.commission, j.pay_method, j.kind, j.oil, j.note, j.promo_id, j.promo_name, j.course_id, j.customer_id, j.here_min, j.created_at,
        t.name AS therapist, t.nick AS therapist_nick, b.name AS bed, cu.phone, cu.tier, cu.age, cu.country, cu.notes AS customer_notes, co.package AS course_package,
        EXISTS (SELECT 1 FROM job_forms f WHERE f.job_id = j.id) AS has_form
      FROM jobs j JOIN therapists t ON t.id = j.therapist_id JOIN beds b ON b.id = j.bed_id LEFT JOIN customers cu ON cu.id = j.customer_id LEFT JOIN courses co ON co.id = j.course_id WHERE j.day = $1 AND j.status <> 'cancelled' ORDER BY j.start_min, j.id`, [d])).rows;
    return { therapists, beds, jobs, now: d === t.day ? t.min : null };
  };
  const healthValue = (h) => (h.flag ? { flag: true, conditions: h.conditions, note: h.note.trim() } : { flag: false, conditions: [], note: '' });

  // ---------- queue ----------
  app.get('/api/day', { preHandler: auth, schema: { querystring: obj({ day }, []) } }, async (req) => {
    const t = clock();
    const d = req.query.day || t.day;
    const ctx = await context(pool, d);
    if (req.user.role !== 'owner') ctx.jobs.forEach((j) => delete j.commission);
    const services = (await pool.query('SELECT id, name, kind, minutes, price FROM services WHERE active ORDER BY sort')).rows;
    const promotions = (await pool.query("SELECT id, name, detail, pct, tier, from_min, to_min, kinds, active FROM promotions WHERE type = 'discount' ORDER BY id")).rows;
    const courses = (await pool.query(`SELECT id, customer_id, package, remaining, total, expires FROM courses
      WHERE active AND remaining > 0 AND expires >= $1 AND customer_id = ANY($2) ORDER BY expires`, [d, ctx.jobs.map((j) => j.customer_id).filter(Boolean)])).rows;
    return { ...ctx, promotions, courses, day: d, today: t.day, clock: t.min, ranking: ranking(ctx), services, conditions: CONDITIONS, closed: await isClosed(pool, d) };
  });

  app.put('/api/attendance', { preHandler: auth, schema: { body: obj({ therapistId: id, action: { enum: ['arrive', 'leave', 'back', 'undo'] } }) } }, async (req) => {
    const t = clock();
    const { therapistId, action } = req.body;
    return change(t.day, async (c) => {
      const open = (await c.query(`SELECT 1 FROM jobs WHERE day = $1 AND therapist_id = $2 AND status IN ('pend','in')`, [t.day, therapistId])).rowCount;
      if (action === 'arrive') await c.query('INSERT INTO attendance(day, therapist_id, arrived) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [t.day, therapistId, t.min]);
      if (action === 'leave') {
        if (open) throw new Err(409, 'ยังมีคิวค้างอยู่ จัดการคิวก่อนลงเวลากลับ');
        await c.query('UPDATE attendance SET left_at = $3 WHERE day = $1 AND therapist_id = $2', [t.day, therapistId, t.min]);
      }
      if (action === 'back') await c.query('UPDATE attendance SET left_at = NULL WHERE day = $1 AND therapist_id = $2', [t.day, therapistId]);
      if (action === 'undo') {
        if ((await c.query(`SELECT 1 FROM jobs WHERE day = $1 AND therapist_id = $2 AND status IN ('in','paid')`, [t.day, therapistId])).rowCount) throw new Err(409, 'รับงานไปแล้ว จึงยกเลิกเวลาไม่ได้');
        await c.query('DELETE FROM attendance WHERE day = $1 AND therapist_id = $2', [t.day, therapistId]);
      }
      await log(c, req, `attendance.${action}`, { day: t.day, therapistId, at: t.min });
      return { ok: true };
    });
  });

  const prepare = async (c, ctx, list) => {
    const { rows } = await c.query('SELECT * FROM services WHERE active AND id = ANY($1)', [list.map((x) => x.serviceId)]);
    return list.map((x) => {
      const s = rows.find((r) => r.id === x.serviceId);
      if (!s) throw new Err(400, 'ไม่พบโปรแกรมนี้');
      return { ...x, kind: s.kind, minutes: s.minutes, price: s.price, name: s.name };
    });
  };
  // Walk-in ที่กรอกฟอร์มนานจนเลยเวลา ให้เริ่มจากเวลาปัจจุบัน
  const normalise = (d, source, list) => {
    const t = clock();
    if (d < t.day) throw new Err(400, 'ลงคิวย้อนหลังไม่ได้');
    if (source === 'walkin' && d !== t.day) throw new Err(400, 'Walk-in ลงได้เฉพาะวันนี้');
    return list.map((x) => {
      if (d === t.day && x.start < t.min) {
        if (source === 'booking') throw new Err(400, 'เวลานี้ผ่านไปแล้ว');
        return { ...x, start: t.min };
      }
      return x;
    });
  };
  const digits = (s) => (s || '').replace(/\D/g, '');
  const customerFor = async (c, x, walkin) => {
    const name = x.customer.trim();
    const h = x.health ? JSON.stringify(healthValue(x.health)) : null;
    let cu;
    if (x.customerId) [cu] = (await c.query('SELECT id FROM customers WHERE id = $1', [x.customerId])).rows;
    else if (digits(x.phone).length >= 8) [cu] = (await c.query(`SELECT id FROM customers WHERE regexp_replace(phone, '\\D', '', 'g') = $1 AND lower(name) = lower($2) LIMIT 1`, [digits(x.phone), name])).rows;
    if (x.customerId && !cu) throw new Err(400, 'ไม่พบลูกค้าคนนี้');
    if (cu) {
      await c.query(`UPDATE customers SET health = coalesce($2, health), phone = CASE WHEN phone = '' THEN $3 ELSE phone END WHERE id = $1`, [cu.id, h, x.phone?.trim() || '']);
      return cu.id;
    }
    return (await c.query('INSERT INTO customers(name, phone, gender, tier, health) VALUES ($1,$2,$3,$4,$5) RETURNING id', [name, x.phone?.trim() || '', x.gender, walkin ? 'Walk-in Guest' : 'Standard Guest', h])).rows[0].id;
  };
  const newJobs = obj({ day, source: { enum: ['booking', 'walkin'] }, items });

  app.post('/api/preview', { preHandler: auth, schema: { body: newJobs } }, async (req) => {
    const { day: d, source } = req.body;
    const ctx = await context(pool, d);
    const list = await prepare(pool, ctx, normalise(d, source, req.body.items));
    const last = list.at(-1);
    const plan = assign(ctx, list);
    const uneven = plan.length > 1 && plan.some((r) => r.start !== plan[0].start);
    return {
      hint: uneven || plan.some((r) => r.error) ? suggest(ctx, list) : null,
      results: plan.map((r, i) => (r.error ? { error: r.error } : { therapist: r.therapist.name, bed: r.bed.name, start: r.start, end: r.end, wait: r.wait, ask: r.ask, waitUntil: r.waitUntil, price: list[i].price })),
      line: line(ctx, last).map((q) => ({ id: q.t.id, n: q.n, wait: q.wait })),
      beds: freeBeds(ctx, last.kind, last.start, last.start + last.minutes).map((b) => b.id),
    };
  });

  app.post('/api/jobs', { preHandler: auth, schema: { body: newJobs } }, async (req) => {
    const { day: d, source } = req.body;
    const walkin = source === 'walkin';
    for (const x of req.body.items) {
      if (!x.customer?.trim()) throw new Err(400, 'กรุณาใส่ชื่อลูกค้า');
      if (walkin && !x.health) throw new Err(400, 'กรุณาตอบข้อมูลสุขภาพก่อน');
    }
    return change(d, async (c) => {
      const ctx = await context(c, d);
      const list = await prepare(c, ctx, normalise(d, source, req.body.items));
      const out = [];
      for (const [i, r] of assign(ctx, list).entries()) {
        const x = list[i];
        if (r.error) throw new Err(409, `${x.customer.trim()}: ${r.error}`);
        if (r.ask && !x.acceptMale) throw new Err(409, `${x.customer.trim()}: ว่างแค่หมอนวดชาย กรุณาถามลูกค้าก่อน`, 'ASK_MALE');
        const busy = ctx.jobs.some((j) => j.status === 'in' && (j.therapist_id === r.therapist.id || j.bed_id === r.bed.id));
        const status = walkin && !busy && r.start <= ctx.now + 5 ? 'in' : 'pend';
        const customerId = await customerFor(c, x, walkin);
        const { rows: [j] } = await c.query(`INSERT INTO jobs(day, start_min, end_min, minutes, service_name, price, customer, gender, therapist_id, bed_id, source, requested, status, health, kind, customer_id, note, here_min)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
        [d, r.start, r.end, x.minutes, x.name, x.price, x.customer.trim(), x.gender, r.therapist.id, r.bed.id, source, Boolean(x.therapistId), status, walkin ? JSON.stringify(healthValue(x.health)) : null, x.kind, customerId, x.note?.trim() || '', walkin ? ctx.now : null]);
        await log(c, req, 'job.create', { jobId: j.id, source, therapistId: r.therapist.id, price: x.price });
        out.push({ id: j.id, customer: x.customer.trim(), status, therapist: r.therapist.name, bed: r.bed.name, start: r.start });
      }
      return { jobs: out };
    });
  });

  const idParam = { params: obj({ id: { type: 'string', pattern: '^[1-9][0-9]{0,8}$' } }) };

  app.post('/api/jobs/:id/checkin', { preHandler: auth, schema: { ...idParam, body: obj({ health, wait: { type: 'boolean' } }, []) } }, (req) => changeJob(req.params.id, async (c, j) => {
    const t = clock();
    if (j.status !== 'pend') throw new Err(409, 'คิวนี้เช็คอินหรือยกเลิกไปแล้ว');
    if (j.day !== t.day) throw new Err(409, 'เช็คอินได้เฉพาะคิวของวันนี้');
    if (!j.health && !req.body.health) throw new Err(400, 'กรุณาตอบข้อมูลสุขภาพก่อน');
    const h = JSON.stringify(req.body.health ? healthValue(req.body.health) : j.health);
    if (req.body.health && j.customer_id) await c.query('UPDATE customers SET health = $2 WHERE id = $1', [j.customer_id, h]);
    // หมอหรือเตียงยังไม่ว่าง: บันทึกว่าลูกค้ามาถึงแล้วพร้อมข้อมูลสุขภาพ ไม่ให้ต้องกรอกใหม่
    const busy = (await c.query(`SELECT 1 FROM jobs WHERE status = 'in' AND day = $3 AND (therapist_id = $1 OR bed_id = $2)`, [j.therapist_id, j.bed_id, j.day])).rowCount;
    if (busy || req.body.wait) {
      await c.query('UPDATE jobs SET health = $2, here_min = coalesce(here_min, $3) WHERE id = $1', [j.id, h, t.min]);
      if (j.here_min == null) await log(c, req, 'job.arrive', { jobId: j.id });
      return { ok: true, waiting: true, warning: busy ? 'บันทึกว่ามาถึงแล้ว เริ่มนวดได้เมื่อหมอนวดและเตียงว่าง (เก็บเงินงานก่อนหน้าก่อน)' : null };
    }
    const start = (s) => c.query(`UPDATE jobs SET status = 'in', health = $2, start_min = $3, end_min = $4 WHERE id = $1`, [j.id, h, s, s + j.minutes]);
    // ใช้เวลาที่เริ่มนวดจริง ถ้าไปชนคิวถัดไปให้คงเวลาเดิมไว้และเตือน
    // งานที่เก็บเงินในนาทีเดียวกันกินเวลาถึงนาทีถัดไป จึงลองเลื่อนอีก 1 นาทีก่อน
    let warning = `ถ้านวดครบเวลาจะเสร็จ ${hhmm(t.min + j.minutes)} ซึ่งชนคิวถัดไป`;
    await c.query('SAVEPOINT s');
    for (const s of [t.min, t.min + 1, j.start_min]) {
      try {
        await start(s);
        if (s !== j.start_min || s === t.min) warning = null;
        break;
      } catch (e) {
        if (e.code !== '23P01' || s === j.start_min) throw e;
        await c.query('ROLLBACK TO SAVEPOINT s');
      }
    }
    await log(c, req, 'job.checkin', { jobId: j.id });
    return { ok: true, warning };
  }));

  app.post('/api/jobs/:id/cancel', { preHandler: auth, schema: idParam }, (req) => changeJob(req.params.id, async (c, j) => {
    if (j.status === 'in' && req.user.role !== 'owner') throw new Err(403, 'เช็คอินแล้ว ให้เจ้าของร้านเป็นคนยกเลิก');
    if (!['pend', 'in'].includes(j.status)) throw new Err(409, 'คิวนี้จ่ายเงินหรือยกเลิกไปแล้ว');
    await c.query(`UPDATE jobs SET status = 'cancelled' WHERE id = $1`, [j.id]);
    await log(c, req, 'job.cancel', { jobId: j.id, from: j.status });
    return { ok: true };
  }));

  // ---------- money ----------
  const share = (n) => Math.round(n * RATE / 100);
  // คิดยอดและค่ามือ: จ่ายปกติ = 40% ของยอดหลังลด, ตัดคอร์ส = 40% ของมูลค่าคอร์สต่อครั้ง
  const settle = async (c, j, { method, promotionId, courseId }) => {
    if ((method === 'course') !== Boolean(courseId)) throw new Err(400, 'กรุณาเลือกคอร์สที่จะตัด');
    if (method === 'course') {
      if (promotionId) throw new Err(400, 'ตัดคอร์สใช้ร่วมกับโปรโมชั่นไม่ได้');
      const { rows: [k] } = await c.query('SELECT * FROM courses WHERE id = $1 FOR UPDATE', [courseId]);
      if (!k || k.customer_id !== j.customer_id) throw new Err(400, 'คอร์สนี้ไม่ใช่ของลูกค้าคนนี้');
      if (!k.active || k.expires < j.day) throw new Err(409, 'คอร์สนี้หมดอายุหรือปิดไปแล้ว');
      if (k.remaining < 1) throw new Err(409, 'คอร์สนี้ใช้ครบแล้ว');
      return { method, net: 0, com: share(k.price / k.total), pct: 0, promo: null, course: k };
    }
    let promo = null;
    if (promotionId) {
      const { rows: [p] } = await c.query(`SELECT p.*, cu.tier AS customer_tier FROM promotions p LEFT JOIN customers cu ON cu.id = $2 WHERE p.id = $1 AND type = 'discount'`, [promotionId, j.customer_id]);
      const ok = p && (p.id === j.promo_id || (p.active && (!p.tier || p.tier === p.customer_tier) && (!p.kinds || p.kinds.includes(j.kind)) && (p.from_min == null || (j.start_min >= p.from_min && j.start_min < p.to_min))));
      if (!ok) throw new Err(409, 'โปรโมชั่นนี้ใช้กับงานนี้ไม่ได้');
      promo = p;
    }
    const pct = promo?.pct || 0;
    const net = Math.round(j.price * (100 - pct) / 100);
    return { method, net, com: share(net), pct, promo, course: null };
  };
  const savePay = async (c, req, j, s) => {
    await c.query(`UPDATE jobs SET status = 'paid', discount_pct = $2, net = $3, commission = $4, pay_method = $5, promo_id = $6, promo_name = $7, course_id = $8, paid_at = coalesce(paid_at, now()) WHERE id = $1`,
      [j.id, s.pct, s.net, s.com, s.method, s.promo?.id ?? null, s.promo?.name ?? '', s.course?.id ?? null]);
    if (s.course) await moveCourse(c, req, s.course.id, -1, 'ตัดคอร์ส 1 ครั้ง', j.id);
  };
  const moveCourse = async (c, req, courseId, delta, action, jobId = null) => {
    const { rows: [k] } = await c.query('UPDATE courses SET remaining = remaining + $2 WHERE id = $1 AND remaining + $2 BETWEEN 0 AND total RETURNING remaining', [courseId, delta]);
    if (!k) throw new Err(409, 'จำนวนครั้งในคอร์สไม่พอ หรือเต็มแล้ว');
    await c.query('INSERT INTO course_log(course_id, delta, remaining, action, job_id, user_id) VALUES ($1,$2,$3,$4,$5,$6)', [courseId, delta, k.remaining, action, jobId, req.user.id]);
    return k.remaining;
  };
  const balance = async (c, d, therapistId) => (await c.query(`SELECT
      (SELECT coalesce(sum(commission),0) FROM jobs WHERE day = $1 AND therapist_id = $2 AND status = 'paid')::int AS earned,
      (SELECT coalesce(sum(amount),0) FROM payouts WHERE coalesce(for_day, day) = $1 AND therapist_id = $2)::int AS paid`, [d, therapistId])).rows[0];
  const notOverpaid = async (c, d, therapistId) => {
    const b = await balance(c, d, therapistId);
    if (b.paid > b.earned) throw new Err(409, 'จ่ายค่ามือไปแล้วมากกว่ายอดใหม่ ลบรายการจ่ายค่ามือก่อน');
  };

  app.post('/api/jobs/:id/pay', { preHandler: auth, schema: { ...idParam, body: pay } }, (req) => changeJob(req.params.id, async (c, j) => {
    if (j.status !== 'in') throw new Err(409, j.status === 'paid' ? 'คิวนี้จ่ายเงินแล้ว' : 'ต้องเช็คอินก่อนเก็บเงิน');
    const s = await settle(c, j, req.body);
    const t = clock();
    // เสร็จก่อนเวลา: คืนเตียงและหมอนวดทันที
    const end = j.day === t.day ? Math.max(j.start_min + 1, Math.min(j.end_min, t.min)) : j.end_min;
    await c.query('UPDATE jobs SET end_min = $2 WHERE id = $1', [j.id, end]);
    await savePay(c, req, j, s);
    await log(c, req, 'job.pay', { jobId: j.id, net: s.net, method: s.method, promo: s.promo?.name, courseId: s.course?.id });
    return { ok: true, net: s.net, method: s.method };
  }));
  // Reception แก้ได้เฉพาะช่องทางรับเงินของวันนี้ ยอดเงิน ส่วนลด และคอร์ส แก้ได้เฉพาะเจ้าของร้าน
  app.put('/api/jobs/:id/pay', { preHandler: auth, schema: { ...idParam, body: pay } }, (req) => changeJob(req.params.id, async (c, j) => {
    if (j.status !== 'paid') throw new Err(409, 'คิวนี้ยังไม่ได้จ่ายเงิน');
    if (req.user.role !== 'owner' && (j.day !== clock().day || j.course_id || req.body.courseId || (req.body.promotionId ?? null) !== j.promo_id)) throw new Err(403, 'แก้ได้เฉพาะช่องทางรับเงินของวันนี้ เรื่องอื่นให้เจ้าของร้านแก้');
    if (j.course_id) await moveCourse(c, req, j.course_id, 1, 'คืนสิทธิ์ (แก้การรับเงิน)', j.id);
    const s = await settle(c, j, req.body);
    await savePay(c, req, j, s);
    await notOverpaid(c, j.day, j.therapist_id);
    await log(c, req, 'job.editPay', { jobId: j.id, from: { net: j.net, method: j.pay_method }, to: { net: s.net, method: s.method } });
    return { ok: true };
  }));
  app.delete('/api/jobs/:id/pay', { preHandler: owner, schema: idParam }, (req) => changeJob(req.params.id, async (c, j) => {
    if (j.status !== 'paid') throw new Err(409, 'คิวนี้ยังไม่ได้จ่ายเงิน');
    await c.query(`UPDATE jobs SET status = 'in', net = NULL, commission = NULL, pay_method = NULL, paid_at = NULL, discount_pct = 0, promo_id = NULL, promo_name = '', course_id = NULL WHERE id = $1`, [j.id]);
    if (j.course_id) await moveCourse(c, req, j.course_id, 1, 'คืนสิทธิ์ (ยกเลิกการรับเงิน)', j.id);
    await notOverpaid(c, j.day, j.therapist_id);
    await log(c, req, 'job.undoPay', { jobId: j.id, net: j.net, method: j.pay_method });
    return { ok: true };
  }));

  // แก้ไขรายละเอียดงาน (Session Detail) ราคาแก้ได้เฉพาะเจ้าของร้าน
  app.put('/api/jobs/:id', { preHandler: auth, schema: { ...idParam, body: obj({
    customer: { type: 'string', minLength: 1, maxLength: 120 }, note: { type: 'string', maxLength: 300 }, oil: { type: 'string', maxLength: 120 },
    therapistId: id, bedId: id, serviceId: id, start: minute, price: money, health, phone: { type: 'string', maxLength: 60 }, day,
  }, []) } }, (req) => changeJob(req.params.id, async (c, j) => {
    const b = req.body;
    const own = req.user.role === 'owner';
    if (j.status === 'cancelled') throw new Err(409, 'คิวนี้ยกเลิกไปแล้ว');
    if (!own && (j.status === 'paid' || (b.price != null && b.price !== j.price))) throw new Err(403, 'งานที่จ่ายแล้วและราคา แก้ได้เฉพาะเจ้าของร้าน');
    const n = { customer: b.customer?.trim() || j.customer, note: b.note?.trim() ?? j.note, oil: b.oil?.trim() ?? j.oil, therapist: b.therapistId ?? j.therapist_id, bed: b.bedId ?? j.bed_id, start: b.start ?? j.start_min, service: j.service_name, kind: j.kind, minutes: j.minutes, price: b.price ?? j.price };
    if (b.serviceId) {
      const { rows: [s] } = await c.query('SELECT * FROM services WHERE id = $1 AND active', [b.serviceId]);
      if (!s) throw new Err(400, 'ไม่พบโปรแกรมนี้');
      if (s.name !== j.service_name || s.minutes !== j.minutes) {
        if (j.status === 'paid') throw new Err(409, 'งานที่จ่ายแล้วเปลี่ยนโปรแกรมไม่ได้ แก้กลับเป็นยังไม่จ่ายก่อน');
        Object.assign(n, { service: s.name, kind: s.kind, minutes: s.minutes, price: own && b.price != null && b.price !== j.price ? b.price : s.price });
      }
    }
    const to = b.day ?? j.day;
    if (to !== j.day) {
      if (j.status !== 'pend') throw new Err(409, 'ย้ายวันได้เฉพาะคิวที่ยังไม่เช็คอิน');
      if (to < clock().day) throw new Err(400, 'ย้ายไปวันที่ผ่านมาแล้วไม่ได้');
      await c.query('SELECT pg_advisory_xact_lock(19, $1::date - date \'2000-01-01\')', [to]);
      if (await isClosed(c, to)) throw new Err(409, 'วันที่เลือกปิดยอดแล้ว');
    }
    if (to === clock().day && n.start < clock().min && j.status === 'pend' && (to !== j.day || n.start !== j.start_min)) throw new Err(400, 'เวลานี้ผ่านไปแล้ว');
    const end = n.start + (j.status === 'paid' ? j.end_min - j.start_min : n.minutes);
    if ((n.start !== j.start_min || n.minutes !== j.minutes) && (n.start < OPEN || end > CLOSE)) throw new Err(400, 'เวลาต้องอยู่ในช่วง 11:00–21:00');
    const { rows: [bed] } = await c.query('SELECT kind FROM beds WHERE id = $1 AND active', [n.bed]);
    if (!bed || !(bed.kind === n.kind || (bed.kind === 'spare' && n.kind === 'thai'))) throw new Err(400, 'จุดบริการนี้ไม่ตรงกับโปรแกรม');
    if (n.therapist !== j.therapist_id && !(await c.query('SELECT 1 FROM therapists WHERE id = $1 AND active', [n.therapist])).rowCount) throw new Err(400, 'ไม่พบหมอนวดคนนี้');
    const h = b.health ? JSON.stringify(healthValue(b.health)) : j.health && JSON.stringify(j.health);
    await c.query(`UPDATE jobs SET customer = $2, note = $3, oil = $4, therapist_id = $5, bed_id = $6, start_min = $7, end_min = $8, service_name = $9, kind = $10, minutes = $11, price = $12, health = $13, day = $14, here_min = CASE WHEN day = $14 THEN here_min END WHERE id = $1`,
      [j.id, n.customer, n.note, n.oil, n.therapist, n.bed, n.start, end, n.service, n.kind, n.minutes, n.price, h, to]);
    if (b.phone != null && j.customer_id) await c.query('UPDATE customers SET phone = $2 WHERE id = $1', [j.customer_id, b.phone.trim()]);
    if (j.status === 'paid') {
      if (!j.course_id) {
        const net = Math.round(n.price * (100 - j.discount_pct) / 100);
        await c.query('UPDATE jobs SET net = $2, commission = $3 WHERE id = $1', [j.id, net, share(net)]);
      }
      await notOverpaid(c, j.day, j.therapist_id);
      await notOverpaid(c, j.day, n.therapist);
    }
    if (b.health && j.customer_id) await c.query('UPDATE customers SET health = $2 WHERE id = $1', [j.customer_id, h]);
    await log(c, req, 'job.edit', { jobId: j.id, from: { therapist: j.therapist_id, bed: j.bed_id, start: j.start_min, day: j.day, service: j.service_name, price: j.price }, to: { ...n, day: to } });
    return { ok: true };
  }));
  const jpeg = (b) => { if (!Buffer.isBuffer(b) || b.length < 4 || b.readUInt16BE(0) !== 0xffd8) throw new Err(400, 'ใช้ได้เฉพาะรูป JPEG'); return b; };
  app.put('/api/jobs/:id/form', { preHandler: auth, schema: idParam }, async (req) => {
    const img = jpeg(req.body);
    if (!(await pool.query('SELECT 1 FROM jobs WHERE id = $1', [req.params.id])).rowCount) throw new Err(404, 'ไม่พบคิวนี้');
    await tx(pool, async (c) => {
      await c.query('INSERT INTO job_forms VALUES ($1,$2) ON CONFLICT (job_id) DO UPDATE SET image = $2', [req.params.id, img]);
      await log(c, req, 'job.form', { jobId: Number(req.params.id) });
    });
    return { ok: true };
  });
  app.get('/api/jobs/:id/form', { preHandler: auth, schema: idParam }, async (req, reply) => {
    const { rows: [f] } = await pool.query('SELECT image FROM job_forms WHERE job_id = $1', [req.params.id]);
    if (!f) throw new Err(404, 'ไม่มีรูป');
    return reply.type('image/jpeg').send(f.image);
  });

  const accounts = async (c, d) => {
    const q = async (sql) => (await c.query(sql, [d])).rows;
    const expenses = await q('SELECT id, title, category, amount, method FROM expenses WHERE day = $1 ORDER BY id');
    const payouts = await q('SELECT p.id, p.therapist_id, t.name AS therapist, p.amount, p.method, p.for_day FROM payouts p JOIN therapists t ON t.id = p.therapist_id WHERE day = $1 ORDER BY p.id');
    const settled = await q('SELECT therapist_id, amount FROM payouts WHERE coalesce(for_day, day) = $1');
    // ค่ามือวันก่อนที่ยังไม่จ่าย และวันที่ยังไม่ได้ปิดยอด ต้องไม่หายไปเงียบๆ
    const backlog = await q(`SELECT x.day, x.therapist_id AS id, t.name, sum(x.n)::int AS owed FROM (
        SELECT day, therapist_id, commission AS n FROM jobs WHERE status = 'paid' AND day < $1 UNION ALL SELECT coalesce(for_day, day), therapist_id, -amount FROM payouts WHERE coalesce(for_day, day) < $1) x
      JOIN therapists t ON t.id = x.therapist_id GROUP BY x.day, x.therapist_id, t.name HAVING sum(x.n) > 0 ORDER BY x.day, x.therapist_id`);
    const unclosed = (await q(`SELECT DISTINCT day FROM jobs j WHERE day < $1 AND day > $1::date - 60 AND status <> 'cancelled' AND NOT EXISTS (SELECT 1 FROM closings k WHERE k.day = j.day) ORDER BY day`)).map((r) => r.day);
    const jobs = await q(`SELECT therapist_id, status, price, net, commission, pay_method FROM jobs WHERE day = $1 AND status <> 'cancelled'`);
    const courseSales = await q('SELECT k.id, cu.name AS customer, k.package, k.total, k.price, k.pay_method FROM courses k JOIN customers cu ON cu.id = k.customer_id WHERE sold_day = $1 AND NOT voided AND pay_method IS NOT NULL AND price > 0 ORDER BY k.id');
    const [closing = null] = await q(`SELECT k.expected, k.counted, k.diff, k.closed_at, k.note, coalesce(nullif(u.name, ''), u.username) AS closed_by FROM closings k JOIN users u ON u.id = k.closed_by WHERE day = $1`);
    const [f] = await q('SELECT amount FROM floats WHERE day <= $1 ORDER BY day DESC LIMIT 1');
    const sum = (a, k) => a.reduce((s, x) => s + x[k], 0);
    const paid = jobs.filter((j) => j.status === 'paid');
    const open = jobs.filter((j) => j.status !== 'paid');
    const float = f?.amount ?? DEFAULT_FLOAT;
    const by = (a, k, m) => a.filter((x) => x[k] === m);
    // เงินสดนับจากลิ้นชัก (เงินทอน + เข้า − ออก) ส่วนช่องทางอื่นเทียบกับยอดเงินเข้าในแอป เงินที่โอนออกแสดงแยก
    const flow = Object.fromEntries(METHODS.map((m) => [m, { in: sum(by(paid, 'pay_method', m), 'net') + sum(by(courseSales, 'pay_method', m), 'price'), out: sum(by(expenses, 'method', m), 'amount') + sum(by(payouts, 'method', m), 'amount') }]));
    const expected = Object.fromEntries(METHODS.map((m) => [m, m === 'cash' ? float + flow.cash.in - flow.cash.out : flow[m].in]));
    const courseRevenue = sum(courseSales, 'price');
    const revenue = sum(paid, 'net') + courseRevenue;
    const commission = sum(paid, 'commission');
    const expense = sum(expenses, 'amount');
    const therapists = (await c.query('SELECT id, name, nick FROM therapists ORDER BY sort')).rows.map((t) => {
      const l = by(paid, 'therapist_id', t.id);
      const earned = sum(l, 'commission');
      return { ...t, jobs: l.length, sales: sum(l, 'net'), earned, owed: earned - sum(by(settled, 'therapist_id', t.id), 'amount') };
    });
    // ใครบันทึกรายการไหน เอาจากประวัติการทำงาน
    const who = Object.fromEntries((await q(`SELECT DISTINCT ON (k) k, name FROM (
        SELECT a.id, coalesce(nullif(u.name, ''), u.username) AS name, CASE WHEN a.action IN ('job.pay','job.editPay') THEN 'j' || (a.detail->>'jobId') WHEN a.action LIKE 'expense.%' THEN 'e' || (a.detail->>'id') ELSE 'k' || (a.detail->>'id') END AS k
        FROM audit a JOIN users u ON u.id = a.user_id WHERE a.action IN ('job.pay','job.editPay','expense.create','expense.edit','course.create') AND a.at >= $1::date - 1) x
      WHERE k IN (SELECT 'j' || id FROM jobs WHERE day = $1 UNION ALL SELECT 'e' || id FROM expenses WHERE day = $1 UNION ALL SELECT 'k' || id FROM courses WHERE sold_day = $1) ORDER BY k, x.id DESC`)).map((r) => [r.k, r.name]));
    return { day: d, who, revenue, courseRevenue, courseSales, commission, expense, profit: revenue - commission - expense, paidCount: paid.length, openCount: open.length, openAmount: sum(open, 'price'), float, flow, backlog, unclosed, expected, expenses, payouts, therapists, closing };
  };
  const dayQuery = { querystring: obj({ day }) };
  app.get('/api/accounts', { preHandler: owner, schema: dayQuery }, (req) => tx(pool, (c) => accounts(c, req.query.day)));

  app.get('/api/period', { preHandler: owner, schema: { querystring: obj({ from: day, to: day, by: { enum: ['day', 'month'] } }) } }, async (req) => {
    const { from, to, by } = req.query;
    const { rows } = await pool.query(`WITH
        j AS (SELECT day, coalesce(sum(net) FILTER (WHERE status = 'paid'), 0) AS revenue, coalesce(sum(commission), 0) AS commission, count(*) FILTER (WHERE status = 'paid') AS jobs, count(*) FILTER (WHERE status IN ('pend','in')) AS open
          FROM jobs WHERE day BETWEEN $1 AND $2 AND status <> 'cancelled' GROUP BY day),
        s AS (SELECT sold_day AS day, sum(price) AS courses FROM courses WHERE sold_day BETWEEN $1 AND $2 AND NOT voided AND pay_method IS NOT NULL GROUP BY sold_day),
        e AS (SELECT day, sum(amount) AS expense FROM expenses WHERE day BETWEEN $1 AND $2 GROUP BY day)
      SELECT date_trunc($3, day)::date AS day, (sum(coalesce(revenue,0)) + sum(coalesce(courses,0)))::int AS revenue, sum(coalesce(commission,0))::int AS commission, sum(coalesce(expense,0))::int AS expense,
        sum(coalesce(jobs,0))::int AS jobs, sum(coalesce(open,0))::int AS open, coalesce(nullif(sum(least(k.diff,0)),0), sum(k.diff))::int AS diff, count(*)::int AS days, count(k.day)::int AS closed
      FROM j FULL JOIN s USING (day) FULL JOIN e USING (day) LEFT JOIN closings k USING (day) GROUP BY 1 ORDER BY 1 DESC`, [from, to, by]);
    const cats = (await pool.query('SELECT category, sum(amount)::int AS amount, count(*)::int AS n FROM expenses WHERE day BETWEEN $1 AND $2 GROUP BY 1 ORDER BY 2 DESC', [from, to])).rows;
    const expenses = (await pool.query('SELECT id, day, title, category, amount, method FROM expenses WHERE day BETWEEN $1 AND $2 ORDER BY day DESC, id DESC LIMIT 300', [from, to])).rows;
    return { rows, cats, expenses };
  });

  const notFuture = (d) => { if (d > clock().day) throw new Err(400, 'บันทึกล่วงหน้าไม่ได้'); };
  const expense = { title: { type: 'string', minLength: 1, maxLength: 200 }, category: { type: 'string', minLength: 1, maxLength: 80 }, amount: money, method: { enum: METHODS.slice(0, 3) } };
  app.put('/api/expenses/:id', { preHandler: owner, schema: { ...idParam, body: obj(expense) } }, async (req) => {
    const b = req.body;
    if (!b.title.trim()) throw new Err(400, 'กรุณาใส่รายการ');
    const { rows: [e] } = await pool.query('SELECT day FROM expenses WHERE id = $1', [req.params.id]);
    if (!e) throw new Err(404, 'ไม่พบรายการนี้');
    return change(e.day, async (c) => {
      const { rows: [old] } = await c.query('SELECT title, category, amount, method FROM expenses WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!old) throw new Err(404, 'ไม่พบรายการนี้');
      await c.query('UPDATE expenses SET title = $2, category = $3, amount = $4, method = $5 WHERE id = $1', [req.params.id, b.title.trim(), b.category, b.amount, b.method]);
      await log(c, req, 'expense.edit', { id: Number(req.params.id), day: e.day, from: old, to: b });
      return { ok: true };
    });
  });
  app.post('/api/expenses', { preHandler: owner, schema: { body: obj({ day, ...expense }) } }, (req) => {
    const b = req.body;
    notFuture(b.day);
    if (!b.title.trim()) throw new Err(400, 'กรุณาใส่รายการ');
    return change(b.day, async (c) => {
      const { rows: [r] } = await c.query('INSERT INTO expenses(day,title,category,amount,method) VALUES ($1,$2,$3,$4,$5) RETURNING id', [b.day, b.title.trim(), b.category, b.amount, b.method]);
      await log(c, req, 'expense.create', { id: r.id, ...b });
      return r;
    });
  });
  app.post('/api/payouts', { preHandler: owner, schema: { body: obj({ day, forDay: day, therapistId: id, amount: money, method: { enum: METHODS.slice(0, 2) } }, ['day', 'therapistId', 'amount', 'method']) } }, (req) => {
    const b = req.body;
    const work = b.forDay ?? b.day;
    notFuture(b.day);
    if (work > b.day) throw new Err(400, 'จ่ายค่ามือล่วงหน้าไม่ได้');
    return change(b.day, async (c) => {
      if (work !== b.day) await c.query('SELECT pg_advisory_xact_lock(19, $1::date - date \'2000-01-01\')', [work]);
      const { earned, paid } = await balance(c, work, b.therapistId);
      if (b.amount > earned - paid) throw new Err(409, 'ยอดจ่ายมากกว่าค่ามือที่ค้าง กรุณารีเฟรชแล้วลองใหม่');
      const { rows: [r] } = await c.query('INSERT INTO payouts(day,therapist_id,amount,method,for_day) VALUES ($1,$2,$3,$4,$5) RETURNING id', [b.day, b.therapistId, b.amount, b.method, work === b.day ? null : work]);
      await log(c, req, 'payout.create', { id: r.id, ...b });
      return r;
    });
  });
  for (const table of ['expenses', 'payouts'])
    app.delete(`/api/${table}/:id`, { preHandler: owner, schema: idParam }, async (req) => {
      const { rows: [r] } = await pool.query(`SELECT * FROM ${table} WHERE id = $1`, [req.params.id]);
      if (!r) throw new Err(404, 'ไม่พบรายการนี้');
      return change(r.day, async (c) => {
        await c.query(`DELETE FROM ${table} WHERE id = $1`, [r.id]);
        await log(c, req, `${table}.delete`, r);
        return { ok: true };
      });
    });
  app.put('/api/float', { preHandler: owner, schema: { body: obj({ day, amount: { ...money, minimum: 0 } }) } }, (req) => change(req.body.day, async (c) => {
    await c.query('INSERT INTO floats VALUES ($1,$2) ON CONFLICT (day) DO UPDATE SET amount = $2', [req.body.day, req.body.amount]);
    await log(c, req, 'float.set', req.body);
    return { ok: true };
  }));

  const count = { type: 'integer', minimum: -10000000, maximum: 10000000 };
  app.post('/api/close', { preHandler: owner, schema: { body: obj({ day, counted: obj(Object.fromEntries(METHODS.map((m) => [m, count]))), expected: obj(Object.fromEntries(METHODS.map((m) => [m, count]))), note: { type: 'string', maxLength: 300 } }, ['day', 'counted', 'expected']) } }, (req) => {
    const { day: d, counted, expected } = req.body;
    notFuture(d);
    return change(d, async (c) => {
      const a = await accounts(c, d);
      if (a.openCount) throw new Err(409, `ยังมี ${a.openCount} งานที่ยังไม่จ่าย`);
      if (METHODS.some((m) => a.expected[m] !== expected[m])) throw new Err(409, 'ยอดในระบบเปลี่ยนไประหว่างที่นับ กรุณาตรวจอีกครั้ง');
      // เงินขาดช่องทางหนึ่งต้องไม่ถูกเงินเกินอีกช่องทางกลบ: มีขาดให้บันทึกยอดที่ขาด
      const gaps = METHODS.map((m) => counted[m] - a.expected[m]);
      const total = (l) => l.reduce((s, x) => s + x, 0);
      const diff = total(gaps.filter((x) => x < 0)) || total(gaps);
      // ตรึงเงินทอนของวันนี้ไว้ ไม่ให้การแก้ของวันก่อนหน้ามากระทบ
      await c.query('INSERT INTO floats VALUES ($1,$2) ON CONFLICT DO NOTHING', [d, a.float]);
      await c.query('INSERT INTO closings(day,expected,counted,diff,closed_by,note) VALUES ($1,$2,$3,$4,$5,$6)', [d, JSON.stringify(a.expected), JSON.stringify(counted), diff, req.user.id, req.body.note?.trim() || '']);
      await log(c, req, 'day.close', { day: d, counted, expected: a.expected, diff, note: req.body.note?.trim() || '' });
      return { ok: true, diff };
    });
  });
  app.delete('/api/close', { preHandler: owner, schema: dayQuery }, (req) => tx(pool, async (c) => {
    const { rows: [r] } = await c.query('DELETE FROM closings WHERE day = $1 RETURNING day, counted, diff', [req.query.day]);
    if (r) await log(c, req, 'day.reopen', r);
    return { ok: true };
  }));

  adminRoutes(app, { pool, auth, owner, log, change, clock, moveCourse, jpeg, healthValue, idParam, id, day, METHODS });
  reportRoutes(app, { pool, owner, log, day });
  return app;
}
