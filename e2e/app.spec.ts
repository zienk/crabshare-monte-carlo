// What no page can show on its own: that the pages agree, and that the app keeps up with a quick hand.
import { expect, test, type Page } from '@playwright/test';
import { open, rangeField, savedState } from './helpers';

const TABS = ['Một lô cua', 'Từng ngày', 'Có ổn không', 'So sánh quy tắc', 'Cả nền tảng', 'Giả định và nguồn', 'Độ tin cậy'];
const LOSS = /^(Hơn |Chưa tới )?\d+ trên 100 lô bị lỗ$/;
/** Pages run many batches, and other work may fill the machine. */
const SLOW = { timeout: 45_000 };

const main = (page: Page) => page.getByRole('main');
const title = (page: Page) => main(page).getByRole('heading', { level: 1 });
const goTo = (page: Page, tab: string) => page.getByRole('navigation').getByRole('link', { name: tab, exact: true }).click();
const settled = (page: Page) => expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0, SLOW);

test.describe.configure({ timeout: 120_000 });

for (const crab of ['Cua thịt', 'Cua gạch']) {
  test(`every page tells the same chance of a loss: ${crab}`, async ({ page }) => {
    const errors = await open(page, '#/lo');
    await page.getByText(crab, { exact: true }).click();
    await expect(page.getByRole('radio', { name: crab, exact: true })).toBeChecked();
    await expect(title(page)).toHaveText(LOSS);
    await settled(page);
    const sentence = await title(page).innerText();
    const count = sentence.match(/\d+/)![0];

    await goTo(page, 'Có ổn không');
    await expect(main(page).locator('section').filter({ has: page.getByRole('heading', { name: 'Nhà đầu tư', exact: true }) }).last()).toContainText(sentence, SLOW);

    await goTo(page, 'So sánh quy tắc');
    const row = main(page).getByRole('row', { name: /^Số lô lỗ trên 100/ }).first();
    await expect(row.getByRole('cell').first()).toHaveText(count, SLOW);

    await goTo(page, 'Độ tin cậy');
    await expect(main(page).getByRole('row', { name: /^Đang dùng/ })).toContainText(`${count} lô lỗ`, SLOW);
    expect(errors).toEqual([]);
  });
}

test('every page fills with numbers, without an error', async ({ page }) => {
  const errors = await open(page, '#/lo');
  for (const tab of TABS) {
    await goTo(page, tab);
    await expect(page.getByRole('navigation').getByRole('link', { name: tab, exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(main(page).getByText('Đang tính…')).toHaveCount(0, SLOW);
    await settled(page);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(main(page)).not.toContainText(/NaN|undefined|Infinity|\bnull\b/);
  }
  expect(errors).toEqual([]);
});

test('leaving pages while they still work does no harm', async ({ page }) => {
  const errors = await open(page, '#/lo');
  await expect(title(page)).toHaveText(LOSS);
  const before = await title(page).innerText();
  for (const tab of [...TABS, ...TABS.toReversed()]) await goTo(page, tab);
  await expect(title(page)).toHaveText(before, SLOW);
  await settled(page);
  expect(errors).toEqual([]);
});

test('five quick edits end on the result of the last one', async ({ page }) => {
  await open(page, '#/lo');
  await expect(title(page)).toHaveText(LOSS);
  const survival = rangeField(page, 'Tỷ lệ sống', 'Thường gặp');
  const seen = new Set([await title(page).innerText()]);
  for (const value of ['60', '90', '65', '80', '70']) await survival.fill(value);
  await expect.poll(async () => (await savedState(page))?.scenarios.meat.inputs.survivalPct.mode).toBe(70);
  await settled(page);
  const after = await title(page).innerText();
  expect(seen.has(after)).toBe(false);
  // A fresh start has only the last value to go by.
  await page.reload();
  await expect(title(page)).toHaveText(LOSS);
  await settled(page);
  expect(await title(page).innerText()).toBe(after);
});
