import { describe, expect, it } from 'vitest';
import { accounts, day, job, therapist } from '../test/fixtures';
import { countedOf, countSummary, notesTotal, previousRange, rangeOf } from './accounts';
import { byMonth, fillDays, niceMax } from './chart';
import { addDays, addMonths, baht, isPartialPhone, time } from './format';
import { askHealth, healthProblem, healthText, toHealth, updateHealth } from './health';
import { canUsePromotion, defaultPromotion, searchJobs, splitName, switchProgram } from './jobs';
import { byCheckIn, nextUp, queueRows, todoList } from './queue';
import { reportRange } from './reports';

describe('วันที่ เวลา และเงิน', () => {
  it('แสดงเวลาและเงินถูกรูปแบบ', () => expect([time(875), baht(1234), baht(-50), baht(0)]).toEqual(['14:35', '฿1,234', '-฿50', '฿0']));
  it('บวกวันข้ามเดือนและข้ามปี', () => expect([addDays('2026-12-31', 1), addDays('2028-02-28', 1), addMonths('2026-01-31', -1), addMonths('2026-12-15', 1)]).toEqual(['2027-01-01', '2028-02-29', '2025-12-01', '2027-01-01']));
  it('เตือนเฉพาะเบอร์ที่พิมพ์ไม่ครบ ไม่เตือน Line ID', () => expect(['', '081-23', '081-234-5678', 'line kenji1'].map(isPartialPhone)).toEqual([false, true, false, false]));
});

describe('ข้อมูลสุขภาพ', () => {
  it('ฟอร์มที่ต้องถาม เริ่มที่มีข้อควรระวัง และยังบันทึกไม่ได้จนกว่าจะระบุ', () => {
    const start = askHealth(null), picked = updateHealth(start, { conditions: ['ตั้งครรภ์'] }, true);
    expect(start.flag).toBe(true);
    expect(healthProblem(start)).toMatch(/อย่างน้อย 1 ข้อ/);
    expect(askHealth({ flag: false, conditions: [], note: '' }).flag).toBe(true);
    expect(healthProblem(updateHealth(start, { note: '   ' }, true))).toMatch(/อย่างน้อย 1 ข้อ/);
    expect(healthProblem({ ...start, flag: false })).toBeNull();
    expect(healthProblem(picked)).toMatch(/ยินยอม/);
    expect(healthProblem({ ...picked, consent: true })).toBeNull();
    expect(healthProblem({ ...start, consent: false })).toBeNull();
  });
  it('กดว่าไม่มี รายละเอียดที่ติ๊กค้างไว้ไม่ถูกส่งไป', () => expect(toHealth({ flag: false, conditions: ['ก'], note: 'x' })).toEqual({ flag: false, conditions: [], note: '' }));
  it('ลูกค้าไม่ยินยอม รายละเอียดไม่ถูกส่งไป และครั้งหน้าถามใหม่', () => {
    expect(toHealth({ flag: true, conditions: ['ก'], note: 'x', consent: false })).toEqual({ flag: true, conditions: [], note: '', consent: false });
    expect(askHealth({ flag: true, conditions: [], note: '', consent: false }).consent).toBeUndefined();
  });
  it('ฟอร์มที่ไม่บังคับ: ติ๊กแล้วเอาออก กลับเป็นยังไม่ได้ถาม', () => expect(updateHealth({ flag: true, conditions: ['x'], note: '' }, { conditions: [] }, false).flag).toBeNull());
  it('ข้อความเตือนรวมข้อที่ติ๊กกับรายละเอียด', () => expect([healthText({ flag: true, conditions: ['ก', 'ข'], note: 'ค' }), healthText({ flag: false, conditions: [], note: '' })]).toEqual(['ก, ข, ค', '']));
});

