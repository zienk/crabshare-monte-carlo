import { expect, test, type Page } from '@playwright/test';
import { UNCERTAIN_KEYS, type Scenario } from '../src/engine/types';
import { exportScenario } from '../src/state/files';
import { defaultState } from '../src/state/state';
import { expectNoSidewaysScroll, open, openFile, openMenu, rangeField, savedFile, wrongInput } from './helpers';

const headline = (page: Page) => page.locator('main h1');
const party = (page: Page, name: string) => page.getByRole('radio', { name: new RegExp(`^${name}`) });
const choose = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Kết quả của' }).getByText(name, { exact: true }).click();
const marker = (page: Page) => page.getByRole('slider', { name: 'Mốc so sánh' });

const WORKER = /assets\/worker-.*\.js/;
const LOSS = /^(Hơn |Chưa tới )?\d+ trên 100 lô bị lỗ$/;

/** Opens the page and waits for its first result. */
async function openLot(page: Page): Promise<string[]> {
  const errors = await open(page, '#/lo');
  await expect(headline(page)).toHaveText(LOSS);
  return errors;
}

/** The number of losing batches in the headline. */
const losses = async (page: Page) => Number((await headline(page).innerText()).match(/\d+/)![0]);

test('the headline, the switch and the boxes tell the same loss count', async ({ page }) => {
  const errors = await openLot(page);
  const count = await losses(page);
  await expect(party(page, 'Nhà đầu tư')).toBeChecked();
  await expect(party(page, 'Nhà đầu tư')).toHaveAccessibleName(new RegExp(`${count} trên 100 lô lỗ`));
  await expect(page.getByRole('group', { name: new RegExp(`^100 lô xếp theo lời lỗ: ${count} lô lỗ`) })).toBeVisible();
  await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  expect(errors).toEqual([]);
});

