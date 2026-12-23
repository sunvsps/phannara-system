// รายงานของเจ้าของร้าน: ดูบนจอ หรือส่งออกเป็น Excel จากข้อมูลชุดเดียวกัน
import { Err, obj } from './app.js';
import { workbook } from './xlsx.js';

const PAY = (c) => `CASE ${c} WHEN 'cash' THEN 'เงินสด' WHEN 'promptpay' THEN 'PromptPay' WHEN 'card' THEN 'บัตร' WHEN 'alipay' THEN 'Alipay' WHEN 'course' THEN 'ตัดคอร์ส' ELSE '' END`;
const text = (h, k) => ({ h, k, t: 'text' }), day = (h, k = 'day') => ({ h, k, t: 'day' });
const int = (h, k) => ({ h, k, t: 'int', sum: true }), money = (h, k, sum = true) => ({ h, k, t: 'money', sum });
const PAID = `status = 'paid' AND day BETWEEN $1 AND $2`;
const SOLD = 'sold_day BETWEEN $1 AND $2 AND NOT voided AND pay_method IS NOT NULL';

export const REPORTS = {
  profit: ['กำไรรายวัน', [day('วันที่'), int('จำนวนงาน', 'jobs'), money('รายรับจากงาน', 'work'), money('ขายคอร์ส', 'course'), money('รายรับรวม', 'revenue'), money('ค่ามือหมอนวด', 'commission'), money('รายจ่ายร้าน', 'expense'), money('ร้านเหลือ', 'profit')],
    `SELECT day, sum(jobs)::int AS jobs, sum(work)::int AS work, sum(course)::int AS course, sum(work + course)::int AS revenue, sum(com)::int AS commission, sum(ex)::int AS expense, sum(work + course - com - ex)::int AS profit FROM (
       SELECT day, 1 AS jobs, net AS work, 0 AS course, commission AS com, 0 AS ex FROM jobs WHERE ${PAID}
       UNION ALL SELECT sold_day, 0, 0, price, 0, 0 FROM courses WHERE ${SOLD}
       UNION ALL SELECT day, 0, 0, 0, 0, amount FROM expenses WHERE day BETWEEN $1 AND $2) x GROUP BY day ORDER BY day`],
  jobs: ['รายรับทุกงาน', [day('วันที่'), { h: 'เวลา', k: 'start', t: 'time' }, text('ลูกค้า', 'customer'), text('โปรแกรม', 'service'), { h: 'นาที', k: 'minutes', t: 'int' }, text('หมอนวด', 'therapist'), money('ราคา', 'price'), money('ส่วนลด', 'discount'), money('รับจริง', 'net'), text('รับทาง', 'method'), text('โปรโมชั่น', 'promo'), money('ค่ามือ', 'commission'), money('ร้านได้', 'shop')],
    `SELECT j.day, j.start_min AS start, j.customer, j.service_name AS service, j.minutes, t.name AS therapist, j.price, CASE WHEN j.pay_method = 'course' THEN 0 ELSE j.price - j.net END AS discount, j.net, ${PAY('j.pay_method')} AS method, j.promo_name AS promo, j.commission, j.net - j.commission AS shop
       FROM jobs j JOIN therapists t ON t.id = j.therapist_id WHERE j.${PAID.replace(' AND day', ' AND j.day')} ORDER BY j.day, j.start_min, j.id`],
  expenses: ['รายจ่ายร้าน', [day('วันที่'), text('หมวด', 'category'), text('รายการ', 'title'), text('จ่ายโดย', 'method'), money('จำนวนเงิน', 'amount')],
    `SELECT day, category, title, ${PAY('method')} AS method, amount FROM expenses WHERE day BETWEEN $1 AND $2 ORDER BY day, id`],
  therapists: ['ค่ามือหมอนวด', [text('หมอนวด', 'name'), int('จำนวนงาน', 'jobs'), int('นาทีที่นวด', 'minutes'), money('ยอดที่ทำได้', 'sales'), money('ค่ามือ', 'earned'), money('จ่ายแล้ว', 'paid'), money('ค้างจ่าย', 'owed')],
    `SELECT t.name, coalesce(j.jobs,0) AS jobs, coalesce(j.minutes,0) AS minutes, coalesce(j.sales,0) AS sales, coalesce(j.earned,0) AS earned, coalesce(p.paid,0) AS paid, coalesce(j.earned,0) - coalesce(p.paid,0) AS owed FROM therapists t
       LEFT JOIN (SELECT therapist_id, count(*)::int AS jobs, sum(minutes)::int AS minutes, sum(net)::int AS sales, sum(commission)::int AS earned FROM jobs WHERE ${PAID} GROUP BY 1) j ON j.therapist_id = t.id
       LEFT JOIN (SELECT therapist_id, sum(amount)::int AS paid FROM payouts WHERE coalesce(for_day, day) BETWEEN $1 AND $2 GROUP BY 1) p ON p.therapist_id = t.id
       WHERE t.active OR j.jobs > 0 OR p.paid > 0 ORDER BY t.sort, t.id`],
  programs: ['โปรแกรมขายดี', [text('โปรแกรม', 'name'), int('จำนวนงาน', 'jobs'), money('รายรับ', 'revenue'), money('ค่ามือ', 'commission'), money('ร้านได้', 'shop')],
    `SELECT service_name || ' (' || minutes || ' นาที)' AS name, count(*)::int AS jobs, sum(net)::int AS revenue, sum(commission)::int AS commission, sum(net - commission)::int AS shop FROM jobs WHERE ${PAID} GROUP BY service_name, minutes ORDER BY revenue DESC, jobs DESC, name`],
  customers: ['ลูกค้า', [text('ลูกค้า', 'name'), text('ติดต่อ', 'phone'), text('ระดับ', 'tier'), text('ประเทศ', 'country'), int('มากี่ครั้ง', 'visits'), money('ค่านวด', 'work'), money('ซื้อคอร์ส', 'course'), money('รวมจ่าย', 'spent'), day('มาล่าสุด', 'last')],
    `SELECT coalesce(c.name, x.name) AS name, coalesce(c.phone, '') AS phone, coalesce(c.tier, '') AS tier, coalesce(c.country, '') AS country, sum(v)::int AS visits, sum(work)::int AS work, sum(course)::int AS course, sum(work + course)::int AS spent, max(x.last) AS last FROM (
       SELECT customer_id, CASE WHEN customer_id IS NULL THEN customer END AS name, 1 AS v, net AS work, 0 AS course, day AS last FROM jobs WHERE ${PAID}
       UNION ALL SELECT customer_id, NULL, 0, 0, price, NULL FROM courses WHERE ${SOLD}) x LEFT JOIN customers c ON c.id = x.customer_id
       GROUP BY x.customer_id, x.name, c.id ORDER BY spent DESC, visits DESC, name`],
  methods: ['ช่องทางรับเงิน', [text('ช่องทาง', 'name'), int('จำนวนงาน', 'jobs'), money('รับจากงาน', 'work'), money('ขายคอร์ส', 'course'), money('เงินเข้ารวม', 'inn'), money('จ่ายรายจ่าย', 'ex'), money('จ่ายค่ามือ', 'po'), money('เงินสุทธิ', 'left')],
    `SELECT ${PAY('m')} AS name, sum(jobs)::int AS jobs, sum(work)::int AS work, sum(course)::int AS course, sum(work + course)::int AS inn, sum(ex)::int AS ex, sum(po)::int AS po, sum(work + course - ex - po)::int AS left FROM (
       SELECT pay_method AS m, 1 AS jobs, net AS work, 0 AS course, 0 AS ex, 0 AS po FROM jobs WHERE ${PAID}
       UNION ALL SELECT pay_method, 0, 0, price, 0, 0 FROM courses WHERE ${SOLD}
       UNION ALL SELECT method, 0, 0, 0, amount, 0 FROM expenses WHERE day BETWEEN $1 AND $2
       UNION ALL SELECT method, 0, 0, 0, 0, amount FROM payouts WHERE day BETWEEN $1 AND $2) x GROUP BY m ORDER BY array_position(ARRAY['cash','promptpay','card','alipay','course'], m)`],
  courses: ['ขายคอร์ส', [day('วันที่ขาย'), text('ลูกค้า', 'customer'), text('คอร์ส', 'package'), { h: 'จำนวนครั้ง', k: 'total', t: 'int' }, { h: 'เหลือ', k: 'remaining', t: 'int' }, day('หมดอายุ', 'expires'), text('รับทาง', 'method'), money('ราคา', 'price')],
    `SELECT k.sold_day AS day, c.name AS customer, k.package, k.total, k.remaining, k.expires, ${PAY('k.pay_method')} AS method, k.price FROM courses k JOIN customers c ON c.id = k.customer_id WHERE k.${SOLD.replace('NOT voided AND pay_method', 'NOT k.voided AND k.pay_method')} ORDER BY k.sold_day, k.id`],
  closings: ['ปิดยอด เงินขาดเกิน', [day('วันที่'), money('เงินสดควรมี', 'want', false), money('เงินสดนับได้', 'got', false), money('เงินสดขาด/เกิน', 'cash'), money('PromptPay ขาด/เกิน', 'pp'), money('บัตร ขาด/เกิน', 'card'), money('Alipay ขาด/เกิน', 'ali'), text('ปิดโดย', 'by'), text('หมายเหตุ', 'note')],
    `SELECT k.day, (expected->>'cash')::int AS want, (counted->>'cash')::int AS got, ${[['cash', 'cash'], ['promptpay', 'pp'], ['card', 'card'], ['alipay', 'ali']].map(([m, a]) => `((counted->>'${m}')::int - (expected->>'${m}')::int) AS ${a}`).join(', ')}, coalesce(nullif(u.name, ''), u.username) AS by, k.note
       FROM closings k JOIN users u ON u.id = k.closed_by WHERE k.day BETWEEN $1 AND $2 ORDER BY k.day`],
};

