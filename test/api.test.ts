import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { pgError } from '../server/lib/db.ts';
import { startApp, type Json } from './setup.ts';

const DAY = '2026-12-15';
const now = { day: DAY, min: 855 };
let { db, app, call, ok, login, stop } = {} as Awaited<ReturnType<typeof startApp>>;
let own: string | undefined, rec: string | undefined, svc: { id: number; name: string; minutes: number }[], th: Record<string, number>;

const none = { flag: false, conditions: [], note: '' };
const service = (n: string, m: number) => svc.find((s) => s.name.startsWith(n) && s.minutes === m)!.id;
const item = (o: object = {}) => ({ customer: 'ทดสอบ', gender: 'F', serviceId: service('Traditional', 60), start: now.min, ...o });
const walkin = (o: object = {}) => ({ day: DAY, source: 'walkin', items: [item({ health: none, ...o })] });

before(async () => {
  ({ db, app, call, ok, login, stop } = await startApp(now));
  own = await login('owner', 'o');
  rec = await login('reception', 'r');
  const d = await ok(rec, 'GET', '/day');
  svc = d.services;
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
  assert.equal(await login('owner', 'wrong'), undefined);
  for (const [m, p, b] of [['GET', `/accounts?day=${DAY}`], ['GET', '/period?from=2026-12-01&to=2026-12-31&by=day'], ['GET', '/courses'], ['GET', '/staff'], ['PUT', '/customers/1', { name: 'x', phone: '', gender: 'F', age: null, country: '', tier: 'VIP Member', notes: '', health: null }], ['POST', '/expenses', { day: DAY, title: 'x', category: 'x', amount: 1, method: 'cash' }], ['DELETE', `/close?day=${DAY}`]] as [string, string, object?][])
    assert.equal((await call(rec, m, p, b)).status, 403, p);
});

test('กดจองพร้อมกันหลายเครื่อง ไม่มีคิวซ้อน', async () => {
  const booking = { day: DAY, source: 'booking', items: [item({ start: 1140, therapistId: th["P'Som"] })] };
  const r = await Promise.all(Array.from({ length: 8 }, (_, i) => call(i % 2 ? rec : own, 'POST', '/jobs', booking)));
  assert.deepEqual(r.map((x) => x.status).sort(), [200, ...Array(7).fill(409)]);
  await ok(rec, 'POST', `/jobs/${r.find((x) => x.status === 200).jobs[0].id}/cancel`);
});
test('ฐานข้อมูลเองก็กันคิวซ้อน', async () => {
  const insert = (bed_id: number) => db.job.create({ data: { day: new Date('2030-01-01'), start_min: 700, end_min: 760, minutes: 60, service_name: 'x', kind: 'thai', price: 1, customer: 'x', gender: 'F', therapist_id: 1, bed_id, source: 'booking' } });
  await insert(1);
  await assert.rejects(insert(2), (e) => pgError(e).code === '23P01');
});

