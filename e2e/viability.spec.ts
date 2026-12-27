import { expect, test, type Locator, type Page } from '@playwright/test';
import { defaultScenario } from '../src/engine/defaults';
import type { Scenario } from '../src/engine/types';
import { allowancePerCrabDay, stressCell, type Verdict } from '../src/engine/viability';
import { expectNoSidewaysScroll, numberField, open, openFile, rangeField, savedState, wrongInput } from './helpers';

const PAGE = '#/on-khong';
const WORDS: Record<Verdict, string> = {
  ok: 'Ổn',
  shaky: 'Bấp bênh',
  bad: 'Không ổn',
  unclear: 'Chưa đủ rõ',
  missing: 'Chưa đủ số để kết luận',
};
/** The parts wait for each other, and other work may fill the machine. */
const SLOW = { timeout: 45_000 };

const main = (page: Page) => page.getByRole('main');
/** The part of the page under a heading. */
const part = (page: Page, name: string) => main(page).locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) }).last();
const party = (page: Page, name: string) => part(page, name);
const grid = (page: Page) => page.getByRole('grid');
const beside = (page: Page) => page.getByRole('table', { name: 'Quy tắc đang dùng bên cạnh bộ đang xem' });
const compareButton = (page: Page) => page.getByRole('button', { name: 'So sánh với quy tắc đang dùng' });

async function finished(page: Page): Promise<void> {
  await expect(main(page).getByText('Đang tính…')).toHaveCount(0, SLOW);
  await expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0, SLOW);
}
const chooseRoe = (page: Page) => page.getByText('Cua gạch', { exact: true }).click();

/** Opens a scenario file whose active crab type has these changes. The panel has no rules, so files bring them in. */
async function openChanged(page: Page, change: (s: Scenario) => Scenario): Promise<void> {
  const state = await savedState(page);
  state.scenarios[state.active] = change(state.scenarios[state.active]);
  await openFile(page, 'thu.json', JSON.stringify({ app: 'crabshare-monte-carlo', version: 1, state }));
  await expect(page.getByText('Đã mở kịch bản từ tệp thu.json.')).toBeVisible();
}

test('the verdict of the rules in force comes before any suggestion', async ({ page }) => {
  const errors = await open(page, PAGE);
  await expect(main(page).locator('h1')).toHaveText('Không ổn cho cả nhà đầu tư và người nuôi', SLOW);
  // Read at the moment the verdict appears: the suggestion is still being worked out.
  await expect(compareButton(page)).toHaveCount(0);
  await finished(page);
  const headings = await main(page).getByRole('heading', { level: 2 }).allTextContents();
  expect(headings).toEqual([
    'Từng bên hiện tại có ổn không?',
    'Vì sao ra kết quả này?',
    'Cải thiện được gì?',
    'Gặp tình huống xấu thì sao?',
    'Nên đi hỏi con số nào trước?',
  ]);
  await expect(compareButton(page)).toBeVisible();
  await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  await expect(main(page)).not.toContainText(/NaN|undefined|Infinity/);
  expect(errors).toEqual([]);
});

test('the verdicts of roe crab are those of the engine', async ({ page }) => {
  await open(page, PAGE);
  await chooseRoe(page);
  await expect(main(page).locator('h1')).toHaveText('Không ổn cho người nuôi, ổn cho nhà đầu tư', SLOW);
  const { verdict } = stressCell(defaultScenario('roe'), 'base', 1, 100_000);
  await expect(party(page, 'Người nuôi').getByText(WORDS[verdict.farmer], { exact: true })).toBeVisible();
  await expect(party(page, 'Nhà đầu tư').getByText(WORDS[verdict.investor], { exact: true })).toBeVisible();
  await expect(party(page, 'CrabShare').getByText('Chưa đủ số để kết luận')).toBeVisible();
  await expect(party(page, 'Người nuôi')).toContainText('Chỉ trừ tiền mặt phải chi');
});

test('costs that are not entered are named, and a running cost gives CrabShare a verdict', async ({ page }) => {
  await open(page, PAGE);
  await numberField(page, 'Tiền công chăm sóc').fill('');
  await numberField(page, 'Hao mòn máy móc').fill('');
  await expect(party(page, 'Người nuôi')).toContainText('Chưa tính công và máy móc, thực tế sẽ thấp hơn', SLOW);
  await expect(party(page, 'Người nuôi')).not.toContainText('Chỉ trừ tiền mặt phải chi');
  await page.getByText('Nâng cao', { exact: true }).click();
  await numberField(page, 'Chi phí CrabShare cho mỗi lô').fill('500000');
  await expect(party(page, 'CrabShare').getByText('Không ổn', { exact: true })).toBeVisible(SLOW);
  await expect(main(page).locator('h1')).toHaveText('Không ổn cho cả ba bên');
});

