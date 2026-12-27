import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, numberField, open, openMenu, panelToggle, rangeField, savedState, wrongInput } from './helpers';

const title = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 });
const quick = (page: Page, name: string) => page.getByRole('complementary').getByRole('button', { name, exact: true });
const table = (page: Page) => page.getByRole('main').getByRole('table').first();
const row = (page: Page, name: string) => table(page).getByRole('row', { name: new RegExp(`^${name}`) });
const chart = (page: Page, name: string) => page.getByRole('figure', { name }).getByRole('group');
// Amounts and party names hold fixed spaces, which a pattern does not take for a space by itself.
const words = (pattern: string) => new RegExp(pattern.replaceAll(' ', '\\s'));
const LOSSES = 'Số lô lỗ của nhà đầu tư';
const SAME = 'Hai bộ quy tắc đang giống nhau';

test('equal sets say so and show the rules in force', async ({ page }) => {
  const errors = await open(page, '#/quy-tac');
  await expect(title(page)).toHaveText(SAME);
  await expect(quick(page, 'Đưa B về giống A')).toBeDisabled();
  await expect(row(page, 'Chênh lệch trung bình').getByText('không đổi')).toHaveCount(3);
  await expect(row(page, 'Số lô lỗ trên 100').getByRole('cell')).toHaveText(['68', '68', '>99', '>99', '0', '0']);
  await expect(page.getByText('Hai bộ chạy trên cùng 100.000 lô cua thịt ngẫu nhiên.')).toBeVisible();
  // Without this, "0" for CrabShare would read as if it could never lose.
  await expect(page.getByText(words('Chưa trừ chi phí vận hành của CrabShare.'))).toBeVisible();
  await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a larger share for the farmer is paid by the investor', async ({ page }) => {
  const errors = await open(page, '#/quy-tac');
  await quick(page, 'Người nuôi 30%').click();
  await expect(title(page)).toHaveText('Người nuôi được lợi, nhà đầu tư chịu thiệt');
  await expect(quick(page, 'Người nuôi 30%')).toHaveAttribute('aria-pressed', 'true');
  await expect(numberField(page, 'Phần lời của người nuôi')).toHaveValue('30');
  await expect(page.getByText('Bộ B đổi phần lời của người nuôi từ 20% thành 30%.')).toBeVisible();
  await expect(row(page, 'Chênh lệch trung bình').getByRole('cell')).toHaveText([/^mất [\d.]+ đ$/, /^được thêm [\d.]+ đ$/, 'không đổi']);
  await expect(page.getByText('Cộng cả ba bên thì không đổi: tiền chỉ chuyển từ bên này sang bên kia.')).toBeVisible();

  // Typing the number by hand is the same choice; another one is not.
  await numberField(page, 'Phần lời của người nuôi').fill('29');
  await expect(quick(page, 'Người nuôi 30%')).toHaveAttribute('aria-pressed', 'false');
  await numberField(page, 'Phần lời của người nuôi').fill('30');
  await expect(quick(page, 'Người nuôi 30%')).toHaveAttribute('aria-pressed', 'true');

  await quick(page, 'Đưa B về giống A').click();
  await expect(quick(page, 'Đưa B về giống A')).toBeFocused();
  await expect(title(page)).toHaveText(SAME);
  await expect(numberField(page, 'Phần lời của người nuôi')).toHaveValue('20');
  expect(errors).toEqual([]);
});

