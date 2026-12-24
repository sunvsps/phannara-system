import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { pgError } from '../server/lib/db.ts';
import { autoLeave } from '../server/services/attendance.ts';
import { startApp, type Json } from './setup.ts';

const DAY = '2026-12-15';
const now = { day: DAY, min: 855 };
let { db, app, call, ok, login, stop } = {} as Awaited<ReturnType<typeof startApp>>;
let own: string | undefined, rec: string | undefined, svc: { id: string; name: string; minutes: number }[], th: Record<string, string>, promo: Record<string, string>;

const none = { flag: false, conditions: [], note: '' };
const service = (n: string, m: number) => svc.find((s) => s.name.startsWith(n) && s.minutes === m)!.id;
let guests = 0; // ลูกค้าคนละคน ไม่อย่างนั้นระบบเตือนว่าจองซ้ำ
const item = (o: object = {}) => ({ customer: `ทดสอบ ${++guests}`, gender: 'F', serviceId: service('Traditional', 60), start: now.min, ...o });
const walkin = (o: object = {}) => ({ day: DAY, source: 'walkin', items: [item({ health: none, ...o })] });

before(async () => {
  ({ db, app, call, ok, login, stop } = await startApp(now));
  own = await login('owner', 'o');
  rec = await login('reception', 'r');
  const d = await ok(rec, 'GET', '/day');
  svc = d.services;
  promo = Object.fromEntries((await db.promotion.findMany()).map((p) => [p.name, p.id]));
  th = Object.fromEntries(d.therapists.map((t: Json) => [t.name, t.id]));
  for (const [t, m] of [["P'Som", 640], ["P'In", 645], ["P'May", 650], ["P'Aor", 660]] as const) {
    now.min = m;
    await ok(rec, 'PUT', '/attendance', { therapistId: th[t], action: 'arrive' });
  }
  now.min = 855;
});
after(() => stop());

test('สิทธิ์: ต้องล็อกอิน และ Reception ไม่เห็นบัญชีหรือค่ามือ', async () => {
  assert.equal((await call(null, 'GET', '/day')).status, 401);
  assert.equal((await call(null, 'GET', '/support')).status, 401, 'เบอร์ผู้ดูแลเห็นเฉพาะคนที่เข้าสู่ระบบแล้ว');
  assert.equal(await login('owner', 'wrong'), undefined);
  for (const [m, p, b] of [['GET', `/accounts?day=${DAY}`], ['GET', '/period?from=2026-12-01&to=2026-12-31&by=day'], ['GET', '/staff'], ['PUT', '/customers/00000000-0000-4000-8000-000000000000', { name: 'x', phone: '', gender: 'F', age: null, country: '', tier: 'VIP Member', notes: '', health: null }], ['POST', '/expenses', { day: DAY, title: 'x', category: 'x', amount: 1, method: 'cash' }], ['DELETE', `/close?day=${DAY}`]] as [string, string, object?][])
    assert.equal((await call(rec, m, p, b)).status, 403, p);
});

test('กดจองพร้อมกันหลายเครื่อง ไม่มีคิวซ้อน', async () => {
  const booking = { day: DAY, source: 'booking', items: [item({ start: 1140, therapistId: th["P'Som"] })] };
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => call(i % 2 ? rec : own, 'POST', '/jobs', booking)));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, ...Array(7).fill(409)]);
  await ok(rec, 'POST', `/jobs/${r.find((x) => x.status === 200).jobs[0].id}/cancel`);
});
test('ฐานข้อมูลเองก็กันคิวซ้อน', async () => {
  const insert = (bed_id: string) => db.job.create({ data: { day: new Date('2030-01-01'), start_min: 700, end_min: 760, minutes: 60, service_name: 'x', kind: 'thai', price: 1, customer: 'x', gender: 'F', therapist_id: th["P'Som"], bed_id, source: 'booking' } });
  const [a, b] = await db.bed.findMany({ take: 2 });
  await insert(a.id);
  await assert.rejects(insert(b.id), (e) => pgError(e).code === '23P01');
});

test('ทุกตารางมี id เป็น UUID และเรียงตาม id ได้ลำดับที่บันทึก', async () => {
  const bad = await db.$queryRaw<Json[]>`SELECT t.table_name FROM information_schema.tables t WHERE t.table_schema = 'public' AND t.table_name <> '_prisma_migrations' AND NOT EXISTS (
    SELECT 1 FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0] WHERE i.indrelid = format('public.%I', t.table_name)::regclass AND i.indisprimary AND i.indnatts = 1 AND a.attname = 'id' AND a.atttypid = 'uuid'::regtype)`;
  assert.deepEqual(bad, []);
  const ids = (await db.$queryRaw<{ id: string }[]>`SELECT uuid_v7() AS id FROM generate_series(1, 5000)`).map((x) => x.id);
  assert.deepEqual(ids, [...new Set(ids)].sort());
  assert.equal((await call(rec, 'POST', '/jobs/1/cancel')).status, 400, 'เลขแบบเดิมใช้ไม่ได้แล้ว');
});