test("the farmer's share moves money between the parties and leaves the total as it is", async ({ page }) => {
  await open(page, PAGE);
  await chooseRoe(page);
  await finished(page);
  const total = part(page, 'Vì sao ra kết quả này?').getByRole('row', { name: /^Cả lô/ });
  const investor = part(page, 'Vì sao ra kết quả này?').getByRole('row', { name: /^Nhà đầu tư/ });
  const lost = part(page, 'Vì sao ra kết quả này?').getByText(/^\d+ trên 100 lô bị lỗ$/).first();
  const before = { total: await total.innerText(), lost: await lost.innerText(), investor: await investor.innerText() };
  await openChanged(page, (s) => ({ ...s, rules: { ...s.rules, baseSharePct: 30 } }));
  await expect(page.getByText('chia 30% phần lời').first()).toBeVisible(SLOW);
  await expect(investor).not.toHaveText(before.investor);
  expect(await total.innerText()).toBe(before.total);
  expect(await lost.innerText()).toBe(before.lost);
});

test('the grid marks the rules in force, and the fairest rules show both checks', async ({ page }) => {
  await open(page, PAGE);
  await finished(page);
  await expect(grid(page).getByRole('gridcell', { name: /^Trả mỗi con mỗi ngày 704\sđ, .* 20%: .*, đang dùng$/ })).toBeVisible();
  await expect(grid(page).getByRole('gridcell', { name: /, đang xem$/ })).toHaveAccessibleName(/1\.100\sđ, .* 20%/);
  await expect(beside(page).getByRole('columnheader')).toHaveText(['Kết quả', 'Đang dùng', 'Đang xem', 'Kiểm lại']);
  // The two checks use other batches, so they are near each other and hardly ever the same.
  const [, seen, checked] = await beside(page).getByRole('row', { name: /^Trung bình/ }).first().getByRole('cell').allTextContents();
  expect(seen).not.toBe('');
  expect(checked).not.toBe(seen);
  await page.getByRole('button', { name: 'Xem bảng số' }).last().click();
  await expect(page.getByRole('region', { name: /^Mọi bộ quy tắc đã chạy/ }).getByRole('row')).toHaveCount(67); // 65 tried, one in force, the head
});

test('any rules can be opened by keyboard, with the ones in force kept in view', async ({ page }) => {
  await open(page, PAGE);
  await finished(page);
  const opened = grid(page).getByRole('gridcell', { name: /, đang xem$/ });
  await opened.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(opened).toHaveAccessibleName(/1\.300\sđ/);
  await expect(page.getByRole('heading', { name: /^Đang xem: trả 1\.300\sđ, chia 20%$/ })).toBeInViewport();
  await expect(beside(page).getByRole('columnheader', { name: 'Đang dùng' })).toBeInViewport();
  await expect(beside(page).getByRole('columnheader', { name: 'Kiểm lại' })).toHaveCount(0);
  await expect(page.getByText(/^Người nuôi được thêm: trung bình từ lỗ/)).toBeVisible();
  await expect(page.getByText(/^Nhà đầu tư chịu thiệt: từ lỗ/)).toBeVisible();
  await page.getByRole('button', { name: 'Về bộ chia đều nhất' }).click();
  await expect(opened).toHaveAccessibleName(/1\.100\sđ/);
});

