import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { day, job } from '../test/fixtures';
import { OWNER, RECEPTION, renderApp } from '../test/render';

const dialog = async () => within(await screen.findByRole('dialog'));
const slot = { error: null, therapist: "P'Som", bed: 'เตียงไทย 1', start: 855, end: 915, price: 400, wait: 0 };

it('ลบลูกค้าออกจากกลุ่มแล้วเลิกทำได้ ข้อมูลสุขภาพยังอยู่ครบ', async () => {
  renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'POST /preview': ({ body }: { body?: { items: unknown[] } }) => ({ results: body!.items.map(() => slot), line: [], beds: [], hint: null }) });
  await userEvent.click(await screen.findByRole('button', { name: /รับลูกค้า Walk-in/ }));
  const box = await dialog();
  await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'แอน');
  await userEvent.click(box.getByRole('checkbox', { name: 'ตั้งครรภ์' }));
  await userEvent.click(box.getByRole('radio', { name: 'ยินยอม' }));
  await userEvent.click(box.getByRole('button', { name: /ลูกค้าที่มาพร้อมกัน/ }));
  await userEvent.click(await box.findByRole('button', { name: 'ลบ แอน' }));
  expect(await box.findByText('ลบ แอน แล้ว')).toBeInTheDocument();
  await userEvent.click(box.getByRole('button', { name: /เลิกทำ/ }));
  await userEvent.click(await box.findByRole('button', { name: 'แก้ แอน' }));
  expect(box.getByLabelText(/ชื่อลูกค้า/)).toHaveValue('แอน');
  expect(box.getByRole('checkbox', { name: 'ตั้งครรภ์' })).toBeChecked();
});

it('ลูกค้ามีคิวเวลานี้อยู่แล้ว เตือนก่อน กดยืนยันอีกครั้งจึงลงซ้ำ', async () => {
  let n = 0;
  const sent = renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'POST /preview': { results: [slot], line: [], beds: [], hint: null }, 'POST /jobs': () => { if (n++) return { jobs: [{ customer: 'แอน', status: 'pend', therapist: "P'Som", start: 855 }] }; return new Response(JSON.stringify({ error: 'แอน มีคิว 14:15 อยู่แล้ว', code: 'DUPLICATE' }), { status: 409 }); } });
  await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิวล่วงหน้า/ }))[0]);
  const box = await dialog();
  await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'แอน');
  await userEvent.click(box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ }));
  await userEvent.click(await box.findByRole('button', { name: /ยืนยันลงคิว/ }));
  await userEvent.click(await box.findByRole('button', { name: /ยืนยันลงซ้ำ/ }));
  await waitFor(() => expect(sent.filter((x) => x.path === '/jobs').map((x) => (x.body as { allowDuplicate?: boolean }).allowDuplicate)).toEqual([undefined, true]));
});

it('เลือกเวลาแล้วกดปิด ถามก่อนทิ้งข้อมูล', async () => {
  renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'POST /preview': { results: [slot], line: [], beds: [], hint: null } });
  await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิวล่วงหน้า/ }))[0]);
  const box = await dialog();
  await userEvent.click(box.getByRole('button', { name: /เวลาเริ่ม/ }));
  await userEvent.type(box.getByRole('spinbutton', { name: 'เวลาเริ่ม ชั่วโมง' }), '{ArrowUp}');
  await userEvent.click(box.getByRole('button', { name: 'ปิด' }));
  expect(await box.findByRole('alertdialog')).toBeInTheDocument();
});

it('กรอกไม่ครบ พาไปช่องที่ต้องแก้', async () => {
  const program = { id: '2', name: 'Foot Massage นวดเท้า', kind: 'foot', active: true, options: [{ minutes: 30, price: 200 }] };
  const sent = renderApp('/owner/programs', { 'GET /me': OWNER, 'GET /day': day(), 'GET /programs': { programs: [program] } });
  await userEvent.click(await screen.findByRole('button', { name: 'แก้ไข นวดเท้า' }));
  const box = await dialog();
  await userEvent.click(box.getByRole('button', { name: /เพิ่มเวลา/ }));
  await userEvent.type(box.getByLabelText('นาที แบบที่ 2'), '30');
  await userEvent.type(box.getByLabelText('ราคา แบบที่ 2'), '200');
  await userEvent.click(box.getByRole('button', { name: /บันทึก/ }));
  expect(await box.findByText('มีเวลาซ้ำกัน')).toBeInTheDocument();
  await waitFor(() => expect(box.getByLabelText('นาที แบบที่ 2')).toHaveFocus());
  expect(sent).toHaveLength(0);
});

