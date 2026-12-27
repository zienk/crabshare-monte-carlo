import { expect, test, type Locator, type Page } from '@playwright/test';
import { evaluate } from '../src/engine/batch';
import { defaultScenario } from '../src/engine/defaults';
import { modeInputs } from '../src/engine/draws';
import { runBlock } from '../src/engine/simulate';
import { expectNoSidewaysScroll, open, rangeField } from './helpers';

const WORKER = /assets\/worker-.*\.js/;
const ANSWERS = /settlement-golden-.*\.json/;
const meat = defaultScenario('meat');

/** The part of the page under a heading. */
const part = (page: Page, title: string): Locator =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
/** A line of the overview, by the name that leads to its part. */
const check = (page: Page, name: string): Locator => page.getByRole('listitem').filter({ has: page.getByRole('button', { name, exact: true }) });
const PYTHON = 'Một chương trình viết riêng có ra cùng số không';
const CONCLUSION = 'Chạy lại theo cách khác thì kết luận có đổi không';
const PARITY = 'Chia tiền có giống code C# của CrabShare không';
const dong = (value: number) => `${value < 0 ? '−' : ''}${String(Math.abs(value)).replace(/\B(?=(\d{3})+$)/g, '.')} đ`;
/** The header of a group of steps, with the result of the group. */
const group = (page: Page, title: string) => part(page, 'Giải một lô từng bước').locator('summary').filter({ hasText: title });
const investorOf = (page: Page) => group(page, 'Tiền của mỗi bên');

test.describe.configure({ timeout: 90_000 });

