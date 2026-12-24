// หนึ่งวันของร้าน: Reception รับลูกค้า เก็บเงิน แล้วเจ้าของร้านปิดยอด ทำต่อเนื่องกันบนฐานข้อมูลเดียว
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { session } from './helpers';

test.describe.configure({ mode: 'serial' });
const WALKIN = 'คุณวอล์คอิน', BOOKED = 'คุณจองไว้';

test('Reception: ลูกค้า Walk-in กรอกฟอร์ม → ระบบจัดหมอและเตียง → เริ่มนวด', async ({ page }) => {
  await session(page, 'reception');
  await page.goto('/reception/queue');
  await page.getByRole('button', { name: /รับลูกค้า Walk-in/ }).click();
  const box = page.getByRole('dialog');
  await box.getByLabel(/ชื่อลูกค้า/).fill(WALKIN);
  await box.getByLabel('เพศลูกค้า').selectOption('M');
  await box.getByText('นวดเท้า', { exact: true }).click();
  await box.locator('b').getByText('30 นาที', { exact: true }).click();
  await box.getByLabel('ตั้งครรภ์').check();
  await box.getByRole('radio', { name: 'ยินยอม', exact: true }).check();
  await expect(box.getByTestId('health-status')).toContainText('มีข้อควรระวัง 1 ข้อ');
  // แตะปุ่มรัวๆ ต้องหยุดที่หน้าสรุป ยังไม่บันทึก
  await box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก ฿200/ }).dblclick();
  const summary = box.getByRole('region', { name: `สรุปของ ${WALKIN}` });
  for (const text of ['นวดเท้า', '30 นาที', "P'In", 'ตั้งครรภ์', '฿200']) await expect(summary).toContainText(text);
  await page.waitForTimeout(400);
  await expect(summary).toBeVisible();
  // กลับไปแก้ ข้อมูลเดิมยังอยู่ครบ
  await box.getByRole('button', { name: 'กลับไปแก้ไข' }).click();
  await expect(box.getByLabel(/ชื่อลูกค้า/)).toHaveValue(WALKIN);
  await expect(box.getByLabel('ตั้งครรภ์')).toBeChecked();
  await box.getByLabel('หมายเหตุ').fill('เบามือ');
  await box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ }).click();
  await expect(summary).toContainText('เบามือ');
  await box.getByRole('button', { name: /ยืนยันบันทึก Walk-in ฿200/ }).click();
  await expect(page.getByRole('status')).toContainText(`${WALKIN} เริ่มนวดกับ P'In แล้ว`);
  await expect(page.locator('main')).toContainText(WALKIN);
});

test('Reception: ลงคิวล่วงหน้า → เช็คอิน บันทึกว่ามาถึงแล้ว', async ({ page }) => {
  await session(page, 'reception');
  await page.goto('/reception/payments');
  await page.getByRole('button', { name: /ลงคิวล่วงหน้า/ }).click();
  const box = page.getByRole('dialog');
  await box.getByLabel(/ชื่อลูกค้า/).fill(BOOKED);
  await box.getByRole('button', { name: /^เวลาเริ่ม/ }).click();
  // หมุนวงล้อเหมือนใช้นิ้วปัด แล้วหยุดที่เลขที่ต้องการ
  const spin = (name: string, index: number) => box.getByRole('spinbutton', { name }).evaluate((el, i) => { el.scrollTop = i * 40; }, index);
  await spin('เวลาเริ่ม ชั่วโมง', 18 - 14); // วันนี้เริ่มที่ 14:15
  await expect(box.getByRole('button', { name: /^เวลาเริ่ม .*18:/ })).toBeVisible();
  await spin('เวลาเริ่ม นาที', 0);
  await expect(box.getByRole('button', { name: /^เวลาเริ่ม .*18:00 น\./ })).toBeVisible();
  await box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ }).click();
  await expect(box.getByRole('region', { name: `สรุปของ ${BOOKED}` })).toContainText('18:00–19:00');
  await box.getByRole('button', { name: /ยืนยันลงคิว ฿/ }).click();
  await expect(page.getByRole('status')).toContainText('ลงคิวแล้ว');
  await expect(page.getByRole('status')).toContainText(`${BOOKED} 18:00`);
  const row = page.locator('main .rows > *', { hasText: BOOKED });
  await row.getByRole('button', { name: 'เช็คอิน' }).click();
  await box.getByText('ไม่มีข้อควรระวัง', { exact: true }).click();
  await box.getByRole('button', { name: /มาถึงแล้ว/ }).click();
  await expect(row).toContainText('มาถึงแล้ว');
});

