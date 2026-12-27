import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, numberField, open, panelToggle, savedState, wrongInput } from './helpers';

const WORKER = /assets\/worker-.*\.js/;
const NEEDED = /^Với số đã nhập, (cần ít nhất \d+ lô mỗi tháng|100 lô mỗi tháng vẫn chưa đủ)$/;
// One run takes one to two seconds alone on the machine, and several times that beside other work.
const RUN = { timeout: 40_000 };

const headline = (page: Page) => page.locator('main h1');
const section = (page: Page, text: string | RegExp) => page.getByRole('heading', { level: 2, name: text });
const busy = (page: Page) => page.locator('main [aria-busy="true"]');
// By role, because the closed source note of the field holds the same words.
const example = (page: Page) => page.getByRole('paragraph').filter({ hasText: 'Số ví dụ, hãy thay bằng chi phí thật.' });
const cost = (page: Page) => numberField(page, 'Chi phí cố định mỗi tháng');

/** Opens the page and waits for its first result. */
async function openPlatform(page: Page): Promise<string[]> {
  const errors = await open(page, '#/nen-tang');
  await expect(headline(page)).toHaveText(NEEDED, RUN);
  return errors;
}

/** Types numbers and waits for the result that belongs to all of them. */
async function enter(page: Page, values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) await numberField(page, label).fill(value);
  await expect(busy(page).first()).toBeVisible();
  await expect(busy(page)).toHaveCount(0, RUN);
}

const needed = async (page: Page) => Number((await headline(page).innerText()).match(/ít nhất (\d+)/)![1]);

test('the first result is tied to the example cost and tells how the chosen plan ends', async ({ page }) => {
  const errors = await openPlatform(page);
  await expect(example(page)).toBeVisible();
  await expect(page.getByText('chỉ là số ví dụ, chưa phải chi phí thật')).toBeVisible();
  await expect(page.getByText('bù hết chi phí trong 90 trên 100 kịch bản')).toBeVisible();
  await expect(section(page, 'Mở 10 lô mỗi tháng: không kịch bản nào đủ bù chi phí')).toBeVisible();
  await expect(page.getByRole('group', { name: /^Số dư của CrabShare .* Đến tháng 12: mức giữa −/ })).toBeVisible();
  await expect(page.getByText(/tính vào tháng sau khi mở lô, nên các lô mở ở tháng 12 chưa có trong hình/)).toBeVisible();
  await expect(section(page, /^Chia vốn ra nhiều lô: khả năng lỗ giảm từ \d+ xuống \d+ trên 100$/)).toBeVisible();
  await expect(page.getByText(/giá cả tháng cùng giảm thì các lô thường cùng bị ảnh hưởng/)).toBeVisible();
  await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a higher fixed cost needs more batches, and a huge one more than 100', async ({ page }) => {
  const errors = await openPlatform(page);
  const before = await needed(page);
  await enter(page, { 'Chi phí cố định mỗi tháng': '12000000' });
  expect(await needed(page)).toBeGreaterThan(before);
  await expect(example(page)).toHaveCount(0);
  await expect(page.getByText('Chi phí cố định đang nhập là 12 triệu mỗi tháng.')).toBeVisible();

  await enter(page, { 'Chi phí cố định mỗi tháng': '500000000' });
  await expect(headline(page)).toHaveText('Với số đã nhập, 100 lô mỗi tháng vẫn chưa đủ');
  expect(errors).toEqual([]);
});

test('as many batches as needed pay the costs in 90 of 100 futures', async ({ page }) => {
  await openPlatform(page);
  const count = await needed(page);
  await enter(page, { 'Số lô mỗi tháng': String(count) });
  await expect(section(page, /: 9\d trên 100 kịch bản đủ bù chi phí$/)).toBeVisible();
  await enter(page, { 'Số lô mỗi tháng': String(count - 1) });
  await expect(section(page, /: [1-8]\d trên 100 kịch bản đủ bù chi phí$/)).toBeVisible();
});

test('a batch that costs more than it brings in: more batches do not help', async ({ page }) => {
  const errors = await openPlatform(page);
  await enter(page, { 'Chi phí mỗi lô cua thịt': '400000', 'Chi phí mỗi lô cua gạch': '400000' });
  await expect(headline(page)).toHaveText('Tính trung bình, mỗi lô thu không đủ bù chi phí, nên mở thêm lô cũng không giúp được');
  await expect(page.getByText(': giảm chi phí mỗi lô, tăng phí nền tảng')).toBeVisible();
  expect((await savedState(page)).scenarios.roe.platformCostPerBatch).toBe(400_000);

  await page.getByRole('button', { name: 'Đặt lại mặc định' }).click();
  await expect(headline(page)).toHaveText(NEEDED, RUN);
  await expect(numberField(page, 'Chi phí mỗi lô cua gạch')).toHaveValue('');
  expect(errors).toEqual([]);
});

