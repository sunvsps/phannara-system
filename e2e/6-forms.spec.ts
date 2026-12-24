// ตัวกรองไม่หายเมื่อรีเฟรช และใช้งานด้วยคีย์บอร์ดได้
import { expect, test } from '@playwright/test';
import { session } from './helpers';

test('รีเฟรชหน้าลูกค้าแล้วคำค้นและตัวกรองยังอยู่ โดยชื่อไม่ไปอยู่ใน URL', async ({ page }) => {
  await session(page, 'reception');
  await page.goto('/reception/customers');
  await page.getByRole('button', { name: 'ลูกค้าทั่วไป' }).click();
  const box = page.getByRole('searchbox');
  await box.fill('คุณ');
  await expect.poll(() => page.evaluate(() => history.state?.usr?.text)).toBe('คุณ');
  await page.reload();
  await expect(box).toHaveValue('คุณ');
  await expect(page.getByRole('button', { name: 'ลูกค้าทั่วไป' })).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).search).toBe('?group=guest');
});

test('กด Tab ครั้งแรกเจอลิงก์ข้ามเมนู', async ({ page }) => {
  await session(page, 'reception');
  await page.goto('/reception/beds');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'ข้ามไปเนื้อหา' });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});
