// ข้อมูลสาธิตสำหรับเครื่องพัฒนาเท่านั้น: ล้างข้อมูลเดิมแล้วใส่ลูกค้าตัวอย่างจากดีไซน์ winner และยอดย้อนหลัง
import { createPool, setup, tx } from '../src/db.js';

const env = process.env;
if (env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost'].includes(new URL(env.DATABASE_URL).hostname)) throw new Error('demo data is for a local database only');
const TODAY = (env.FAKE_NOW || '').split('T')[0] || new Date().toISOString().slice(0, 10);
const back = (n) => { const d = new Date(`${TODAY}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
let seed = 1931;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const warn = (conditions, note) => ({ flag: true, conditions, note });
const FINE = { flag: false, conditions: [], note: '' };

const CUSTOMERS = [
  ['คุณกมลวรรณ', '081-234-5601', 'F', 42, 'Thailand', 'Gold Member', 'ขอเน้นสะบักขวา', warn(['ปัญหาเอ็น ข้อ กระดูก'], 'มีอาการปวดเส้นเอ็นข้อมือขวา หลีกเลี่ยงการบิดดึงข้อมือ')],
  ['Mr. David Miller', '+61 400 555 010', 'M', 39, 'Australia', 'Standard Guest', 'นักวิ่งเทรล ชอบน้ำหนักมือหนัก', FINE],
  ['คุณพิมพ์ชนก', '089-555-0102', 'F', 29, 'Thailand', 'Silver Member', 'พัก Home Stay', FINE],
  ['Ms. Chloe Martin', 'WhatsApp +33 6 55 50 10 03', 'F', 33, 'France', 'Walk-in Guest', 'เน้นผ่อนคลาย', warn(['ผ่าตัดภายใน 6 เดือนที่ผ่านมา'], 'ผ่าตัดหัวเข่าขวา งดดัดหรือกดเข่า')],
  ['Ms. Lin Wei', '+65 5550 1004', 'F', 35, 'Singapore', 'Gold Member', '', FINE],
  ['คุณธนากร', '086-555-0105', 'M', 41, 'Thailand', 'Standard Guest', 'Office Syndrome', FINE],
  ['คุณวิชัย', '', 'M', 52, 'Thailand', 'Walk-in Guest', '', warn(['ความดันสูง / ต่ำเกินเกณฑ์'], 'หลีกเลี่ยงการกดจุดแรงบริเวณคอ')],
  ['Mr. Kenji Sato', 'Line kenji-demo', 'M', 46, 'Japan', 'Walk-in Guest', '', FINE],
  ['คุณนภา', '084-555-0109', 'F', 37, 'Thailand', 'Silver Member', '', FINE],
  ['Ms. Anna Schmidt', '+49 151 5550 110', 'F', 31, 'Germany', 'Standard Guest', '', null],
];

const pool = createPool(env.DATABASE_URL);
await setup(pool, env);
await tx(pool, async (c) => {
  await c.query('TRUNCATE jobs, job_forms, course_log, courses, customers, expenses, payouts, floats, closings, attendance, audit RESTART IDENTITY CASCADE');
  await c.query(`UPDATE users SET name = CASE username WHEN 'owner' THEN 'คุณแม่ (เจ้าของร้าน)' WHEN 'reception' THEN 'นก' ELSE name END WHERE name = ''`);
  const one = async (q, a) => (await c.query(q, a)).rows[0];
  const users = Object.fromEntries((await c.query('SELECT username, id FROM users')).rows.map((u) => [u.username, u.id]));
  const th = Object.fromEntries((await c.query('SELECT name, id FROM therapists')).rows.map((t) => [t.name, t.id]));
  const beds = (await c.query('SELECT id, name, kind FROM beds ORDER BY sort')).rows;
  const sv = (await c.query('SELECT * FROM services ORDER BY sort')).rows;
  const S = (name, minutes) => sv.find((s) => s.name.startsWith(name) && s.minutes === minutes);
  const cu = [];
  for (const x of CUSTOMERS) cu.push((await one('INSERT INTO customers(name,phone,gender,age,country,tier,notes,health) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id', [...x.slice(0, 7), x[7] && JSON.stringify(x[7])])).id);
  const log = (day, min, user, action, detail) => c.query(`INSERT INTO audit(at, user_id, action, detail) VALUES (($1::date + $2 * interval '1 minute') AT TIME ZONE 'Asia/Bangkok', $3, $4, $5)`, [day, min, users[user], action, JSON.stringify(detail)]);
  const put = async (day, s, who, therapist, bed, start, o = {}) => {
    const x = CUSTOMERS[who];
    const promo = o.pct ? 3 : null;
    const net = o.course ? 0 : Math.round(s.price * (100 - (o.pct || 0)) / 100);
    const com = o.course ? 132 : Math.round(net * 0.4);
    const paid = o.method || o.course;
    const j = await one(`INSERT INTO jobs(day,start_min,end_min,minutes,service_name,kind,price,customer,gender,customer_id,therapist_id,bed_id,source,status,health,oil,note,discount_pct,net,commission,pay_method,course_id,promo_id,promo_name,paid_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25) RETURNING id`,
    [day, start, start + s.minutes, s.minutes, s.name, s.kind, s.price, x[0], x[2], cu[who], therapist, bed, o.booking ? 'booking' : 'walkin', paid ? 'paid' : o.pend ? 'pend' : 'in', o.pend ? null : JSON.stringify(x[7] || FINE), o.oil || '', o.note || '', o.pct || 0, paid ? net : null, paid ? com : null, o.course ? 'course' : o.method || null, o.course || null, promo, promo ? 'Gold Member 10%' : '', paid ? new Date() : null]);
    await log(day, start - (o.booking ? 180 : 2), 'reception', 'job.create', { jobId: j.id, source: o.booking ? 'booking' : 'walkin', therapistId: therapist, price: s.price });
    if (paid) await log(day, start + s.minutes + 3, 'reception', 'job.pay', { jobId: j.id, net, method: o.course ? 'course' : o.method, ...(promo && { promo: 'Gold Member 10%' }) });
    return { net, com };
  };

  // ย้อนหลัง 75 วัน ปิดยอดแล้ว
  const EXP = [['น้ำมันอโรมา 1 ขวด', 'สมุนไพรและน้ำมัน', 420], ['ส่งซักผ้าปูและผ้าเช็ดตัว', 'ซักรีด', 250], ['ลูกประคบสมุนไพร 10 ลูก', 'สมุนไพรและน้ำมัน', 550], ['น้ำดื่มและชาสมุนไพร', 'ซ่อมบำรุง / อื่นๆ', 180], ['ค่าไฟ', 'ค่าน้ำ / ค่าไฟ', 2850]];
  const METHODS = ['cash', 'cash', 'promptpay', 'promptpay', 'promptpay', 'card', 'alipay'];
  for (let n = 75; n >= 1; n--) {
    const day = back(n);
    const got = { cash: 1000, promptpay: 0, card: 0, alipay: 0 };
    const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
    await c.query('INSERT INTO floats VALUES ($1, 1000)', [day]);
    for (const [i, tid] of Object.values(th).entries()) {
      let at = 660 + rnd(5) * 15, com = 0;
      await c.query('INSERT INTO attendance(day,therapist_id,arrived,left_at) VALUES ($1,$2,$3,1260)', [day, tid, 630 + i * 5]);
      for (let k = 0; k < (weekend ? 4 : 2) + rnd(2); k++) {
        const s = sv[rnd(sv.length)];
        if (at + s.minutes > 1250) break;
        const who = rnd(cu.length), method = METHODS[rnd(7)];
        const bed = beds.filter((b) => b.kind === s.kind)[i];
        const r = await put(day, s, who, tid, bed.id, at, { method, pct: CUSTOMERS[who][5] === 'Gold Member' ? 10 : 0 });
        got[method] += r.net; com += r.com;
        at += s.minutes + 15 + rnd(6) * 15;
      }
      if (com) { await c.query(`INSERT INTO payouts(day,therapist_id,amount,method) VALUES ($1,$2,$3,'promptpay')`, [day, tid, com]); }
    }
    for (const e of n % 30 === 5 ? [EXP[4]] : rnd(2) ? [EXP[rnd(4)]] : []) {
      const method = e === EXP[4] ? 'promptpay' : 'cash';
      await c.query('INSERT INTO expenses(day,title,category,amount,method) VALUES ($1,$2,$3,$4,$5)', [day, ...e, method]);
      if (method === 'cash') got.cash -= e[2];
    }
    const diff = rnd(14) === 0 ? -20 : 0;
    if (n > 1) {
      await c.query('INSERT INTO closings(day,expected,counted,diff,closed_by) VALUES ($1,$2,$3,$4,$5)', [day, JSON.stringify(got), JSON.stringify({ ...got, cash: got.cash + diff }), diff, users.owner]);
      await log(day, 1275, 'owner', 'day.close', { day, diff });
    }
  }

  // คอร์สสมาชิก
  const course = async (who, name, total, remaining, price, sold, method) => {
    const k = await one(`INSERT INTO courses(customer_id,package,total,remaining,price,sold_day,expires,pay_method) VALUES ($1,$2,$3,$4,$5,$6,$6::date + 365,$7) RETURNING id`, [cu[who], name, total, remaining, price, back(sold), method]);
    await c.query(`INSERT INTO course_log(at,course_id,delta,remaining,action,user_id) VALUES (now() - $2 * interval '1 day',$1,$3,$3,$4,$5)`, [k.id, sold, total, `ซื้อคอร์ส ฿${price.toLocaleString('en-US')}`, users.owner]);
    return k.id;
  };
  await course(0, 'นวดไทย / ประคบสมุนไพร 10 ครั้ง', 11, 4, 3630, 120, null);
  const lin = await course(4, 'นวดไทย 5 ครั้ง', 5, 2, 1650, 200, null);

  // วันนี้ 14:15 ตามดีไซน์
  for (const [n, m] of [["P'Som", 640], ["P'In", 645], ["P'May", 650], ["P'Aor", 655]]) await c.query('INSERT INTO attendance(day,therapist_id,arrived) VALUES ($1,$2,$3)', [TODAY, th[n], m]);
  const D = TODAY;
  await put(D, S('Deep Tissue', 90), 1, th["P'In"], 3, 690, { method: 'card', oil: 'Warm Ginger & Black Pepper Balm' });
  await put(D, S('Body Scrub', 60), 2, th["P'Aor"], 7, 675, { method: 'promptpay', oil: 'Tamarind & Honey Herbal Cream' });
  await put(D, S('Aroma Oil', 90), 3, th["P'Aor"], 7, 810, { oil: 'Lanna Lemongrass & Plumeria Oil', note: 'เน้นผ่อนคลาย' });
  await put(D, S('Face Massage', 45), 4, th["P'May"], 2, 690, { course: lin });
  await put(D, S('Back, Neck', 60), 5, th["P'May"], 2, 800, { note: 'Office Syndrome' });
  await put(D, S('Traditional', 60), 6, th["P'Som"], 1, 660, { method: 'cash' });
  await put(D, S('Foot Massage', 60), 7, th["P'Som"], 11, 735, { method: 'cash' });
  await put(D, S('Traditional', 60), 0, th["P'Som"], 1, 810, { note: 'ขอเน้นสะบักขวา' });
  await put(D, S('Aroma Oil', 60), 8, th["P'In"], 8, 900, { booking: true, pend: true });
  await put(D, S('Foot Massage', 60), 9, th["P'May"], 12, 960, { booking: true, pend: true });
  await c.query(`INSERT INTO expenses(day,title,category,amount,method) VALUES ($1,'ลูกประคบสมุนไพร 10 ลูก','สมุนไพรและน้ำมัน',550,'cash'), ($1,'ส่งซักผ้าปูและผ้าเช็ดตัว','ซักรีด',250,'promptpay')`, [D]);
  await log(D, 700, 'owner', 'expense.create', { title: 'ลูกประคบสมุนไพร 10 ลูก', category: 'สมุนไพรและน้ำมัน', amount: 550, method: 'cash' });
  await log(D, 780, 'owner', 'expense.create', { title: 'ส่งซักผ้าปูและผ้าเช็ดตัว', category: 'ซักรีด', amount: 250, method: 'promptpay' });
  await c.query('CREATE TEMP TABLE sorted ON COMMIT DROP AS SELECT at, user_id, action, detail FROM audit; TRUNCATE audit RESTART IDENTITY; INSERT INTO audit(at, user_id, action, detail) SELECT * FROM sorted ORDER BY at');
});
await pool.end();
console.log('demo data ready for', TODAY);