test('จอง → รอยืนยัน → เช็คอินต้องมี health → เก็บเงิน → บัญชีตรง → ปิดยอด', async () => {
  const acc = () => ok(own, 'GET', `/accounts?day=${DAY}`);
  const { jobs: [b] } = await ok(rec, 'POST', '/jobs', { day: DAY, source: 'booking', items: [item({ start: 860 })] });
  let a = await acc();
  assert.deepEqual([b.status, a.revenue, a.openAmount], ['pend', 0, 400]);
  assert.equal((await call(rec, 'POST', `/jobs/${b.id}/pay`, { method: 'cash' })).status, 409);
  assert.equal((await call(rec, 'POST', `/jobs/${b.id}/checkin`, {})).status, 400);
  await ok(rec, 'POST', `/jobs/${b.id}/checkin`, { health: { flag: true, conditions: ['ตั้งครรภ์'], note: 'เบาๆ', consent: true } });
  assert.equal((await acc()).revenue, 0);

  assert.equal((await call(rec, 'POST', '/jobs', { ...walkin(), items: [item()] })).status, 400, 'walk-in ต้องมี health');
  const { jobs: [w] } = await ok(rec, 'POST', '/jobs', walkin({ serviceId: service('Deep', 90) }));
  assert.equal(w.status, 'in');
  assert.notEqual(w.therapist, b.therapist);

  now.min = 915;
  const paid = await Promise.all([1, 2, 3].map(() => call(rec, 'POST', `/jobs/${b.id}/pay`, { method: 'cash', promotionId: promo['Home Stay Guest 10% Off'] })));
  assert.deepEqual(paid.map((x) => x.status).sort(), [200, 409, 409], 'กดซ้ำไม่คิดเงินซ้ำ');
  assert.equal((await call(own, 'POST', '/close', { day: DAY, counted: {}, expected: {} })).status, 400);
  await ok(rec, 'POST', `/jobs/${w.id}/pay`, { method: 'promptpay' });

  await ok(own, 'POST', '/expenses', { day: DAY, title: 'ซักผ้า', category: 'ซักรีด', amount: 250, method: 'cash' });
  a = await acc();
  // 400-10% = 360 (ค่ามือ 144), 900 (ค่ามือ 360)
  assert.deepEqual([a.revenue, a.commission, a.expense, a.profit], [1260, 504, 250, 506]);
  assert.deepEqual(a.expected, { cash: 1000 + 360 - 250, promptpay: 900, card: 0, alipay: 0 });

  const t = a.therapists.find((x) => x.name === b.therapist);
  assert.equal(t.owed, 144);
  assert.equal((await call(own, 'POST', '/payouts', { day: DAY, therapistId: t.id, amount: 145, method: 'cash' })).status, 409);
  await ok(own, 'POST', '/payouts', { day: DAY, therapistId: t.id, amount: 144, method: 'cash' });
  a = await acc();
  assert.deepEqual([a.profit, a.expected.cash], [506, 966], 'จ่ายค่ามือไม่ถูกหักกำไรซ้ำ แต่เงินสดลดลง');
  assert.equal((await call(own, 'DELETE', `/jobs/${b.id}/pay`)).status, 409, 'จ่ายค่ามือแล้ว ยกเลิกรับเงินไม่ได้');
  await ok(own, 'PUT', `/jobs/${w.id}/pay`, { method: 'card' });
  a = await acc();
  assert.deepEqual([a.expected.promptpay, a.expected.card], [0, 900]);

  const stale = { ...a.expected, cash: 1 };
  assert.equal((await call(own, 'POST', '/close', { day: DAY, counted: a.expected, expected: stale })).status, 409);
  const c = await ok(own, 'POST', '/close', { day: DAY, counted: { ...a.expected, cash: 866 }, expected: a.expected });
  assert.equal(c.diff, -100);
  for (const [m, p, body] of [['POST', '/jobs', walkin()], ['PUT', `/jobs/${w.id}/pay`, { method: 'cash' }], ['POST', '/expenses', { day: DAY, title: 'x', category: 'x', amount: 1, method: 'cash' }]] as [string, string, object][])
    assert.equal((await call(own, m, p, body)).status, 409, 'ปิดยอดแล้วแก้ไม่ได้');
  const m = await ok(own, 'GET', '/period?from=2026-12-01&to=2026-12-31&by=month');
  assert.deepEqual(m.rows, [{ day: '2026-12-01', revenue: 1260, commission: 504, expense: 250, jobs: 2, open: 0, diff: -100, days: 1, closed: 1 }]);
  await ok(own, 'DELETE', `/close?day=${DAY}`);
  assert.ok(!('commission' in (await ok(rec, 'GET', '/day')).jobs[0]));
});

test('ลูกค้าหญิงได้หมอชาย ต้องยืนยันก่อน และปิดยอดไม่ได้ถ้ามีงานค้าง', async () => {
  for (const t of ["P'Som", "P'May", "P'Aor"]) await ok(rec, 'POST', '/jobs', walkin({ therapistId: th[t] }));
  const r = await call(rec, 'POST', '/jobs', walkin());
  assert.deepEqual([r.status, r.code], [409, 'ASK_MALE']);
  assert.equal((await ok(rec, 'POST', '/jobs', walkin({ acceptMale: true }))).jobs[0].therapist, "P'In");
  const a = await ok(own, 'GET', `/accounts?day=${DAY}`);
  assert.equal((await call(own, 'POST', '/close', { day: DAY, counted: a.expected, expected: a.expected })).status, 409);
});

test('คอร์ส: รับเงินวันขาย ตัดครั้งตอนใช้ ค่ามือยังได้ และคืนสิทธิ์เมื่อแก้กลับ', async () => {
  const acc = () => ok(own, 'GET', `/accounts?day=${DAY}`);
  const before = await acc();
  const cu = await ok(own, 'POST', '/customers', { name: 'คุณคอร์ส', phone: '081-000-0001', gender: 'M', age: 40, country: 'Thailand', tier: 'Gold Member', notes: '', health: null });
  const body = { customerId: cu.id, serviceId: service('Traditional', 60), total: 10, price: 3300, expires: '2027-12-15', method: 'cash', promotionId: promo['Package 10 แถม 1'] };
  assert.equal((await call(rec, 'POST', '/courses', body)).status, 403);
  const k = await ok(own, 'POST', '/courses', body);
  // Reception ดูคอร์สและโปรโมชั่นได้ แต่แก้ไม่ได้
  const seen = await ok(rec, 'GET', '/courses'), promo1 = seen.promotions[0].id;
  assert.ok(seen.courses.some((c) => c.id === k.id));
  for (const [m, p, b] of [['POST', `/courses/${k.id}/adjust`, { delta: -1 }], ['DELETE', `/courses/${k.id}`], ['PUT', `/promotions/${promo1}/active`, { active: false }], ['POST', '/promotions', { name: 'x', detail: '', pct: 5, tier: null, fromMin: null, toMin: null, kinds: null }]] as [string, string, object?][]) assert.equal((await call(rec, m, p, b)).status, 403, p);
  assert.equal(k.total, 11, '10 แถม 1');
  let a = await acc();
  assert.deepEqual([a.revenue - before.revenue, a.expected.cash - before.expected.cash], [3300, 3300]);

  now.min = 1000;
  for (const j of (await ok(rec, 'GET', '/day')).jobs.filter((x) => x.status === 'in')) await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash' });
  const paid = await acc();
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', walkin({ customer: 'คุณคอร์ส', customerId: cu.id, gender: 'M' }));
  const { jobs: [x] } = await ok(rec, 'POST', '/jobs', walkin({ customer: 'คนอื่น' }));
  assert.equal((await call(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'course', courseId: k.id })).status, 400, 'ตัดคอร์สคนอื่นไม่ได้');
  assert.equal((await call(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'cash', promotionId: promo['Gold Member 10%'] })).status, 409, 'ไม่ใช่ Gold ใช้โปร Gold ไม่ได้');
  assert.equal((await call(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash', promotionId: promo['Happy Hour 10% (11:00–13:00)'] })).status, 409, 'นอกเวลา Happy Hour');
  await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'course', courseId: k.id });
  a = await acc();
  assert.deepEqual([a.revenue - paid.revenue, a.commission - paid.commission], [0, 120], 'ค่ามือ 40% ของ 300');
  const left = async () => (await ok(own, 'GET', '/courses')).courses.find((c) => c.id === k.id).remaining;
  assert.equal(await left(), 10);
  await ok(own, 'DELETE', `/jobs/${j.id}/pay`);
  assert.equal(await left(), 11);
  await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash', promotionId: promo['Gold Member 10%'] });
  assert.equal((await ok(own, 'DELETE', `/courses/${k.id}`)).voided, true);
  assert.equal((await acc()).courseRevenue, 0, 'ยกเลิกการขายที่ยังไม่ใช้ รายรับออก');
  const h = await ok(own, 'GET', `/customers/${cu.id}`);
  assert.deepEqual([h.history.length, h.history[0].promo_name], [1, 'Gold Member 10%']);
  await ok(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'cash' });
});

