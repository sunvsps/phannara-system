// สิ่งที่พลาดได้จริงหน้าร้าน: เน็ตหลุด ระบบเพิ่งอัปเดต และเผลอปิดฟอร์มที่กรอกค้างไว้
import { expect, test, type Page } from '@playwright/test';
import { menu, session, title } from './helpers';

const NAME = 'คุณกรอกค้าง';
async function walkin(page: Page) {
  await session(page, 'reception');
  await page.goto('/reception/beds');
  await menu(page, 'คิวหมอนวด');
  await page.getByRole('button', { name: /รับลูกค้า Walk-in/ }).click();
  return page.getByRole('dialog');
}

test('เครื่องหลุดจากอินเทอร์เน็ต ขึ้นแถบเตือนทันที และหายเมื่อกลับมา', async ({ page, context }) => {
  await session(page, 'reception');
  await page.goto('/reception/queue');
  await title(page, 'คิวหมอนวด');
  const banner = page.getByText('เชื่อมต่อระบบไม่ได้');
  await context.setOffline(true);
  await expect(banner).toBeVisible({ timeout: 2000 });
  await context.setOffline(false);
  await expect(banner).toBeHidden();
});

test('ไฟล์รุ่นเก่าหายไปหลังอัปเดต: มีปุ่มโหลดหน้าใหม่ เมนูยังใช้ได้ และโหลดแล้วกลับมาปกติ', async ({ page }) => {
  await session(page, 'owner');
  await page.goto('/owner/queue');
  await page.route('**/assets/StaffPage*', (r) => r.fulfill({ status: 404, json: {} }));
  await menu(page, 'รายชื่อพนักงาน');
  const reload = page.getByRole('button', { name: 'โหลดหน้าใหม่' });
  await expect(reload).toBeVisible();
  await menu(page, 'ตารางเตียง');
  await expect(reload).toBeHidden();
  await menu(page, 'รายชื่อพนักงาน');
  await page.unroute('**/assets/StaffPage*');
  await reload.click();
  await expect(page.locator('main :is(section, .card)').first()).toBeVisible();
  await expect(reload).toBeHidden();
});

test('ปิดฟอร์มที่กรอกค้างไว้ ต้องถามก่อน และข้อมูลยังอยู่ครบ', async ({ page }) => {
  const box = await walkin(page), name = box.getByLabel(/ชื่อลูกค้า/), ask = box.getByRole('alertdialog');
  await name.fill(NAME);
  await box.getByLabel('ตั้งครรภ์').check();
  await box.getByRole('button', { name: 'ปิด', exact: true }).click();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'กรอกต่อ' }).click();
  await expect(ask).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(ask).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape'); // กดรัวก็ต้องไม่หลุด
  await expect(name).toHaveValue(NAME);
  await expect(name).toBeVisible();
  await expect(box.getByLabel('ตั้งครรภ์')).toBeChecked();
  await page.goBack(); // ปัดย้อนกลับบน iPad
  await expect(ask).toBeVisible();
  await expect(name).toHaveValue(NAME);
  await ask.getByRole('button', { name: 'ทิ้งข้อมูล' }).click();
  await expect(box).toBeHidden();
});

test('รีเฟรชตอนกรอกค้างมีคำเตือน แต่ฟอร์มที่ยังไม่ได้กรอกปิดได้เลย', async ({ page }) => {
  let warned = 0;
  page.on('dialog', (d) => { warned += 1; void d.accept(); });
  const box = await walkin(page);
  await box.getByRole('button', { name: 'ปิด', exact: true }).click();
  await expect(box).toBeHidden();
  await page.reload();
  expect(warned).toBe(0);
  await page.getByRole('button', { name: /รับลูกค้า Walk-in/ }).click();
  await box.getByLabel(/ชื่อลูกค้า/).pressSequentially('ก');
  await page.reload();
  expect(warned).toBe(1);
});

test('ไฟล์หน้าเว็บส่งแบบบีบอัด', async ({ request }) => {
  const html = await (await request.get('/')).text(), js = html.match(/\/assets\/index-[^"]+\.js/)![0];
  const r = await request.get(js, { headers: { 'Accept-Encoding': 'br' } });
  expect(r.headers()['content-encoding']).toBe('br');
  expect(r.headers()['content-type']).toContain('javascript');
  expect(r.headers()['cache-control']).toContain('immutable');
});
