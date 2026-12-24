// หมอนวดและบัญชีเข้าใช้ระบบ
import type { App, Context } from '../context.ts';
import { date } from '../lib/dates.ts';
import { AppError, need, onDuplicate } from '../lib/errors.ts';
import { jpeg } from '../lib/jpeg.ts';
import { hashPassword } from '../lib/password.ts';
import { activeBody, day, idParam, int, nullable, obj, optional, text, Type, type Static } from '../lib/schema.ts';
import { log } from '../services/audit.ts';

const therapist = obj({ name: text(60, 1), nick: text(60, 1), gender: Type.Enum(['F', 'M']), phone: text(60), age: nullable(int(15, 100)), years: nullable(int(0, 80)), languages: text(120), specialty: text(200), bio: text(2000), cert: text(300) });
const toData = (b: Static<typeof therapist>) => ({
  name: need(b.name, 'กรุณาใส่ชื่อ'), nick: need(b.nick, 'กรุณาใส่ชื่อเล่น'), gender: b.gender, phone: b.phone.trim(), age: b.age, years: b.years, languages: b.languages.trim(), specialty: b.specialty.trim(), bio: b.bio.trim(), cert: b.cert.trim(),
});
const password = text(200, 8);

export default function staffRoutes(app: App, { db, clock, store, images, auth, owner }: Context) {
  app.get('/api/staff', { preHandler: owner }, async () => {
    const today = clock().day;
    const therapists = await db.$queryRaw<object[]>`SELECT t.id, t.name, t.nick, t.gender, t.active, t.phone, t.age, t.years, t.languages, t.specialty, t.bio, t.cert, coalesce(t.photo_key, md5(t.photo)) AS photo, a.arrived, a.left_at,
        (SELECT count(*)::int FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid' AND date_trunc('month', j.day) = date_trunc('month', ${today}::date)) AS jobs,
        (SELECT coalesce(sum(commission),0)::int FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid' AND date_trunc('month', j.day) = date_trunc('month', ${today}::date)) AS earned,
        ((SELECT coalesce(sum(commission),0) FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid') - (SELECT coalesce(sum(amount),0) FROM payouts p WHERE p.therapist_id = t.id))::int AS owed
      FROM therapists t LEFT JOIN attendance a ON a.therapist_id = t.id AND a.day = ${today}::date ORDER BY t.active DESC, t.sort, t.id`;
    const users = await db.user.findMany({ orderBy: [{ active: 'desc' }, { role: 'asc' }, { id: 'asc' }], select: { id: true, username: true, name: true, role: true, active: true } });
    return { month: today.slice(0, 7), therapists, users };
  });

  app.get('/api/therapists/:id/jobs', { preHandler: owner, schema: { ...idParam, querystring: obj({ from: day, to: day }) } }, async (req) => {
    const mine = { therapist_id: req.params.id }, range = { gte: date(req.query.from), lte: date(req.query.to) };
    const [jobs, payouts] = await Promise.all([
      db.job.findMany({ where: { ...mine, day: range, status: 'paid' }, orderBy: [{ day: 'desc' }, { start_min: 'desc' }], select: { day: true, start_min: true, service_name: true, minutes: true, customer: true, net: true, commission: true, pay_method: true } }),
      db.payout.aggregate({ where: { ...mine, OR: [{ for_day: range }, { for_day: null, day: range }] }, _sum: { amount: true } }),
    ]);
    return { jobs, paid: payouts._sum.amount ?? 0 };
  });

  app.post('/api/therapists', { preHandler: owner, schema: { body: therapist } }, (req) => db.$transaction(async (tx) => {
    const last = await tx.therapist.aggregate({ _max: { sort: true } });
    const { id } = await tx.therapist.create({ data: { ...toData(req.body), sort: (last._max.sort ?? 0) + 1 } });
    await log(tx, req, 'therapist.create', { id });
    return { id };
  }).catch(onDuplicate('มีหมอนวดชื่อนี้แล้ว')));
  app.put('/api/therapists/:id', { preHandler: owner, schema: { ...idParam, body: therapist } }, (req) => db.$transaction(async (tx) => {
    const { id } = await tx.therapist.update({ where: { id: req.params.id }, data: toData(req.body) });
    await log(tx, req, 'therapist.edit', { id });
    return { id };
  }).catch(onDuplicate('มีหมอนวดชื่อนี้แล้ว')));
  app.put('/api/therapists/:id/active', { preHandler: owner, schema: { ...idParam, body: activeBody } }, (req) => {
    const id = req.params.id, { active } = req.body, today = clock().day;
    return store.change(today, async (tx) => {
      if (!active && (await tx.job.count({ where: { therapist_id: id, status: { in: ['pend', 'in'] }, day: { gte: date(today) } } }))) throw new AppError(409, 'ยังมีคิวค้างอยู่ ย้ายหรือยกเลิกคิวก่อน');
      await tx.therapist.update({ where: { id }, data: { active } });
      await log(tx, req, 'therapist.active', { id, active });
      return { id, active };
    });
  });
  app.put('/api/therapists/:id/photo', { preHandler: owner, schema: idParam }, async (req) => {
    const photo = jpeg(req.body), id = req.params.id;
    if (!(await db.therapist.count({ where: { id } }))) throw new AppError(404, 'ไม่พบรายการนี้');
    await images.replace(`therapists/${id}`, photo, ({ key, bytes }) => db.$transaction(async (tx) => {
      const old = await tx.therapist.findUnique({ where: { id }, select: { photo_key: true } });
      await tx.therapist.update({ where: { id }, data: { photo_key: key, photo: bytes }, select: { id: true } });
      await log(tx, req, 'therapist.photo', { id });
      return old?.photo_key;
    }));
    return { id };
  });
  app.get('/api/therapists/:id/photo', { preHandler: auth, schema: idParam }, async (req, reply) => {
    const found = await db.therapist.findUnique({ where: { id: req.params.id }, select: { photo_key: true, photo: true } });
    const image = await images.load(found?.photo_key, found?.photo);
    // หน้าจอใส่ ?v= ที่เปลี่ยนตามรูป จำไว้ในเครื่องได้ ไม่ต้องดึงจาก R2 ทุกครั้ง
    return reply.type('image/jpeg').header('Cache-Control', 'private, max-age=86400').send(image);
  });

  // ---------- บัญชีเข้าใช้ระบบ ----------
  app.post('/api/users', { preHandler: owner, schema: { body: obj({ username: Type.String({ pattern: '^[a-z0-9._-]{3,40}$' }), name: text(100), role: Type.Enum(['reception', 'owner']), password }) } }, async (req) => {
    const { username, name, role } = req.body, pass_hash = await hashPassword(req.body.password);
    return db.$transaction(async (tx) => {
      const { id } = await tx.user.create({ data: { username, name: name.trim(), role, pass_hash } });
      await log(tx, req, 'user.create', { id, username, role });
      return { id };
    }).catch(onDuplicate('มีชื่อผู้ใช้นี้แล้ว'));
  });
  app.put('/api/users/:id', { preHandler: owner, schema: { ...idParam, body: obj({ name: text(100), active: Type.Boolean(), password: optional(password) }) } }, async (req) => {
    const id = req.params.id, { name, active } = req.body, me = id === req.user.id;
    if (me && !active) throw new AppError(409, 'ปิดบัญชีที่กำลังใช้อยู่ไม่ได้');
    const pass_hash = req.body.password && await hashPassword(req.body.password);
    return db.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { name: name.trim(), active, ...(pass_hash && { pass_hash }) } });
      // เปลี่ยนรหัสหรือปิดบัญชีแล้ว เครื่องอื่นที่ล็อกอินค้างไว้ต้องหลุด
      if (!me && (pass_hash || !active)) await tx.session.deleteMany({ where: { user_id: id } });
      await log(tx, req, 'user.edit', { id, active, passwordChanged: Boolean(pass_hash) });
      return { id };
    });
  });
}
