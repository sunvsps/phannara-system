import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { accounts, day, job, therapist } from '../test/fixtures';
import { fail, OWNER, RECEPTION, renderApp } from '../test/render';

const dialog = () => screen.findByRole('dialog');

describe('เข้าสู่ระบบและสิทธิ์', () => {
  it('ยังไม่ล็อกอิน เปิดลิงก์ลึกแล้วกลับไปหน้านั้นหลังล็อกอิน', async () => {
    renderApp('/reception/payments', { 'GET /me': fail(401, 'กรุณาเข้าสู่ระบบ'), 'POST /login': RECEPTION, 'GET /day': day() });
    await userEvent.type(await screen.findByLabelText('ชื่อผู้ใช้'), 'reception');
    await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'x{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: 'เก็บเงิน' })).toBeInTheDocument();
  });
  it('รหัสผิดบอกเหตุผลและให้ลองใหม่', async () => {
    renderApp('/login', { 'GET /me': fail(401, ''), 'POST /login': fail(401, 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง') });
    await userEvent.type(await screen.findByLabelText('ชื่อผู้ใช้'), 'a');
    await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'b{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    expect(screen.getByRole('button', { name: /เข้าสู่ระบบ/ })).toBeEnabled();
  });
  it('Reception เปิดหน้าบัญชีไม่ได้ ถูกพากลับหน้าคิว', async () => {
    renderApp('/owner/accounts/today', { 'GET /me': RECEPTION, 'GET /day': day() });
    expect(await screen.findByRole('heading', { level: 1, name: 'คิวหมอนวด' })).toBeInTheDocument();
    expect(screen.queryByText('บัญชีร้าน')).not.toBeInTheDocument();
  });
  it('คู่มือ: ต้องล็อกอินก่อน แล้วกลับมาหน้าคู่มือ', async () => {
    renderApp('/how-to-reception', { 'GET /me': fail(401, ''), 'POST /login': RECEPTION, 'GET /day': day(), 'GET /support': { support: { name: 'ผู้ดูแล', phone: '000-000-0000' } } });
    await userEvent.type(await screen.findByLabelText('ชื่อผู้ใช้'), 'reception');
    await userEvent.type(screen.getByLabelText('รหัสผ่าน'), 'x{Enter}');
    expect(await screen.findByRole('heading', { level: 1, name: 'คู่มือ Reception' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: /หมอมาถึงร้าน/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'คู่มือเจ้าของร้าน' })).not.toBeInTheDocument();
    expect(await screen.findByRole('link', { name: '000-000-0000', hidden: true })).toHaveAttribute('href', 'tel:0000000000');
  });
  it('คู่มือ: Reception เปิดของเจ้าของร้านไม่ได้', async () => {
    renderApp('/how-to-owner', { 'GET /me': RECEPTION, 'GET /day': day() });
    expect(await screen.findByRole('heading', { level: 1, name: 'คิวหมอนวด' })).toBeInTheDocument();
  });
  it('คู่มือ: เจ้าของร้านสลับอ่านได้ทั้งสองฉบับ', async () => {
    renderApp('/how-to-owner', { 'GET /me': OWNER, 'GET /day': day() });
    await userEvent.click(await screen.findByRole('link', { name: 'คู่มือ Reception' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'คู่มือ Reception' })).toBeInTheDocument();
  });
});

describe('เก็บเงิน', () => {
  const open = async (answers = {}) => {
    const sent = renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [job({ tier: 'Gold Member' })] }), 'POST /jobs/1/pay': { ok: true, net: 360, method: 'cash' }, ...answers });
    await userEvent.click((await screen.findAllByRole('button', { name: /เก็บเงิน/ }))[0]);
    return { sent, box: within(await dialog()) };
  };
  it('เลือกส่วนลดสมาชิกให้แล้ว ยอดเปลี่ยนตาม และต้องเลือกช่องทางก่อน', async () => {
    const { sent, box } = await open();
    expect(box.getByTestId('total')).toHaveTextContent('฿360');
    expect(box.getByRole('button', { name: /ยืนยันรับชำระ/ })).toBeDisabled();
    await userEvent.click(box.getByRole('radio', { name: /เงินสด/ }));
    await userEvent.click(box.getByRole('button', { name: /ยืนยันรับชำระ/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([{ method: 'POST', path: '/jobs/1/pay', body: { method: 'cash', promotionId: '3' } }]);
  });
  it('ระบบปฏิเสธ หน้าต่างยังเปิดอยู่และบอกเหตุผล', async () => {
    const { box } = await open({ 'POST /jobs/1/pay': fail(409, 'คิวนี้จ่ายเงินแล้ว') });
    await userEvent.click(box.getByRole('radio', { name: /เงินสด/ }));
    await userEvent.click(box.getByRole('button', { name: /ยืนยันรับชำระ/ }));
    expect(await box.findByText('คิวนี้จ่ายเงินแล้ว')).toBeInTheDocument();
  });
  it('ดับเบิลคลิกแล้วส่งครั้งเดียว', async () => {
    const { sent, box } = await open();
    await userEvent.click(box.getByRole('radio', { name: /เงินสด/ }));
    await userEvent.dblClick(box.getByRole('button', { name: /ยืนยันรับชำระ/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toHaveLength(1);
  });
});

describe('เช็คอิน', () => {
  it('ข้อควรระวังเดิมติ๊กไว้ให้ และส่งไปกับการเช็คอิน', async () => {
    const known_health = { flag: true, conditions: ['ปัญหาหัวใจ'], note: '' };
    const sent = renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [job({ status: 'pend', health: null, known_health })] }), 'POST /jobs/1/checkin': { ok: true, warning: null } });
    await userEvent.click((await screen.findAllByRole('button', { name: /เช็คอิน/ }))[0]);
    const box = within(await dialog());
    expect(box.getByRole('checkbox', { name: 'ปัญหาหัวใจ' })).toBeChecked();
    expect(box.getByTestId('health-status')).toHaveTextContent('มีข้อควรระวัง 1 ข้อ');
    await userEvent.click(box.getByRole('button', { name: /บันทึกและเริ่มนวด/ }));
    expect(await screen.findByText(/ถามลูกค้าก่อนว่ายินยอม/)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await userEvent.click(box.getByRole('radio', { name: 'ยินยอม' }));
    await userEvent.click(box.getByRole('button', { name: /บันทึกและเริ่มนวด/ }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ health: { ...known_health, consent: true } }));
  });
  it('เริ่มที่มีข้อควรระวังและกางรายการ ลืมตอบบันทึกไม่ได้ กดไม่มีแล้วผ่าน', async () => {
    const sent = renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [job({ status: 'pend', health: null })] }), 'POST /jobs/1/checkin': { ok: true, warning: null } });
    await userEvent.click((await screen.findAllByRole('button', { name: /เช็คอิน/ }))[0]);
    const box = within(await dialog());
    expect(box.getByRole('radio', { name: 'มีข้อควรระวัง' })).toBeChecked();
    expect(box.getByRole('checkbox', { name: 'ตั้งครรภ์' })).toBeVisible();
    await userEvent.click(box.getByRole('button', { name: /บันทึกและเริ่มนวด/ }));
    expect(await screen.findByText(/ติ๊กข้อควรระวังอย่างน้อย 1 ข้อ/)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await userEvent.click(box.getByRole('radio', { name: 'ไม่มีข้อควรระวัง' }));
    expect(box.queryByRole('checkbox', { name: 'ตั้งครรภ์' })).not.toBeInTheDocument();
    await userEvent.click(box.getByRole('button', { name: /บันทึกและเริ่มนวด/ }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ health: { flag: false, conditions: [], note: '' } }));
  });
});