test('each quick set changes one thing and names who pays', async ({ page }) => {
  await open(page, '#/quy-tac');
  await quick(page, 'Định mức sát thực tế').click();
  await expect(title(page)).toHaveText('Người nuôi được lợi, nhà đầu tư chịu thiệt');
  await expect(numberField(page, 'Giá thức ăn dự toán')).toHaveValue('33.000');
  await expect(numberField(page, 'Tiền điện nước dự toán')).toHaveValue('563');
  await expect(page.getByText('hệ thống trả 704 đ tiền thức ăn và điện nước ở bộ A, 897 đ ở bộ B')).toBeVisible();
  await expect(page.getByText(words('Dù được thêm, người nuôi vẫn lỗ ở (hơn )?\\d+ trên 100 lô'))).toBeVisible();

  await quick(page, 'Phí nền tảng 5%').click();
  await expect(title(page)).toHaveText('CrabShare được lợi, nhà đầu tư và người nuôi chịu thiệt');
  await expect(numberField(page, 'Giá thức ăn dự toán')).toHaveValue('35.000');

  await quick(page, 'Không nhận đặt trước').click();
  await expect(title(page)).toHaveText('Cả ba bên cùng chịu thiệt');
  await expect(page.getByText(words('Cộng cả ba bên thì mỗi lô mất trung bình [\\d.]+ đ, vì đổi phần đặt trước'))).toBeVisible();

  await quick(page, 'Dừng nuôi khi còn 50%').click();
  await expect(page.getByText(words('Cộng cả ba bên thì mỗi lô được thêm trung bình [\\d.]+ đ, vì đổi mốc dừng nuôi sớm'))).toBeVisible();
  await expect(quick(page, 'Không nhận đặt trước')).toHaveAttribute('aria-pressed', 'false');

  // Set B is kept for the other crab type, which has other results.
  await page.getByText('Cua gạch', { exact: true }).click();
  await expect(page.getByText('Hai bộ chạy trên cùng 100.000 lô cua gạch ngẫu nhiên.')).toBeVisible();
  await expect(quick(page, 'Dừng nuôi khi còn 50%')).toHaveAttribute('aria-pressed', 'true');
});

test('a rule out of its limits keeps the old table', async ({ page }) => {
  await open(page, '#/quy-tac');
  await quick(page, 'Phí nền tảng 5%').click();
  await expect(title(page)).toHaveText(/^CrabShare được lợi/);
  const before = await table(page).innerText();

  const fee = numberField(page, 'Phí nền tảng');
  for (const [text, message] of [['50', 'Hãy nhập số từ 0 đến 20.'], ['abc', /^Nhập một số, ví dụ/]] as const) {
    await fee.fill(text);
    await expect(page.getByText(message)).toBeVisible();
    await expect(wrongInput(page)).toBeVisible();
    expect(await table(page).innerText()).toBe(before);
    expect((await savedState(page)).ruleB.rules.platformFeePct).toBe(5);
  }
  await expect(page.locator('body')).not.toContainText('NaN');

  await quick(page, 'Đưa B về giống A').click();
  await expect(fee).toHaveValue('2');
  await expect(wrongInput(page)).toHaveCount(0);
  await expect(title(page)).toHaveText(SAME);
});

