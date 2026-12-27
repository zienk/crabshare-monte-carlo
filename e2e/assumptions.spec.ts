import { expect, test, type Page } from '@playwright/test';
import { exportScenario } from '../src/state/files';
import { defaultState } from '../src/state/state';
import { expectNoSidewaysScroll, open, openFile, rangeField, savedFile } from './helpers';

const row = (page: Page, name: string) => page.getByRole('row', { name: new RegExp(`^${name}`) });
const kind = (page: Page, name: string) => page.getByRole('group', { name: 'Loại căn cứ' }).getByRole('button', { name: new RegExp(`^\\d+ ${name}$`) });
const dataRows = (page: Page) => page.locator('main .section:not(:has(figure)) tbody tr');

test('every number has its value, its kind and its links', async ({ page }) => {
  const errors = await open(page, '#/gia-dinh');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('19 trên 38 số là giả định');
  await expect(dataRows(page)).toHaveCount(38);
  const price = row(page, 'Giá bán chào');
  await expect(price).toContainText('160.000');
  await expect(price).toContainText('Có nguồn');
  await expect(price.getByRole('link')).toHaveCount(3);
  await expect(price.getByRole('link').first()).toHaveAttribute('href', /^https:/);
  await expect(page.getByText('Đã sửa', { exact: true })).toHaveCount(1); // the filter only
  await expect(page.locator('body')).not.toContainText('NaN');
  expect(errors).toEqual([]);
});

test('a changed number shows "Đã sửa" with its default and leaves the count of its source', async ({ page }) => {
  await open(page, '#/lo');
  await rangeField(page, 'Giá bán chào', 'Cao').fill('560000');
  await page.getByRole('link', { name: 'Giả định và nguồn' }).click();
  await expect(row(page, 'Giá bán chào')).toContainText('Đã sửa');
  await expect(row(page, 'Giá bán chào')).toContainText('Mặc định: 160.000 / 270.000 / 550.000 (có nguồn).');
  await expect(kind(page, 'Có nguồn')).toHaveText('4Có nguồn');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('19 trên 38 số là giả định, 1 số bạn đã sửa');
  await kind(page, 'Đã sửa').click();
  await expect(dataRows(page)).toHaveCount(1);
  await expect(row(page, 'Giá bán chào')).toBeVisible();
});

test('the filter shows one kind and explains it', async ({ page }) => {
  await open(page, '#/gia-dinh');
  await kind(page, 'Quy tắc CrabShare').click();
  await expect(kind(page, 'Quy tắc CrabShare')).toHaveAttribute('aria-pressed', 'true');
  await expect(dataRows(page)).toHaveCount(10);
  await expect(page.getByText('không phải số đo ngoài đời')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sự cố' })).toHaveCount(0);
  await expect(kind(page, 'Đã sửa')).toBeDisabled();
  await kind(page, 'Tất cả').click();
  await expect(dataRows(page)).toHaveCount(38);
});

test('the other crab type has its own numbers, and the file holds what is on the page', async ({ page }) => {
  await open(page, '#/gia-dinh');
  await page.getByText('Cua gạch', { exact: true }).click();
  await expect(row(page, 'Giá bán chào')).toContainText('550.000');
  // The filter does not cut the file.
  await kind(page, 'Có nguồn').click();
  const file = await savedFile(page, page.getByRole('button', { name: 'Tải bảng số' }));
  expect(file.name).toBe('gia-dinh-cua-gach.csv');
  expect(file.text).toContain('Giá bán chào;đ/kg;280000;550000;900000;Có nguồn');
  expect(file.text.trim().split('\r\n').length).toBeGreaterThan(40);
});

test('the weak points are one click away', async ({ page }) => {
  await open(page, '#/gia-dinh');
  await page.getByRole('button', { name: 'Xem những chỗ còn yếu' }).click();
  await expect(page.getByRole('heading', { name: 'Những chỗ còn yếu' })).toBeInViewport();
  await expect(page.getByText('Đây là số yếu nhất.')).toBeInViewport();
});

test('a phone shows every row without sideways scrolling, with long numbers too', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '#/gia-dinh');
  const state = defaultState();
  state.scenarios.meat.inputs.sellPrice = { low: 1_234_567, mode: 2_345_678, high: 4_999_999 };
  state.scenarios.meat.inputs.gainPerDayG.mode = 0.512345;
  await openFile(page, 'dai.json', exportScenario(state));
  await expect(row(page, 'Giá bán chào')).toContainText('2.345.678');
  await expectNoSidewaysScroll(page);
  await expect(row(page, 'Giá bán chào').getByText('Thường gặp', { exact: true })).toBeVisible();
});

test('prices that were found stand by month, each with its page and what became of it', async ({ page }) => {
  const errors = await open(page, '#/gia-dinh');
  await expect(page.getByRole('heading', { name: 'Giá thật ghi được theo từng tháng' })).toBeVisible();
  const chart = page.getByRole('group', { name: /^Giá bán mỗi kg từ 1\/2025 đến 12\/2026: \d+ lần ghi nhận/ });
  await expect(chart).toBeVisible();
  await chart.focus();
  await chart.press('ArrowRight');
  await expect(chart).toContainText('Tháng 1/2025');
  await page.locator('.section', { has: chart }).getByRole('button', { name: 'Xem bảng số' }).click();
  const table = page.getByRole('region', { name: /^Giá bán cua thịt: mọi giá đã tìm được/ });
  expect(await table.getByRole('row').count()).toBeGreaterThan(50);
  await expect(table.getByText('Không: hạng C, chỉ để đối chiếu').first()).toBeAttached();
  await expect(table.getByRole('link').first()).toHaveAttribute('href', /^https?:/);
  await expect(table.getByText('Không: chép lại bài khác').first()).toBeAttached();
  await page.getByRole('radiogroup', { name: 'Loại giá' }).getByText('Giá mua về nuôi').click();
  await expect(page.getByRole('group', { name: /^Giá mua về nuôi mỗi kg/ })).toBeVisible();
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});

test('every study and farm behind a number can be looked up', async ({ page }) => {
  const errors = await open(page, '#/gia-dinh');
  const chart = page.getByRole('group', { name: /^Tỷ lệ sống, %: 6 nguồn được dùng, \d+ nguồn chỉ để đối chiếu/ });
  await expect(chart).toBeVisible();
  await chart.focus();
  await chart.press('ArrowRight');
  await expect(chart).toContainText('Cà Mau, 2024: 54,3–95,8');
  const section = page.locator('.section', { has: chart });
  await section.getByRole('button', { name: 'Xem bảng số' }).click();
  const table = section.getByRole('region', { name: /^Tỷ lệ sống; Lúc cua chết/ });
  await expect(table.getByText('Không: số liệu nước ngoài').first()).toBeAttached();
  await expect(table.getByRole('link').first()).toHaveAttribute('href', /^https:/);
  await page.getByRole('radiogroup', { name: 'Số liệu' }).getByText('Chi phí').click();
  await expect(page.getByRole('group', { name: /^Giá một hộp, gồm máy lọc, đ: 10 nguồn được dùng/ })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  await expectNoSidewaysScroll(page);
  expect(errors).toEqual([]);
});