test('คอร์สผูกกับโปรแกรม: ตัดได้เฉพาะโปรแกรมและเวลาที่ขาย เปลี่ยนชื่อโปรแกรมแล้วยังตัดได้', async () => {
  const cu = await ok(own, 'POST', '/customers', { name: 'คุณผูกโปรแกรม', phone: '', gender: 'M', age: null, country: '', tier: 'Standard Guest', notes: '', health: null });
  const sale = { customerId: cu.id, serviceId: service('Thai Relaxing', 90), total: 10, price: 4500, expires: '2027-12-15', method: 'cash' };
  assert.equal((await call(own, 'POST', '/courses', { ...sale, serviceId: cu.id })).status, 400, 'ไม่มีโปรแกรมนี้');
  assert.equal((await call(own, 'POST', '/courses', { ...sale, serviceId: undefined, package: 'พิมพ์เอง' })).status, 400, 'ต้องเลือกโปรแกรม');
  const k = await ok(own, 'POST', '/courses', sale);
  const D = '2027-04-20', left = async () => (await db.course.findUniqueOrThrow({ where: { id: k.id } })).remaining;
  const book = async (serviceId: string, start: number) => {
    const { jobs: [j] } = await ok(rec, 'POST', '/jobs', { day: D, source: 'booking', items: [item({ customer: 'คุณผูกโปรแกรม', customerId: cu.id, gender: 'M', serviceId, start })] });
    await db.job.update({ where: { id: j.id }, data: { status: 'in', health: none } });
    const pay = () => call(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'course', courseId: k.id });
    return { id: j.id, pay, done: () => ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash' }) };
  };
  for (const [i, s] of [service('Thai Relaxing', 60), service('Deep', 90)].entries()) {
    const j = await book(s, 700 + i * 100), r = await j.pay();
    assert.deepEqual([r.status, await left()], [409, 10]);
    assert.match(r.error, /Thai Relaxing.* 90 นาที เท่านั้น/);
    await j.done();
  }
  const same = await book(sale.serviceId, 900);
  assert.equal((await same.pay()).status, 200);
  assert.deepEqual([await left(), (await db.job.findUniqueOrThrow({ where: { id: same.id } })).commission], [9, 180], 'ค่ามือ 40% ของ 450');

  // เจ้าของร้านเปลี่ยนชื่อโปรแกรม แล้วเอาเวลาออกและใส่กลับ คอร์สเดิมยังตัดได้
  const p = (await ok(own, 'GET', '/programs')).programs.find((x: Json) => x.name.startsWith('Thai Relaxing')), body = { name: p.name, kind: p.kind, options: p.options };
  await ok(own, 'PUT', `/programs/${p.id}`, { ...body, name: 'Relax ผ่อนคลาย' });
  assert.equal((await (await book(sale.serviceId, 1000)).pay()).status, 200);
  await ok(own, 'PUT', `/programs/${p.id}`, { ...body, options: p.options.filter((o: Json) => o.minutes !== 90) });
  await ok(own, 'PUT', `/programs/${p.id}`, body);
  svc = (await ok(rec, 'GET', '/day')).services;
  assert.notEqual(service('Thai Relaxing', 90), sale.serviceId);
  assert.equal((await (await book(service('Thai Relaxing', 90), 1100)).pay()).status, 200);
  assert.equal(await left(), 7);

  // คอร์สเก่าที่ไม่ได้ผูกโปรแกรม ตัดได้ทุกงานเหมือนเดิม
  await db.course.update({ where: { id: k.id }, data: { service_id: null, service_name: null, minutes: null } });
  assert.equal((await (await book(service('Foot Massage', 30), 1200)).pay()).status, 200);
});

test('Session Detail: แก้ไขงาน ราคาแก้ได้เฉพาะเจ้าของร้าน และค่ามือย้ายตามหมอ', async () => {
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', walkin({ therapistId: th["P'Som"] }));
  assert.equal((await call(rec, 'PUT', `/jobs/${j.id}`, { price: 1 })).status, 403);
  await ok(rec, 'PUT', `/jobs/${j.id}`, { oil: 'Plumeria', note: 'เน้นไหล่', health: { flag: true, conditions: ['ตั้งครรภ์'], note: '', consent: true } });
  await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash' });
  assert.equal((await call(rec, 'PUT', `/jobs/${j.id}`, { oil: 'x' })).status, 403);
  const earned = async (t) => (await ok(own, 'GET', `/accounts?day=${DAY}`)).therapists.find((x) => x.name === t).earned;
  const [s, m] = [await earned("P'Som"), await earned("P'May")];
  await ok(own, 'PUT', `/jobs/${j.id}`, { therapistId: th["P'May"], price: 500 });
  assert.deepEqual([await earned("P'Som") - s, await earned("P'May") - m], [-160, 200]);
  const d = (await ok(rec, 'GET', '/day')).jobs.find((x) => x.id === j.id);
  assert.deepEqual([d.oil, d.note, d.health.conditions, d.net], ['Plumeria', 'เน้นไหล่', ['ตั้งครรภ์'], 500]);
});

test('พนักงาน: เพิ่ม ปิด และบัญชีเข้าระบบ', async () => {
  const p = { name: "P'New", nick: 'พี่ใหม่', gender: 'F', phone: '', age: 30, years: 2, languages: 'ไทย', specialty: '', bio: '', cert: '' };
  const t = await ok(own, 'POST', '/therapists', p);
  assert.equal((await call(own, 'POST', '/therapists', p)).status, 409);
  await ok(own, 'PUT', `/therapists/${t.id}/active`, { active: false });
  assert.ok(!(await ok(rec, 'GET', '/day')).therapists.some((x) => x.id === t.id));
  const u = await ok(own, 'POST', '/users', { username: 'nok', name: 'นก', role: 'reception', password: 'test-pass-1' });
  const nok = await login('nok', 'test-pass-1');
  await ok(nok, 'GET', '/day');
  assert.equal((await call(nok, 'GET', '/staff')).status, 403);
  await ok(own, 'PUT', `/users/${u.id}`, { name: 'นก', active: false });
  assert.equal((await call(nok, 'GET', '/day')).status, 401, 'ปิดบัญชีแล้วหลุดทันที');
  const me = (await ok(own, 'GET', '/staff')).users.find((x) => x.username === 'owner');
  assert.equal((await call(own, 'PUT', `/users/${me.id}`, { name: '', active: false })).status, 409);
});

test('ประวัติการทำงาน: บอกได้ว่าใครทำอะไร เห็นเฉพาะเจ้าของร้าน', async () => {
  assert.equal((await call(rec, 'GET', '/audit')).status, 403);
  const { rows, users } = await ok(own, 'GET', '/audit');
  const edit = rows.find((r) => r.action === 'job.edit' && r.role === 'reception');
  assert.ok(edit.user && edit.customer && edit.at);
  assert.ok(rows.some((r) => r.action === 'auth.login'));
  const rid = users.find((u) => u.role === 'reception').id;
  const f = await ok(own, 'GET', `/audit?kind=money&user=${rid}`);
  assert.ok(f.rows.length && f.rows.every((r) => r.role === 'reception' && /^(job\.(pay|editPay|undoPay)|expense|payout|float|day)/.test(r.action)));
  const more = await ok(own, 'GET', `/audit?before=${rows.at(-1).id}`);
  assert.ok(more.rows.every((r) => r.id < rows.at(-1).id));
  assert.ok(!JSON.stringify(rows).includes('test-pass'), 'ไม่เก็บรหัสผ่าน');
});