describe('ปิดยอด', () => {
  const owner = { 'GET /me': OWNER, 'GET /day': day() };
  it('นับไม่ครบปิดไม่ได้ นับแล้วขาดต้องยืนยันพร้อมส่วนต่าง', async () => {
    const sent = renderApp('/owner/accounts/close?step=4', { ...owner, 'GET /accounts': accounts(), 'POST /close': { ok: true, diff: -20 } });
    const close = () => screen.getByRole('button', { name: /^(lock)?\s*ปิดยอด(พร้อมส่วนต่าง)?$/ });
    await userEvent.type(await screen.findByLabelText('ยอดนับจริง เงินสด'), '1480');
    expect(close()).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'PromptPay นับได้เท่าที่ควรมี' }));
    expect(screen.getByText('ขาด ฿20')).toBeInTheDocument();
    await userEvent.click(close());
    const box = within(await dialog());
    await userEvent.type(box.getByLabelText(/หมายเหตุ/), 'ทอนผิด');
    await userEvent.click(box.getByRole('button', { name: 'ปิดยอด' }));
    await waitFor(() => expect(sent[0]?.body).toMatchObject({ counted: { cash: 1480, promptpay: 400, card: 0, alipay: 0 }, note: 'ทอนผิด' }));
  });
  it('นับแบงก์แล้วรวมใส่ช่องเงินสดให้ พิมพ์ยอดเองแล้วจำนวนใบถูกล้าง', async () => {
    renderApp('/owner/accounts/close?step=4', { ...owner, 'GET /accounts': accounts() });
    const thousand = await screen.findByLabelText(/฿1,000/), cash = screen.getByLabelText('ยอดนับจริง เงินสด');
    await userEvent.type(thousand, '3');
    expect(cash).toHaveValue('3000');
    await userEvent.type(cash, '{Backspace}');
    expect([(cash as HTMLInputElement).value, (thousand as HTMLInputElement).value]).toEqual(['300', '']);
  });
  it('วันขาดทุนบอกว่าขาดทุน ไม่ใช่เหลือ', async () => {
    renderApp('/owner/accounts/today', { ...owner, 'GET /accounts': accounts({ expense: 900 }) });
    expect(await screen.findByText('วันนี้ ร้านขาดทุน')).toBeInTheDocument();
    expect(screen.getByTestId('profit')).toHaveTextContent('-฿300');
  });
});