test('the opened rules go to the comparison page as set B, and can be taken back', async ({ page }) => {
  await open(page, PAGE);
  await chooseRoe(page);
  await finished(page);
  const before = (await savedState(page)).ruleB;
  await compareButton(page).click();
  await expect(page).toHaveURL(/#\/quy-tac$/);
  const { ruleB, scenarios } = await savedState(page);
  expect(ruleB.rules.baseSharePct).toBe(20);
  expect(allowancePerCrabDay({ ...scenarios.roe, rules: ruleB.rules })).toBeCloseTo(1_300, 6);
  expect(ruleB).toEqual({ rules: { ...scenarios.roe.rules, utilPerCrabDay: ruleB.rules.utilPerCrabDay }, preorderPct: scenarios.roe.preorderPct });
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  expect((await savedState(page)).ruleB).toEqual(before);
});

test('says so when the rules in force are already the fairest', async ({ page }) => {
  await open(page, PAGE);
  await chooseRoe(page);
  await finished(page);
  await openChanged(page, (s) => ({ ...s, rules: { ...s.rules, utilPerCrabDay: s.rules.utilPerCrabDay + 1_300 - allowancePerCrabDay(s) } }));
  await expect(page.getByText('Không bộ nào trong số đã thử chia rủi ro đều hơn quy tắc đang dùng.')).toBeVisible(SLOW);
  await finished(page);
  await expect(compareButton(page)).toHaveCount(0);
  await expect(page.getByText('Bộ chia đều rủi ro nhất', { exact: true })).toHaveCount(0); // no second set of rules in the bad cases
});

test('says so when the feed alone costs more than every amount tried', async ({ page }) => {
  await open(page, PAGE);
  await chooseRoe(page);
  await openChanged(page, (s) => ({ ...s, rules: { ...s.rules, feedPricePerKg: 200_000 } }));
  await expect(page.getByText(/^Không thử được bộ nào: riêng tiền thức ăn/)).toBeVisible(SLOW);
  await finished(page);
  await expect(grid(page)).toHaveCount(0);
  await expect(main(page)).not.toContainText(/NaN|undefined/);
});

test('needed levels stand beside the typical and the average value', async ({ page }) => {
  await open(page, PAGE);
  await finished(page);
  const row = (name: string): Locator => part(page, 'Mỗi con số phải tới mức nào thì cả lô hòa vốn?').getByRole('listitem').filter({ hasText: name });
  await expect(row('Giá bán đ/kg')).toContainText(/Thường gặp 330\.000.*Trung bình 342\.000.*Cần đạt từ khoảng 46\d\.000 trở lên/);
  await expect(row('Tỷ lệ sống')).toContainText('không đủ nếu chỉ đổi số này');
});

test('the bad cases explain why more deaths can help the farmer', async ({ page }) => {
  await open(page, PAGE);
  await finished(page);
  const stress = part(page, 'Gặp tình huống xấu thì sao?');
  await expect(stress.getByRole('row')).toHaveCount(8); // two heads, five cases, the reason
  await expect(stress.getByText(/^Chết nhiều hơn mà người nuôi lại khá hơn: .* Cua chết không ăn/)).toBeVisible();
});

test('identical batches, where every number is fixed, still give an answer', async ({ page }) => {
  const errors = await open(page, PAGE);
  await chooseRoe(page);
  await openChanged(page, (s) => ({
    ...s,
    massDeathPct: 0,
    buyerDefaultPct: 0,
    inputs: Object.fromEntries(
      Object.entries(s.inputs).map(([key, { mode }]) => [key, { low: mode, mode, high: mode }]),
    ) as Scenario['inputs'],
  }));
  await finished(page);
  await expect(main(page)).not.toContainText(/NaN|undefined|Infinity/);
  expect(errors).toEqual([]);
});

test('a wrong number keeps the last results', async ({ page }) => {
  await open(page, PAGE);
  await finished(page);
  const before = await main(page).locator('h1').innerText();
  await rangeField(page, 'Giá bán chào', 'Cao').fill('abc');
  await expect(wrongInput(page)).toBeVisible();
  await expect(main(page).locator('h1')).toHaveText(before);
  await expect(main(page)).not.toContainText('NaN');
});

test('a part that fails offers to try again', async ({ page }) => {
  await page.route(/worker.*\.js/, (route) => route.abort());
  await page.goto(`/${PAGE}`);
  await expect(page.getByRole('alert').first()).toContainText('Chưa tính được phần này.', SLOW);
  await expect(main(page).locator('h1')).toHaveText('Có ổn không?');
  await page.unroute(/worker.*\.js/);
  for (let i = 0; i < 12 && (await page.getByRole('alert').count()) > 0; i++) {
    await page.getByRole('alert').first().getByRole('button', { name: 'Thử lại' }).click();
    await finished(page);
  }
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(main(page).locator('h1')).toHaveText('Không ổn cho cả nhà đầu tư và người nuôi');
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('the verdict is in the first view and nothing scrolls sideways', async ({ page }) => {
    const errors = await open(page, PAGE);
    await expect(main(page).locator('h1')).toHaveText('Không ổn cho cả nhà đầu tư và người nuôi', SLOW);
    await expect(main(page).locator('h1')).toBeInViewport({ ratio: 1 });
    await finished(page);
    await expectNoSidewaysScroll(page);
    expect(errors).toEqual([]);
  });
});