test('จุดที่ผู้ทดสอบ Reception ติด: มาถึงก่อนหมอว่าง, กดช่องทางเงินผิด, เลื่อนวัน, แนะนำเวลา', async () => {
  const D2 = '2026-12-20', D3 = '2026-12-21';
  Object.assign(now, { day: D2, min: 660 });
  for (const n of Object.keys(th)) await ok(rec, 'PUT', '/attendance', { therapistId: th[n], action: 'arrive' });
  const add = async (source, o) => (await ok(rec, 'POST', '/jobs', { day: D2, source, items: [item({ ...(source === 'walkin' && { health: none }), ...o })] })).jobs[0];
  const get = async (id, d = D2) => (await ok(rec, 'GET', `/day?day=${d}`)).jobs.find((j) => j.id === id);
  const som = th["P'Som"];

  const a = await add('walkin', { therapistId: som });
  const b = await add('booking', { therapistId: som, start: 725, phone: '081-11', customer: 'คุณนภา' });
  now.min = 690;
  const sick = { flag: true, conditions: ['ตั้งครรภ์'], note: '', consent: true };
  assert.equal((await ok(rec, 'POST', `/jobs/${b.id}/checkin`, { health: sick })).waiting, true);
  let j = await get(b.id);
  assert.deepEqual([j.status, j.here_min, j.health.flag], ['pend', 690, true], 'มาถึงแล้ว ข้อมูลสุขภาพไม่หาย');

  // เก็บเงินแล้วเริ่มงานต่อในนาทีเดียวกัน เวลาต้องขยับและไม่เตือนผิด
  await ok(rec, 'POST', `/jobs/${a.id}/pay`, { method: 'cash' });
  assert.equal((await ok(rec, 'POST', `/jobs/${b.id}/checkin`, {})).warning, null);
  j = await get(b.id);
  assert.deepEqual([j.status, j.start_min], ['in', 690]);

  // Reception แก้ได้แค่ช่องทาง ไม่ใช่ยอด
  await ok(rec, 'PUT', `/jobs/${a.id}/pay`, { method: 'promptpay' });
  assert.equal((await get(a.id)).pay_method, 'promptpay');
  const promo = (await ok(rec, 'GET', '/day')).promotions[0].id;
  assert.equal((await call(rec, 'PUT', `/jobs/${a.id}/pay`, { method: 'cash', promotionId: promo })).status, 403);
  assert.equal((await call(rec, 'DELETE', `/jobs/${a.id}/pay`)).status, 403);

  // แก้เบอร์และย้ายวัน
  const m = await add('booking', { therapistId: th["P'Aor"], start: 900, phone: '081-11' });
  await ok(rec, 'PUT', `/jobs/${m.id}`, { phone: '081-111-2222', day: D3 });
  assert.equal(await get(m.id), undefined);
  assert.equal((await get(m.id, D3)).phone, '081-111-2222');
  assert.equal((await call(rec, 'PUT', `/jobs/${b.id}`, { day: D3 })).status, 409, 'เช็คอินแล้วย้ายวันไม่ได้');
  assert.equal((await call(rec, 'PUT', `/jobs/${m.id}`, { day: DAY })).status, 400, 'ย้ายไปอดีตไม่ได้');

  // หมอเต็ม: บอกเวลาเร็วสุดที่จองได้จริง
  for (const n of ["P'Aor", "P'May", "P'In"]) await add('booking', { therapistId: th[n], start: 725 });
  const p = await ok(rec, 'POST', '/preview', { day: D2, source: 'walkin', items: [item({ gender: 'M' })] });
  assert.ok(p.results[0].error);
  assert.equal(p.hint.short.minutes, 35);
  assert.equal(p.hint.earliest.start, 750);
  const both = [item({ start: 750 }), item({ start: 750 })];
  const pair = await ok(rec, 'POST', '/preview', { day: D2, source: 'booking', items: both });
  const at = pair.hint?.earliest.start ?? 750;
  const again = await ok(rec, 'POST', '/preview', { day: D2, source: 'booking', items: both.map((x) => ({ ...x, start: at })) });
  assert.deepEqual(again.results.map((r) => r.start), [at, at], 'มาคู่เริ่มพร้อมกัน');
});

test('จุดที่ผู้ทดสอบเจ้าของร้านติด: แก้รายจ่าย, ยอดโอนไม่ติดลบ, ค่ามือค้างข้ามวัน, หมายเหตุปิดยอด', async () => {
  const D4 = '2027-01-10', D5 = '2027-01-11';
  const acc = (d) => ok(own, 'GET', `/accounts?day=${d}`);
  Object.assign(now, { day: D4, min: 700 });
  const aor = th["P'Aor"];
  await ok(rec, 'PUT', '/attendance', { therapistId: aor, action: 'arrive' });
  const { jobs: [w] } = await ok(rec, 'POST', '/jobs', { day: D4, source: 'walkin', items: [item({ health: none, therapistId: aor })] });
  now.min = 760;
  await ok(rec, 'POST', `/jobs/${w.id}/pay`, { method: 'promptpay' });
  const e = await ok(own, 'POST', '/expenses', { day: D4, title: 'ค่าไฟ', category: 'ค่าน้ำ ค่าไฟ', amount: 1250, method: 'promptpay' });
  const id = e.id ?? (await acc(D4)).expenses[0].id;
  assert.equal((await call(rec, 'PUT', `/expenses/${id}`, { title: 'x', category: 'x', amount: 1, method: 'cash' })).status, 403);
  await ok(own, 'PUT', `/expenses/${id}`, { title: 'ค่าไฟ', category: 'ค่าน้ำ ค่าไฟ', amount: 1520, method: 'promptpay' });
  let a = await acc(D4);
  assert.deepEqual([a.expense, a.expected.promptpay, a.flow.promptpay.out], [1520, 400, 1520], 'เงินโอนเข้าเทียบกับแอป ไม่ติดลบ');
  await ok(own, 'POST', '/close', { day: D4, counted: { ...a.expected, cash: a.expected.cash - 20, promptpay: 420 }, expected: a.expected, note: 'ทอนผิด' });
  a = await acc(D4);
  assert.equal(a.closing.note, 'ทอนผิด');
  assert.equal(a.closing.diff, -20, 'เงินเกินช่องทางอื่นต้องไม่กลบเงินสดที่ขาด');
  assert.ok(a.closing.closed_by);
  assert.equal((await call(own, 'PUT', `/expenses/${id}`, { title: 'x', category: 'x', amount: 1, method: 'cash' })).status, 409, 'ปิดยอดแล้วแก้ไม่ได้');

  // วันถัดไปเห็นค่ามือค้าง จ่ายแล้วเงินออกวันนี้ แต่ตัดยอดค้างของวันทำงาน
  Object.assign(now, { day: D5, min: 700 });
  a = await acc(D5);
  const owe = a.backlog.find((x) => x.day === D4 && x.id === aor);
  assert.equal(owe.owed, 160);
  const cash = a.expected.cash;
  assert.equal((await call(own, 'POST', '/payouts', { day: D5, forDay: D4, therapistId: aor, amount: 161, method: 'cash' })).status, 409);
  await ok(own, 'POST', '/payouts', { day: D5, forDay: D4, therapistId: aor, amount: 160, method: 'cash' });
  a = await acc(D5);
  assert.equal(a.expected.cash, cash - 160);
  assert.ok(!a.backlog.some((x) => x.day === D4 && x.id === aor));
  assert.equal(a.therapists.find((x) => x.id === aor).owed, 0, 'ไม่ติดลบในวันที่จ่าย');
  assert.equal((await acc(D4)).therapists.find((x) => x.id === aor).owed, 0);

  const p = await ok(own, 'GET', `/period?from=${D4}&to=${D5}&by=day`);
  assert.deepEqual(p.cats, [{ category: 'ค่าน้ำ ค่าไฟ', amount: 1520, n: 1 }]);
  const h = await ok(own, 'GET', `/therapists/${aor}/jobs?from=${D4}&to=${D5}`);
  assert.deepEqual([h.jobs.length, h.jobs[0].commission, h.paid], [1, 160, 160]);
  assert.equal((await call(rec, 'GET', `/therapists/${aor}/jobs?from=${D4}&to=${D5}`)).status, 403);
});