describe('โปรแกรมและราคา', () => {
  const foot = { id: '2', name: 'Foot Massage นวดเท้า', kind: 'foot', active: true, options: [{ minutes: 30, price: 200 }] };
  const open = async () => {
    const sent = renderApp('/owner/programs', { 'GET /me': OWNER, 'GET /day': day(), 'GET /programs': { programs: [foot] }, 'PUT /programs/2': { ok: true } });
    await userEvent.click(await screen.findByRole('button', { name: /แก้ไข/ }));
    return { sent, box: within(await dialog()) };
  };
  it('แก้ราคาและเพิ่มเวลาในหน้าต่างเดียว', async () => {
    const { sent, box } = await open();
    await userEvent.clear(box.getByLabelText('ราคา แบบที่ 1'));
    await userEvent.type(box.getByLabelText('ราคา แบบที่ 1'), '250');
    await userEvent.click(box.getByRole('button', { name: /เพิ่มเวลา/ }));
    await userEvent.type(box.getByLabelText('นาที แบบที่ 2'), '45');
    await userEvent.type(box.getByLabelText('ราคา แบบที่ 2'), '320');
    await userEvent.click(box.getByRole('button', { name: /บันทึก/ }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ name: foot.name, kind: 'foot', options: [{ minutes: 30, price: 250 }, { minutes: 45, price: 320 }] }));
  });
  it('ใส่ชื่อสลับภาษาหรือเวลาซ้ำ เตือนก่อนส่ง', async () => {
    const { sent, box } = await open();
    await userEvent.type(box.getByLabelText(/ชื่ออังกฤษ/), 'เท้า');
    await userEvent.click(box.getByRole('button', { name: /บันทึก/ }));
    expect(await box.findByText(/ชื่อไทยต้องขึ้นต้น/)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });
});

it('โปรแกรมที่เลือกไว้ถูกปิดขายระหว่างกรอก ฟอร์มไม่พังและให้เลือกใหม่', async () => {
  let services = day().services;
  renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': () => day({ services }), 'POST /preview': fail(400, 'ไม่พบโปรแกรมนี้'), 'POST /jobs/1/pay': {} });
  await userEvent.click(await screen.findByRole('button', { name: /ลูกค้า Walk-in/ }));
  const box = within(await dialog());
  services = services.slice(1);
  window.dispatchEvent(new Event('visibilitychange'));
  expect(await box.findByText('โปรแกรมที่เลือกไว้ปิดขายแล้ว เลือกใหม่')).toBeInTheDocument();
  await userEvent.click(box.getByRole('radio', { name: /นวดเท้า/ }));
  expect(box.getByRole('radio', { name: /30 นาที/ })).toBeChecked();
});

it('ตารางคิว: งานเกิน 3 งานได้คอลัมน์ของตัวเอง และงานที่กำลังนวดบอกเวลาที่เหลือ', async () => {
  const paid = [1, 2, 3, 4].map((id) => job({ id: String(id), status: 'paid', start_min: 600 + id, end_min: 610 + id }));
  renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [...paid, job({ id: '5' }), job({ id: '6', therapist_id: '2', start_min: 790, end_min: 850 })] }) });
  const row = within(await screen.findByRole('article', { name: "P'Som" }));
  expect(row.getByRole('button', { name: /กำลังนวด เหลือ 15 นาที/ })).toHaveClass('in');
  expect(screen.getByText('งานที่ 6')).toBeInTheDocument();
  expect(within(screen.getByRole('article', { name: "P'In" })).getByRole('button', { name: /เกิน 5 นาที/ })).toHaveClass('late');
});

