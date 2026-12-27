import { expect, test, type Page } from '@playwright/test';
import { expectNoSidewaysScroll, numberField, open, openFile, openMenu, panelToggle, rangeField, savedFile, savedState, wrongInput } from './helpers';

const TABS = [
  ['Một lô cua', '#/lo'],
  ['Từng ngày', '#/tung-ngay'],
  ['Có ổn không', '#/on-khong'],
  ['So sánh quy tắc', '#/quy-tac'],
  ['Cả nền tảng', '#/nen-tang'],
  ['Giả định và nguồn', '#/gia-dinh'],
  ['Độ tin cậy', '#/tin-cay'],
] as const;

const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name });

test('the seven tabs stand on one line and open their pages', async ({ page }) => {
  const errors = await open(page, '');
  expect(page.url()).toMatch(/#\/lo$/);
  const tops = await page.getByRole('navigation').getByRole('link').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().top));
  expect(tops).toHaveLength(7);
  expect(new Set(tops).size).toBe(1);
  for (const [name, hash] of TABS) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('navigation').locator('[aria-current]')).toHaveCount(1);
    await expect(page.locator('main h1').first()).toBeVisible();
    expect(page.url()).toContain(hash);
    await expectNoSidewaysScroll(page);
  }
  await expect(page).toHaveTitle('Mô phỏng CrabShare');
  expect(errors).toEqual([]);
});