test('the charts follow the number that is tried', async ({ page }) => {
  const errors = await open(page, '#/quy-tac');
  const main = page.getByRole('main');
  await expect(chart(page, LOSSES)).toHaveAttribute('aria-label', /theo phí nền tảng.* tại 0, .* tại 10\. Đang dùng: 2%\./);

  await main.getByRole('button', { name: 'Giá bán chào', exact: true }).click();
  await expect(chart(page, LOSSES)).toHaveAttribute('aria-label', /theo giá bán chào.* tại 160, .* tại 550\. Thường gặp: 270\.000 đ\/kg\./);
  await expect(main.getByText(words('^Giá bán chào từ 160.000 đ/kg tới 550.000 đ/kg: số lô lỗ của nhà đầu tư đi từ (100|hơn 99) tới 5 trên 100'))).toBeVisible();
  await page.getByRole('figure', { name: LOSSES }).getByRole('button', { name: 'Xem bảng số' }).click();
  await expect(page.getByRole('figure', { name: LOSSES }).getByRole('row')).toHaveCount(12);

  await main.getByRole('button', { name: 'Phần lời của người nuôi', exact: true }).click();
  await expect(main.getByText(words('nhà đầu tư lỗ ở 68 trên 100 lô ở cả 11 mức, vì quy tắc này chỉ chia phần lời'))).toBeVisible();
  await expect(page.getByRole('figure', { name: LOSSES }).getByRole('row', { name: /^20% \(đang dùng\)/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('a fixed number is explained instead of drawn', async ({ page }) => {
  await open(page, '#/lo');
  // From the outside in, so that the three levels are in order all the time.
  await rangeField(page, 'Giá bán chào', 'Thấp').fill('270000');
  await rangeField(page, 'Giá bán chào', 'Cao').fill('270000');
  await page.getByRole('link', { name: 'So sánh quy tắc' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Giá bán chào', exact: true }).click();
  await expect(page.getByText('Giá bán chào đang cố định ở 270.000 đ/kg, nên không có mức nào khác để thử.')).toBeVisible();
  await expect(page.getByRole('figure')).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Một lô cua' }).click();
  await expect(rangeField(page, 'Giá bán chào', 'Cao')).toHaveValue('270.000');
});

test('a value in force outside the tried range is told in words', async ({ page }) => {
  await open(page, '#/lo');
  await numberField(page, 'Phần đặt trước').fill('60');
  await page.getByRole('link', { name: 'So sánh quy tắc' }).click();
  // The pre-order share of set B stays, so the sets differ now.
  await expect(page.getByText('Bộ B đổi phần đặt trước từ 60% thành 30%.')).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Phần đặt trước', exact: true }).click();
  await expect(page.getByText('Mức đang dùng là 60%, nằm ngoài khoảng thử này.')).toBeVisible();
  await expect(chart(page, LOSSES)).toHaveAttribute('aria-label', /tại 50\.$/);
});

test('the old result stays in place while a new run works', async ({ page }) => {
  await open(page, '#/quy-tac');
  await expect(title(page)).toHaveText(SAME);
  await (await openMenu(page)).getByText('1.000.000').click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Hai bộ chạy trên cùng 1.000.000 lô')).toBeVisible({ timeout: 40_000 });
  const place = await table(page).boundingBox();

  await quick(page, 'Phí nền tảng 5%').click();
  const old = page.locator('main [aria-busy="true"]').filter({ has: page.getByRole('heading', { level: 1 }) });
  await expect(old).toBeVisible();
  await expect(title(page)).toHaveText(SAME);
  expect(await table(page).boundingBox()).toEqual(place);
  await expect(title(page)).toHaveText(/^CrabShare được lợi/, { timeout: 40_000 });
  await expect(old).toHaveCount(0);
});

test('a failed run says so, keeps the old result and can be tried again', async ({ page }) => {
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...message: [any]) {
      if ((window as { failing?: boolean }).failing) this.onerror?.(new ErrorEvent('error'));
      else send.apply(this, message);
    };
  });
  const failing = (value: boolean) => page.evaluate((v) => void Object.assign(window, { failing: v }), value);
  await open(page, '#/quy-tac');
  await expect(title(page)).toHaveText(SAME);
  await expect(page.getByRole('figure')).toHaveCount(2);

  await failing(true);
  await quick(page, 'Phí nền tảng 5%').click();
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('Phần tính toán dừng đột ngột.');
  await expect(alert).toContainText('Kết quả đang hiện là của lần chạy trước.');
  await expect(title(page)).toHaveText(SAME);

  await failing(false);
  await alert.getByRole('button', { name: 'Thử lại' }).click();
  await expect(title(page)).toHaveText(/^CrabShare được lợi/);
  await expect(alert).toHaveCount(0);
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('nothing scrolls sideways and every party has its own table', async ({ page }) => {
    const errors = await open(page, '#/quy-tac');
    await panelToggle(page).click();
    await quick(page, 'Định mức sát thực tế').click();
    await expectNoSidewaysScroll(page);
    await panelToggle(page).click();
    await expect(title(page)).toHaveText('Người nuôi được lợi, nhà đầu tư chịu thiệt');
    await expect(page.getByRole('main').getByRole('table')).toHaveCount(3);
    await expect(page.getByRole('figure')).toHaveCount(2);
    for (const name of ['Giá bán chào', 'Phần lời của người nuôi']) {
      await page.getByRole('main').getByRole('button', { name, exact: true }).click();
      await expect(page.getByRole('main').getByText(words(`^${name} từ`))).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
    // Nothing inside is cut off either.
    const cut = await page.getByRole('main').locator('td, th, p, h1, button').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().right > innerWidth).length);
    expect(cut).toBe(0);
    expect(errors).toEqual([]);
  });
});
