// สองเครื่องพร้อมกัน: Reception ลงคิว จอเจ้าของร้านต้องเด้งบอกโดยไม่ต้องกดอะไร
import { expect, test } from '@playwright/test';
import { session } from './helpers';

test('Reception ลงคิวแล้วยกเลิก เจ้าของร้านเห็นแจ้งเตือนในหน้าบัญชี', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const NAME = 'คุณข้ามเครื่อง';
  await session(page, 'owner');
  const ready = page.waitForResponse(/\/api\/alerts$/);
  await page.goto('/owner/accounts/today');
  await ready;
  await expect(page.locator('main section').first()).toBeVisible();
  const desk = await browser.newContext(), other = await desk.newPage();
  await session(other, 'reception');
  // ใช้วันอื่น จะได้ไม่กระทบยอดของวันที่ชุดทดสอบอื่นกำลังปิด
  const { services } = await (await other.request.get('/api/day')).json();
  const booked = await other.request.post('/api/jobs', { data: { day: '2026-12-20', source: 'booking', items: [{ customer: NAME, gender: 'F', serviceId: services[0].id, start: 900 }] } });
  expect(booked.ok()).toBe(true);
  const status = page.getByRole('status');
  await expect(status).toContainText(`${NAME} 15:00`, { timeout: 20_000 }); // รอรอบดึงข้อมูลจริง 15 วินาที
  await other.request.post(`/api/jobs/${(await booked.json()).jobs[0].id}/cancel`, { data: {} });
  await expect(status).toContainText('ยกเลิกคิว', { timeout: 20_000 });
  await desk.close();
});