describe('ตอกบัตร', () => {
  const people = [therapist('1', 'A', { arrived: null }), therapist('2', 'B', { arrived: 640 }), therapist('3', 'C', { arrived: 640 }), therapist('4', 'D', { arrived: 640, left_at: 850 })];
  const card = async (name: string) => within(await screen.findByRole('article', { name }));
  it('ปุ่มเปลี่ยนตามสถานะ คนที่มีคิวค้างตอกออกไม่ได้', async () => {
    const sent = renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': day({ therapists: people, jobs: [job({ therapist_id: '3' })] }), 'PUT /attendance': { ok: true } });
    expect((await card('B')).getByText('3 ชม. 35 นาที')).toBeInTheDocument();
    expect((await card('C')).getByRole('button', { name: /ตอกออกงาน/ })).toBeDisabled();
    expect((await card('D')).getByRole('button', { name: /กลับมาทำงานต่อ/ })).toBeEnabled();
    expect(screen.queryByText('สรุปเวลาทำงานรายเดือน')).not.toBeInTheDocument();
    await userEvent.click((await card('A')).getByRole('button', { name: /ตอกเข้างาน/ }));
    expect(sent[0].body).toEqual({ therapistId: '1', action: 'arrive' });
  });
  it('เจ้าของร้านเห็นวันที่ลืมตอกออก และแก้ได้', async () => {
    const row = { day: '2026-12-14', therapist_id: '2', name: 'B', nick: 'B', arrived: 640, left_at: null, auto_left: false }, auto = { ...row, day: '2026-12-13', left_at: 1260, auto_left: true };
    const sent = renderApp('/owner/timecard', { 'GET /me': OWNER, 'GET /day': day({ therapists: people }), 'GET /attendance': { month: '2026-12', therapists: [{ id: '2', name: 'B', nick: 'B' }], rows: [row, auto] }, 'PUT /attendance/fix': { ok: true } });
    expect(await screen.findByText('ลืมตอกออก 1 วัน')).toBeInTheDocument();
    expect(screen.getByText('ลืมตอกออก 1 วัน ระบบตอกให้แล้ว')).toBeInTheDocument();
    expect(screen.getByText('ระบบตอกออกให้')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'แก้เวลา B 2026-12-14' }));
    const box = within(await dialog());
    await userEvent.click(box.getByRole('button', { name: /ออกงาน ยังไม่ใส่/ }));
    box.getByRole('spinbutton', { name: 'ออกงาน ชั่วโมง' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    box.getByRole('spinbutton', { name: 'ออกงาน นาที' }).focus();
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(box.getByRole('button', { name: /ออกงาน 20:02 น./ })).toBeInTheDocument();
    await userEvent.click(within(await dialog()).getByRole('button', { name: /บันทึก/ }));
    await waitFor(() => expect(sent[0]?.body).toEqual({ day: '2026-12-14', therapistId: '2', arrived: 640, left_at: 1202 }));
  });
});

it('หน้าเก็บเงิน: ค้นหาชื่อร่วมกับกรองสถานะ และล้างได้', async () => {
  const jobs = [job({ id: '1', customer: 'Anna' }), job({ id: '2', customer: 'Annie', status: 'paid', net: 400, pay_method: 'cash' }), job({ id: '3', customer: 'Ben' })];
  renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs }) });
  await userEvent.type(await screen.findByLabelText(/ค้นหาชื่อ/), 'ann');
  expect(screen.queryByText('Ben')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'จ่ายแล้ว 1' }));
  expect(screen.queryByText('Anna')).not.toBeInTheDocument();
  expect(screen.getByText('Annie')).toBeInTheDocument();
  expect(screen.getByText(/เฉพาะที่กรอง/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /ล้างตัวกรอง/ }));
  expect(screen.getByText('Ben')).toBeInTheDocument();
});

describe('แจ้งเตือนบนจอ', () => {
  const people = [therapist('1', 'A', { arrived: null }), therapist('2', 'B', { arrived: null })];
  const punch = async (name: string) => userEvent.click(within(await screen.findByRole('article', { name })).getByRole('button', { name: /ตอกเข้างาน/ }));
  const toast = (text: string) => screen.findByText(text).then((el) => el.closest('.toast'));
  it('สำเร็จแล้วบอกว่าใครทำอะไร และกดปิดได้', async () => {
    renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': day({ therapists: people }), 'PUT /attendance': { ok: true } });
    await punch('A');
    expect(await toast('A เข้างานแล้ว')).toHaveClass('ok');
    await userEvent.click(screen.getByRole('button', { name: 'ปิดแจ้งเตือน', hidden: true }));
    expect(screen.queryByText('A เข้างานแล้ว')).not.toBeInTheDocument();
  });
  it('ไม่สำเร็จเป็นสีแดง ไม่ปนกับสำเร็จ', async () => {
    renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': day({ therapists: people }), 'PUT /attendance': fail(409, 'ปิดยอดแล้ว') });
    await punch('A');
    expect(await toast('ปิดยอดแล้ว')).toHaveClass('bad');
  });
  it('กดรายการอื่นระหว่างบันทึก บอกให้รอ ไม่เงียบหาย', async () => {
    let finish!: () => void;
    const waiting = new Promise<void>((r) => { finish = r; });
    const sent = renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': day({ therapists: people }), 'PUT /attendance': () => waiting.then(() => ({ ok: true })) });
    await punch('A');
    await punch('B');
    expect(await toast('กำลังทำรายการ รอสักครู่')).toHaveClass('busy');
    expect(sent).toHaveLength(1);
    finish();
    expect(await toast('A เข้างานแล้ว')).toHaveClass('ok');
    await waitFor(() => expect(screen.queryByText('กำลังทำรายการ รอสักครู่')).not.toBeInTheDocument());
  });
  it('หมดเวลาเข้าใช้ระหว่างทำงาน บอกเหตุผลที่หน้าเข้าสู่ระบบ', async () => {
    renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': day({ therapists: people }), 'PUT /attendance': fail(401, 'กรุณาเข้าสู่ระบบ') });
    await punch('A');
    expect(await screen.findByLabelText('ชื่อผู้ใช้')).toBeInTheDocument();
    expect(await toast('หมดเวลาเข้าใช้งาน')).toHaveClass('warn');
  });
});

