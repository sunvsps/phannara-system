import { expect, test } from '@playwright/test';
import { session } from './helpers';

for (const [name, width, height] of [['มือถือ', 375, 812], ['iPad นอน', 1180, 820]] as const)
  test(`${name}: กรองรายชื่อลูกค้าเป็นสมาชิกหรือลูกค้าทั่วไป`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await session(page, 'owner');
    await page.goto('/owner/customers');
    const filter = page.getByRole('group', { name: 'กรองตามกลุ่มลูกค้า' }), rows = page.locator('main .rows');
    await filter.getByRole('button', { name: 'สมาชิก' }).click();
    await expect(rows.getByText(/ Guest$/)).toHaveCount(0);
    await expect(rows.getByText(/ Member$/).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath('members.png') });
    await filter.getByRole('button', { name: 'ลูกค้าทั่วไป' }).click();
    await expect(rows.getByText(/ Member$/)).toHaveCount(0);
    await expect(rows.getByText(/ Guest$/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