test('Reception: เก็บเงิน และแก้ช่องทางที่กดผิดเองได้', async ({ page }) => {
  await session(page, 'reception');
  await page.goto('/reception/payments');
  const row = page.locator('main .rows > *', { hasText: WALKIN });
  await row.getByRole('button', { name: /^เก็บเงิน/ }).click();
  const box = page.getByRole('dialog');
  await expect(box.getByTestId('total')).toHaveText('฿200');
  await box.getByText('เงินสด', { exact: true }).click();
  await box.getByRole('button', { name: 'ยืนยันรับชำระ' }).click();
  await expect(row).toContainText('จ่ายแล้ว');
  await row.getByRole('button').first().click();
  await box.getByRole('button', { name: /แก้ช่องทาง/ }).click();
  await box.getByRole('button', { name: 'PromptPay' }).click();
  await expect(row).toContainText('PromptPay');
});

test('เจ้าของร้าน: เงินที่ Reception เก็บขึ้นบัญชีทันที และบันทึกรายจ่ายได้', async ({ page }) => {
  await session(page, 'owner');
  await page.goto('/owner/accounts/today');
  await expect(page.getByTestId('profit')).toHaveText('฿538'); // 418 + 200 − ค่ามือ 80
  await page.getByRole('button', { name: 'จ่ายเงิน', exact: true }).click();
  const box = page.getByRole('dialog');
  await box.getByText('ซักรีด', { exact: true }).click();
  await box.getByLabel(/จำนวนเงิน/).fill('38');
  await box.getByText('เงินสด', { exact: true }).click();
  await box.getByRole('button', { name: 'บันทึก ฿38', exact: true }).click();
  await expect(page.getByTestId('profit')).toHaveText('฿500');
});

