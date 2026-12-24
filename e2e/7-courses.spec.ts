// Reception รู้ว่าลูกค้ามีคอร์สตั้งแต่ลงคิว และดูหน้าคอร์สได้อย่างเดียว
import { expect, test } from '@playwright/test';
import { session } from './helpers';

for (const [name, width, height] of [['มือถือ', 375, 812], ['iPad ตั้ง', 820, 1180]] as const)
  test(`${name}: ค้นลูกค้าจากเบอร์แล้วเห็นคอร์ส`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await session(page, 'reception');
    await page.goto('/reception/courses');
    const card = page.locator('main article').first();
    await expect(card).toBeVisible();
    await expect(page.locator('main').getByRole('button')).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('courses.png'), fullPage: true });
    const { courses } = await (await page.request.get('/api/courses')).json();
    const { customer, phone } = courses.find((c: { phone: string; remaining: number }) => c.phone.replace(/\D/g, '').length >= 9 && c.remaining > 0);
    await page.goto('/reception/queue');
    const table = page.getByRole('region', { name: 'ตารางคิวหมอนวด' });
    await expect(table.getByText(/คอร์ส เหลือ/).first()).toBeVisible();
    await table.screenshot({ path: info.outputPath('queue.png') });
    await page.getByRole('button', { name: /ลงคิว/ }).first().click();
    const box = page.getByRole('dialog');
    await box.getByLabel(/เบอร์/).fill(phone.replace(/\D/g, '').slice(0, 9));
    const option = box.getByRole('button', { name: new RegExp(customer) }).first();
    await expect(option).toContainText('คอร์ส');
    await option.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('suggest.png') });
    await option.click();
    await expect(box.getByLabel(/ชื่อลูกค้า/)).toHaveValue(customer);
    await expect(box.getByText(/ลูกค้าเดิม/)).toBeVisible();
    await page.screenshot({ path: info.outputPath('picked.png') });
  });