test('an unknown address opens the first tab', async ({ page }) => {
  const errors = await open(page, '#/khong-co');
  await expect(tab(page, 'Một lô cua')).toHaveAttribute('aria-current', 'page');
  expect(page.url()).toMatch(/#\/lo$/);
  expect(errors).toEqual([]);
});

test('the presenter page has no top bar and no zones', async ({ page }) => {
  const errors = await open(page, '#/quy-tac');
  await page.getByRole('link', { name: 'Trình bày' }).click();
  await expect(page).toHaveURL(/#\/trinh-bay$/);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('complementary')).toHaveCount(0);
  await page.goBack();
  await expect(tab(page, 'So sánh quy tắc')).toHaveAttribute('aria-current', 'page');
  expect(errors).toEqual([]);
});

test('a page that fails says what to do and leaves the other pages alone', async ({ page }) => {
  await page.route(/assets\/viability-.*\.js/, (route) => route.abort());
  await open(page, '#/lo');
  await tab(page, 'Có ổn không').click();
  await expect(page.getByRole('alert')).toContainText('Hãy tải lại trang');
  await expect(page.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
  await tab(page, 'Độ tin cậy').click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('main h1').first()).toBeVisible();
});

test('an edit is marked, survives a reload and goes away with the reset of the panel', async ({ page }) => {
  await open(page, '#/lo');
  const price = rangeField(page, 'Giá bán chào', 'Thường gặp');
  const reset = page.getByRole('complementary').getByRole('button', { name: 'Đặt lại mặc định' });
  await expect(price).toHaveValue('270.000');
  await expect(reset).toBeDisabled();
  await price.fill('350000');
  await expect(page.getByRole('button', { name: 'Đã sửa, xem căn cứ của Giá bán chào' })).toBeVisible();
  await expect(page.getByText('1 số đã sửa')).toBeVisible();

  await page.reload();
  await expect(price).toHaveValue('350.000');
  await reset.click();
  await expect(price).toHaveValue('270.000');
  await expect(reset).toBeDisabled();
  await expect(reset).toBeFocused();
});

test('the reset of the menu covers every page and can be undone', async ({ page }) => {
  await open(page, '#/quy-tac');
  const fee = numberField(page, 'Phí nền tảng');
  await fee.fill('5');
  await expect(page.getByText('Đang dùng: 2%')).toBeVisible();
  await (await openMenu(page)).getByText('1.000.000').click();
  await expect(page.getByRole('button', { name: /^1\.000\.000 lô/ })).toBeVisible();

  await page.getByRole('dialog', { name: 'Trình đơn' }).getByRole('button', { name: /^Đặt lại mặc định/ }).click();
  await expect(fee).toHaveValue('2');
  expect(await savedState(page)).toMatchObject({ runs: 100_000, ruleB: { rules: { platformFeePct: 2 } } });

  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(fee).toHaveValue('5');
  expect(await savedState(page)).toMatchObject({ runs: 1_000_000, ruleB: { rules: { platformFeePct: 5 } } });
});

test('undo is offered only until the next change, which it would throw away', async ({ page }) => {
  await open(page, '#/quy-tac');
  await numberField(page, 'Phí nền tảng').fill('5');
  await (await openMenu(page)).getByRole('button', { name: /^Đặt lại mặc định/ }).click();
  const undo = page.getByRole('button', { name: 'Hoàn tác' });
  await expect(undo).toBeVisible();
  await numberField(page, 'Phần lời của người nuôi').fill('25');
  await expect(undo).toHaveCount(0);
});

test('a saved scenario file brings the numbers back', async ({ page }) => {
  await open(page, '#/lo');
  await page.getByText('Cua gạch', { exact: true }).click();
  await rangeField(page, 'Tỷ lệ sống', 'Thấp').fill('60');
  const { name, text } = await savedFile(page, (await openMenu(page)).getByRole('button', { name: /^Tải kịch bản/ }));
  expect(name).toMatch(/^kich-ban-crabshare-\d{4}-\d\d-\d\d\.json$/);

  await (await openMenu(page)).getByRole('button', { name: /^Đặt lại mặc định/ }).click();
  await expect(rangeField(page, 'Tỷ lệ sống', 'Thấp')).toHaveValue('54');
  await page.getByText('Cua thịt', { exact: true }).click();

  await openFile(page, 'nhom-4.json', text);
  await expect(page.getByText('Đã mở kịch bản từ tệp nhom-4.json.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Cua gạch' })).toBeChecked();
  await expect(rangeField(page, 'Tỷ lệ sống', 'Thấp')).toHaveValue('60');
});

test('a broken file is refused with a reason and changes nothing', async ({ page }) => {
  await open(page, '#/lo');
  const survival = rangeField(page, 'Tỷ lệ sống', 'Thấp');
  await survival.fill('60');
  const before = await savedState(page);

  await openFile(page, 'hong.json', '{"app": ');
  await expect(page.getByRole('alert')).toContainText('Tệp này không phải kịch bản');
  await expect(page.getByRole('alert')).toContainText('vẫn được giữ nguyên');

  const wrong = structuredClone(before);
  wrong.scenarios.roe.inputs.sellPrice.high = -1;
  await openFile(page, 'sai-so.json', JSON.stringify({ app: 'crabshare-monte-carlo', version: 1, state: wrong }));
  await expect(page.getByRole('alert')).toContainText('“Giá bán chào” của cua gạch');

  await expect(survival).toHaveValue('60');
  expect(await savedState(page)).toEqual(before);
  await page.getByRole('button', { name: 'Đóng thông báo' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a damaged saved state does not keep the app from opening', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crabshare-monte-carlo', '{"app":"crabshare-monte-carlo","version":1,"state":{}}'));
  const errors = await open(page, '#/lo');
  await expect(rangeField(page, 'Tỷ lệ sống', 'Thường gặp')).toHaveValue('84');
  await expect(page.getByText('Không đọc được các số đã nhập lần trước, nên mọi số đang ở mức mặc định.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the app opens and works when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  const errors = await open(page, '#/lo');
  await rangeField(page, 'Tỷ lệ sống', 'Thấp').fill('60');
  await expect(page.getByText('1 số đã sửa')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('a mistake keeps the last valid scenario', () => {
  test('text that is not a number', async ({ page }) => {
    const errors = await open(page, '#/lo');
    const price = rangeField(page, 'Giá bán chào', 'Cao');
    await price.fill('900.000');
    for (const text of ['', '-', '1.', 'abc']) {
      await price.fill(text);
      await expect(page.getByText(/^Nhập một số, ví dụ/)).toBeVisible();
      await expect(wrongInput(page)).toBeVisible();
      await expect(price).toHaveValue(text);
      await expect(price).toHaveAttribute('aria-invalid', 'true');
      expect((await savedState(page)).scenarios.meat.inputs.sellPrice.high).toBe(900_000);
    }
    await price.fill('910.000');
    await expect(wrongInput(page)).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('NaN');
    expect(errors).toEqual([]);
  });

  test('levels in the wrong order', async ({ page }) => {
    await open(page, '#/lo');
    const survival = rangeField(page, 'Tỷ lệ sống', 'Thường gặp');
    await survival.fill('50');
    await expect(page.getByText('Mức thường gặp phải nằm giữa mức thấp và mức cao.')).toBeVisible();
    await expect(page.getByText('1 ô nhập sai')).toBeVisible();
    await expect(wrongInput(page)).toBeVisible();
    expect((await savedState(page)).scenarios.meat.inputs.survivalPct.mode).toBe(84);

    // The other crab type has no mistake; coming back, the wrong number is still there to be corrected.
    await page.getByText('Cua gạch', { exact: true }).click();
    await expect(wrongInput(page)).toHaveCount(0);
    await page.getByText('Cua thịt', { exact: true }).click();
    await expect(survival).toHaveValue('50');
    await expect(wrongInput(page)).toBeVisible();
  });

  test('switching the crab type clears a box with text that is not a number', async ({ page }) => {
    await open(page, '#/lo');
    // The same number for both types, so only the revision can tell the box to show it again.
    await rangeField(page, 'Tỷ lệ sống', 'Thấp').fill('abc');
    await page.getByText('Cua gạch', { exact: true }).click();
    await expect(rangeField(page, 'Tỷ lệ sống', 'Thấp')).toHaveValue('54');
    await expect(wrongInput(page)).toHaveCount(0);
  });

  test('a rule out of its limits', async ({ page }) => {
    await open(page, '#/quy-tac');
    await numberField(page, 'Phí nền tảng').fill('50');
    await expect(page.getByText('Hãy nhập số từ 0 đến 20.')).toBeVisible();
    await expect(wrongInput(page)).toBeVisible();
    expect((await savedState(page)).ruleB.rules.platformFeePct).toBe(2);
  });

  test('a wrong seed', async ({ page }) => {
    await open(page, '#/lo');
    const seed = (await openMenu(page)).getByLabel('Số khởi đầu');
    await seed.fill('7');
    await seed.fill('-3');
    await expect(page.getByText('Hãy nhập số nguyên từ 0 đến 2.147.483.647.')).toBeVisible();
    expect((await savedState(page)).seed).toBe(7);
    await page.keyboard.press('Escape');
    await expect((await openMenu(page)).getByLabel('Số khởi đầu')).toHaveValue('7');
  });
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('every tab can be reached and nothing scrolls sideways', async ({ page }) => {
    const errors = await open(page, '#/lo');
    for (const [name] of TABS) {
      await tab(page, name).click();
      await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
      await expect(tab(page, name)).toBeInViewport({ ratio: 1 });
      await expect(page.locator('main h1').first()).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
    await openMenu(page);
    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });

  test('the inputs lie in a panel that opens and closes', async ({ page }) => {
    await open(page, '#/lo');
    const toggle = panelToggle(page);
    const survival = rangeField(page, 'Tỷ lệ sống', 'Thấp');
    await expect(survival).toBeHidden();
    await toggle.click();
    await expect(survival).toBeVisible();
    await page.getByText('Nâng cao').click();
    await expectNoSidewaysScroll(page);
    // From far down the list the panel can still be closed, and the page returns to it.
    await expect(toggle).toBeInViewport();
    await toggle.click();
    await expect(survival).toBeHidden();
    await expect(page.locator('main h1').first()).toBeInViewport();
  });
});
