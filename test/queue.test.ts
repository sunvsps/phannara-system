import test from 'node:test';
import assert from 'node:assert/strict';
import { assign, line, type QueueItem, type QueueJob, type QueueTherapist } from '../server/services/queue.ts';

const NOW = 855; // 14:15
const T: QueueTherapist[] = [{ id: 1, name: 'ส้ม', gender: 'F', arrived: 640, sort: 0 }, { id: 2, name: 'เมย์', gender: 'F', arrived: 650, sort: 1 }, { id: 3, name: 'อิน', gender: 'M', arrived: 645, sort: 2 }];
const BEDS = [1, 2, 3, 4].map((id) => ({ id, name: `b${id}`, kind: 'thai' }));
let bed = 100;
const job = (therapist_id: number, start_min: number, end_min: number, status = 'paid') => ({ therapist_id, bed_id: bed++, start_min, end_min, status });
const done = (t: number, n: number) => Array.from({ length: n }, (_, i) => job(t, 660 + i * 50, 700 + i * 50));
const ctx = (jobs: QueueJob[], therapists = T.slice(0, 2)) => ({ therapists, beds: BEDS, jobs, now: NOW });
const cust = (o: Partial<QueueItem> = {}): QueueItem => ({ gender: 'F', kind: 'thai', minutes: 60, price: 400, start: NOW, ...o });
const placed = ([r]: ReturnType<typeof assign>) => { assert.ok(r.error === undefined); return r; };
const who = (c: ReturnType<typeof ctx>, ...items: Partial<QueueItem>[]) => assign(c, items.map(cust)).map((r) => r.error ?? r.therapist.name);

test('ว่างทั้งคู่: งานน้อยกว่าได้ก่อน แม้มาทีหลัง', () => assert.deepEqual(who(ctx([...done(1, 3), ...done(2, 2)]), {}), ['เมย์']));
test('อีก 10 นาทีเสร็จ ยังได้คิว และเริ่มหลังเสร็จ', () => {
  const r = placed(assign(ctx([...done(1, 3), ...done(2, 1), job(2, 805, 865, 'in')]), [cust()]));
  assert.deepEqual([r.therapist.name, r.start, r.wait], ['เมย์', 865, 10]);
});
test('ติดนานกว่า 10 นาที ข้ามไปคนถัดไป', () => assert.deepEqual(who(ctx([...done(1, 3), ...done(2, 1), job(2, 806, 866, 'in')]), {}), ['ส้ม']));
test('ลูกค้ารีบ ใช้คนที่ว่างทันที', () => assert.deepEqual(who(ctx([...done(1, 3), ...done(2, 1), job(2, 805, 865, 'in')]), { rush: true }), ['ส้ม']));
test('งานเท่ากัน มาถึงร้านก่อนได้ก่อน', () => assert.deepEqual(who(ctx([...done(1, 2), ...done(2, 2)]), {}), ['ส้ม']));
test('มาพร้อมกัน: งานแพงให้คิวต้น', () => assert.deepEqual(who(ctx([...done(1, 3), ...done(2, 2)]), { price: 400 }, { price: 750 }), ['ส้ม', 'เมย์']));
test('มาพร้อมกัน: เก็บหมอหญิงไว้ให้ลูกค้าหญิง', () => {
  const c = ctx([...done(3, 1), job(1, 800, 900, 'in')], T);
  assert.deepEqual(who(c, { gender: 'M', price: 900 }, { price: 400 }), ['อิน', 'เมย์']);
});
test('มาพร้อมกัน: คนที่ระบุหมอได้หมอคนนั้นก่อน', () => assert.deepEqual(who(ctx(done(1, 3)), { price: 900 }, { price: 300, therapistId: 2 }), ['ส้ม', 'เมย์']));
test('ลูกค้าหญิง ว่างแค่หมอชาย ต้องถามก่อน', () => {
  const r = placed(assign(ctx([job(1, 800, 880, 'in'), job(2, 800, 890, 'in')], T), [cust()]));
  assert.deepEqual([r.therapist.name, r.ask, r.waitUntil], ['อิน', true, 880]);
});
test('คิวจองที่จะชน ทำให้ข้ามไปคนถัดไป', () => assert.deepEqual(who(ctx([...done(1, 3), job(2, 900, 960, 'pend')]), {}), ['ส้ม']));
test('ยังไม่ลงเวลา หรือกลับแล้ว ไม่ถูกจัดคิว', () => {
  const l = (o: Partial<QueueTherapist>) => line(ctx([], [{ ...T[0], ...o }, T[1]]), cust()).map((x) => x.t.id);
  assert.deepEqual([l({ arrived: null }), l({ left_at: 800 })], [[2], [2]]);
});
test('นวดเกินเวลาและยังไม่เก็บเงิน ถือว่ายังไม่ว่างทันที', () => assert.deepEqual(who(ctx([job(2, 700, 800, 'in'), ...done(1, 3)]), { rush: true }), ['ส้ม']));
test('จบหลังร้านปิดไม่ได้', () => assert.match(who(ctx([]), { start: 1230 })[0], /ร้านปิด/));