test('each party has a result and a number of its own', async ({ page }) => {
  const errors = await openLot(page);
  const first = await headline(page).innerText();
  await expect(page.getByText('Vốn góp vào một lô')).toBeVisible();

  await choose(page, 'Người nuôi');
  await expect(headline(page)).not.toHaveText(first);
  await expect(headline(page)).toHaveText(LOSS);
  await expect(page.getByText('Nếu chưa trừ tiền công và máy móc')).toBeVisible();
  // 4,5% of 225 g at 35.000 đ/kg plus 350 đ, against the averages of the two ranges.
  await expect(page.getByRole('heading', { name: 'Mỗi con mỗi ngày, hệ thống trả ít hơn tiền thức ăn và điện nước' })).toBeVisible();
  await expect(page.getByText('704 đ', { exact: true })).toBeVisible();
  await expect(page.getByText('965 đ', { exact: true })).toBeVisible();
  await expect(page.getByText('Mức thường gặp là 850 đ')).toBeVisible();

  await choose(page, 'CrabShare');
  await expect(page.getByText('Hệ thống trả', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Chưa trừ chi phí vận hành/)).toBeVisible();
  await expect(page.getByText('Khả năng nhận dưới')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the marker moves with the arrow keys and starts anew for another party', async ({ page }) => {
  await openLot(page);
  // The sentence and the marker, which counts the boxes, agree.
  const said = Number((await page.getByText(/^Khả năng mất hơn 2 triệu: \d+ trên 100 lô$/).innerText()).match(/(\d+) trên/)![1]);
  const boxes = Number((await marker(page).getAttribute('aria-valuetext'))!.match(/(\d+) trên 100 lô/)![1]);
  expect(Math.abs(said - boxes)).toBeLessThanOrEqual(1);
  await marker(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(marker(page)).not.toHaveAttribute('aria-valuenow', '-2000000');
  await expect(page.getByText('Khả năng mất hơn 2 triệu')).toHaveCount(0);
  await expect(page.getByText(/^Khả năng mất hơn 1,\d+ triệu/)).toBeVisible();

  await choose(page, 'Người nuôi');
  await expect(page.getByText('Khả năng mất hơn 2 triệu')).toBeVisible();
});

test('text that is not a number explains itself and keeps the result', async ({ page }) => {
  await openLot(page);
  const before = await headline(page).innerText();
  await rangeField(page, 'Giá bán chào', 'Thường gặp').fill('abc');
  await expect(page.getByText(/^Nhập một số, ví dụ/)).toBeVisible();
  await expect(wrongInput(page)).toBeVisible();
  await expect(headline(page)).toHaveText(before);
  await expect(page.locator('body')).not.toContainText('NaN');
});

test('a sale price fixed at 900.000 lowers the loss count', async ({ page }) => {
  const errors = await openLot(page);
  const before = await losses(page);
  for (const level of ['Cao', 'Thường gặp', 'Thấp'] as const) await rangeField(page, 'Giá bán chào', level).fill('900000');
  await expect.poll(() => losses(page)).toBeLessThan(before);
  await expect(page.getByText(/^Không đổi nên không xét:.*Giá bán chào/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('a reload keeps an edited value and gives the same result', async ({ page }) => {
  await openLot(page);
  const before = await headline(page).innerText();
  await rangeField(page, 'Tỷ lệ sống', 'Thấp').fill('80');
  await expect(headline(page)).not.toHaveText(before);
  await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
  const edited = await page.locator('main').innerText();
  await page.reload();
  await expect(headline(page)).toHaveText(LOSS);
  await expect(rangeField(page, 'Tỷ lệ sống', 'Thấp')).toHaveValue('80');
  expect(await page.locator('main').innerText()).toBe(edited);
});

test('the numbers download as a table for Excel', async ({ page }) => {
  await openLot(page);
  const { name, text } = await savedFile(page, page.getByRole('button', { name: 'Tải số liệu' }));
  expect(name).toBe('mot-lo-cua-thit.csv');
  expect(text.startsWith('\uFEFFMột lô cua thịt\r\n')).toBe(true);
  const rows = text.split('\r\n').map((line) => line.split(';'));
  const row = (label: string) => rows.find(([first]) => first === label)!;
  expect(Math.round(Number(row('Nhà đầu tư')[1].replace(',', '.')))).toBe(await losses(page));
  expect(row('Chết hàng loạt')).toHaveLength(5);
  expect(row('Giá bán chào').slice(1, 2)).toEqual(['Nhà đầu tư']);
  expect(text).toContain('Giá bán chào;đ/kg;230000;330000;500000;Có nguồn');
  expect(text).toContain('Phí nền tảng;%;;2;;Quy tắc CrabShare');
  expect(text).not.toMatch(/NaN|undefined|null/);
});

test('the old result stays until the new one is there', async ({ page }) => {
  await openLot(page);
  await (await openMenu(page)).getByText('1.000.000').click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('mô phỏng 1.000.000 lô cua thịt')).toBeVisible();
  const height = () => page.locator('main').evaluate((main) => main.scrollHeight);
  const before = await height();

  await page.getByText('Cua gạch', { exact: true }).click();
  await expect(page.locator('main [aria-busy="true"]').first()).toBeVisible();
  await expect(headline(page)).toHaveText(LOSS);
  // Everything on the page still belongs to the run it came from.
  await expect(page.getByText('mô phỏng 1.000.000 lô cua thịt')).toBeVisible();
  expect(await height()).toBe(before);
  await expect(page.getByText('mô phỏng 1.000.000 lô cua gạch')).toBeVisible();
});

test('the first numbers do not move the page', async ({ page }) => {
  // The calculation waits until the page and its font are there, so only the numbers are left to come.
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(WORKER, async (route) => {
    await held;
    await route.continue();
  });
  await open(page, '#/lo');
  await expect(headline(page)).toHaveText('Đang tính…');
  await page.evaluate(async () => {
    await document.fonts.ready;
    const moved: number[] = [];
    Object.assign(window, { moved });
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => moved.push(entry.startTime))).observe({ type: 'layout-shift' });
  });
  letGo();
  await expect(headline(page)).toHaveText(LOSS);
  await expect(marker(page)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { moved: number[] }).moved)).toEqual([]);
});

test('a failure of the calculation is said, and trying again works', async ({ page }) => {
  await page.route(WORKER, (route) => route.abort());
  await open(page, '#/lo');
  await expect(page.getByRole('alert')).toContainText('Không khởi động được phần tính toán');
  await expect(headline(page)).toHaveText('Chưa có kết quả');
  await expect(page.getByRole('button', { name: 'Tải số liệu' })).toBeDisabled();
  await page.unroute(WORKER);
  await page.getByRole('button', { name: 'Thử lại' }).click();
  await expect(headline(page)).toHaveText(LOSS);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test.describe('odd scenarios', () => {
  const load = async (page: Page, change: (s: Scenario) => void) => {
    const errors = await openLot(page);
    const state = defaultState();
    change(state.scenarios.meat);
    await openFile(page, 'la.json', exportScenario(state));
    // The message lies over the switch.
    await page.getByRole('button', { name: 'Đóng thông báo' }).click();
    await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
    for (const name of ['Nhà đầu tư', 'Người nuôi', 'CrabShare']) {
      await choose(page, name);
      await expect(party(page, name)).toBeChecked();
      await expect(headline(page)).toHaveText(LOSS);
      await expect(page.locator('main')).not.toContainText(/NaN|Infinity|undefined|null/);
    }
    expect(errors).toEqual([]);
    await choose(page, 'Nhà đầu tư');
  };

  test('every number fixed', async ({ page }) => {
    await load(page, (s) => {
      for (const key of UNCERTAIN_KEYS) s.inputs[key] = { low: s.inputs[key].mode, mode: s.inputs[key].mode, high: s.inputs[key].mode };
      s.massDeathPct = 0;
      s.buyerDefaultPct = 0;
    });
    await expect(page.getByText('Mọi số đều cố định nên không có yếu tố nào để so sánh.')).toBeVisible();
  });

  test('one crab, and none survives', async ({ page }) => {
    await load(page, (s) => {
      s.crabs = 1;
      s.inputs.survivalPct = { low: 0, mode: 0, high: 0 };
    });
    await expect(headline(page)).toHaveText('100 trên 100 lô bị lỗ');
  });

  test('labour and equipment not counted yet', async ({ page }) => {
    await load(page, (s) => {
      s.labourPerCrabDay = null;
      s.equipmentPerCrabDay = null;
    });
    await choose(page, 'Người nuôi');
    await expect(page.getByText('Tiền công và máy móc')).toHaveCount(2);
    await expect(page.getByText('chưa tính', { exact: true })).toHaveCount(2);
  });

  test('equipment counted, labour not yet', async ({ page }) => {
    await load(page, (s) => {
      s.labourPerCrabDay = null;
    });
    await choose(page, 'Người nuôi');
    await expect(page.getByText('Tiền công và máy móc')).toHaveCount(0);
    await expect(page.getByText('Nếu chưa trừ tiền máy móc')).toBeVisible();
    await expect(page.getByText(/Chưa tính tiền công$/)).toHaveCount(2);
  });

  test('mass death in every batch', async ({ page }) => {
    await load(page, (s) => {
      s.massDeathPct = 100;
    });
    await expect(page.getByText('100 lô', { exact: true }).first()).toBeVisible();
  });
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('no party makes the page scroll sideways', async ({ page }) => {
    const errors = await openLot(page);
    for (const name of ['Nhà đầu tư', 'Người nuôi', 'CrabShare']) {
      await choose(page, name);
      await expectNoSidewaysScroll(page);
      await page.getByRole('button', { name: 'Xem bảng số' }).first().click();
      await expectNoSidewaysScroll(page);
      await page.getByRole('button', { name: 'Ẩn bảng số' }).first().click();
    }
    expect(errors).toEqual([]);
  });
});