test('รายงาน: ยอดตรงกับหน้าบัญชีทุกรายงาน ส่งออก Excel ได้ และเฉพาะเจ้าของร้าน', async () => {
  const q = 'from=2026-12-01&to=2027-01-31';
  const total = (r, k) => r.rows.reduce((s, x) => s + x[k], 0);
  const get = (k) => ok(own, 'GET', `/reports/${k}?${q}`);
  const cid = (await ok(own, 'GET', '/customers')).customers[0].id;
  await ok(own, 'POST', '/courses', { customerId: cid, serviceId: service('Foot Massage', 60), total: 5, price: 1300, expires: '2027-12-31', method: 'promptpay' });
  const p = await ok(own, 'GET', `/period?${q}&by=day`);
  const [profit, jobs, ex, th2, prog, cus, meth, crs] = await Promise.all(['profit', 'jobs', 'expenses', 'therapists', 'programs', 'customers', 'methods', 'courses'].map(get));
  const rev = total(p, 'revenue'), com = total(p, 'commission'), exp = total(p, 'expense');
  assert.ok(rev > 0 && total(crs, 'price') > 0);
  assert.deepEqual([total(profit, 'revenue'), total(profit, 'commission'), total(profit, 'expense'), total(profit, 'profit')], [rev, com, exp, rev - com - exp]);
  assert.equal(total(jobs, 'net') + total(crs, 'price'), rev);
  assert.deepEqual([total(prog, 'revenue'), total(cus, 'spent'), total(meth, 'inn')], [total(jobs, 'net'), rev, rev]);
  assert.deepEqual([total(th2, 'earned'), total(ex, 'amount'), total(prog, 'commission')], [com, exp, com]);
  await get('closings');

  assert.equal((await call(own, 'GET', '/reports/profit?from=2026-12-02&to=2026-12-01')).status, 400);
  assert.equal((await call(rec, 'GET', `/reports/profit?${q}`)).status, 403);
  assert.equal((await app.inject({ url: `/api/export/all?${q}`, cookies: { sid: rec! } })).statusCode, 403);
  const f = await app.inject({ url: `/api/export/all?${q}`, cookies: { sid: own! } });
  assert.equal(f.statusCode, 200);
  assert.equal(f.rawPayload.subarray(0, 2).toString(), 'PK');
  assert.match(f.headers['content-disposition']!, /phannara-all-2026-12-01\.xlsx/);
  assert.equal((await ok(own, 'GET', '/audit?kind=admin')).rows[0].action, 'report.export');
});

test('ข้อควรระวังเดิมไม่ถูกทับด้วย "ไม่มี" เมื่อพิมพ์ชื่อลูกค้าเก่าเอง', async () => {
  const flagged = { flag: true, conditions: ['ปัญหาหัวใจ'], note: '', consent: true };
  const c = { name: 'Old Friend', phone: '0891112222', gender: 'F', age: null, country: '', tier: 'Standard Guest', notes: '', health: flagged };
  await ok(own, 'POST', '/customers', c);
  const { today, services: [sv] } = await ok(rec, 'GET', '/day');
  await ok(rec, 'PUT', '/attendance', { therapistId: th["P'Som"], action: 'arrive' });
  const r = await ok(rec, 'POST', '/jobs', { day: today, source: 'walkin', items: [{ customer: 'old friend', phone: '089-111-2222', gender: 'F', serviceId: sv.id, start: now.min, health: { flag: false, conditions: [], note: '' } }] });
  const j = (await ok(rec, 'GET', '/day')).jobs.find((x) => x.id === r.jobs[0].id);
  assert.deepEqual([j.health, j.known_health], [flagged, flagged]);
});

test('รายชื่อลูกค้า: กรองสมาชิกกับลูกค้าทั่วไป ใช้ร่วมกับค้นหาได้', async () => {
  const c = { phone: '', gender: 'F', age: null, country: 'Filterland', notes: '', health: null };
  for (const tier of ['Standard Guest', 'Walk-in Guest', 'Silver Member', 'Gold Member', 'VIP Member']) await ok(own, 'POST', '/customers', { ...c, name: `กรอง ${tier}`, tier });
  const tiers = async (q: string) => (await ok(rec, 'GET', `/customers?${q}`)).customers.map((x: Json) => x.tier).sort();
  const members = ['Gold Member', 'Silver Member', 'VIP Member'], guests = ['Standard Guest', 'Walk-in Guest'];
  assert.deepEqual(await tiers('q=filterland&group=member'), members);
  assert.deepEqual(await tiers('q=filterland&group=guest'), guests);
  assert.deepEqual(await tiers('q=filterland'), [...members, ...guests].sort());
  assert.ok((await tiers('group=member')).every((t: string) => members.includes(t)));
  assert.equal((await call(rec, 'GET', '/customers?group=x')).status, 400);
});

