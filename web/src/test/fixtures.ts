import type { Accounts, Day, Job, Therapist } from '../types';

export const therapist = (id: string, name: string, over: Partial<Therapist> = {}) => ({ id, name, nick: name, gender: 'F', sort: Number(id), photo: null, arrived: 640, left_at: null, ...over }) as Therapist;
export const job = (over: Partial<Job> = {}) => ({
  id: '1', day: '2026-12-15', start_min: 810, end_min: 870, minutes: 60, service_name: 'Traditional Massage นวดแผนโบราณ', kind: 'thai', price: 400, customer: 'คุณทดสอบ', gender: 'F', therapist_id: '1', bed_id: '1', therapist: "P'Som", bed: 'เตียงไทย 1',
  source: 'walkin', requested: false, status: 'in', health: { flag: false, conditions: [], note: '' }, known_health: null, discount_pct: 0, net: null, commission: null, pay_method: null, oil: '', note: '', promo_id: null, promo_name: '', service_id: '1', course_id: null, customer_id: '1', here_min: null,
  phone: '', tier: 'Standard Guest', age: null, country: null, customer_notes: null, course_package: null, has_form: false, ...over,
}) as Job;

/** วันทำงานตอน 14:15 มีหมอ 2 คน เตียง 2 เตียง */
export const day = (over: Partial<Day> = {}) => ({
  day: '2026-12-15', today: '2026-12-15', clock: 855, now: 855, closed: false, therapists: [therapist('1', "P'Som"), therapist('2', "P'In", { gender: 'M' })], beds: [{ id: '1', name: 'เตียงไทย 1', kind: 'thai' }, { id: '2', name: 'เตียงไทย 2', kind: 'thai' }],
  jobs: [], ranking: [{ id: '1', n: 0, off: false }, { id: '2', n: 0, off: false }], services: [{ id: '1', name: 'Traditional Massage นวดแผนโบราณ', kind: 'thai', minutes: 60, price: 400 }, { id: '2', name: 'Foot Massage นวดเท้า', kind: 'foot', minutes: 30, price: 200 }],
  promotions: [{ id: '3', name: 'Gold Member 10%', detail: '', type: 'discount', pct: 10, tier: 'Gold Member', from_min: null, to_min: null, kinds: null, active: true }], courses: [], conditions: ['ปัญหาหัวใจ', 'ตั้งครรภ์'], ...over,
}) as Day;

export const accounts = (over: Partial<Accounts> = {}) => ({
  day: '2026-12-15', who: {}, revenue: 1000, courseRevenue: 0, courseSales: [], commission: 400, expense: 100, profit: 500, paidCount: 2, openCount: 0, openAmount: 0, float: 1000, backlog: [], unclosed: [], expenses: [], payouts: [], therapists: [], closing: null,
  flow: { cash: { in: 600, out: 100 }, promptpay: { in: 400, out: 0 }, card: { in: 0, out: 0 }, alipay: { in: 0, out: 0 } }, expected: { cash: 1500, promptpay: 400, card: 0, alipay: 0 }, ...over,
}) as Accounts;
