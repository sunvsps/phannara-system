// ถ่ายภาพประกอบคู่มือจากหน้าจอจริงกับข้อมูลสาธิต ใช้เมื่อหน้าจอเปลี่ยน: npm run guide:shots
import { test, type Locator, type Page } from '@playwright/test';
import { session } from './helpers';

test.skip(!process.env.GUIDE_SHOTS, 'รันด้วย npm run guide:shots');
test.use({ viewport: { width: 480, height: 1000 }, deviceScaleFactor: 2 });

/** ตีกรอบแดงที่ปุ่มที่ต้องกด แล้วถ่ายเฉพาะส่วน area */
async function shot(page: Page, name: string, area: Locator, target?: Locator, height = 560, toTarget = false) {
  await page.evaluate(() => document.fonts.ready);
  await target?.evaluate((el) => { el.style.outline = '4px solid #D92D20'; el.style.outlineOffset = el.closest('[aria-label="เลือกลูกค้า"]') ? '-4px' : '3px'; });
  await (target ?? area).evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.addStyleTag({ content: '.nav, .toasts { display: none !important }' });
  await page.waitForTimeout(400);
  const a = (await area.boundingBox())!, t = target && (await target.boundingBox())!;
  // หน้าต่างเต็มจอมีที่ว่างใต้ปุ่ม ให้ภาพจบที่ปุ่ม
  if (toTarget) a.height = t!.y + t!.height + 8 - a.y;
  const top = Math.max(0, t ? Math.max(a.y, Math.min(t.y + t.height / 2 - height / 2, a.y + a.height - height)) : a.y);
  const x = Math.max(0, a.x - 8), y = Math.max(0, top - 8);
  await page.screenshot({ path: `docs/guide/${name}.jpg`, type: 'jpeg', quality: 72, clip: { x, y, width: Math.min(480 - x, a.width + 16), height: Math.min(1000 - y, a.y + a.height + 8 - y, height + 16) } });
}
const btn = (l: Page | Locator, name: string | RegExp) => l.getByRole('button', { name }).first();

test('Reception', async ({ page }) => {
  await session(page, 'reception');
  const main = page.locator('main'), box = page.getByRole('dialog');
  // ทุกคนในข้อมูลสาธิตมาถึงแล้ว จึงสมมติว่าหนึ่งคนยังไม่มา
  const without = (arrived: null | number) => page.route('**/api/day*', async (route) => {
    const response = await route.fetch(), d = await response.json(), t = d.therapists.find((x: { name: string }) => x.name === "P'Som");
    t.arrived = arrived;
    await route.fulfill({ response, json: { ...d, jobs: d.jobs.filter((j: { therapist_id: string }) => j.therapist_id !== t.id), ranking: d.ranking.map((r: { id: string }) => (r.id === t.id ? { ...r, n: 0, off: arrived === null } : r)) } });
  });
  await without(null);
  await page.goto('/reception/queue');
  await shot(page, 'arrive', main.getByRole('article', { name: "P'Som" }), btn(main.getByRole('article', { name: "P'Som" }), /ลงเวลาถึงร้าน/));
  await page.unroute('**/api/day*');
  await page.goto('/reception/queue');
  await shot(page, 'walkin', main.locator('section', { has: btn(page, /รับลูกค้า Walk-in/) }).first(), btn(main, /รับลูกค้า Walk-in/), 470);
  await shot(page, 'checkin', main.locator('section', { has: page.getByRole('heading', { name: /ต้องทำต่อไป/ }) }).first(), btn(main, /^เช็คอิน/), 380);
  await btn(main, /รับลูกค้า Walk-in/).click();
  await box.getByLabel(/ชื่อลูกค้า/).fill('คุณ');
  await box.getByText(/^ลูกค้าเดิม \d/).waitFor();
  await shot(page, 'customer', box, btn(box.getByRole('group', { name: 'เลือกลูกค้า' }), /./), 440);
  await page.goto('/reception/queue');
  await btn(main, /รับลูกค้า Walk-in/).click();
  await shot(page, 'health', box.getByRole('group', { name: /ข้อมูลสุขภาพ/ }));
  await page.goto('/reception/payments');
  await btn(main, /^เก็บเงิน/).click();
  await box.getByText('เงินสด', { exact: true }).click();
  await shot(page, 'collect', box, btn(box, 'ยืนยันรับชำระ'), 340, true);
  await without(640);
  await page.goto('/reception/timecard');
  const leave = btn(main, /ตอกออกงาน/);
  await shot(page, 'leave', main.locator('section, article, .card').filter({ has: page.getByRole('button', { name: /ตอกออกงาน/ }) }).first(), leave, 420);
});

test('เจ้าของร้าน', async ({ page }) => {
  await session(page, 'owner');
  const main = page.locator('main'), box = page.getByRole('dialog');
  await page.goto('/owner/accounts/today');
  await shot(page, 'profit', main.locator('section', { has: page.getByTestId('profit') }), page.getByTestId('profit'));
  const pay = btn(main, 'จ่ายเงิน');
  await pay.waitFor();
  await shot(page, 'past', pay.locator('..'), btn(main, 'ลงงานย้อนหลัง'));
  await pay.click();
  await box.getByText('ซักรีด', { exact: true }).click();
  await box.getByLabel(/จำนวนเงิน/).fill('200');
  await box.getByText('เงินสด', { exact: true }).click();
  await shot(page, 'expense', box, btn(box, /^บันทึก/), 640, true);
  for (const [n, name] of [[1, 'close1'], [3, 'close3'], [4, 'close4']] as const) {
    await page.goto(`/owner/accounts/close?step=${n}`);
    const area = main.locator('section').first();
    await area.waitFor();
    await shot(page, name, area, n === 1 ? btn(area, /^เก็บเงิน/) : n === 3 ? btn(area, /^จ่าย P'/) : undefined, 480);
  }
});
