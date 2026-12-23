import { expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { PASSWORD, sessionFile } from './settings';

export async function login(page: Page, username: 'owner' | 'reception') {
  await page.goto('/login');
  await page.getByLabel('ชื่อผู้ใช้').fill(username);
  await page.getByLabel('รหัสผ่าน').fill(PASSWORD);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await expect(page).toHaveURL(username === 'owner' ? /\/owner\/accounts\/today/ : /\/reception\/queue/);
}
/** ใช้ session ที่ล็อกอินไว้แล้วใน global-setup (ระบบจำกัดจำนวนครั้งที่ล็อกอินต่อนาที) */
export const session = async (page: Page, username: 'owner' | 'reception') => page.context().addCookies(JSON.parse(await readFile(sessionFile(username), 'utf8')).cookies);
export const menu = (page: Page, name: string) => page.getByRole('navigation', { name: 'เมนูหลัก', exact: true }).getByRole('link', { name }).click();
export const title = (page: Page, name: string) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