test('โปรแกรมและราคา: เจ้าของร้านแก้ได้ คิวเดิมและบัญชีไม่เปลี่ยน', async () => {
  const list = async (): Promise<Json[]> => (await ok(own, 'GET', '/programs')).programs;
  const find = async (name: string) => (await list()).find((p) => p.name === name);
  const menu = async (name: string) => (await ok(rec, 'GET', '/day')).services.filter((s: Json) => s.name === name).map((s: Json) => [s.minutes, s.price, s.kind]);
  const opt = (...o: [number, number][]) => o.map(([minutes, price]) => ({ minutes, price }));
  const stone = { name: 'Hot Stone  หินร้อน', kind: 'thai', options: opt([90, 900], [60, 700]) };

  for (const [m, p, b] of [['GET', '/programs'], ['POST', '/programs', stone], ['PUT', '/programs/00000000-0000-4000-8000-000000000000', stone], ['PUT', '/programs/00000000-0000-4000-8000-000000000000/active', { active: false }]] as [string, string, object?][]) assert.equal((await call(rec, m, p, b)).status, 403);
  await ok(own, 'POST', '/programs', stone);
  const p = await find('Hot Stone หินร้อน');
  assert.deepEqual([p.options, p.active], [opt([60, 700], [90, 900]), true]);
  assert.equal((await call(own, 'POST', '/programs', stone)).status, 409, 'ชื่อซ้ำ');
  assert.equal((await call(own, 'PUT', `/programs/${p.id}`, { ...stone, name: 'Traditional Massage นวดแผนโบราณ' })).status, 409, 'เปลี่ยนชื่อไปซ้ำ');
  for (const options of [[], opt([60, 0]), opt([60, 1.5]), opt([0, 100]), opt([60, 1], [60, 2])]) assert.equal((await call(own, 'POST', '/programs', { ...stone, name: 'x', options })).status, 400);
  assert.equal((await call(own, 'POST', '/programs', { ...stone, name: '  ' })).status, 400);

  // ลงคิวไว้ที่ราคาเดิม แล้วเจ้าของร้านแก้ชื่อ ราคา ประเภท เพิ่มและเอาเวลาออก
  const day = '2027-01-20', serviceId = (await ok(rec, 'GET', '/day')).services.find((s: Json) => s.name === p.name && s.minutes === 60).id;
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', { day, source: 'booking', items: [item({ serviceId, start: 700 })] });
  const before = await ok(own, 'GET', '/period?from=2026-12-01&to=2027-01-31&by=day');
  await ok(own, 'PUT', `/programs/${p.id}`, { name: 'Stone หินร้อน', kind: 'oil', options: opt([60, 750], [120, 1300]) });
  assert.deepEqual([await menu(p.name), await menu('Stone หินร้อน')], [[], [[60, 750, 'oil'], [120, 1300, 'oil']]]);
  const old = (await ok(rec, 'GET', `/day?day=${day}`)).jobs.find((x: Json) => x.id === j.id);
  assert.deepEqual([old.service_name, old.price, old.kind], [p.name, 700, 'thai']);
  assert.deepEqual(await ok(own, 'GET', '/period?from=2026-12-01&to=2027-01-31&by=day'), before);
  const { jobs: [n] } = await ok(rec, 'POST', '/jobs', { day, source: 'booking', items: [item({ serviceId, start: 800 })] });
  assert.equal((await ok(rec, 'GET', `/day?day=${day}`)).jobs.find((x: Json) => x.id === n.id).price, 750);

  // ปิดขายแล้ว Reception ลงไม่ได้ และต้องเหลือเปิดขายอย่างน้อยหนึ่งตัว
  const { id } = await find('Stone หินร้อน');
  await ok(own, 'PUT', `/programs/${id}/active`, { active: false });
  assert.deepEqual(await menu('Stone หินร้อน'), []);
  assert.equal((await call(rec, 'POST', '/jobs', { day, source: 'booking', items: [item({ serviceId, start: 900 })] })).status, 400);
  await ok(own, 'PUT', `/programs/${id}`, { name: 'Stone หินร้อน', kind: 'oil', options: opt([60, 750], [90, 990]) });
  assert.deepEqual(await menu('Stone หินร้อน'), [], 'แก้ตอนปิดขาย เวลาใหม่ต้องปิดด้วย');
  const others = (await list()).filter((x) => x.active);
  for (const x of others.slice(1)) await ok(own, 'PUT', `/programs/${x.id}/active`, { active: false });
  assert.equal((await call(own, 'PUT', `/programs/${others[0].id}/active`, { active: false })).status, 409);
  for (const x of others.slice(1)) await ok(own, 'PUT', `/programs/${x.id}/active`, { active: true });

  const edit = (await ok(own, 'GET', '/audit?kind=admin')).rows.find((r: Json) => r.action === 'program.edit' && r.detail.from.name === p.name);
  assert.deepEqual([edit.detail.from.options, edit.detail.to.options], [opt([60, 700], [90, 900]), opt([60, 750], [120, 1300])]);
});

test('ตอกบัตร: ออกงานหลังปิดยอดได้ เจ้าของร้านแก้เวลาย้อนหลังได้ Reception แก้ไม่ได้', async () => {
  const D = '2027-02-02', May = th["P'May"], fix = (o: object = {}) => ({ day: D, therapistId: May, arrived: 640, left_at: 1200, ...o });
  const row = async () => (await ok(own, 'GET', '/attendance?month=2027-02')).rows.find((r: Json) => r.therapist_id === May && r.day === D);
  const punch = (action: string) => call(rec, 'PUT', '/attendance', { therapistId: May, action });
  Object.assign(now, { day: D, min: 650 });
  assert.equal((await punch('arrive')).status, 200);
  now.min = 700;
  await punch('arrive');
  assert.deepEqual([(await row()).arrived, (await row()).left_at], [650, null], 'ตอกเข้าซ้ำ เวลาแรกไม่เปลี่ยน');

  await db.closing.create({ data: { day: new Date(D), expected: {}, counted: {}, diff: 0, closed_by: (await db.user.findFirstOrThrow()).id } });
  now.min = 1265;
  assert.equal((await punch('undo')).status, 409, 'ปิดยอดแล้วลบเวลาเข้าไม่ได้');
  assert.equal((await punch('leave')).status, 200);
  assert.equal((await row()).left_at, 1265);

  assert.equal((await call(rec, 'PUT', '/attendance/fix', fix())).status, 403);
  assert.equal((await call(rec, 'GET', '/attendance?month=2027-02')).status, 403);
  await ok(own, 'PUT', '/attendance/fix', fix());
  assert.deepEqual([(await row()).arrived, (await row()).left_at], [640, 1200]);
  for (const bad of [{ left_at: 640 }, { left_at: 600 }, { left_at: 1270 }, { day: '2027-02-03' }]) assert.equal((await call(own, 'PUT', '/attendance/fix', fix(bad))).status, 400, JSON.stringify(bad));
  await ok(own, 'PUT', '/attendance/fix', fix({ day: '2027-02-01', left_at: null }));
  assert.equal((await ok(own, 'GET', '/attendance?month=2027-02')).rows.length, 2);
  assert.equal((await call(own, 'GET', '/attendance?month=2027-13')).status, 400);
  const a = (await ok(own, 'GET', '/audit?kind=queue')).rows.filter((r: Json) => r.action === 'attendance.fix');
  assert.deepEqual([a[1].detail.from, a[1].detail.to, a[1].therapist], ['10:50–21:05', '10:40–20:00', "P'May"]);
});

