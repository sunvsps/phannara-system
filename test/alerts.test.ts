import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { startApp, type Json } from './setup.ts';

const now = { day: '2026-12-15', min: 855 };
let { call, ok, login, stop } = {} as Awaited<ReturnType<typeof startApp>>;
before(async () => { ({ call, ok, login, stop } = await startApp(now)); });
after(() => stop());

test('แจ้งข้ามเครื่อง: ได้เฉพาะที่คนอื่นทำ ตามบทบาท และไม่ย้อนเรื่องเก่า', async () => {
  const own = await login('owner', 'o'), rec = await login('reception', 'r'), day = '2026-12-16';
  const { services } = await ok(rec, 'GET', '/day');
  const start = await ok(own, 'GET', '/alerts');
  assert.deepEqual(start.rows, []);
  const { jobs: [j] } = await ok(rec, 'POST', '/jobs', { day, source: 'booking', items: [{ customer: 'แจ้งเตือน', gender: 'F', serviceId: services[0].id, start: 900 }] });
  const [row] = (await ok(own, 'GET', `/alerts?after=${start.last}`)).rows;
  assert.deepEqual([row.action, row.customer, row.day, row.start_min, row.therapist], ['job.create', 'แจ้งเตือน', day, 900, j.therapist]);
  assert.deepEqual((await ok(rec, 'GET', `/alerts?after=${start.last}`)).rows, []); // คนทำเองไม่ต้องแจ้ง
  const mid = (await ok(rec, 'GET', '/alerts')).last;
  await ok(own, 'POST', `/jobs/${j.id}/cancel`);
  await ok(own, 'POST', '/expenses', { day: now.day, title: 'x', category: 'x', amount: 1, method: 'cash' });
  assert.deepEqual((await ok(rec, 'GET', `/alerts?after=${mid}`)).rows.map((r: Json) => r.action), ['job.cancel']); // Reception ไม่เห็นเรื่องเงิน
  assert.equal((await call(null, 'GET', '/alerts')).status, 401);
});