test('every check runs in the browser and gives its result', async ({ page }) => {
  const errors = await open(page, '#/tin-cay');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Đang kiểm phép tính, dự báo thì chưa');
  await expect(page.getByText('hiện chưa có lô nào')).toBeInViewport();
  await expect(check(page, PARITY)).toContainText('3.000 ca, 0 ca lệch');
  await expect(check(page, CONCLUSION)).toContainText('không đổi ở cả 7 lần chạy lại', { timeout: 30_000 });
  await expect(check(page, PYTHON)).toContainText('84 số, 0 số vượt ngưỡng', { timeout: 60_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Phép tính đã được kiểm, dự báo thì chưa');
  await expect(check(page, 'Các ca cực đoan có ra đúng không')).toContainText('4 ca, 0 ca sai');
  await expect(part(page, 'So với code C# của CrabShare')).toContainText('2a0dd2bf');
  await expect(part(page, 'So với code C# của CrabShare')).toContainText('3.000 lô ngẫu nhiên, 0 lô lệch');
  await expect(part(page, 'So với bản Python viết riêng')).toContainText('Có 7 số bằng 0 ở cả hai bên');
  await expect(page.getByText('Giá 340.000 đ/kg do nhóm suy ra từ bảng, bài không nêu')).toBeVisible();
  await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/NaN|undefined|Infinity|ROI|lợi suất|cam kết lợi nhuận|lợi nhuận kỳ vọng/);
  expect(errors).toEqual([]);
});

test('the answers of the C# code are read only when this page opens', async ({ page }) => {
  let asked = 0;
  page.on('request', (request) => ANSWERS.test(request.url()) && asked++);
  await open(page, '#/lo');
  await expect(page.locator('h1').first()).toContainText('lô bị lỗ');
  expect(asked).toBe(0);
  await page.getByRole('link', { name: 'Độ tin cậy' }).click();
  await expect(check(page, PARITY)).toContainText('0 ca lệch');
  expect(asked).toBe(1);
});

test('a conclusion that changes is named, with both verdicts', async ({ page }) => {
  // Roe crab at prices where the batch only just pays, so that a wider spread turns it into a loss.
  await open(page, '#/lo');
  await page.getByText('Cua gạch', { exact: true }).first().click();
  await rangeField(page, 'Giá bán chào', 'Cao').fill('800000');
  await rangeField(page, 'Giá bán chào', 'Thường gặp').fill('495000');
  await page.getByText('Cua thịt', { exact: true }).first().click();
  await page.getByRole('link', { name: 'Độ tin cậy' }).click();
  await expect(check(page, CONCLUSION)).toContainText('không đổi ở cả 7 lần chạy lạiCua thịt: kết luận về từng bên giữ nguyên', { timeout: 30_000 });
  await page.getByText('Cua gạch', { exact: true }).first().click();
  // The result of meat crabs must not stand there as if it were that of the roe crabs.
  await expect(check(page, CONCLUSION)).toContainText('đang tính…');
  await expect(check(page, CONCLUSION)).toContainText('có đổi ở 1 trên 7 lần chạy lạiCua gạch: cả ba bên cộng lại từ “Ổn” sang “Không ổn”', {
    timeout: 30_000,
  });
  const conclusion = part(page, 'Kết luận có đổi không?');
  await expect(conclusion).toContainText('Khi số ngẫu nhiên rải rộng hơn, kết luận về cả ba bên cộng lại đổi từ “Ổn” sang “Không ổn”.');
  await expect(conclusion.getByRole('row')).toHaveCount(9);
  await expect(conclusion.getByRole('row', { name: /^Số ngẫu nhiên rải rộng hơn/ })).toContainText('đang dùng là Ổn');
});

test('the worked batch ends with the numbers of the engine, and batch 7 is always the same', async ({ page }) => {
  await open(page, '#/tin-cay');
  const worked = part(page, 'Giải một lô từng bước');
  await expect(investorOf(page)).toContainText(dong(evaluate(meat, modeInputs(meat)).investor));

  const block = runBlock(meat, 1, 0, 8, false).investor;
  await worked.getByText('Lô ngẫu nhiên', { exact: true }).click();
  await expect(worked.getByLabel('Lô số')).toHaveValue('7');
  await expect(investorOf(page)).toContainText(dong(block[6]));
  await expect(worked.getByRole('row', { name: /^Cộng lại/ })).toContainText(dong(block[6]));
  const first = await worked.innerText();

  await worked.getByRole('button', { name: 'Lô sau' }).click();
  await expect(investorOf(page)).toContainText(dong(block[7]));
  await worked.getByLabel('Lô số').fill('7');
  await expect(investorOf(page)).toContainText(dong(block[6]));
  await worked.getByLabel('Lô số').blur();
  expect(await worked.innerText()).toBe(first);

  // A number outside the run is refused, and the batch stays.
  await worked.getByLabel('Lô số').fill('100001');
  await expect(worked.getByRole('alert')).toContainText('Nhập số nguyên từ 1 đến 100.000');
  await expect(investorOf(page)).toContainText(dong(block[6]));
});

test('every step shows its words, its numbers and its result', async ({ page }) => {
  await open(page, '#/tin-cay');
  const worked = part(page, 'Giải một lô từng bước');
  await group(page, 'Bán cua').click();
  const sold = worked.getByRole('listitem').filter({ hasText: 'Tiền từ người đặt trước' }).first();
  await expect(sold).toContainText('số cua × khối lượng mỗi con × giá');
  await expect(sold).toContainText('30 con × 0,2159 kg × 270.000 đ');
  await expect(sold).toContainText('1.748.790 đ');
});

test('a name in the overview leads to its part', async ({ page }) => {
  await open(page, '#/tin-cay');
  await page.getByRole('button', { name: 'Công thức tiền bán có hợp với một nghiên cứu không' }).click();
  await expect(page.getByRole('heading', { name: 'Đối chiếu một nghiên cứu ở Cà Mau' })).toBeInViewport();
  await expect(page).toHaveURL(/#\/tin-cay$/);
});

test('when the C# answers cannot be read, the page says so and can try again', async ({ page }) => {
  await page.route(ANSWERS, (route) => route.abort());
  await open(page, '#/tin-cay');
  const parity = part(page, 'So với code C# của CrabShare');
  await expect(parity.getByRole('alert')).toContainText('Không đọc được tệp đáp án của code C#');
  await expect(check(page, PARITY)).toContainText('chưa tính được');
  await expect(parity).not.toContainText('0 ca');
  await page.unroute(ANSWERS);
  await parity.getByRole('button', { name: 'Thử lại' }).click();
  await expect(check(page, PARITY)).toContainText('3.000 ca, 0 ca lệch');
  await expect(parity.getByRole('alert')).toHaveCount(0);
});

test('one đồng of difference from the C# answers turns the page into a warning', async ({ page }) => {
  await page.route(ANSWERS, async (route) => {
    const response = await route.fetch();
    const file = await response.json();
    file.cases[6].result.lines[0].profitShare += 1;
    await route.fulfill({ response, json: file });
  });
  await open(page, '#/tin-cay');
  await expect(check(page, PARITY)).toContainText('3.000 ca, 1 ca lệch');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Có phép kiểm không đạt, chưa nên tin kết quả');
  await expect(part(page, 'So với code C# của CrabShare').getByRole('alert')).toContainText('đầu tiên là ca số 7');
});

test('a failure of the calculation is said once, and trying again brings every check', async ({ page }) => {
  await page.route(WORKER, (route) => route.abort());
  await open(page, '#/tin-cay');
  await expect(page.getByRole('alert')).toContainText('Không khởi động được phần tính toán');
  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(check(page, CONCLUSION)).toContainText('chưa tính được');
  await expect(check(page, PYTHON)).toContainText('chưa tính được');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Chưa kiểm xong phép tính');
  await page.unroute(WORKER);
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(check(page, CONCLUSION)).toContainText('không đổi', { timeout: 30_000 });
  await expect(check(page, PYTHON)).toContainText('0 số vượt ngưỡng', { timeout: 60_000 });
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('results arrive, and are replaced, without moving the page', async ({ page }) => {
  await open(page, '#/tin-cay');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const moved: number[] = [];
    Object.assign(window, { moved });
    new PerformanceObserver((list) =>
      (list.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]).forEach((entry) => moved.push(entry.value)),
    ).observe({ type: 'layout-shift' });
  });
  await expect(check(page, CONCLUSION)).toContainText('không đổi', { timeout: 30_000 });
  await page.getByText('Cua gạch', { exact: true }).first().click();
  // The old table stays until the new one is complete.
  const conclusion = part(page, 'Kết luận có đổi không?');
  await expect(conclusion.getByRole('row')).toHaveCount(9);
  await expect(conclusion).not.toContainText('Đang tính…');
  await expect(check(page, CONCLUSION)).toContainText('Cua gạch: kết luận về từng bên giữ nguyên', { timeout: 30_000 });
  const moved = await page.evaluate(() => (window as unknown as { moved: number[] }).moved);
  expect(Math.max(0, ...moved)).toBeLessThan(0.02);
});

test('on a phone nothing scrolls sideways and the main columns are in sight', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '#/tin-cay');
  await expect(check(page, PYTHON)).toContainText('84 số', { timeout: 60_000 });
  await expectNoSidewaysScroll(page);
  for (const [title, column] of [
    ['So với bản Python viết riêng', 'Ngưỡng cho phép'],
    ['Đối chiếu một nghiên cứu ở Cà Mau', 'Lệch'],
    ['Giải một lô từng bước', 'Lời hoặc lỗ'],
    ['Thử các ca cực đoan', 'Kết quả'],
    ['Khi có lô thật thì so thế nào?', 'Mức cao'],
  ]) {
    const box = await part(page, title).getByRole('columnheader', { name: column }).first().boundingBox();
    expect(box!.x + box!.width, `${title}: ${column}`).toBeLessThanOrEqual(390);
  }
});