test('ลืมตอกออก: ข้ามวันแล้วระบบตอกให้ เจ้าของร้านแก้ทีหลังได้', async () => {
  const D = '2027-03-02', May = th["P'May"], Som = th["P'Som"], In = th["P'In"], at = new Date(D);
  await db.attendance.updateMany({ where: { left_at: null }, data: { left_at: 1439 } }); // วันจากเทสอื่น
  await db.attendance.createMany({ data: [{ day: at, therapist_id: May, arrived: 640 }, { day: at, therapist_id: Som, arrived: 1300 }, { day: at, therapist_id: In, arrived: 640, left_at: 1100 }] });
  const rows = async () => Object.fromEntries((await ok(own, 'GET', '/attendance?month=2027-03')).rows.map((r: Json) => [r.therapist_id, [r.left_at, r.auto_left]]));
  assert.equal(await autoLeave(db, D), 0, 'ยังไม่ข้ามวัน ไม่แตะ');
  assert.equal(await autoLeave(db, '2027-03-03'), 2);
  assert.equal(await autoLeave(db, '2027-03-03'), 0, 'ทำซ้ำไม่มีผล');
  assert.deepEqual(await rows(), { [May]: [1260, true], [Som]: [1300, true], [In]: [1100, false] });
  Object.assign(now, { day: '2027-03-03', min: 640 });
  await ok(rec, 'PUT', '/attendance', { therapistId: May, action: 'arrive' }); // วันใหม่ตอกเข้าได้ตามปกติ
  await ok(own, 'PUT', '/attendance/fix', { day: D, therapistId: May, arrived: 640, left_at: 1210 });
  const fixed = (await ok(own, 'GET', '/attendance?month=2027-03')).rows.find((r: Json) => r.therapist_id === May && r.day === D);
  assert.deepEqual([fixed.left_at, fixed.auto_left], [1210, false]);
  const log = (await ok(own, 'GET', '/audit?kind=queue')).rows.filter((r: Json) => r.action === 'attendance.auto');
  assert.deepEqual(log.map((r: Json) => [r.user, r.therapist, r.detail.day]).sort(), [[null, "P'May", D], [null, "P'Som", D]]);
});

test('ความยินยอม: เก็บรายละเอียดสุขภาพได้เมื่อลูกค้ายินยอมเท่านั้น', async () => {
  const c = { name: 'Consent', phone: '0890000001', gender: 'F', age: null, country: '', tier: 'Standard Guest', notes: '' };
  const sick = { flag: true, conditions: ['ตั้งครรภ์'], note: 'เบาๆ' };
  assert.equal((await call(own, 'POST', '/customers', { ...c, health: sick })).status, 400);
  const { id } = await ok(own, 'POST', '/customers', { ...c, health: { ...sick, consent: true } });
  const saved = async () => (await ok(own, 'GET', `/customers/${id}`)).health;
  await ok(own, 'PUT', `/customers/${id}`, c);
  assert.deepEqual(await saved(), { ...sick, consent: true }, 'แก้เรื่องอื่นแล้วข้อมูลสุขภาพยังอยู่');
  await ok(own, 'PUT', `/customers/${id}`, { ...c, health: { ...sick, consent: false } });
  assert.deepEqual(await saved(), { flag: true, conditions: [], note: '', consent: false }, 'ถอนความยินยอมแล้วรายละเอียดหายไป');
});

test('จองซ้ำ: คนเดิมเวลาเดิมต้องยืนยันก่อน คนละเวลาหรือคนละเบอร์ลงได้เลย', async () => {
  const D5 = '2027-03-20';
  const book = (o: object, extra: object = {}) => call(rec, 'POST', '/jobs', { day: D5, source: 'booking', items: [item({ customer: 'คุณซ้ำ', phone: '081-555-0001', start: 720, ...o })], ...extra });
  assert.equal((await book({})).status, 200);
  const again = await book({ customer: ' คุณซ้ำ ', phone: '0815550001', start: 750 });
  assert.deepEqual([again.status, again.code], [409, 'DUPLICATE']);
  assert.match(again.error, /12:00/);
  assert.equal((await book({ start: 780 })).status, 200);
  assert.equal((await book({ phone: '081-555-0002' })).status, 200);
  assert.equal((await book({}, { allowDuplicate: true })).status, 200);
});

test('ลบข้อมูลลูกค้า: ข้อมูลส่วนตัวหายทุกที่ แต่งานและยอดเงินยังอยู่', async () => {
  const D6 = '2027-03-21', name = 'คุณขอลบ', secret = 'แพ้น้ำมันมะพร้าว';
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', { day: D6, source: 'booking', items: [item({ customer: name, phone: '0815559999', start: 720, note: secret })] });
  const { customer_id: id } = await db.job.findUniqueOrThrow({ where: { id: j.id } });
  assert.equal((await call(rec, 'DELETE', `/customers/${id}`)).status, 403);
  assert.match((await call(own, 'DELETE', `/customers/${id}`)).error, /คิวที่ไม่เสร็จ/);
  await ok(rec, 'PUT', `/jobs/${j.id}`, { oil: 'Rose', health: { flag: true, conditions: ['ตั้งครรภ์'], note: secret, consent: true } });
  await db.audit.updateMany({ where: { action: 'job.edit', detail: { path: ['jobId'], equals: j.id } }, data: { detail: { jobId: j.id, to: { customer: name, note: secret, start: 720 } } } });
  await db.jobForm.create({ data: { job_id: j.id, image: Buffer.from([0xff, 0xd8, 0xff]) } });
  await db.job.update({ where: { id: j.id }, data: { status: 'paid', net: 400, commission: 160, pay_method: 'cash' } });
  const k = await db.course.create({ data: { customer_id: id!, package: 'นวดไทย', total: 10, remaining: 3, price: 3300, sold_day: new Date(DAY), expires: new Date('2027-12-31') } });
  assert.match((await call(own, 'DELETE', `/customers/${id}`)).error, /คอร์สเหลือ/);
  await db.course.update({ where: { id: k.id }, data: { active: false } });
  await ok(own, 'DELETE', `/customers/${id}`);
  const after = await db.job.findUniqueOrThrow({ where: { id: j.id } });
  assert.deepEqual([after.customer, after.note, after.customer_id, after.net, after.status], ['ลูกค้าที่ลบข้อมูลแล้ว', '', null, 400, 'paid']);
  assert.equal(await db.jobForm.count({ where: { job_id: j.id } }), 0);
  const [{ dump }] = await db.$queryRaw<[{ dump: string }]>`SELECT concat((SELECT json_agg(c) FROM customers c), (SELECT json_agg(j) FROM jobs j), (SELECT json_agg(a) FROM audit a), (SELECT json_agg(l) FROM course_log l)) AS dump`;
  for (const x of [name, secret, '0815559999']) assert.ok(!dump.includes(x), `ยังเหลือ ${x}`);
  assert.ok(!(await ok(own, 'GET', '/customers')).customers.some((c: Json) => c.id === id), 'ไม่อยู่ในรายชื่อ');
  assert.equal((await ok(own, 'GET', '/audit?kind=admin')).rows[0].action, 'customer.delete');
  const plain = await ok(own, 'POST', '/customers', { name: 'ไม่มีคอร์ส', phone: '', gender: 'F', age: null, country: '', tier: 'Standard Guest', notes: '', health: null });
  await ok(own, 'DELETE', `/customers/${plain.id}`);
  assert.equal((await call(own, 'GET', `/customers/${plain.id}`)).status, 404);
});

