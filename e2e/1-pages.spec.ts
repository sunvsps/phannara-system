import { expect, test } from '@playwright/test';
import { login, menu, session, title } from './helpers';

const PAGES = {
  reception: ['queue', 'beds', 'beds?view=day', 'timecard', 'payments', 'courses', 'customers'],
  owner: ['accounts/today', 'accounts/close?step=1', 'accounts/close?step=4', 'accounts/close?day=2026-12-10', 'accounts/history', 'accounts/history?span=6', 'accounts/reports', 'accounts/reports?report=jobs', 'queue', 'beds', 'timecard', 'programs', 'courses', 'customers', 'staff', 'activity'],
} as const;
for (const [name, width, height] of [['มือถือ', 375, 812], ['iPad ตั้ง', 820, 1180], ['iPad นอน', 1180, 820], ['คอม', 1440, 900]] as const)
  for (const role of ['reception', 'owner'] as const)
    test(`${name} ${role}: ทุกหน้าเปิดได้ ไม่ล้นจอ ไม่มี error`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.setViewportSize({ width, height });
      await session(page, role);
      for (const path of PAGES[role]) {
        await page.goto(`/${role}/${path}`);
        await expect(page.locator('main :is(section, article, .card)').first(), path).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} ล้นจอ`).toBeLessThanOrEqual(0);
      }
      for (const path of role === 'owner' ? ['/how-to-owner', '/how-to-reception'] : ['/how-to-reception']) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 2, name: /^1\. / }), path).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} ล้นจอ`).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });

test('แต่ละหน้ามี URL ของตัวเอง: เมนู รีเฟรช และปุ่มย้อนกลับใช้ได้', async ({ page }) => {
  await login(page, 'reception');
  await menu(page, 'ตารางเตียง');
  await expect(page).toHaveURL(/\/reception\/beds/);
  await page.reload();
  await title(page, 'ตารางเตียง');
  await page.goBack();
  await title(page, 'คิวหมอนวด');
  await page.goto('/owner/accounts/today');
  await expect(page).toHaveURL(/\/reception\/queue/); // ไม่ใช่หน้าของ Reception
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await expect(page).toHaveURL(/\/login/);
});

for (const [name, width] of [['iPad ตั้ง', 820], ['iPad นอน', 1180]] as const)
  test(`${name}: ตารางคิวมี 6 งาน เลื่อนดูงานได้ ชื่อหมอกับสถานะอยู่กับที่`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1600 });
    await session(page, 'reception');
    await page.route('**/api/day*', async (route) => {
      const response = await route.fetch(), d = await response.json();
      const j = d.jobs.find((x: { status: string }) => x.status === 'paid');
      await route.fulfill({ response, json: { ...d, jobs: [...[1, 2, 3].map((i) => ({ ...j, id: `copy-${i}` })), ...d.jobs] } });
    });
    await page.goto('/reception/queue');
    const row = page.getByRole('article', { name: "P'Som" }), scroller = page.getByRole('group', { name: /ตารางงาน/ });
    const left = async () => [await row.getByRole('heading').boundingBox(), width > 1000 ? await row.getByText(/กำลังนวดอยู่ ถึง/).last().boundingBox() : null].map((b) => b && Math.round(b.x));
    await scroller.evaluate((el) => { el.scrollLeft = 0; });
    const before = await left();
    await scroller.evaluate((el) => { el.scrollLeft = 9999; });
    expect(await scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(200);
    expect(await left()).toEqual(before);
    await expect(row.getByRole('button', { name: /กำลังนวด/ })).toBeInViewport({ ratio: 1 });
  });

test('คู่มือ: เบอร์ผู้ดูแลมาจากค่าตั้งของเซิร์ฟเวอร์ และกดโทรได้', async ({ page }) => {
  for (const role of ['reception', 'owner'] as const) {
    await session(page, role);
    await page.goto(`/how-to-${role}`);
    await page.getByRole('navigation', { name: 'สารบัญ' }).getByRole('link', { name: /ติดต่อใคร/ }).click();
    await expect(page.getByRole('link', { name: '000-000-0000' })).toHaveAttribute('href', 'tel:0000000000');
  }
});

test('คู่มือ: บน iPad สารบัญอยู่ด้านข้างตลอด กดแล้วเปิดหัวข้อที่พับไว้', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await session(page, 'owner');
  await page.goto('/how-to-owner');
  const toc = page.getByRole('navigation', { name: 'สารบัญ' }), topic = page.locator('#s7');
  await toc.getByRole('link', { name: /ขายคอร์ส/ }).click();
  await expect(topic).toHaveAttribute('open');
  await expect(topic).toBeInViewport();
  await expect(toc).toBeInViewport({ ratio: 0.9 });
});
