import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { accounts, day, job } from '../test/fixtures';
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
    expect(sent).toEqual([{ method: 'POST', path: '/jobs/1/pay', body: { method: 'cash', promotionId: 3 } }]);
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
    await waitFor(() => expect(sent[0]?.body).toEqual({ health: known_health }));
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
