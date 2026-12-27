import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, open } from './helpers';

const headline = (page: Page) => page.locator('main h1');
const slider = (page: Page) => page.getByRole('slider', { name: 'Ngày' });
const rack = (page: Page) => page.getByRole('img', { name: /hộp nuôi vào ngày/ });
const choose = (page: Page, group: string, name: string) => page.getByRole('radiogroup', { name: group }).getByText(name, { exact: true }).click();

async function openDays(page: Page): Promise<string[]> {
  const errors = await open(page, '#/tung-ngay');
  await expect(headline(page)).toHaveText(/^Một lô phải bỏ ra .* trước khi có tiền bán cua$/);
  return errors;
}

/** Counts of the four states, as the picture says them. */
const counts = async (page: Page) => (await rack(page).getAttribute('aria-label'))!.match(/\d+ con/g)!.map((text) => parseInt(text));

test('opens finished, and every crab of the batch is sold or dead', async ({ page }) => {
  const errors = await openDays(page);
  const [growing, waiting, sold, dead] = await counts(page);
  expect([growing, waiting]).toEqual([0, 0]);
  expect(sold + dead).toBe(100);
  await expect(page.getByText(/^Lô này xong từ ngày \d+\. Bán được \d+ con/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('the slider goes back to stocking day and crabs only ever leave', async ({ page }) => {
  await openDays(page);
  await slider(page).fill('0');
  await expect(page.getByText(/^Thả 100 con, trả .* tiền cua\./)).toBeVisible();
  expect(await counts(page)).toEqual([100, 0, 0, 0]);
  let gone = 0;
  for (const day of ['5', '12', '20', '30', '40', '55']) {
    await slider(page).fill(day);
    const [, , sold, dead] = await counts(page);
    expect(sold + dead).toBeGreaterThanOrEqual(gone);
    gone = sold + dead;
  }
  expect(gone).toBe(100);
});

test('plays from the first day, stops when asked and goes on from there', async ({ page }) => {
  await openDays(page);
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect.poll(async () => Number(await slider(page).inputValue())).toBeGreaterThan(3);
  await page.getByRole('button', { name: 'Dừng', exact: true }).click();
  const at = Number(await slider(page).inputValue());
  expect(at).toBeLessThan(50);
  await page.waitForTimeout(400);
  expect(Number(await slider(page).inputValue())).toBe(at);
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect.poll(async () => Number(await slider(page).inputValue())).toBeGreaterThan(at);
});

test('a reader who asked for less motion sees whole days', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openDays(page);
  await page.getByRole('button', { name: 'Chạy', exact: true }).click();
  await expect.poll(async () => Number(await slider(page).inputValue()), { timeout: 5_000 }).toBeGreaterThanOrEqual(2);
  await page.getByRole('button', { name: 'Dừng', exact: true }).click();
});

test('each party has its own line, and the farmer page offers a remedy', async ({ page }) => {
  await openDays(page);
  await choose(page, 'Tiền của', 'Người nuôi');
  await expect(headline(page)).toHaveText(/người nuôi hết tiền mặt trước khi nhận đợt 2$|^Người nuôi đủ tiền mặt/);
  await expect(page.getByText(/Nếu CrabShare chuyển 80% ngay ở đợt 1 thay vì 50%/)).toBeVisible();
  await choose(page, 'Tiền của', 'Nhà đầu tư');
  await expect(headline(page)).toHaveText(/^Vốn của nhà đầu tư nằm trong lô khoảng \d+ ngày$/);
});

test('another batch can be chosen by name or on the chart', async ({ page }) => {
  await openDays(page);
  const story = page.getByText(/^Lô này xong từ ngày|^Bán xong|^Bán sớm|^Cua đã chết hết/);
  const middle = await story.innerText();
  await choose(page, 'Lô đang xem', 'Tệ nhất');
  await expect(story).not.toHaveText(middle);
  await choose(page, 'Lô đang xem', 'Tốt nhất');
  await expect(page.getByRole('radio', { name: 'Tốt nhất' })).toBeChecked();
});

for (const width of [375, 768, 1366, 1920]) {
  test(`fits a screen ${width} px wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await openDays(page);
    await expectNoSidewaysScroll(page);
  });
}