const th = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('th-TH-u-ca-gregory', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export default function reportRoutes(app, { pool, owner, log, day: date }) {
  const run = async (key, from, to) => {
    const [title, cols, sql] = REPORTS[key];
    return { key, title, cols, rows: (await pool.query(sql, [from, to])).rows };
  };
  const schema = (keys) => ({ params: obj({ key: { enum: keys } }), querystring: obj({ from: date, to: date }) });
  const ordered = ({ from, to }) => { if (from > to) throw new Err(400, 'วันเริ่มต้องไม่เกินวันสุดท้าย'); };

  app.get('/api/reports/:key', { preHandler: owner, schema: schema(Object.keys(REPORTS)) }, async (req) => {
    ordered(req.query);
    return run(req.params.key, req.query.from, req.query.to);
  });

  app.get('/api/export/:key', { preHandler: owner, schema: schema([...Object.keys(REPORTS), 'all']) }, async (req, reply) => {
    ordered(req.query);
    const { from, to } = req.query, { key } = req.params;
    const list = [];
    for (const k of key === 'all' ? Object.keys(REPORTS) : [key]) list.push(await run(k, from, to));
    const sub = `Phannara Massage • ${from === to ? th(from) : `${th(from)} – ${th(to)}`} • หน่วยเป็นบาท`;
    const file = workbook(list.map((r) => ({ name: r.title, title: r.title, sub, cols: r.cols, rows: r.rows })));
    await log(pool, req, 'report.export', { key, from, to });
    const name = `${key === 'all' ? 'รายงานทั้งหมด' : list[0].title} ${from}${from === to ? '' : ` ถึง ${to}`}.xlsx`.replaceAll('/', '-');
    return reply.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="phannara-${key}-${from}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`).send(file);
  });
}
