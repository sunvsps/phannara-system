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
    // 2-shop-day ที่รันพร้อมกันอาจเก็บเงินงานนี้ไปแล้ว ให้หน้านี้เห็นงานของลูกค้าที่มีคอร์สเป็นยังไม่จ่ายเสมอ
    await page.route('**/api/day*', async (route) => {
      const response = await route.fetch(), json = await response.json();
      for (const j of json.jobs) if (json.courses.some((c: { customer_id: string; service_id: string }) => c.customer_id === j.customer_id && c.service_id === j.service_id)) j.status = 'in';
      await route.fulfill({ response, json });
    });
    await page.goto('/reception/queue');
    const table = page.getByRole('region', { name: 'ตารางคิวหมอนวด' });
    await expect(table.getByText(/คอร์ส เหลือ/).first()).toBeVisible();
    await table.screenshot({ path: info.outputPath('queue.png') });
    await page.getByRole('button', { name: /ลงคิว/ }).first().click();
    const box = page.getByRole('dialog');
    // รายชื่อลอยทับฟอร์ม ช่องข้างล่างต้องไม่ขยับ
    await box.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished))); // รอหน้าต่างเปิดนิ่งก่อนวัด
    const program = box.getByText('โปรแกรมนวด').first(), before = await program.boundingBox();
    await box.getByLabel(/ชื่อลูกค้า/).fill('คุณ');
    const list = box.getByRole('group', { name: 'เลือกลูกค้า' });
    await expect(list.getByText(/ลูกค้าเดิม \d+ คน/)).toBeVisible();
    await expect(list.getByRole('button', { name: /เป็นลูกค้าใหม่/ })).toBeInViewport({ ratio: 1 });
    expect(await program.boundingBox()).toEqual(before);
    await page.screenshot({ path: info.outputPath('names.png') });
    // Esc ปิดแค่รายชื่อ ไม่ถามทิ้งข้อมูล
    await box.getByLabel(/ชื่อลูกค้า/).press('Escape');
    await expect(list).toHaveCount(0);
    await expect(box.getByRole('alertdialog')).toHaveCount(0);
    await box.getByLabel(/ชื่อลูกค้า/).fill('');
    await box.getByLabel(/เบอร์/).fill(phone.replace(/\D/g, '').slice(0, 9));
    const option = box.getByRole('button', { name: new RegExp(customer) }).first();
    await expect(option).toContainText('คอร์ส');
    await option.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('suggest.png') });
    await option.click();
    await expect(box.getByRole('group', { name: 'ลูกค้าที่เลือก' })).toContainText(customer);
    await page.screenshot({ path: info.outputPath('picked.png') });
  });