test('เดารหัส: เปลี่ยน IP ทุกครั้งก็ยังโดนจำกัดตามชื่อผู้ใช้ และข้อความเป็นภาษาไทย', async () => {
  const tryLogin = async (username: string, password: string, remoteAddress: string) => { const r = await app.inject({ method: 'POST', url: '/api/login', remoteAddress, payload: { username, password } }); return { status: r.statusCode, error: r.json().error }; };
  await ok(own, 'POST', '/users', { username: 'guessme', password: 'right-pass-1', name: 'x', role: 'reception' });
  for (let i = 0; i < 9; i++) assert.equal((await tryLogin('guessme', 'bad', `10.1.0.${i}`)).status, 401);
  assert.equal((await tryLogin('guessme', 'right-pass-1', '10.1.1.1')).status, 200, 'ใส่ถูกแล้วเริ่มนับใหม่');
  for (let i = 0; i < 10; i++) assert.equal((await tryLogin(' GuessMe ', 'bad', `10.2.0.${i}`)).status, 401);
  const blocked = await tryLogin('guessme', 'right-pass-1', '10.3.0.1');
  assert.equal(blocked.status, 429);
  assert.match(blocked.error, /ผิดหลายครั้งเกินไป รอ \d นาที/);
  let last = { status: 0, error: '' };
  for (let i = 0; i < 11; i++) last = await tryLogin(`nobody${i}`, 'bad', '10.4.0.1');
  assert.deepEqual([last.status, last.error], [429, 'ลองหลายครั้งเกินไป รอ 5 นาทีแล้วลองใหม่']);
});

test('ลงงานย้อนหลัง: เจ้าของร้านเท่านั้น ยอดและค่ามืออยู่วันที่นวดจริง และวันที่ปิดยอดแล้วลงไม่ได้', async () => {
  const P = '2026-12-09', T = '2026-12-11', Som = th["P'Som"], In = th["P'In"];
  Object.assign(now, { day: T, min: 800 });
  const past = (o: object = {}) => ({ day: P, customer: `ย้อนหลัง ${++guests}`, gender: 'F', serviceId: service('Traditional', 60), start: 720, therapistId: Som, method: 'cash', ...o });
  const post = (o: object = {}, who = own) => call(who, 'POST', '/jobs/past', past(o));
  const acc = (day: string) => ok(own, 'GET', `/accounts?day=${day}`);
  const [before, today] = [await acc(P), await acc(T)];

  assert.equal((await post({}, rec)).status, 403);
  const first = await post({ customer: 'คุณเน็ตล่ม', phone: '0815557777' });
  assert.deepEqual([first.status, first.net], [200, 400]);
  const a = await acc(P);
  assert.deepEqual([a.revenue - before.revenue, a.commission - before.commission, a.expected.cash - before.expected.cash], [400, 160, 400]);
  assert.equal(a.therapists.find((t: Json) => t.id === Som).owed, 160);
  assert.ok(a.who[`j${first.id}`], 'บัญชีบอกได้ว่าใครลง');
  assert.equal((await acc(T)).revenue, today.revenue, 'วันนี้ไม่ขยับ');
  assert.equal((await ok(rec, 'GET', '/day')).ranking.find((r: Json) => r.id === Som).n, 0, 'ไม่กระทบคิววันนี้');

  // เวลาทับกัน ลูกค้าซ้ำ และงานที่ยังไม่เกิดขึ้น
  assert.match((await post({ start: 750 })).error, /มีงานอื่น/);
  const twin = { customer: 'คุณเน็ตล่ม', phone: '0815557777', therapistId: In };
  assert.equal((await post(twin)).code, 'DUPLICATE');
  assert.equal((await post({ ...twin, allowDuplicate: true })).status, 200);
  for (const bad of [{ day: '2026-12-12' }, { day: T, start: 780 }, { start: 650 }, { start: 1230 }]) assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post({ day: T, start: 700 })).status, 200, 'วันนี้ลงได้ถ้านวดเสร็จแล้ว');

  // คิวจองที่ค้างอยู่ต้องยกเลิกก่อน จะได้ไม่นับซ้ำ
  const { jobs: [b] } = await (async () => { Object.assign(now, { day: P, min: 660 }); const r = await ok(rec, 'POST', '/jobs', { day: P, source: 'booking', items: [item({ customer: 'คุณจอง', start: 900, therapistId: Som })] }); Object.assign(now, { day: T, min: 800 }); return r; })();
  assert.match((await post({ start: 900 })).error, /คิวจองของ คุณจอง 15:00/);
  await ok(own, 'POST', `/jobs/${b.id}/cancel`);
  assert.equal((await post({ start: 900 })).status, 200);

  // ลงผิด: แก้กลับแล้วยกเลิกได้ ยอดกลับมาเท่าเดิม และไม่เดาว่าลูกค้าไม่มีข้อควรระวัง
  const sum = (await acc(P)).revenue, wrong = await post({ start: 1000, therapistId: th["P'May"] });
  assert.equal((await db.job.findUniqueOrThrow({ where: { id: wrong.id } })).health, null);
  await ok(own, 'DELETE', `/jobs/${wrong.id}/pay`);
  await ok(own, 'POST', `/jobs/${wrong.id}/cancel`);
  assert.equal((await acc(P)).revenue, sum);

  // ตัดคอร์ส
  const { customer_id } = await db.job.findUniqueOrThrow({ where: { id: first.id } });
  const k = await db.course.create({ data: { customer_id: customer_id!, package: 'คอร์สทดสอบ', total: 10, remaining: 1, price: 3000, sold_day: new Date(DAY), expires: new Date(P) } });
  const cut = { customer: 'คุณเน็ตล่ม', customerId: customer_id, method: 'course', courseId: k.id };
  assert.equal((await post({ ...cut, start: 1000 })).status, 200, 'ดูวันหมดอายุจากวันที่นวด');
  assert.equal((await db.course.findUniqueOrThrow({ where: { id: k.id } })).remaining, 0);
  const jobs = await db.job.count();
  assert.equal((await post({ ...cut, start: 1100 })).status, 409);
  assert.equal(await db.job.count(), jobs, 'ตัดคอร์สไม่ได้ งานต้องไม่ค้าง');

  assert.ok((await ok(own, 'GET', '/audit?kind=money')).rows.some((r: Json) => r.action === 'job.past' && r.customer === 'คุณเน็ตล่ม'));
  await db.closing.create({ data: { day: new Date(P), expected: {}, counted: {}, diff: 0, closed_by: (await db.user.findFirstOrThrow()).id } });
  assert.match((await post({ start: 1100 })).error, /ปิดยอด/);
});
