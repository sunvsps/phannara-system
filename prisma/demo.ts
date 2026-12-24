// ข้อมูลสาธิตสำหรับเครื่องพัฒนาเท่านั้น: ล้างข้อมูลเดิมแล้วใส่ลูกค้าตัวอย่างจากดีไซน์ winner และยอดย้อนหลัง
import { pathToFileURL } from 'node:url';
import type { Prisma } from '../server/generated/prisma/client.ts';
import { addDays, date } from '../server/lib/dates.ts';
import { createDb, type Db } from '../server/lib/db.ts';
import { seed } from './seed.ts';

interface Health { flag: boolean; conditions: string[]; note: string; consent?: boolean }
const warn = (condition: string, note: string): Health => ({ flag: true, conditions: [condition], note, consent: true });
const FINE: Health = { flag: false, conditions: [], note: '' };
const CUSTOMERS: [name: string, phone: string, gender: string, age: number, country: string, tier: string, notes: string, health: Health | null][] = [
  ['คุณกมลวรรณ', '081-234-5601', 'F', 42, 'Thailand', 'Gold Member', 'ขอเน้นสะบักขวา', warn('ปัญหาเอ็น ข้อ กระดูก', 'มีอาการปวดเส้นเอ็นข้อมือขวา หลีกเลี่ยงการบิดดึงข้อมือ')],
  ['Mr. David Miller', '+61 400 555 010', 'M', 39, 'Australia', 'Standard Guest', 'นักวิ่งเทรล ชอบน้ำหนักมือหนัก', FINE],
  ['คุณพิมพ์ชนก', '089-555-0102', 'F', 29, 'Thailand', 'Silver Member', 'พัก Home Stay', FINE],
  ['Ms. Chloe Martin', 'WhatsApp +33 6 55 50 10 03', 'F', 33, 'France', 'Walk-in Guest', 'เน้นผ่อนคลาย', warn('ผ่าตัดภายใน 6 เดือนที่ผ่านมา', 'ผ่าตัดหัวเข่าขวา งดดัดหรือกดเข่า')],
  ['Ms. Lin Wei', '+65 5550 1004', 'F', 35, 'Singapore', 'Gold Member', '', FINE],
  ['คุณธนากร', '086-555-0105', 'M', 41, 'Thailand', 'Standard Guest', 'Office Syndrome', FINE],
  ['คุณวิชัย', '', 'M', 52, 'Thailand', 'Walk-in Guest', '', warn('ความดันสูง / ต่ำเกินเกณฑ์', 'หลีกเลี่ยงการกดจุดแรงบริเวณคอ')],
  ['Mr. Kenji Sato', 'Line kenji-demo', 'M', 46, 'Japan', 'Walk-in Guest', '', FINE],
  ['คุณนภา', '084-555-0109', 'F', 37, 'Thailand', 'Silver Member', '', FINE],
  ['Ms. Anna Schmidt', '+49 151 5550 110', 'F', 31, 'Germany', 'Standard Guest', '', null],
];
const EXPENSES: [title: string, category: string, amount: number][] = [['น้ำมันอโรมา 1 ขวด', 'สมุนไพรและน้ำมัน', 420], ['ส่งซักผ้าปูและผ้าเช็ดตัว', 'ซักรีด', 250], ['ลูกประคบสมุนไพร 10 ลูก', 'สมุนไพรและน้ำมัน', 550], ['น้ำดื่มและชาสมุนไพร', 'ซ่อมบำรุง / อื่นๆ', 180], ['ค่าไฟ', 'ค่าน้ำ / ค่าไฟ', 2850]];
const RANDOM_METHODS = ['cash', 'cash', 'promptpay', 'promptpay', 'promptpay', 'card', 'alipay'] as const;

interface JobOptions { method?: string; pct?: number; course?: string; booking?: boolean; pend?: boolean; oil?: string; note?: string }
type Log = Prisma.AuditCreateManyInput;

