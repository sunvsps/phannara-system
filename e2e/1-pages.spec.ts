import { expect, test } from '@playwright/test';
import { login, menu, session, title } from './helpers';

const PAGES = {
  reception: ['queue', 'beds', 'beds?view=day', 'payments', 'customers'],
  owner: ['accounts/today', 'accounts/close?step=1', 'accounts/close?step=4', 'accounts/close?day=2026-12-10', 'accounts/history', 'accounts/history?span=6', 'accounts/reports', 'accounts/reports?report=jobs', 'queue', 'beds', 'courses', 'customers', 'staff', 'activity'],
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