describe('เตือนเองโดยไม่ต้องกด', () => {
  const refresh = () => window.dispatchEvent(new Event('visibilitychange'));
  const title = async (text: string) => (await screen.findByText(text)).closest('.toast')!;
  it('นวดครบเวลาระหว่างอยู่หน้าอื่น เตือนครั้งเดียว ของเก่าไม่เตือน', async () => {
    let clock = 855;
    const jobs = [job({ id: '1', customer: 'เก่า', end_min: 850 }), job({ id: '2', customer: 'ใหม่', end_min: 860 }), job({ id: '3', customer: 'สาย', status: 'pend', start_min: 856 })];
    renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': () => day({ clock, jobs }) });
    await screen.findByRole('article', { name: "P'Som" });
    clock = 861;
    refresh();
    expect(await title('นวดครบเวลาแล้ว')).toHaveTextContent('ใหม่');
    expect(await title('ลูกค้าเลยเวลานัด ยังไม่เช็คอิน')).toHaveTextContent('สาย');
    expect(screen.queryByText(/เก่า •/)).not.toBeInTheDocument();
    for (const b of screen.getAllByRole('button', { name: 'ปิดแจ้งเตือน', hidden: true })) await userEvent.click(b);
    clock = 862;
    refresh();
    await screen.findByText(/14:22/);
    expect(screen.queryByText('นวดครบเวลาแล้ว')).not.toBeInTheDocument();
  });
  it('เก็บเงินแล้ว คำเตือนหายเอง', async () => {
    let over = { clock: 855, jobs: [job({ end_min: 860 })] };
    renderApp('/reception/timecard', { 'GET /me': RECEPTION, 'GET /day': () => day(over) });
    await screen.findByRole('article', { name: "P'Som" });
    over = { ...over, clock: 860 };
    refresh();
    await title('นวดครบเวลาแล้ว');
    over = { clock: 861, jobs: [job({ end_min: 860, status: 'paid', net: 400 })] };
    refresh();
    await waitFor(() => expect(screen.queryByText('นวดครบเวลาแล้ว')).not.toBeInTheDocument());
  });
  it('คนอื่นลงคิว แจ้งว่าใครทำ และไม่แจ้งซ้ำ', async () => {
    const asked: string[] = [], row = { id: '11', action: 'job.create', user: 'นก', customer: 'คุณใหม่', day: '2026-12-15', start_min: 1080, therapist: "P'Aor", source: 'booking', net: null };
    renderApp('/owner/queue', { 'GET /me': OWNER, 'GET /day': day(), 'GET /alerts': (s: { path: string }) => { asked.push(s.path); return s.path.includes('after=10') ? { last: '11', rows: [row] } : { last: asked.length > 1 ? '11' : '10', rows: [] }; } });
    await waitFor(() => expect(asked).toEqual(['/alerts']));
    await screen.findByRole('heading', { level: 1, name: 'คิวหมอนวด' });
    refresh();
    expect(await title('นก ลงคิวใหม่')).toHaveTextContent("คุณใหม่ 18:00 กับ P'Aor");
    await userEvent.click(screen.getByRole('button', { name: 'ปิดแจ้งเตือน', hidden: true }));
    refresh();
    await waitFor(() => expect(asked.at(-1)).toBe('/alerts?after=11'));
    expect(screen.queryByText('นก ลงคิวใหม่')).not.toBeInTheDocument();
  });
});

describe('รายชื่อลูกค้า', () => {
  it('กดกรองสมาชิกแล้วเห็นเฉพาะสมาชิก กดทั้งหมดแล้วกลับมาครบ', async () => {
    const row = (id: string, name: string, tier: string) => ({ id, name, tier, phone: '', gender: 'F', age: null, country: '', notes: '', health: null, visits: 0, courses: [], last: null });
    const gold = row('1', 'คุณทอง', 'Gold Member'), guest = row('2', 'คุณจร', 'Walk-in Guest');
    renderApp('/reception/customers', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': { customers: [guest, gold], tiers: [] }, 'GET /customers?group=member': { customers: [gold], tiers: [] } });
    expect(await screen.findByText('คุณจร')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'สมาชิก' }));
    await waitFor(() => expect(screen.queryByText('คุณจร')).not.toBeInTheDocument());
    expect(screen.getByText('คุณทอง')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'สมาชิก' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'ทั้งหมด' }));
    expect(await screen.findByText('คุณจร')).toBeInTheDocument();
  });
});