describe('คิว', () => {
  it('ลูกค้าหญิงแนะนำหมอหญิงคนถัดไป เมื่อคิวแรกเป็นหมอชาย', () => {
    const d = day({ ranking: [{ id: '2', n: 0, off: false }, { id: '1', n: 1, off: false }] });
    const { first, woman } = nextUp(d, queueRows(d));
    expect([first?.therapist.name, woman?.therapist.name]).toEqual(["P'In", "P'Som"]);
  });
  it('มีคิวจองใกล้จนรับโปรแกรมสั้นสุดไม่ทัน ไม่นับเป็นคิวถัดไป', () => {
    const d = day({ jobs: [job({ status: 'pend', start_min: 870, end_min: 930 })] });
    expect(nextUp(d, queueRows(d)).first?.therapist.name).toBe("P'In");
  });
  it('คนที่ยังไม่มาร้านไม่อยู่ในคิว', () => {
    const d = day({ therapists: [therapist('1', 'ก'), therapist('2', 'ข')], ranking: [{ id: '1', n: 0, off: false }, { id: '2', n: 0, off: true }] });
    expect(nextUp(d, queueRows(d)).line).toHaveLength(1);
  });
  it('ค้นงาน: ชื่อไม่สนตัวพิมพ์ เบอร์ไม่สนขีด และชื่อหมอ', () => {
    const jobs = [job({ id: '1', customer: 'Ms. Anna', phone: '081-234-5678', therapist: "P'Som" }), job({ id: '2', customer: 'คุณนภา', phone: null, therapist: "P'May" })];
    const ids = (text: string) => searchJobs(jobs, text).map((j) => j.id);
    expect([ids('anna'), ids('0812345'), ids('นภา'), ids("p'may"), ids('  '), ids('ไม่มี'), ids('-')]).toEqual([['1'], ['1'], ['2'], ['2'], ['1', '2'], [], ['1']]);
  });
  it('ตารางเรียงตามเวลา Check-in แต่เลขคิวยังเป็นลำดับจริง คนที่ไม่อยู่ไปท้าย', () => {
    const d = day({ therapists: [therapist('1', 'ก', { arrived: 650 }), therapist('2', 'ข', { arrived: 640 }), therapist('3', 'ค', { arrived: null }), therapist('4', 'ง', { arrived: 600, left_at: 800 })], ranking: [{ id: '1', n: 1, off: false }, { id: '2', n: 3, off: false }, { id: '3', n: 0, off: true }, { id: '4', n: 1, off: true }] });
    expect(byCheckIn(queueRows(d)).map((x) => [x.row.therapist.name, x.no])).toEqual([['ข', 2], ['ก', 1], ['ง', null], ['ค', null]]);
  });
  it('รายการต้องทำ: เกินเวลาขึ้นก่อน งานที่ยังนวดอีกนานไม่ขึ้น', () => {
    const d = day({ jobs: [job({ id: '1', end_min: 900 }), job({ id: '2', end_min: 850 }), job({ id: '3', status: 'pend', start_min: 840 })] });
    expect(todoList(d).map((t) => [t.job.id, t.urgent, t.says])).toEqual([['3', true, 'เลยเวลานัด 15 นาที'], ['2', true, 'เกินเวลา 5 นาที']]);
  });
});

describe('โปรแกรมและโปรโมชั่น', () => {
  const [gold] = day().promotions;
  it('Gold ได้ส่วนลดของระดับตัวเองเลือกไว้ให้ คนอื่นใช้ไม่ได้', () => {
    expect(defaultPromotion([gold], job({ tier: 'Gold Member' }))).toBe('3');
    expect(canUsePromotion(gold, job())).toBe(false);
  });
  it('โปรเฉพาะช่วงเวลา นับเวลาเริ่ม ไม่รวมเวลาจบ', () => {
    const p = { ...gold, tier: null, from_min: 660, to_min: 780 };
    expect([660, 779, 780].map((start_min) => canUsePromotion(p, job({ start_min })))).toEqual([true, true, false]);
  });
  it('เปลี่ยนโปรแกรมแล้วไม่มีเวลาเดิม ใช้ตัวแรกที่มี', () => expect(switchProgram(day().services, 'Foot Massage นวดเท้า', 90).minutes).toBe(30));
  it('แยกชื่อไทยกับอังกฤษ', () => expect(splitName('Foot Massage นวดเท้า')).toEqual({ thai: 'นวดเท้า', english: 'Foot Massage' }));
});

describe('บัญชี', () => {
  it('เงินสดต้องนับเสมอ ช่องทางที่ไม่มีเงินเข้านับเป็น 0 ให้', () => {
    const a = accounts();
    expect([countedOf(a, {}, 'cash'), countedOf(a, {}, 'card'), countedOf(a, { card: null }, 'card')]).toEqual([null, 0, null]);
    expect(countSummary(a, { cash: 1480 })).toEqual({ missing: ['promptpay'], off: [{ m: 'cash', diff: -20 }] });
  });
  it('รวมแบงก์และเหรียญ ยังไม่ใส่อะไรเลย = ยังไม่ได้นับ', () => expect([notesTotal({ 1000: '2', 20: '3', 1: '7' }), notesTotal({})]).toEqual([2067, null]));
  it('เทียบกับช่วงก่อนที่ยาวเท่ากัน ไม่เอาครึ่งเดือนไปเทียบทั้งเดือน', () => {
    expect(previousRange(rangeOf('2026-12-15', '1'), '1', '2026-12-15')).toEqual({ from: '2026-11-01', to: '2026-11-15' });
    expect(previousRange(rangeOf('2026-03-31', '1'), '1', '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
  it('กราฟเติมวันที่ไม่มีรายการ และรวมรายเดือนถูก', () => {
    const row = (d: string, revenue: number) => ({ day: d, revenue, commission: 1, expense: 2 });
    expect(fillDays([row('2026-12-01', 5), row('2026-12-04', 6)]).map((r) => r.revenue)).toEqual([5, 0, 0, 6]);
    expect(byMonth([row('2026-11-30', 5), row('2026-12-01', 6), row('2026-12-02', 7)]).map((r) => [r.day, r.revenue, r.expense])).toEqual([['2026-11-01', 5, 2], ['2026-12-01', 13, 4]]);
    expect([niceMax(1), niceMax(10450), niceMax(99999)]).toEqual([1, 12000, 100000]);
  });
  it('ช่วงรายงานจาก URL ค่าที่ผิดรูปแบบกลับเป็นเดือนนี้', () => {
    const r = (q: string) => reportRange(new URLSearchParams(q), '2026-12-15');
    expect(r('from=2026-01-01&to=2026-02-01')).toMatchObject({ from: '2026-01-01', preset: null });
    expect(r('from=x&to=y')).toEqual({ from: '2026-12-01', to: '2026-12-15', preset: 'month' });
    expect(r('range=last')).toMatchObject({ from: '2026-11-01', to: '2026-11-30' });
  });
});