it('ตัวกรองสถานะอ่านจาก URL ค่าที่ไม่รู้จักแสดงทั้งหมด', async () => {
  const jobs = [job({ id: '1', customer: 'Anna' }), job({ id: '2', customer: 'Ben', status: 'paid', net: 400, pay_method: 'cash' })];
  renderApp('/reception/payments?status=paid', { 'GET /me': RECEPTION, 'GET /day': day({ jobs }) });
  expect(await screen.findByText('Ben')).toBeInTheDocument();
  expect(screen.queryByText('Anna')).not.toBeInTheDocument();
});

const course = { id: '7', package: 'นวดไทย 10 ครั้ง', remaining: 4, total: 10, expires: '2027-01-01', service_id: '1', service_name: 'Traditional Massage นวดแผนโบราณ', minutes: 60 };
const known = { id: '1', name: 'คุณสมหวัง', tier: 'Gold Member', phone: '081-234-5678', gender: 'F', age: null, country: '', notes: '', health: null, visits: 3, courses: [course, { ...course, id: '8', package: 'นวดเท้า 5 ครั้ง', remaining: 2 }], last: null };
const booking = async (customers: unknown) => {
  const sent = renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': customers, 'POST /preview': { results: [slot], line: [], beds: [], hint: null } });
  await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิวล่วงหน้า/ }))[0]);
  return { sent, box: await dialog() };
};

it('ค้นด้วยเบอร์แล้วกด Tab เข้ารายชื่อได้ และเห็นชื่อคอร์สครบทุกคอร์ส', async () => {
  const { box } = await booking({ customers: [known], tiers: [] });
  await userEvent.type(box.getByLabelText(/เบอร์/), '0812');
  const option = await box.findByRole('button', { name: /คุณสมหวัง/ }, { timeout: 3000 });
  expect(option).toHaveTextContent('นวดไทย 10 ครั้ง เหลือ 4 ครั้ง • นวดเท้า 5 ครั้ง เหลือ 2 ครั้ง');
  await userEvent.tab();
  expect(option).toHaveFocus();
  await userEvent.tab();
  await userEvent.keyboard('{Enter}'); // ไม่ใช่คนเหล่านี้
  expect(box.queryByRole('group', { name: 'เลือกลูกค้า' })).not.toBeInTheDocument();
  expect(box.getByLabelText(/เบอร์/)).toHaveFocus();
  await userEvent.tab();
  expect(box.getByLabelText(/เพศลูกค้า/)).toHaveFocus();
});

it('เน็ตช้า บอกว่ากำลังตรวจชื่อ และถ้าแก้ฟอร์มระหว่างรอจะไม่ไปต่อด้วยข้อมูลเก่า', async () => {
  const waiting: (() => void)[] = [];
  const { box } = await booking(() => new Promise((done) => { waiting.push(() => done({ customers: [], tiers: [] })); }));
  const release = async () => { await waitFor(() => expect(waiting.length).toBeGreaterThan(0)); waiting.splice(0).forEach((f) => f()); };
  const next = () => box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ });
  await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'แอน');
  await waitFor(() => expect(next()).toBeEnabled());
  await userEvent.click(next());
  expect(await screen.findByText('กำลังตรวจชื่อลูกค้าเดิม')).toBeInTheDocument();
  await userEvent.type(box.getByLabelText(/หมายเหตุ/), 'x');
  await release();
  await waitFor(() => expect(screen.queryByText('กำลังตรวจชื่อลูกค้าเดิม')).not.toBeInTheDocument());
  expect(next()).toBeInTheDocument(); // ยังอยู่ที่ฟอร์ม
  await userEvent.click(next());
  await release();
  expect(await box.findByRole('button', { name: /ยืนยันลงคิว/ })).toBeInTheDocument();
});

it('ปิดฟอร์มขายคอร์สระหว่างรอตรวจชื่อ ต้องไม่สร้างคอร์ส', async () => {
  let done = () => {};
  const sent = renderApp('/owner/courses', { 'GET /me': OWNER, 'GET /day': day(), 'GET /courses': { courses: [], promotions: [], log: [], tiers: [] }, 'GET /customers': () => new Promise((r) => { done = () => r({ customers: [], tiers: [] }); }), 'POST /courses': { total: 10 } });
  await userEvent.click(await screen.findByRole('button', { name: /ขายคอร์สใหม่/ }));
  const box = await dialog();
  await userEvent.click(box.getAllByRole('radio')[0]);
  await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'แอน');
  await userEvent.click(box.getByRole('button', { name: /สร้างคอร์สใหม่ทันที/ }));
  await screen.findByText('กำลังตรวจชื่อลูกค้าเดิม');
  await userEvent.click(box.getByRole('button', { name: 'ปิด' }));
  await userEvent.click(await box.findByRole('button', { name: 'ทิ้งข้อมูล' }));
  done();
  await waitFor(() => expect(screen.queryByText('กำลังตรวจชื่อลูกค้าเดิม')).not.toBeInTheDocument());
  expect(sent).toHaveLength(0);
});
