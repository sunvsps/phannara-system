import type { App, Context } from '../context.ts';
import { TIERS } from '../lib/constants.ts';
import { Prisma } from '../lib/db.ts';
import { AppError, need } from '../lib/errors.ts';
import { health, healthValue, idParam, int, nullable, obj, optional, text, Type, type Static } from '../lib/schema.ts';
import { log } from '../services/audit.ts';

const customer = obj({ name: text(120, 1), phone: text(60), gender: Type.Enum(['F', 'M', 'O']), age: nullable(int(1, 120)), country: text(60), tier: Type.Enum(TIERS), notes: text(500), health: nullable(health) });
const toData = (b: Static<typeof customer>) => ({
  name: need(b.name, 'กรุณาใส่ชื่อลูกค้า'), phone: b.phone.trim(), gender: b.gender, age: b.age, country: b.country.trim(), tier: b.tier, notes: b.notes.trim(), health: b.health ? healthValue(b.health) : Prisma.DbNull,
});

export default function customerRoutes(app: App, { db, clock, auth, owner }: Context) {
  app.get('/api/customers', { preHandler: auth, schema: { querystring: obj({ q: optional(text(100)) }) } }, async (req) => {
    const q = (req.query.q ?? '').trim(), digits = q.replace(/\D/g, ''), limit = req.user.role === 'owner' ? 300 : 50;
    // ค้นจากชื่อ เบอร์ ประเทศ หรือเลขเบอร์อย่างน้อย 3 ตัวโดยไม่สนขีดและเว้นวรรค
    const customers = await db.$queryRaw<object[]>`SELECT c.id, c.name, c.phone, c.gender, c.age, c.country, c.tier, c.health, c.notes,
        (SELECT count(*)::int FROM jobs j WHERE j.customer_id = c.id AND j.status = 'paid') AS visits,
        (SELECT coalesce(json_agg(json_build_object('package', k.package, 'remaining', k.remaining, 'total', k.total) ORDER BY k.id), '[]') FROM courses k WHERE k.customer_id = c.id AND k.active AND k.remaining > 0 AND k.expires >= ${clock().day}::date) AS courses,
        (SELECT json_build_object('day', j.day, 'service', j.service_name, 'minutes', j.minutes, 'therapist', t.name) FROM jobs j JOIN therapists t ON t.id = j.therapist_id WHERE j.customer_id = c.id AND j.status = 'paid' ORDER BY j.day DESC, j.start_min DESC LIMIT 1) AS last
      FROM customers c WHERE strpos(lower(c.name || ' ' || c.phone || ' ' || c.country), lower(${q}::text)) > 0
        OR (length(${digits}::text) >= 3 AND strpos(regexp_replace(c.phone, '\\D', '', 'g'), ${digits}::text) > 0) ORDER BY c.id DESC LIMIT ${limit}::int`;
    return { customers, tiers: TIERS };
  });

  app.get('/api/customers/:id', { preHandler: auth, schema: idParam }, async (req) => {
    const found = await db.customer.findUnique({ where: { id: Number(req.params.id) }, include: {
      courses: { where: { active: true }, orderBy: { id: 'desc' }, select: { id: true, package: true, remaining: true, total: true, expires: true, active: true } },
      jobs: { where: { status: 'paid' }, orderBy: [{ day: 'desc' }, { start_min: 'desc' }], select: { day: true, start_min: true, end_min: true, minutes: true, service_name: true, net: true, pay_method: true, promo_name: true, therapist: { select: { nick: true } }, bed: { select: { name: true } } } },
    } });
    if (!found) throw new AppError(404, 'ไม่พบลูกค้าคนนี้');
    const { jobs, ...c } = found;
    return { ...c, history: jobs.map(({ therapist, bed, ...j }) => ({ ...j, nick: therapist.nick, bed: bed.name })) };
  });

  app.post('/api/customers', { preHandler: owner, schema: { body: customer } }, (req) => db.$transaction(async (tx) => {
    const { id } = await tx.customer.create({ data: toData(req.body) });
    await log(tx, req, 'customer.create', { id });
    return { id };
  }));
  app.put('/api/customers/:id', { preHandler: owner, schema: { ...idParam, body: customer } }, (req) => db.$transaction(async (tx) => {
    const { id } = await tx.customer.update({ where: { id: Number(req.params.id) }, data: toData(req.body) });
    await log(tx, req, 'customer.edit', { id });
    return { id };
  }));
}