test('with meat crab only, spreading money makes a loss more certain, and the page says so', async ({ page }) => {
  await openPlatform(page);
  await enter(page, { 'Phần lô cua gạch': '0' });
  await expect(section(page, /^Chia vốn ra nhiều lô: dễ lỗ hơn, từ \d+ lên \d+ trên 100$/)).toBeVisible();
  await expect(page.getByText('Phần lớn lô bị lỗ, nên góp vào càng nhiều lô thì càng chắc lỗ.')).toBeVisible();
});

test('both charts have their numbers in a table', async ({ page }) => {
  await openPlatform(page);
  for (const rows of [12, 7]) {
    await page.getByRole('button', { name: 'Xem bảng số' }).first().click();
    await expect(page.locator('main table:visible').last().locator('tbody tr')).toHaveCount(rows);
  }
  await expect(page.locator('main')).not.toContainText(/NaN|Infinity|undefined|null/);
});

test('a wrong number explains itself and keeps the result', async ({ page }) => {
  await openPlatform(page);
  const before = await page.locator('main .zones__content').innerText();
  for (const [value, message] of [
    ['abc', /^Nhập một số, ví dụ/],
    ['-5', 'Nhập từ 0 đến 10.000.000.000 đồng.'],
  ] as const) {
    await cost(page).fill(value);
    await expect(page.getByRole('complementary').getByText(message)).toBeVisible();
    await expect(wrongInput(page)).toBeVisible();
    await expect(busy(page)).toHaveCount(0);
    expect(await page.locator('main .zones__content').innerText()).toBe(before);
  }
  await cost(page).fill('10000000');
  await expect(wrongInput(page)).toHaveCount(0);
});

test('a mistake in the crab type that is not in view is also told', async ({ page }) => {
  await open(page, '#/lo');
  await page.getByText('Cua gạch', { exact: true }).click();
  await page.getByRole('group', { name: /^Giá bán chào/ }).getByLabel('Thấp').fill('999999');
  await page.getByText('Cua thịt', { exact: true }).click();
  await page.getByRole('link', { name: 'Cả nền tảng' }).click();
  await expect(page.getByText('Trang đó đang có ô nhập sai ở cua gạch.')).toBeVisible();
  await expect(wrongInput(page)).toBeVisible();
  await expect(headline(page)).toHaveText(NEEDED, RUN);
});

test('the old result stays, in place, until the new one is there', async ({ page }) => {
  await openPlatform(page);
  const main = page.locator('main .zones__content');
  const [before, height] = [await main.innerText(), await main.evaluate((el) => el.scrollHeight)];
  await numberField(page, 'Số lô mỗi tháng').fill('40');
  await expect(busy(page).first()).toBeVisible();
  expect([await main.innerText(), await main.evaluate((el) => el.scrollHeight)]).toEqual([before, height]);
  await expect(section(page, /^Mở 40 lô mỗi tháng/)).toBeVisible(RUN);
});

test('the first numbers do not move the page', async ({ page }) => {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(WORKER, async (route) => {
    await held;
    await route.continue();
  });
  await open(page, '#/nen-tang');
  await expect(headline(page)).toHaveText('Đang tính…');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const moved: number[] = [];
    Object.assign(window, { moved });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => moved.push(entry.startTime))).observe({ type: 'layout-shift' });
  });
  letGo();
  await expect(headline(page)).toHaveText(NEEDED, RUN);
  await expect(page.locator('main svg[data-chart]')).toHaveCount(2);
  expect(await page.evaluate(() => (window as unknown as { moved: number[] }).moved)).toEqual([]);
});

test('a failure of the calculation is said, and trying again works', async ({ page }) => {
  await page.route(WORKER, (route) => route.abort());
  await open(page, '#/nen-tang');
  await expect(page.getByRole('alert')).toContainText('Không khởi động được phần tính toán');
  await expect(headline(page)).toHaveText('Chưa có kết quả');
  await page.unroute(WORKER);
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(headline(page)).toHaveText(NEEDED, RUN);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('nothing makes the page scroll sideways, and the fields can be reached', async ({ page }) => {
    const errors = await openPlatform(page);
    await expectNoSidewaysScroll(page);
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Xem bảng số' }).first().click();
    await expectNoSidewaysScroll(page);
    await panelToggle(page).click();
    await page.getByText('Nâng cao').click();
    await expect(numberField(page, 'Dịch bệnh đến cùng lúc')).toBeVisible();
    await cost(page).fill('10000000000');
    await cost(page).blur();
    await expect(cost(page)).toHaveValue('10.000.000.000');
    // The whole amount is in view in its box.
    expect(await cost(page).evaluate((box: HTMLInputElement) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0);
    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
});