describe('คอร์สของลูกค้า', () => {
  const course = { id: '7', package: 'นวดไทย 10 ครั้ง', remaining: 4, total: 10, expires: '2027-01-01', service_id: '1', service_name: 'Traditional Massage นวดแผนโบราณ', minutes: 60 };
  const known = { id: '1', name: 'คุณสมหวัง', tier: 'Gold Member', phone: '081-234-5678', gender: 'F', age: null, country: '', notes: '', health: null, visits: 3, courses: [course], last: null };
  it('ตารางคิวมีป้ายคอร์สเฉพาะงานที่ยังไม่จ่ายของลูกค้าที่มีคอร์ส', async () => {
    const jobs = [job({ customer: 'คุณมี' }), job({ id: '2', customer: 'คุณไม่มี', customer_id: '2', therapist_id: '2' }), job({ id: '3', customer: 'คุณจ่ายแล้ว', status: 'paid', pay_method: 'cash', net: 400, start_min: 700, end_min: 760 })];
    renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day({ jobs, courses: [{ ...course, customer_id: '1' }] }) });
    const card = async (name: string) => (await screen.findByText(name)).closest('button')!;
    expect(await card('คุณมี')).toHaveTextContent('คอร์ส เหลือ 4');
    expect(await card('คุณไม่มี')).not.toHaveTextContent('คอร์ส');
    expect(await card('คุณจ่ายแล้ว')).not.toHaveTextContent('คอร์ส');
  });
  it('พิมพ์เบอร์แล้วเจอลูกค้าเดิมพร้อมป้ายคอร์ส เลือกแล้วเติมชื่อให้', async () => {
    renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': { customers: [known], tiers: [] }, 'POST /preview': { hint: null, results: [], line: [], beds: [] } });
    await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิว/ }))[0]);
    const box = within(await dialog());
    await userEvent.type(box.getByLabelText(/เบอร์/), '0812');
    const option = await box.findByRole('button', { name: /คุณสมหวัง/ }, { timeout: 3000 });
    expect(option).toHaveTextContent('คอร์ส เหลือ 4');
    await userEvent.click(option);
    expect(box.getByRole('group', { name: 'ลูกค้าที่เลือก' })).toHaveTextContent(/คุณสมหวัง.*ลูกค้าเดิม.*คอร์ส เหลือ 4/);
    expect(box.getByLabelText(/เบอร์/)).toHaveValue('081-234-5678');
    expect(box.queryByRole('group', { name: 'เลือกลูกค้า' })).not.toBeInTheDocument();
    // เปลี่ยนใจ เบอร์ของคนเดิมต้องไม่ติดไปกับคนถัดไป
    await userEvent.click(box.getByRole('button', { name: /เปลี่ยนลูกค้า/ }));
    expect(box.getByLabelText(/ชื่อลูกค้า/)).toHaveFocus();
    expect(box.getByLabelText(/ชื่อลูกค้า/)).toHaveValue('');
    expect(box.getByLabelText(/เบอร์/)).toHaveValue('');
  });
  it('ชื่อใกล้เคียงลูกค้าเดิม ต้องเลือกก่อน เลือกเป็นลูกค้าใหม่แล้วไปต่อได้', async () => {
    const slot = { therapist: "P'Som", bed: 'เตียงไทย 1', start: 855, end: 915, price: 400, wait: 0 };
    const sent = renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': { customers: [known], tiers: [] }, 'POST /preview': { hint: null, results: [slot], line: [], beds: [] }, 'POST /jobs': { jobs: [{ customer: 'คุณสม', status: 'pend', therapist: "P'Som", start: 855 }] } });
    await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิว/ }))[0]);
    const box = within(await dialog()), next = () => box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ });
    await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'คุณสม');
    await userEvent.click(box.getByLabelText(/หมายเหตุ/));
    expect(box.queryByRole('group', { name: 'เลือกลูกค้า' })).not.toBeInTheDocument(); // แตะที่อื่นแล้วปิด
    await userEvent.click(next());
    expect(await box.findByText(/มีลูกค้าเดิมชื่อใกล้เคียง/)).toBeInTheDocument();
    await userEvent.click(await box.findByRole('button', { name: /เพิ่ม “คุณสม” เป็นลูกค้าใหม่/ }, { timeout: 3000 }));
    expect(box.getByRole('group', { name: 'ลูกค้าที่เลือก' })).toHaveTextContent(/คุณสม.*ลูกค้าใหม่/);
    await userEvent.click(next());
    await userEvent.click(await box.findByRole('button', { name: /ยืนยันลงคิว/ }));
    await waitFor(() => expect(sent.find((x) => x.path === '/jobs')).toBeTruthy());
    const [item] = sent.find((x) => x.path === '/jobs')!.body!.items as Record<string, unknown>[];
    expect(item.customer).toBe('คุณสม');
    expect(item.customerId).toBeUndefined();
  });
  it.each([[/คุณสมหวัง/, /คุณสมหวัง.*ลูกค้าเดิม/, '081-234-5678'], [/เพิ่ม “คุณสม” เป็นลูกค้าใหม่/, /คุณสม.*ลูกค้าใหม่/, '']])('Safari บน iPhone ย้ายโฟกัสไปที่หน้าต่างตอนแตะ ต้องยังเลือก %s ได้ และคำเตือนหายไป', async (option, chosen, phone) => {
    const slot = { therapist: "P'Som", bed: 'เตียงไทย 1', start: 855, end: 915, price: 400, wait: 0 };
    renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': { customers: [known], tiers: [] }, 'POST /preview': { hint: null, results: [slot], line: [], beds: [] } });
    await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิว/ }))[0]);
    const modal = await dialog(), box = within(modal);
    await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'คุณสม');
    await userEvent.click(box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ }));
    expect(await box.findByText(/มีลูกค้าเดิมชื่อใกล้เคียง/)).toBeInTheDocument();
    const button = await box.findByRole('button', { name: option }, { timeout: 3000 });
    // ปุ่มไม่รับโฟกัสจากการแตะ โฟกัสจึงไปที่ <dialog tabindex="-1"> ก่อนเกิด click
    fireEvent.pointerDown(button);
    act(() => modal.focus());
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(box.getByRole('group', { name: 'ลูกค้าที่เลือก' })).toHaveTextContent(chosen);
    expect(box.getByLabelText(/เบอร์/)).toHaveValue(phone);
    expect(box.queryByText(/มีลูกค้าเดิมชื่อใกล้เคียง/)).not.toBeInTheDocument();
  });
  it('Esc ปิดแค่รายชื่อ ฟอร์มยังอยู่', async () => {
    renderApp('/reception/queue', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /customers': { customers: [known], tiers: [] }, 'POST /preview': { hint: null, results: [], line: [], beds: [] } });
    await userEvent.click((await screen.findAllByRole('button', { name: /ลงคิว/ }))[0]);
    const box = within(await dialog());
    await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'คุณสม');
    expect(await box.findByRole('button', { name: /คุณสมหวัง/ }, { timeout: 3000 })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(box.queryByRole('group', { name: 'เลือกลูกค้า' })).not.toBeInTheDocument();
    expect(box.getByLabelText(/ชื่อลูกค้า/)).toHaveValue('คุณสม');
  });
  it('เก็บเงิน: ตัดได้เฉพาะคอร์สที่ตรงโปรแกรมและเวลา คอร์สอื่นบอกว่าใช้ไม่ได้', async () => {
    const other = { ...course, id: '8', package: 'นวดเท้า 30 นาที', service_id: '2', service_name: 'Foot Massage นวดเท้า', minutes: 30 };
    renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [job()], courses: [course, other].map((c) => ({ ...c, customer_id: '1' })) }) });
    await userEvent.click((await screen.findAllByRole('button', { name: /เก็บเงิน/ }))[0]);
    const box = within(await dialog());
    expect(box.getAllByRole('radio', { name: /ตัดคอร์ส/ })).toHaveLength(1);
    expect(box.getByRole('radio', { name: /ตัดคอร์ส.*นวดไทย 10 ครั้ง/ })).toBeInTheDocument();
    expect(box.getByText(/ใช้กับงานนี้ไม่ได้/)).toHaveTextContent('นวดเท้า 30 นาที (เหลือ 4)');
  });
  it('ขายคอร์ส: ต้องเลือกโปรแกรม ราคามาจากเมนู แก้เองได้', async () => {
    const sent = renderApp('/owner/courses', { 'GET /me': OWNER, 'GET /day': day(), 'GET /courses': { courses: [], promotions: [], log: [], tiers: [] }, 'GET /customers': { customers: [], tiers: [] }, 'POST /courses': { total: 5 } });
    await userEvent.click(await screen.findByRole('button', { name: /ขายคอร์สใหม่/ }));
    const box = within(await dialog()), price = () => box.getByLabelText(/ราคาคอร์ส/);
    await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'คุณใหม่');
    await userEvent.type(price(), '1');
    await userEvent.click(box.getByRole('button', { name: /สร้างคอร์ส/ }));
    expect(await box.findByText('เลือกโปรแกรมของคอร์ส')).toBeInTheDocument();
    await userEvent.click(box.getByRole('radio', { name: /นวดแผนโบราณ/ }));
    expect(price()).toHaveValue(4000);
    await userEvent.clear(box.getByLabelText(/จำนวนครั้ง/));
    await userEvent.type(box.getByLabelText(/จำนวนครั้ง/), '5');
    expect(price()).toHaveValue(2000);
    await userEvent.clear(price());
    expect(price()).toHaveValue(null);
    await userEvent.type(price(), '1800');
    expect(box.getByText(/ลดให้ลูกค้า ฿200/)).toBeInTheDocument();
    await userEvent.click(box.getByRole('button', { name: /สร้างคอร์ส/ }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({ serviceId: '1', total: 5, price: 1800 });
    expect(sent[0].body).not.toHaveProperty('package');
  });
  it('หน้าคอร์ส: Reception เห็นข้อมูลแต่ไม่มีปุ่มแก้ เจ้าของร้านมี', async () => {
    const data = { courses: [{ ...course, customer: 'คุณสมหวัง', phone: '', tier: 'Gold Member', price: 3000, pay_method: 'cash' }], promotions: day().promotions, log: [], tiers: [] };
    renderApp('/reception/courses', { 'GET /me': RECEPTION, 'GET /day': day(), 'GET /courses': data });
    expect(await screen.findByText('คุณสมหวัง')).toBeInTheDocument();
    expect(screen.getByText('Gold Member 10%')).toBeInTheDocument();
    const buttons = () => within(document.querySelector('main')!).queryAllByRole('button').length;
    expect(buttons()).toBe(0);
    cleanup();
    renderApp('/owner/courses', { 'GET /me': OWNER, 'GET /day': day(), 'GET /courses': data });
    expect(await screen.findByRole('button', { name: /ขายคอร์สใหม่/ })).toBeInTheDocument();
    expect(buttons()).toBe(7);
  });
});