test('เจ้าของร้าน: ปิดยอด 4 ขั้น เงินขาดบันทึกไว้ แล้วเปิดยอดกลับมาแก้ได้', async ({ page }) => {
  await session(page, 'owner');
  await page.goto('/owner/accounts/close');
  const box = page.getByRole('dialog'), main = page.locator('main'), step = (n: number) => page.getByRole('button', { name: new RegExp(`^${n}\\.`) });

  // 1 เก็บเงินให้ครบ: งานที่นวดอยู่เก็บเงิน งานที่จองไว้กดไม่มา
  await expect(step(1)).toHaveAttribute('aria-current', 'step');
  for (let left = 3; left > 0; left--) {
    await main.getByRole('button', { name: /^เก็บเงิน/ }).first().click();
    await box.getByText('เงินสด', { exact: true }).click();
    await box.getByRole('button', { name: 'ยืนยันรับชำระ' }).click();
    await expect(main.getByRole('button', { name: /^เก็บเงิน/ })).toHaveCount(left - 1);
  }
  for (let left = 3; left > 0; left--) {
    await main.getByRole('button', { name: /^ไม่มา/ }).first().click();
    await box.locator('.btn').last().click();
    await expect(main.getByRole('button', { name: /^ไม่มา/ })).toHaveCount(left - 1);
  }
  await expect(main).toContainText('เก็บครบทุกงานแล้ว');
  // 2 รายจ่าย
  await page.getByRole('button', { name: /ต่อไป: เช็ครายจ่าย/ }).click();
  await page.getByRole('button', { name: /กดเมื่อเช็คบิลครบ/ }).click();
  await page.getByRole('button', { name: /ต่อไป: จ่ายค่ามือ/ }).click();
  // 3 ค่ามือทุกคน
  for (let left = 4; left > 0; left--) {
    await main.getByRole('button', { name: /^จ่าย P'/ }).first().click();
    await box.getByRole('button', { name: /โอน PromptPay แล้ว/ }).click();
    await expect(main.getByRole('button', { name: /^จ่าย P'/ })).toHaveCount(left - 1);
  }
  await page.getByRole('button', { name: /ต่อไป: นับเงิน/ }).click();
  // 4 นับเงิน: เงินสดขาด 20 บาท ช่องอื่นตรง
  for (const m of ['PromptPay', 'บัตร']) await main.getByRole('button', { name: `${m} นับได้เท่าที่ควรมี` }).click();
  await main.getByRole('button', { name: 'เงินสด นับได้เท่าที่ควรมี' }).click();
  const cash = page.getByLabel('ยอดนับจริง เงินสด'), all = Number(await cash.inputValue());
  await cash.fill(String(all - 20));
  await expect(main).toContainText('ขาด ฿20');
  await page.getByRole('button', { name: 'ปิดยอดพร้อมส่วนต่าง' }).click();
  await box.getByRole('button', { name: 'ปิดยอด', exact: true }).click();
  await expect(main).toContainText('เงินสดขาด ฿20');

  // ปิดแล้ว Reception แก้อะไรไม่ได้ จนกว่าจะเปิดยอด
  expect((await page.request.post('/api/expenses', { data: { day: '2026-12-15', title: 'x', category: 'x', amount: 1, method: 'cash' } })).status()).toBe(409);
  await page.getByRole('button', { name: 'เปิดยอดเพื่อแก้' }).click();
  await box.getByRole('button', { name: 'เปิดยอด', exact: true }).click();
  await step(4).click();
  await expect(cash).toHaveValue(String(all - 20)); // ยอดที่นับไว้ไม่หาย
});

test('เจ้าของร้าน: ดาวน์โหลด Excel และดูประวัติว่าใครทำอะไร', async ({ page }) => {
  await session(page, 'owner');
  await page.goto('/owner/accounts/reports?report=jobs&range=today');
  await expect(page.locator('tbody')).toContainText(WALKIN);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ดาวน์โหลด Excel' }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.xlsx$/);
  expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe('PK');
  await page.goto('/owner/activity?kind=money');
  await expect(page.locator('main')).toContainText(`แก้การรับเงิน ${WALKIN}`);
  await expect(page.locator('main')).toContainText('เปิดยอดเพื่อแก้');
});

test('เจ้าของร้านแก้ราคาและเพิ่มโปรแกรม → Reception เห็นราคาใหม่ทันที', async ({ page }) => {
  await session(page, 'owner');
  await page.goto('/owner/programs');
  const box = page.getByRole('dialog');
  await page.getByRole('article', { name: 'นวดเท้า', exact: true }).getByRole('button', { name: 'แก้ไข' }).click();
  await box.getByLabel('ราคา แบบที่ 1').fill('220');
  await box.getByRole('button', { name: 'บันทึก' }).click();
  await expect(page.getByRole('article', { name: 'นวดเท้า', exact: true })).toContainText('฿220');
  await page.getByRole('button', { name: 'เพิ่มโปรแกรม' }).click();
  await box.getByLabel(/ชื่อไทย/).fill('นวดหินร้อน');
  await box.getByLabel(/ชื่ออังกฤษ/).fill('Hot Stone');
  await box.getByLabel('ราคา แบบที่ 1').fill('900');
  await box.getByRole('button', { name: 'บันทึก' }).click();
  await expect(page.getByRole('article', { name: 'นวดหินร้อน' })).toContainText('฿900');
  await page.goto('/owner/activity?kind=admin');
  await expect(page.locator('main')).toContainText('30 นาที ฿200 → ฿220');

  await session(page, 'reception');
  await page.goto('/reception/queue');
  await page.getByRole('button', { name: /รับลูกค้า Walk-in/ }).click();
  await box.getByText('นวดหินร้อน', { exact: true }).click();
  await expect(box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ })).toContainText('฿900');
  await box.getByText('นวดเท้า', { exact: true }).click();
  await box.locator('b').getByText('30 นาที', { exact: true }).click();
  await expect(box.getByRole('button', { name: /ตรวจสอบก่อนบันทึก/ })).toContainText('฿220');
});

// อยู่ท้ายไฟล์นี้ เพราะค่ามือค้างของวันเก่าจะไปขึ้นในขั้นจ่ายค่ามือของเทสต์ปิดยอด แต่ละขนาดจอใช้คนละวัน
for (const [name, width, height, day] of [['มือถือ', 375, 812, '2026-09-07'], ['iPad ตั้ง', 820, 1180, '2026-09-08']] as const)
  test(`${name}: เจ้าของร้านลงงานย้อนหลัง เงินขึ้นในวันที่นวดจริง`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await session(page, 'owner');
    await page.goto(`/owner/accounts/today?day=${day}`);
    await expect(page.getByTestId('profit')).toHaveText('฿0');
    await page.getByRole('button', { name: 'ลงงานย้อนหลัง' }).click();
    const box = page.getByRole('dialog');
    await box.getByLabel(/ชื่อลูกค้า/).fill(`เน็ตล่ม ${day}`);
    await box.getByRole('button', { name: /เป็นลูกค้าใหม่/ }).click();
    await box.getByText('นวดแผนโบราณ', { exact: true }).click();
    await box.getByText('60 นาที', { exact: true }).click();
    await box.getByRole('button', { name: /เวลาเริ่ม/ }).click();
    await box.getByRole('button', { name: 'เสร็จ', exact: true }).click();
    await box.getByLabel(/หมอนวด/).selectOption({ index: 1 });
    await box.getByText('เงินสด', { exact: true }).click();
    expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth), 'หน้าต่างล้นจอ').toBeLessThanOrEqual(0);
    await box.getByRole('button', { name: 'บันทึก ฿400' }).click();
    await expect(box).toHaveCount(0);
    await expect(page.getByTestId('profit')).toHaveText('฿240'); // 400 − ค่ามือ 160
    await expect(page.locator('main')).toContainText(`เน็ตล่ม ${day}`);
    await page.goto('/owner/activity');
    await expect(page.getByText(`ลงงานย้อนหลัง เน็ตล่ม ${day}`).first()).toBeVisible();
  });
