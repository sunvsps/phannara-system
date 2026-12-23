// หน้าของเจ้าของร้าน: คอร์ส & โปรโมชั่น, รายชื่อลูกค้า, รายชื่อพนักงาน
import { hashPassword } from './auth.js';
import { tx } from './db.js';
import { Err, health, obj } from './app.js';

export const TIERS = ['Standard Guest', 'Walk-in Guest', 'Silver Member', 'Gold Member', 'VIP Member'];
const text = (max, min = 0) => ({ type: 'string', maxLength: max, minLength: min });
const int = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const nullable = (s) => ({ anyOf: [s, { type: 'null' }] });

export default function adminRoutes(app, { pool, auth, owner, log, change, clock, moveCourse, jpeg, healthValue, idParam, id, day, METHODS }) {
  const one = async (c, sql, args, msg = 'ไม่พบรายการนี้') => { const { rows: [r] } = await c.query(sql, args); if (!r) throw new Err(404, msg); return r; };
  const need = (v, msg) => { const s = v.trim(); if (!s) throw new Err(400, msg); return s; };

  // ---------- customers ----------
  app.get('/api/customers', { preHandler: auth, schema: { querystring: obj({ q: text(100) }, []) } }, async (req) => {
    const own = req.user.role === 'owner';
    const { rows } = await pool.query(`SELECT c.id, c.name, c.phone, c.gender, c.age, c.country, c.tier, c.health, c.notes,
        (SELECT count(*)::int FROM jobs j WHERE j.customer_id = c.id AND j.status = 'paid') AS visits,
        (SELECT coalesce(json_agg(json_build_object('package', k.package, 'remaining', k.remaining, 'total', k.total) ORDER BY k.id), '[]') FROM courses k WHERE k.customer_id = c.id AND k.active AND k.remaining > 0 AND k.expires >= $3) AS courses
        , (SELECT json_build_object('day', j.day, 'service', j.service_name, 'minutes', j.minutes, 'therapist', t.name) FROM jobs j JOIN therapists t ON t.id = j.therapist_id WHERE j.customer_id = c.id AND j.status = 'paid' ORDER BY j.day DESC, j.start_min DESC LIMIT 1) AS last
      FROM customers c WHERE $1 = '' OR strpos(lower(c.name || ' ' || c.phone || ' ' || c.country), lower($1)) > 0 OR (length(regexp_replace($1, '\\D', '', 'g')) >= 3 AND strpos(regexp_replace(c.phone, '\\D', '', 'g'), regexp_replace($1, '\\D', '', 'g')) > 0) ORDER BY c.id DESC LIMIT $2`, [(req.query.q || '').trim(), own ? 300 : 50, clock().day]);
    return { customers: rows, tiers: TIERS };
  });
  app.get('/api/customers/:id', { preHandler: auth, schema: idParam }, async (req) => {
    const c = await one(pool, 'SELECT * FROM customers WHERE id = $1', [req.params.id], 'ไม่พบลูกค้าคนนี้');
    const history = (await pool.query(`SELECT j.day, j.start_min, j.end_min, j.minutes, j.service_name, t.nick, b.name AS bed, j.net, j.pay_method, j.promo_name FROM jobs j JOIN therapists t ON t.id = j.therapist_id JOIN beds b ON b.id = j.bed_id
      WHERE j.customer_id = $1 AND j.status = 'paid' ORDER BY j.day DESC, j.start_min DESC`, [c.id])).rows;
    const courses = (await pool.query('SELECT id, package, remaining, total, expires, active FROM courses WHERE customer_id = $1 AND active ORDER BY id DESC', [c.id])).rows;
    return { ...c, history, courses };
  });
  const customer = obj({ name: text(120, 1), phone: text(60), gender: { enum: ['F', 'M', 'O'] }, age: nullable(int(1, 120)), country: text(60), tier: { enum: TIERS }, notes: text(500), health: nullable(health) });
  const customerArgs = (b) => [need(b.name, 'กรุณาใส่ชื่อลูกค้า'), b.phone.trim(), b.gender, b.age, b.country.trim(), b.tier, b.notes.trim(), b.health && JSON.stringify(healthValue(b.health))];
  app.post('/api/customers', { preHandler: owner, schema: { body: customer } }, (req) => tx(pool, async (c) => {
    const { rows: [r] } = await c.query('INSERT INTO customers(name,phone,gender,age,country,tier,notes,health) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', customerArgs(req.body));
    await log(c, req, 'customer.create', { id: r.id });
    return r;
  }));
  app.put('/api/customers/:id', { preHandler: owner, schema: { ...idParam, body: customer } }, (req) => tx(pool, async (c) => {
    const r = await one(c, 'UPDATE customers SET name=$1, phone=$2, gender=$3, age=$4, country=$5, tier=$6, notes=$7, health=$8 WHERE id = $9 RETURNING id', [...customerArgs(req.body), req.params.id], 'ไม่พบลูกค้าคนนี้');
    await log(c, req, 'customer.edit', { id: r.id });
    return r;
  }));

  // ---------- courses & promotions ----------
  app.get('/api/courses', { preHandler: owner }, async () => ({
    courses: (await pool.query('SELECT k.*, c.name AS customer, c.phone, c.tier FROM courses k JOIN customers c ON c.id = k.customer_id WHERE k.active ORDER BY k.id DESC')).rows,
    log: (await pool.query(`SELECT l.id, l.at, l.action, l.remaining, k.total, k.package, c.name AS customer, t.nick AS therapist FROM course_log l JOIN courses k ON k.id = l.course_id JOIN customers c ON c.id = k.customer_id
      LEFT JOIN jobs j ON j.id = l.job_id LEFT JOIN therapists t ON t.id = j.therapist_id ORDER BY l.id DESC LIMIT 100`)).rows,
    promotions: (await pool.query('SELECT * FROM promotions ORDER BY id')).rows,
    tiers: TIERS,
  }));
  app.post('/api/courses', { preHandler: owner, schema: { body: obj({ customerId: id, customer: text(120), phone: text(60), tier: { enum: TIERS }, package: text(160, 1), total: int(1, 100), price: int(0, 10000000), expires: day, method: { enum: [...METHODS, 'before'] }, used: int(0, 99), promotionId: id }, ['package', 'total', 'price', 'expires', 'method']) } }, (req) => {
    const b = req.body;
    const today = clock().day;
    if (b.expires < today) throw new Err(400, 'วันหมดอายุผ่านไปแล้ว');
    const before = b.method === 'before';
    if (!before && b.price < 1) throw new Err(400, 'กรุณาใส่ราคาคอร์ส');
    return change(today, async (c) => {
      let cid = b.customerId;
      if (cid) {
        await one(c, 'SELECT id FROM customers WHERE id = $1', [cid], 'ไม่พบลูกค้าคนนี้');
        if (b.tier) await c.query('UPDATE customers SET tier = $2 WHERE id = $1', [cid, b.tier]);
      } else cid = (await c.query('INSERT INTO customers(name, phone, tier) VALUES ($1,$2,$3) RETURNING id', [need(b.customer || '', 'กรุณาใส่ชื่อลูกค้า'), b.phone?.trim() || '', b.tier || TIERS[0]])).rows[0].id;
      let total = b.total;
      if (b.promotionId) {
        const p = await one(c, `SELECT * FROM promotions WHERE id = $1 AND active AND type = 'bonus'`, [b.promotionId], 'โปรโมชั่นนี้ปิดอยู่');
        if (b.total < p.buy) throw new Err(400, `โปรนี้ต้องซื้ออย่างน้อย ${p.buy} ครั้ง`);
        total += p.free;
      }
      const used = before ? b.used || 0 : 0;
      if (used >= total) throw new Err(400, 'ใช้ไปแล้วต้องน้อยกว่าจำนวนครั้งทั้งหมด');
      const { rows: [k] } = await c.query('INSERT INTO courses(customer_id, package, total, remaining, price, sold_day, expires, pay_method) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [cid, need(b.package, 'กรุณาใส่ชื่อคอร์ส'), total, total - used, b.price, today, b.expires, before ? null : b.method]);
      await c.query('INSERT INTO course_log(course_id, delta, remaining, action, user_id) VALUES ($1,$2,$2,$3,$4)', [k.id, total - used, before ? 'บันทึกคอร์สเดิม' : `ซื้อคอร์ส ฿${b.price.toLocaleString('en-US')}`, req.user.id]);
      await log(c, req, 'course.create', { id: k.id, price: b.price, method: b.method });
      return { id: k.id, total };
    });
  });
  app.post('/api/courses/:id/adjust', { preHandler: owner, schema: { ...idParam, body: obj({ delta: { enum: [-1, 1] } }) } }, (req) => tx(pool, async (c) => {
    await one(c, 'SELECT id FROM courses WHERE id = $1 AND active', [req.params.id]);
    const { delta } = req.body;
    const remaining = await moveCourse(c, req, req.params.id, delta, delta < 0 ? 'ปรับลด 1 ครั้ง' : 'เติมสิทธิ์ 1 ครั้ง');
    await log(c, req, 'course.adjust', { id: Number(req.params.id), delta });
    return { remaining };
  }));
  // ยังไม่เคยใช้และวันที่ขายยังไม่ปิดยอด = ยกเลิกการขาย เอารายรับออก, นอกนั้นปิดคอร์สแต่คงรายรับไว้
  app.delete('/api/courses/:id', { preHandler: owner, schema: idParam }, async (req) => {
    const { sold_day: sold } = await one(pool, 'SELECT sold_day FROM courses WHERE id = $1 AND active', [req.params.id]);
    const run = async (c, open) => {
      const k = await one(c, 'SELECT * FROM courses WHERE id = $1 AND active FOR UPDATE', [req.params.id]);
      const voided = open && k.pay_method != null && k.remaining === k.total;
      await c.query('UPDATE courses SET active = false, voided = $2 WHERE id = $1', [k.id, voided]);
      await c.query('INSERT INTO course_log(course_id, delta, remaining, action, user_id) VALUES ($1,0,$2,$3,$4)', [k.id, k.remaining, voided ? 'ยกเลิกการขายคอร์ส' : 'ปิดคอร์ส', req.user.id]);
      await log(c, req, 'course.delete', { id: k.id, voided });
      return { voided };
    };
    const closed = (await pool.query('SELECT 1 FROM closings WHERE day = $1', [sold])).rowCount;
    return closed ? tx(pool, (c) => run(c, false)) : change(sold, (c) => run(c, true));
  });
  const promo = obj({ name: text(120, 1), detail: text(300), pct: int(1, 100), tier: nullable({ enum: TIERS }), fromMin: nullable(int(0, 1440)), toMin: nullable(int(0, 1440)), kinds: nullable({ type: 'array', minItems: 1, uniqueItems: true, items: { enum: ['thai', 'oil', 'foot'] } }) });
  const promoArgs = (b) => {
    if ((b.fromMin == null) !== (b.toMin == null) || (b.fromMin != null && b.fromMin >= b.toMin)) throw new Err(400, 'ช่วงเวลาโปรโมชั่นไม่ถูกต้อง');
    return [need(b.name, 'กรุณาใส่ชื่อโปรโมชั่น'), b.detail.trim(), b.pct, b.tier, b.fromMin, b.toMin, b.kinds];
  };
  app.post('/api/promotions', { preHandler: owner, schema: { body: promo } }, (req) => tx(pool, async (c) => {
    const { rows: [r] } = await c.query(`INSERT INTO promotions(type,name,detail,pct,tier,from_min,to_min,kinds) VALUES ('discount',$1,$2,$3,$4,$5,$6,$7) RETURNING id`, promoArgs(req.body));
    await log(c, req, 'promotion.create', { id: r.id, ...req.body });
    return r;
  }));
  app.put('/api/promotions/:id', { preHandler: owner, schema: { ...idParam, body: promo } }, (req) => tx(pool, async (c) => {
    const r = await one(c, `UPDATE promotions SET name=$1, detail=$2, pct=$3, tier=$4, from_min=$5, to_min=$6, kinds=$7 WHERE id=$8 AND type='discount' RETURNING id`, [...promoArgs(req.body), req.params.id]);
    await log(c, req, 'promotion.edit', { id: r.id, ...req.body });
    return r;
  }));
  app.put('/api/promotions/:id/active', { preHandler: owner, schema: { ...idParam, body: obj({ active: { type: 'boolean' } }) } }, (req) => tx(pool, async (c) => {
    const r = await one(c, 'UPDATE promotions SET active = $2 WHERE id = $1 RETURNING id, active', [req.params.id, req.body.active]);
    await log(c, req, 'promotion.active', r);
    return r;
  }));

  // ---------- staff ----------
  app.get('/api/staff', { preHandler: owner }, async () => {
    const t = clock();
    return {
      month: t.day.slice(0, 7),
      therapists: (await pool.query(`SELECT t.id, t.name, t.nick, t.gender, t.active, t.phone, t.age, t.years, t.languages, t.specialty, t.bio, t.cert, md5(t.photo) AS photo, a.arrived, a.left_at,
          (SELECT count(*)::int FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid' AND date_trunc('month', j.day) = date_trunc('month', $1::date)) AS jobs,
          (SELECT coalesce(sum(commission),0)::int FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid' AND date_trunc('month', j.day) = date_trunc('month', $1::date)) AS earned,
          ((SELECT coalesce(sum(commission),0) FROM jobs j WHERE j.therapist_id = t.id AND j.status = 'paid') - (SELECT coalesce(sum(amount),0) FROM payouts p WHERE p.therapist_id = t.id))::int AS owed
        FROM therapists t LEFT JOIN attendance a ON a.therapist_id = t.id AND a.day = $1 ORDER BY t.active DESC, t.sort, t.id`, [t.day])).rows,
      users: (await pool.query('SELECT id, username, name, role, active FROM users ORDER BY active DESC, role, id')).rows,
    };
  });
  const therapist = obj({ name: text(60, 1), nick: text(60, 1), gender: { enum: ['F', 'M'] }, phone: text(60), age: nullable(int(15, 100)), years: nullable(int(0, 80)), languages: text(120), specialty: text(200), bio: text(2000), cert: text(300) });
  const therapistArgs = (b) => [need(b.name, 'กรุณาใส่ชื่อ'), need(b.nick, 'กรุณาใส่ชื่อเล่น'), b.gender, b.phone.trim(), b.age, b.years, b.languages.trim(), b.specialty.trim(), b.bio.trim(), b.cert.trim()];
  app.get('/api/therapists/:id/jobs', { preHandler: owner, schema: { ...idParam, querystring: obj({ from: day, to: day }) } }, async (req) => {
    const a = [req.params.id, req.query.from, req.query.to];
    const jobs = (await pool.query(`SELECT day, start_min, service_name, minutes, customer, net, commission, pay_method FROM jobs WHERE therapist_id = $1 AND day BETWEEN $2 AND $3 AND status = 'paid' ORDER BY day DESC, start_min DESC`, a)).rows;
    const { rows: [p] } = await pool.query('SELECT coalesce(sum(amount),0)::int AS paid FROM payouts WHERE therapist_id = $1 AND coalesce(for_day, day) BETWEEN $2 AND $3', a);
    return { jobs, paid: p.paid };
  });
  const unique = (msg) => (e) => { throw e.code === '23505' ? new Err(409, msg) : e; };
  app.post('/api/therapists', { preHandler: owner, schema: { body: therapist } }, (req) => tx(pool, async (c) => {
    const { rows: [r] } = await c.query('INSERT INTO therapists(name,nick,gender,phone,age,years,languages,specialty,bio,cert,sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,(SELECT coalesce(max(sort),0)+1 FROM therapists)) RETURNING id', therapistArgs(req.body));
    await log(c, req, 'therapist.create', { id: r.id });
    return r;
  }).catch(unique('มีหมอนวดชื่อนี้แล้ว')));
  app.put('/api/therapists/:id', { preHandler: owner, schema: { ...idParam, body: therapist } }, (req) => tx(pool, async (c) => {
    const r = await one(c, 'UPDATE therapists SET name=$1,nick=$2,gender=$3,phone=$4,age=$5,years=$6,languages=$7,specialty=$8,bio=$9,cert=$10 WHERE id=$11 RETURNING id', [...therapistArgs(req.body), req.params.id]);
    await log(c, req, 'therapist.edit', { id: r.id });
    return r;
  }).catch(unique('มีหมอนวดชื่อนี้แล้ว')));
  app.put('/api/therapists/:id/active', { preHandler: owner, schema: { ...idParam, body: obj({ active: { type: 'boolean' } }) } }, (req) => change(clock().day, async (c) => {
    if (!req.body.active && (await c.query(`SELECT 1 FROM jobs WHERE therapist_id = $1 AND status IN ('pend','in') AND day >= $2`, [req.params.id, clock().day])).rowCount) throw new Err(409, 'ยังมีคิวค้างอยู่ ย้ายหรือยกเลิกคิวก่อน');
    const r = await one(c, 'UPDATE therapists SET active = $2 WHERE id = $1 RETURNING id, active', [req.params.id, req.body.active]);
    await log(c, req, 'therapist.active', r);
    return r;
  }));
  app.put('/api/therapists/:id/photo', { preHandler: owner, schema: idParam }, async (req) => {
    const img = jpeg(req.body);
    return tx(pool, async (c) => {
      const r = await one(c, 'UPDATE therapists SET photo = $2 WHERE id = $1 RETURNING id', [req.params.id, img]);
      await log(c, req, 'therapist.photo', r);
      return r;
    });
  });
  app.get('/api/therapists/:id/photo', { preHandler: auth, schema: idParam }, async (req, reply) => {
    const r = await one(pool, 'SELECT photo FROM therapists WHERE id = $1 AND photo IS NOT NULL', [req.params.id], 'ไม่มีรูป');
    return reply.type('image/jpeg').send(r.photo);
  });

  const password = text(200, 8);
  const role = { enum: ['reception', 'owner'] };
  app.post('/api/users', { preHandler: owner, schema: { body: obj({ username: { type: 'string', pattern: '^[a-z0-9._-]{3,40}$' }, name: text(100), role, password }) } }, async (req) => {
    const { username, name, role: rl } = req.body;
    const hash = await hashPassword(req.body.password);
    return tx(pool, async (c) => {
      const { rows: [r] } = await c.query('INSERT INTO users(username,name,role,pass_hash) VALUES ($1,$2,$3,$4) RETURNING id', [username, name.trim(), rl, hash]);
      await log(c, req, 'user.create', { id: r.id, username, role: rl });
      return r;
    }).catch(unique('มีชื่อผู้ใช้นี้แล้ว'));
  });
  app.put('/api/users/:id', { preHandler: owner, schema: { ...idParam, body: obj({ name: text(100), active: { type: 'boolean' }, password }, ['name', 'active']) } }, async (req) => {
    const uid = Number(req.params.id);
    const b = req.body;
    if (uid === req.user.id && !b.active) throw new Err(409, 'ปิดบัญชีที่กำลังใช้อยู่ไม่ได้');
    const hash = b.password ? await hashPassword(b.password) : null;
    return tx(pool, async (c) => {
      const r = await one(c, 'UPDATE users SET name = $2, active = $3, pass_hash = coalesce($4, pass_hash) WHERE id = $1 RETURNING id', [uid, b.name.trim(), b.active, hash]);
      // เปลี่ยนรหัสหรือปิดบัญชีแล้ว เครื่องอื่นที่ล็อกอินค้างไว้ต้องหลุด
      if (hash || !b.active) await c.query('DELETE FROM sessions WHERE user_id = $1 AND NOT (user_id = $2)', [uid, req.user.id]);
      await log(c, req, 'user.edit', { id: uid, active: b.active, passwordChanged: Boolean(hash) });
      return r;
    });
  });

  // ---------- activity log ----------
  const KINDS = {
    money: '^(job\\.(pay|editPay|undoPay)|expense|payout|float|day\\.)',
    queue: '^(job\\.(create|arrive|checkin|cancel|edit|form)$|attendance)',
    admin: '^(customer|course|promotion|therapist|user|report)\\.',
    auth: '^auth\\.',
  };
  app.get('/api/audit', { preHandler: owner, schema: { querystring: obj({ day, kind: { enum: Object.keys(KINDS) }, user: { type: 'string', pattern: '^[1-9][0-9]{0,8}$' }, before: { type: 'string', pattern: '^[1-9][0-9]{0,8}$' } }, []) } }, async (req) => {
    const q = req.query;
    const { rows } = await pool.query(`SELECT a.id, a.at, a.action, a.detail, u.role, coalesce(nullif(u.name,''), u.username) AS user,
        coalesce(j.customer, cu.name, kc.name) AS customer, j.service_name, j.day AS job_day, j.start_min, coalesce(t.name, jt.name) AS therapist, k.package, p.name AS promotion, tu.username AS target
      FROM audit a LEFT JOIN users u ON u.id = a.user_id
        LEFT JOIN jobs j ON j.id = (a.detail->>'jobId')::int LEFT JOIN therapists jt ON jt.id = j.therapist_id
        LEFT JOIN therapists t ON t.id = CASE WHEN a.action LIKE 'therapist.%' THEN (a.detail->>'id')::int ELSE coalesce(a.detail->>'therapistId', a.detail->>'therapist_id')::int END
        LEFT JOIN customers cu ON a.action LIKE 'customer.%' AND cu.id = (a.detail->>'id')::int
        LEFT JOIN courses k ON a.action LIKE 'course.%' AND k.id = (a.detail->>'id')::int LEFT JOIN customers kc ON kc.id = k.customer_id
        LEFT JOIN promotions p ON a.action LIKE 'promotion.%' AND p.id = (a.detail->>'id')::int
        LEFT JOIN users tu ON a.action LIKE 'user.%' AND tu.id = (a.detail->>'id')::int
      WHERE ($1::date IS NULL OR (a.at AT TIME ZONE 'Asia/Bangkok')::date = $1) AND ($2::text IS NULL OR a.action ~ $2) AND ($3::int IS NULL OR a.user_id = $3) AND ($4::int IS NULL OR a.id < $4)
      ORDER BY a.id DESC LIMIT 100`, [q.day || null, q.kind ? KINDS[q.kind] : null, q.user || null, q.before || null]);
    return { rows, users: (await pool.query(`SELECT id, role, coalesce(nullif(name,''), username) AS name FROM users ORDER BY role, id`)).rows };
  });
}