describe('ลงงานย้อนหลัง', () => {
  const past = { 'GET /me': OWNER, 'GET /day': day({ day: '2026-12-14' }), 'GET /accounts': accounts({ day: '2026-12-14' }), 'GET /customers': { customers: [], tiers: [] } };
  const open = async (answers = {}) => {
    const sent = renderApp('/owner/accounts/today?day=2026-12-14', { ...past, 'POST /jobs/past': { net: 400, method: 'cash' }, ...answers });
    await userEvent.click(await screen.findByRole('button', { name: /ลงงานย้อนหลัง/ }));
    const box = within(await dialog());
    await userEvent.type(box.getByLabelText(/ชื่อลูกค้า/), 'คุณเน็ตล่ม');
    await userEvent.click(await box.findByRole('button', { name: /เป็นลูกค้าใหม่/ }));
    await userEvent.click(box.getByRole('radio', { name: /นวดแผนโบราณ/ }));
    await userEvent.click(box.getByRole('button', { name: /เวลาเริ่ม/ }));
    await userEvent.selectOptions(box.getByLabelText(/หมอนวด/), '1');
    return { sent, box };
  };
  it('ส่งวันที่นวดจริงพร้อมการรับเงิน และต้องเลือกช่องทางก่อน', async () => {
    const { sent, box } = await open();
    await userEvent.click(box.getByRole('button', { name: /บันทึก ฿400/ }));
    expect(await box.findByText('เลือกช่องทางรับเงินก่อน')).toBeInTheDocument();
    expect(sent).toEqual([]);
    await userEvent.click(box.getByRole('radio', { name: 'เงินสด' }));
    await userEvent.click(box.getByRole('button', { name: /บันทึก ฿400/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toMatchObject([{ path: '/jobs/past', body: { day: '2026-12-14', customer: 'คุณเน็ตล่ม', serviceId: '1', start: 660, therapistId: '1', method: 'cash' } }]);
  });
  it('ระบบเตือนว่าซ้ำ กดยืนยันอีกครั้งจึงส่งว่าตั้งใจ', async () => {
    const { sent, box } = await open({ 'POST /jobs/past': (s: { body?: { allowDuplicate?: boolean } }) => (s.body?.allowDuplicate ? { net: 400, method: 'cash' } : new Response(JSON.stringify({ error: 'มีคิวอยู่แล้ว', code: 'DUPLICATE' }), { status: 409 })) });
    await userEvent.click(box.getByRole('radio', { name: 'เงินสด' }));
    await userEvent.click(box.getByRole('button', { name: /บันทึก ฿400/ }));
    await userEvent.click(await box.findByRole('button', { name: /ยืนยันลงซ้ำ/ }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[1].body).toMatchObject({ allowDuplicate: true });
  });
  it('วันที่ปิดยอดแล้วไม่มีปุ่ม', async () => {
    renderApp('/owner/accounts/today?day=2026-12-14', { ...past, 'GET /accounts': accounts({ day: '2026-12-14', closing: { expected: {}, counted: {}, diff: 0, note: '', closed_at: '2026-12-14T14:00:00Z', closed_by: 'แม่' } as never }) });
    expect(await screen.findByTestId('profit')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ลงงานย้อนหลัง/ })).not.toBeInTheDocument();
  });
});

it('รายละเอียดงาน: กรอกข้อมูลสุขภาพเองได้ ไม่มีช่องแนบรูป', async () => {
  renderApp('/reception/payments', { 'GET /me': RECEPTION, 'GET /day': day({ jobs: [job({ customer: 'คุณทดสอบ', health: null, status: 'pend' })] }) });
  await userEvent.click(await screen.findByText('คุณทดสอบ'));
  const box = within(await dialog());
  expect(box.queryByText(/แนบรูป/)).not.toBeInTheDocument();
  await userEvent.click(box.getByRole('button', { name: 'กรอกข้อมูลสุขภาพ' }));
  expect(await within(await dialog()).findByRole('group', { name: /ข้อมูลสุขภาพ/ })).toBeInTheDocument();
});