export async function demo(db: Db, today: string) {
  let state = 1931; // สุ่มแบบได้ผลเดิมทุกครั้ง
  const random = (n: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor(state / 65536) % n; };
  await db.$executeRaw`TRUNCATE jobs, job_forms, course_log, courses, customers, expenses, payouts, floats, closings, attendance, audit CASCADE`;
  for (const [username, name] of [['owner', 'คุณแม่ (เจ้าของร้าน)'], ['reception', 'นก']]) await db.user.updateMany({ where: { username, name: '' }, data: { name } });

  const userId = Object.fromEntries((await db.user.findMany()).map((u) => [u.username, u.id]));
  const staff = await db.therapist.findMany({ where: { name: { in: ["P'Som", "P'Aor", "P'May", "P'In"] } }, orderBy: { sort: 'asc' } });
  const th = Object.fromEntries(staff.map((t) => [t.name, t.id]));
  const beds = await db.bed.findMany({ orderBy: { sort: 'asc' } }), services = await db.service.findMany({ orderBy: { sort: 'asc' } });
  const service = (name: string, minutes: number) => services.find((s) => s.name.startsWith(name) && s.minutes === minutes)!;
  const bed = (name: string) => beds.find((b) => b.name === name)!.id;
  const { id: gold } = await db.promotion.findFirstOrThrow({ where: { name: 'Gold Member 10%' } });
  const customers = await db.customer.createManyAndReturn({ data: CUSTOMERS.map(([name, phone, gender, age, country, tier, notes, health]) => ({ name, phone, gender, age, country, tier, notes, health: health ? { ...health } : undefined })), select: { id: true } });

  const jobs: Prisma.JobCreateManyInput[] = [], jobLogs: ((jobId: string) => Log[])[] = [], logs: Log[] = [];
  const attendance: Prisma.AttendanceCreateManyInput[] = [], payouts: Prisma.PayoutCreateManyInput[] = [], expenses: Prisma.ExpenseCreateManyInput[] = [], floats: Prisma.CashFloatCreateManyInput[] = [], closings: Prisma.ClosingCreateManyInput[] = [];
  const entry = (day: string, min: number, user: string, action: string, detail: Prisma.InputJsonObject): Log => ({ at: new Date(Date.parse(`${day}T00:00:00+07:00`) + min * 60_000), user_id: userId[user], action, detail });

  const put = (day: string, s: (typeof services)[number], who: number, therapist_id: string, bed_id: string, start: number, o: JobOptions = {}) => {
    const [customer, , gender, , , , , health] = CUSTOMERS[who];
    const net = o.course ? 0 : Math.round(s.price * (100 - (o.pct ?? 0)) / 100), commission = o.course ? 132 : Math.round(net * 0.4);
    const method = o.course ? 'course' : o.method, promo_name = o.pct ? 'Gold Member 10%' : '';
    jobs.push({
      day: date(day), start_min: start, end_min: start + s.minutes, minutes: s.minutes, service_name: s.name, service_id: s.id, kind: s.kind, price: s.price, customer, gender, customer_id: customers[who].id, therapist_id, bed_id,
      source: o.booking ? 'booking' : 'walkin', status: method ? 'paid' : o.pend ? 'pend' : 'in', health: o.pend ? undefined : { ...(health ?? FINE) }, oil: o.oil ?? '', note: o.note ?? '', discount_pct: o.pct ?? 0,
      ...(method && { net, commission, pay_method: method, paid_at: new Date(Date.parse(`${day}T00:00:00+07:00`) + (start + s.minutes + 3) * 60_000) }), course_id: o.course, promo_id: o.pct ? gold : null, promo_name,
    });
    jobLogs.push((jobId) => [
      entry(day, start - (o.booking ? 180 : 2), 'reception', 'job.create', { jobId, source: o.booking ? 'booking' : 'walkin', therapistId: therapist_id, price: s.price }),
      ...(method ? [entry(day, start + s.minutes + 3, 'reception', 'job.pay', { jobId, net, method, ...(promo_name && { promo: promo_name }) })] : []),
    ]);
    return { net, commission };
  };

  // ย้อนหลัง 75 วัน ปิดยอดแล้วทุกวันยกเว้นเมื่อวาน
  for (let n = 75; n >= 1; n--) {
    const day = addDays(today, -n), at = date(day), weekend = [0, 6].includes(at.getUTCDay());
    const got = { cash: 1000, promptpay: 0, card: 0, alipay: 0 };
    floats.push({ day: at, amount: 1000 });
    for (const [i, t] of staff.entries()) {
      let start = 660 + random(5) * 15, owed = 0;
      attendance.push({ day: at, therapist_id: t.id, arrived: 630 + i * 5, left_at: 1260 });
      for (let k = 0; k < (weekend ? 4 : 2) + random(2); k++) {
        const s = services[random(services.length)];
        if (start + s.minutes > 1250) break;
        const who = random(customers.length), method = RANDOM_METHODS[random(7)];
        const r = put(day, s, who, t.id, beds.filter((b) => b.kind === s.kind)[i].id, start, { method, pct: CUSTOMERS[who][5] === 'Gold Member' ? 10 : 0 });
        got[method] += r.net; owed += r.commission;
        start += s.minutes + 15 + random(6) * 15;
      }
      if (owed) payouts.push({ day: at, therapist_id: t.id, amount: owed, method: 'promptpay' });
    }
    for (const e of n % 30 === 5 ? [EXPENSES[4]] : random(2) ? [EXPENSES[random(4)]] : []) {
      const [title, category, amount] = e, method = e === EXPENSES[4] ? 'promptpay' : 'cash';
      expenses.push({ day: at, title, category, amount, method });
      if (method === 'cash') got.cash -= amount;
    }
    const diff = random(14) === 0 ? -20 : 0;
    if (n > 1) {
      closings.push({ day: at, expected: got, counted: { ...got, cash: got.cash + diff }, diff, closed_by: userId.owner, closed_at: new Date(Date.parse(`${day}T21:15:00+07:00`)) });
      logs.push(entry(day, 1275, 'owner', 'day.close', { day, diff }));
    }
  }

  // คอร์สสมาชิกที่ซื้อก่อนเริ่มใช้ระบบ
  const course = async (who: number, s: (typeof services)[number], total: number, remaining: number, price: number, daysAgo: number) => {
    const sold = addDays(today, -daysAgo);
    const k = await db.course.create({ data: { customer_id: customers[who].id, package: `${s.name} ${s.minutes} นาที`, service_id: s.id, service_name: s.name, minutes: s.minutes, total, remaining, price, sold_day: date(sold), expires: date(addDays(sold, 365)) } });
    await db.courseLog.create({ data: { at: date(sold), course_id: k.id, delta: total, remaining: total, action: `ซื้อคอร์ส ฿${price.toLocaleString('en-US')}`, user_id: userId.owner } });
    return k.id;
  };
  await course(0, service('Traditional', 60), 11, 4, 3630, 120);
  const lin = await course(4, service('Face Massage', 45), 5, 2, 1650, 200);

  // วันนี้ 14:15 ตามดีไซน์
  for (const [name, arrived] of [["P'Som", 640], ["P'In", 645], ["P'May", 650], ["P'Aor", 655]] as const) attendance.push({ day: date(today), therapist_id: th[name], arrived });
  put(today, service('Deep Tissue', 90), 1, th["P'In"], bed('เตียงไทย 3'), 690, { method: 'card', oil: 'Warm Ginger & Black Pepper Balm' });
  put(today, service('Body Scrub', 60), 2, th["P'Aor"], bed('เตียง Oil 1'), 675, { method: 'promptpay', oil: 'Tamarind & Honey Herbal Cream' });
  put(today, service('Aroma Oil', 90), 3, th["P'Aor"], bed('เตียง Oil 1'), 810, { oil: 'Lanna Lemongrass & Plumeria Oil', note: 'เน้นผ่อนคลาย' });
  put(today, service('Face Massage', 45), 4, th["P'May"], bed('เตียงไทย 2'), 690, { course: lin });
  put(today, service('Back, Neck', 60), 5, th["P'May"], bed('เตียงไทย 2'), 800, { note: 'Office Syndrome' });
  put(today, service('Traditional', 60), 6, th["P'Som"], bed('เตียงไทย 1'), 660, { method: 'cash' });
  put(today, service('Foot Massage', 60), 7, th["P'Som"], bed('เก้าอี้เท้า 1'), 735, { method: 'cash' });
  put(today, service('Traditional', 60), 0, th["P'Som"], bed('เตียงไทย 1'), 810, { note: 'ขอเน้นสะบักขวา' });
  put(today, service('Aroma Oil', 60), 8, th["P'In"], bed('เตียง Oil 2'), 900, { booking: true, pend: true });
  put(today, service('Foot Massage', 60), 9, th["P'May"], bed('เก้าอี้เท้า 2'), 960, { booking: true, pend: true });

  const saved = await db.job.createManyAndReturn({ data: jobs, select: { id: true } });
  await db.attendance.createMany({ data: attendance });
  await db.cashFloat.createMany({ data: floats });
  await db.payout.createMany({ data: payouts });
  await db.expense.createMany({ data: expenses });
  await db.closing.createMany({ data: closings });
  for (const [title, category, amount, method, min] of [['ลูกประคบสมุนไพร 10 ลูก', 'สมุนไพรและน้ำมัน', 550, 'cash', 700], ['ส่งซักผ้าปูและผ้าเช็ดตัว', 'ซักรีด', 250, 'promptpay', 780]] as const) {
    const { id } = await db.expense.create({ data: { day: date(today), title, category, amount, method } });
    logs.push(entry(today, min, 'owner', 'expense.create', { id, title, category, amount, method }));
  }
  logs.push(...saved.flatMap((j, i) => jobLogs[i](j.id)));
  await db.audit.createMany({ data: logs.sort((a, b) => Number(a.at) - Number(b.at)) });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DATABASE_URL: url = '', NODE_ENV, FAKE_NOW } = process.env;
  if (NODE_ENV === 'production' || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) throw new Error('demo data is for a local database only');
  const db = createDb(url), today = FAKE_NOW?.split('T')[0] || new Date().toISOString().slice(0, 10);
  await seed(db, process.env);
  await demo(db, today);
  await db.$disconnect();
  console.log('demo data ready for', today);
}