test('จอง → รอยืนยัน → เช็คอินต้องมี health → เก็บเงิน → บัญชีตรง → ปิดยอด', async () => {
  const acc = () => ok(own, 'GET', `/accounts?day=${DAY}`);
  const { jobs: [b] } = await ok(rec, 'POST', '/jobs', { day: DAY, source: 'booking', items: [item({ start: 860 })] });
  let a = await acc();
  assert.deepEqual([b.status, a.revenue, a.openAmount], ['pend', 0, 400]);
  assert.equal((await call(rec, 'POST', `/jobs/${b.id}/pay`, { method: 'cash' })).status, 409);
  assert.equal((await call(rec, 'POST', `/jobs/${b.id}/checkin`, {})).status, 400);
  await ok(rec, 'POST', `/jobs/${b.id}/checkin`, { health: { flag: true, conditions: ['ตั้งครรภ์'], note: 'เบาๆ' } });
  assert.equal((await acc()).revenue, 0);

  assert.equal((await call(rec, 'POST', '/jobs', { ...walkin(), items: [item()] })).status, 400, 'walk-in ต้องมี health');
  const { jobs: [w] } = await ok(rec, 'POST', '/jobs', walkin({ serviceId: service('Deep', 90) }));
  assert.equal(w.status, 'in');
  assert.notEqual(w.therapist, b.therapist);

  now.min = 915;
  const paid = await Promise.all([1, 2, 3].map(() => call(rec, 'POST', `/jobs/${b.id}/pay`, { method: 'cash', promotionId: 2 })));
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
  const body = { customerId: cu.id, package: 'นวดไทย', total: 10, price: 3300, expires: '2027-12-15', method: 'cash', promotionId: 4 };
  assert.equal((await call(rec, 'POST', '/courses', body)).status, 403);
  const k = await ok(own, 'POST', '/courses', body);
  assert.equal(k.total, 11, '10 แถม 1');
  let a = await acc();
  assert.deepEqual([a.revenue - before.revenue, a.expected.cash - before.expected.cash], [3300, 3300]);

  now.min = 1000;
  for (const j of (await ok(rec, 'GET', '/day')).jobs.filter((x) => x.status === 'in')) await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash' });
  const paid = await acc();
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', walkin({ customer: 'คุณคอร์ส', customerId: cu.id, gender: 'M' }));
  const { jobs: [x] } = await ok(rec, 'POST', '/jobs', walkin({ customer: 'คนอื่น' }));
  assert.equal((await call(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'course', courseId: k.id })).status, 400, 'ตัดคอร์สคนอื่นไม่ได้');
  assert.equal((await call(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'cash', promotionId: 3 })).status, 409, 'ไม่ใช่ Gold ใช้โปร Gold ไม่ได้');
  assert.equal((await call(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash', promotionId: 1 })).status, 409, 'นอกเวลา Happy Hour');
  await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'course', courseId: k.id });
  a = await acc();
  assert.deepEqual([a.revenue - paid.revenue, a.commission - paid.commission], [0, 120], 'ค่ามือ 40% ของ 300');
  const left = async () => (await ok(own, 'GET', '/courses')).courses.find((c) => c.id === k.id).remaining;
  assert.equal(await left(), 10);
  await ok(own, 'DELETE', `/jobs/${j.id}/pay`);
  assert.equal(await left(), 11);
  await ok(rec, 'POST', `/jobs/${j.id}/pay`, { method: 'cash', promotionId: 3 });
  assert.equal((await ok(own, 'DELETE', `/courses/${k.id}`)).voided, true);
  assert.equal((await acc()).courseRevenue, 0, 'ยกเลิกการขายที่ยังไม่ใช้ รายรับออก');
  const h = await ok(own, 'GET', `/customers/${cu.id}`);
  assert.deepEqual([h.history.length, h.history[0].promo_name], [1, 'Gold Member 10%']);
  await ok(rec, 'POST', `/jobs/${x.id}/pay`, { method: 'cash' });
});

test('Session Detail: แก้ไขงาน ราคาแก้ได้เฉพาะเจ้าของร้าน และค่ามือย้ายตามหมอ', async () => {
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', walkin({ therapistId: th["P'Som"] }));
  assert.equal((await call(rec, 'PUT', `/jobs/${j.id}`, { price: 1 })).status, 403);
  await ok(rec, 'PUT', `/jobs/${j.id}`, { oil: 'Plumeria', note: 'เน้นไหล่', health: { flag: true, conditions: ['ตั้งครรภ์'], note: '' } });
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
  const sick = { flag: true, conditions: ['ตั้งครรภ์'], note: '' };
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
  const p = await ok(rec, 'POST', '/preview', { day: D2, source: 'walkin', items: [item({ gender: 'M', rush: true })] });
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
  await ok(own, 'POST', '/courses', { customerId: cid, package: 'นวดเท้า <5>', total: 5, price: 1300, expires: '2027-12-31', method: 'promptpay' });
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
  const flagged = { flag: true, conditions: ['ปัญหาหัวใจ'], note: '' };
  const c = { name: 'Old Friend', phone: '0891112222', gender: 'F', age: null, country: '', tier: 'Standard Guest', notes: '', health: flagged };
  await ok(own, 'POST', '/customers', c);
  const { today, services: [sv] } = await ok(rec, 'GET', '/day');
  await ok(rec, 'PUT', '/attendance', { therapistId: th["P'Som"], action: 'arrive' });
  const r = await ok(rec, 'POST', '/jobs', { day: today, source: 'walkin', items: [{ customer: 'old friend', phone: '089-111-2222', gender: 'F', serviceId: sv.id, start: now.min, health: { flag: false, conditions: [], note: '' } }] });
  const j = (await ok(rec, 'GET', '/day')).jobs.find((x) => x.id === r.jobs[0].id);
  assert.deepEqual([j.health, j.known_health], [flagged, flagged]);
});
