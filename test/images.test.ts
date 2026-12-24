// รูปใน R2: ใช้ตัวเชื่อมต่อจริงคุยกับ bucket จำลองในเครื่อง ไม่แตะ bucket ของร้าน
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test, { after, before } from 'node:test';
import { r2FromEnv } from '../server/lib/r2.ts';
import { moveImagesToR2 } from '../server/services/images.ts';
import { startApp, type Json } from './setup.ts';

const files = new Map<string, Buffer>();
let down = false;
const bucket = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const key = req.url!, signed = req.headers.authorization?.startsWith('AWS4-HMAC-SHA256 Credential=test-key/');
  if (!signed || down) return void res.writeHead(403).end('denied');
  if (req.method === 'PUT') files.set(key, Buffer.concat(chunks));
  if (req.method === 'DELETE') files.delete(key);
  const found = files.get(key);
  res.writeHead(req.method === 'GET' && !found ? 404 : 200).end(req.method === 'GET' ? found : undefined);
});
const photo = (n: number) => Buffer.from([0xff, 0xd8, 0xff, n]);

let ctx: Awaited<ReturnType<typeof startApp>>, r2: NonNullable<ReturnType<typeof r2FromEnv>>, own: string, rec: string, som: string, jobId: string;
const send = (sid: string | undefined, method: 'GET' | 'PUT', url: string, payload?: Buffer) => ctx.app.inject({ method, url, cookies: sid ? { sid } : {}, ...(payload && { payload, headers: { 'content-type': 'image/jpeg' } }) });

before(async () => {
  await new Promise<void>((ok) => { bucket.listen(0, '127.0.0.1', ok); });
  r2 = r2FromEnv({ R2_ENDPOINT: `http://127.0.0.1:${(bucket.address() as AddressInfo).port}/`, R2_BUCKET: 'shop', R2_ACCESS_KEY_ID: 'test-key', R2_SECRET_ACCESS_KEY: 'test-secret' })!;
  const now = { day: '2026-12-15', min: 855 };
  ctx = await startApp(now, r2);
  own = (await ctx.login('owner', 'o'))!;
  rec = (await ctx.login('reception', 'r'))!;
  const d = await ctx.ok(rec, 'GET', '/day');
  som = d.therapists.find((t: Json) => t.name === "P'Som").id;
  await ctx.ok(rec, 'PUT', '/attendance', { therapistId: som, action: 'arrive' });
  await ctx.ok(rec, 'POST', '/jobs', { day: now.day, source: 'walkin', items: [{ customer: 'ทดสอบ', gender: 'F', serviceId: d.services[0].id, start: now.min, health: { flag: false, conditions: [], note: '' } }] });
  jobId = (await ctx.db.job.findFirstOrThrow()).id;
});
after(async () => { await ctx.stop(); bucket.close(); });

test('ตั้งค่า R2 ไม่ครบต้องรู้ทันที ไม่ตั้งเลยคือไม่ใช้', () => {
  assert.equal(r2FromEnv({ R2_BUCKET: '' }), null);
  assert.throws(() => r2FromEnv({ R2_BUCKET: 'shop' }), /R2_ENDPOINT/);
});

test('รูปเดิมในฐานข้อมูลย้ายขึ้น R2 ครบ และยังเปิดดูได้', async () => {
  const before = (await ctx.db.therapist.findUniqueOrThrow({ where: { id: som } })).photo!;
  assert.equal(await moveImagesToR2(ctx.db, r2), 4);
  assert.equal(await ctx.db.therapist.count({ where: { photo: { not: null } } }), 0);
  const r = await send(rec, 'GET', `/api/therapists/${som}/photo`);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.rawPayload, Buffer.from(before));
  assert.match(String(r.headers['cache-control']), /^private/);
  assert.equal(await moveImagesToR2(ctx.db, r2), 0);
});

test('เปลี่ยนรูปหมอนวดแล้วไฟล์เก่าถูกลบ และหน้าจอรู้ว่ารูปเปลี่ยน', async () => {
  const version = async () => (await ctx.ok(rec, 'GET', '/day')).therapists.find((t: Json) => t.id === som).photo;
  const old = await version();
  assert.equal((await send(rec, 'PUT', `/api/therapists/${som}/photo`, photo(1))).statusCode, 403);
  assert.equal((await send(own, 'PUT', `/api/therapists/${som}/photo`, photo(1))).statusCode, 200);
  assert.notEqual(await version(), old);
  assert.equal(files.size, 4);
  assert.deepEqual((await send(rec, 'GET', `/api/therapists/${som}/photo`)).rawPayload, photo(1));
  assert.equal((await send(own, 'PUT', '/api/therapists/00000000-0000-4000-8000-000000000000/photo', photo(1))).statusCode, 404);
  assert.equal(files.size, 4);
});

/** รูปใบกรอกที่แนบไว้ก่อนเลิกใช้ */
const oldForm = async (n: number) => {
  const image_key = `job-forms/${jobId}/${n}.jpg`;
  await r2.put(image_key, photo(n) as never);
  await ctx.db.jobForm.upsert({ where: { job_id: jobId }, create: { job_id: jobId, image_key }, update: { image_key } });
  return image_key;
};

test('รูปใบกรอกเดิมยังดูได้เมื่อเข้าสู่ระบบ เครื่องไม่จำรูปไว้ และแนบรูปใหม่ไม่ได้', async () => {
  const url = `/api/jobs/${jobId}/form`;
  assert.equal((await send(rec, 'GET', url)).statusCode, 404);
  await oldForm(3);
  const r = await send(rec, 'GET', url);
  assert.deepEqual(r.rawPayload, photo(3));
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.equal((await send(undefined, 'GET', url)).statusCode, 401);
  assert.equal((await send(rec, 'PUT', url, photo(4))).statusCode, 404);
});

test('R2 ใช้ไม่ได้: แจ้งว่าไม่สำเร็จ และรูปเดิมไม่หาย', async () => {
  const url = `/api/therapists/${som}/photo`;
  down = true;
  assert.equal((await send(own, 'PUT', url, photo(4))).statusCode, 500);
  down = false;
  assert.deepEqual((await send(rec, 'GET', url)).rawPayload, photo(1));
});

test('ลบข้อมูลลูกค้าแล้ว รูปใบกรอกใน R2 ถูกลบด้วย', async () => {
  const image_key = await oldForm(9);
  assert.ok(files.has(`/shop/${image_key}`));
  const { customer_id } = await ctx.db.job.update({ where: { id: jobId }, data: { status: 'cancelled' } });
  assert.equal((await ctx.ok(own, 'DELETE', `/customers/${customer_id}`)).warning, null);
  assert.ok(!files.has(`/shop/${image_key}`));
});
