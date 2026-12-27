import { expect, test, type Page } from '@playwright/test';
import { open, rangeField } from './helpers';

const WORKER = /assets\/worker-.*\.js/;
const title = (page: Page) => page.locator('main h1');
const counter = (page: Page) => page.getByText(/^\d\/9$/);
const main = (page: Page) => page.getByRole('main');

const present = (page: Page) => open(page, '#/trinh-bay');

// All results together take 4 seconds on a quiet machine, and several times that while other tests run.
test.describe.configure({ timeout: 120_000 });
const PATIENCE = { timeout: 45_000 };

/** Every result is there once the last screens to need one have theirs. */
async function untilWorkedOut(page: Page): Promise<void> {
  await page.keyboard.press('7');
  await expect(main(page)).not.toContainText('Đang tính', PATIENCE);
  await page.keyboard.press('9');
  await expect(page.getByRole('listitem')).toHaveCount(3, PATIENCE);
}

test('the keys move forward and back, jump, and stop at both ends', async ({ page }) => {
  const errors = await present(page);
  await expect(counter(page)).toHaveText('1/9');
  for (const [key, to] of [
    ['ArrowLeft', 1],
    ['ArrowRight', 2],
    ['Space', 3],
    ['PageDown', 4],
    ['ArrowLeft', 3],
    ['PageUp', 2],
    ['9', 9],
    ['PageDown', 9],
    ['5', 5],
  ] as const) {
    await page.keyboard.press(key);
    await expect(counter(page), key).toHaveText(`${to}/9`);
  }
  expect(errors).toEqual([]);
});

test('the buttons do the same, and a click never takes the keys away', async ({ page }) => {
  await present(page);
  const forward = page.getByRole('button', { name: 'Màn sau' });
  await forward.click();
  await expect(counter(page)).toHaveText('2/9');
  await page.keyboard.press('Space');
  await expect(counter(page)).toHaveText('3/9');
  await page.getByRole('button', { name: 'Màn trước' }).click();
  await expect(counter(page)).toHaveText('2/9');
  await page.getByRole('button', { name: /^Màn 6/ }).click();
  await expect(counter(page)).toHaveText('6/9');
  await title(page).click();
  await page.keyboard.press('Space');
  await expect(counter(page)).toHaveText('7/9');
  // Reached with Tab, a button is pressed by the space bar, once.
  await forward.focus();
  await page.keyboard.press('Space');
  await expect(counter(page)).toHaveText('8/9');
  await page.keyboard.press('ArrowRight');
  await expect(counter(page)).toHaveText('9/9');
});

test('Escape leaves to the page that was open before', async ({ page }) => {
  const errors = await open(page, '#/tin-cay');
  await page.getByRole('link', { name: 'Trình bày' }).click();
  await expect(counter(page)).toHaveText('1/9');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/tin-cay$/);
  await expect(page.getByRole('navigation').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a reload returns to the same screen and the clock goes on', async ({ page }) => {
  await present(page);
  const clock = page.getByText(/^\d\d:\d\d$/);
  await page.waitForTimeout(1_200);
  await expect(clock).toHaveText('00:00');
  await page.keyboard.press('ArrowRight');
  await expect(clock).toHaveText('00:02');
  await page.reload();
  await expect(counter(page)).toHaveText('2/9');
  await expect(clock).not.toHaveText(/00:0[01]/);

  await page.getByRole('button', { name: 'Ẩn số màn và đồng hồ' }).click();
  await expect(clock).toHaveCount(0);
  await expect(counter(page)).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(title(page)).toHaveText(/có nguồn/);
  await page.getByRole('button', { name: 'Hiện số màn và đồng hồ' }).click();
  await expect(counter(page)).toHaveText('3/9');
});

test('the figures are those of a default run on the page of one batch', async ({ page }) => {
  await open(page, '#/lo');
  await expect(title(page)).toHaveText(/trên 100 lô bị lỗ/);
  const investor = await title(page).innerText();
  await page.getByRole('radiogroup', { name: 'Kết quả của' }).getByText('Người nuôi', { exact: true }).click();
  await expect(title(page)).not.toHaveText(investor);
  const farmer = await title(page).innerText();

  await page.getByRole('link', { name: 'Trình bày' }).click();
  await expect(counter(page)).toHaveText('1/9');
  await page.keyboard.press('4');
  await expect(main(page).getByRole('region', { name: 'Nhà đầu tư' })).toContainText(investor);
  await expect(main(page).getByRole('region', { name: 'Người nuôi' })).toContainText(farmer);
});

test('numbers edited in the tool change nothing here', async ({ page }) => {
  const texts = async () => {
    await untilWorkedOut(page);
    const all: string[] = [];
    for (const key of '123456789') {
      await page.keyboard.press(key);
      await expect(counter(page)).toHaveText(`${key}/9`);
      all.push(await page.locator('.present__screen').innerText());
    }
    return all;
  };
  await present(page);
  const before = await texts();
  await open(page, '#/lo');
  await rangeField(page, 'Giá bán chào', 'Thường gặp').fill('350000');
  await expect(page.getByText('1 số đã sửa')).toBeVisible();
  await page.getByRole('link', { name: 'Trình bày' }).click();
  await expect(counter(page)).toHaveText('1/9');
  expect(await texts()).toEqual(before);
});

test('without the calculation the saved results are shown, and called saved', async ({ page }) => {
  await present(page);
  await untilWorkedOut(page);
  await page.keyboard.press('4');
  const fresh = await page.locator('.present__screen').innerText();
  await expect(page.getByText('Kết quả đã lưu')).toHaveCount(0);

  await page.route(WORKER, (route) => route.abort());
  await page.reload();
  await expect(page.getByText('Kết quả đã lưu')).toBeVisible();
  expect(await page.locator('.present__screen').innerText()).toBe(fresh);
  await untilWorkedOut(page);
});

test('a calculation that never answers gives way to the saved results', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class extends EventTarget {
      postMessage() {}
      terminate() {}
    } as unknown as typeof Worker;
  });
  await present(page);
  await page.keyboard.press('4');
  await expect(main(page)).toContainText('Đang tính');
  await expect(page.getByText('Kết quả đã lưu')).toBeVisible({ timeout: 35_000 });
  await expect(title(page)).toHaveText(/^Cua thịt: /);
});

test('before the results nothing is shown as a fact, moving does not wait, and nothing jumps when they come', async ({ page }) => {
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(WORKER, async (route) => {
    await held;
    await route.continue();
  });
  const places = async () => {
    const all: Record<string, unknown> = {};
    for (const key of '3456789') {
      await page.keyboard.press(key);
      await expect(counter(page)).toHaveText(`${key}/9`);
      all[key] = await page.locator('.present__screen :is(.present__rack, .present__bar, h2, li)').evaluateAll((parts) =>
        parts.map((part) => {
          const { x, y } = part.getBoundingClientRect();
          return [Math.round(x), Math.round(y)];
        }),
      );
    }
    return all;
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await present(page);
  for (const key of '45679') {
    await page.keyboard.press(key);
    await expect(main(page)).toContainText('Đang tính');
    expect(await page.locator('.present__screen').innerText()).not.toMatch(/\d+ trên 100 lô|trung bình \S+ [\d,.]+/i);
  }
  await page.keyboard.press('4');
  await expect(title(page)).toHaveText('Cua thịt có ổn không?');
  const before = await places();
  letGo();
  await untilWorkedOut(page);
  expect(await places()).toEqual(before);
});

test('the boxes fill once, on the first screen of results, unless motion is unwanted', async ({ page }) => {
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => (a as CSSAnimation).animationName === 'present-drop').length);
  await present(page);
  await untilWorkedOut(page);
  await page.keyboard.press('4');
  await expect.poll(moving).toBeGreaterThan(0);
  await page.keyboard.press('5');
  await expect(counter(page)).toHaveText('5/9');
  expect(await moving()).toBe(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('4');
  await expect(counter(page)).toHaveText('4/9');
  expect(await moving()).toBe(0);
});

for (const [width, height] of [
  [1366, 768],
  [1920, 1080],
  [1280, 800],
]) {
  test(`every word can be read from the back and nothing is cut off at ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors = await present(page);
    await untilWorkedOut(page);
    for (const key of '123456789') {
      await page.keyboard.press(key);
      await expect(counter(page)).toHaveText(`${key}/9`);
      const { smallest, cut } = await page.evaluate(() => {
        const root = document.querySelector('.present')!;
        const screen = document.querySelector('.present__screen')!.getBoundingClientRect();
        const cut: string[] = [];
        let smallest = Infinity;
        const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          const text = texts.currentNode as Text;
          const parent = text.parentElement!;
          if (!text.data.trim() || parent.closest('.sr-only')) continue;
          smallest = Math.min(smallest, parseFloat(getComputedStyle(parent).fontSize));
          const range = document.createRange();
          range.selectNodeContents(text);
          const box = range.getBoundingClientRect();
          const within = parent.closest('.present__part')?.getBoundingClientRect() ?? { left: 0, right: innerWidth };
          const bottom = parent.closest('footer') ? innerHeight : screen.bottom;
          if (box.left < within.left || box.right > within.right || box.bottom > bottom + 1) cut.push(text.data);
        }
        if (root.scrollHeight > root.clientHeight || root.scrollWidth > root.clientWidth) cut.push('the screen');
        const page = document.documentElement;
        if (page.scrollHeight > page.clientHeight || page.scrollWidth > page.clientWidth) cut.push('the page');
        return { smallest, cut };
      });
      expect(cut, `screen ${key}`).toEqual([]);
      if (width >= 1366) expect(smallest, `screen ${key}`).toBeGreaterThanOrEqual(24);
    }
    expect(errors).toEqual([]);
  });
}

test('every screen of results says what they are worth, and promises nothing', async ({ page }) => {
  await present(page);
  await untilWorkedOut(page);
  for (const key of '123456789') {
    await page.keyboard.press(key);
    await expect(counter(page)).toHaveText(`${key}/9`);
    await expect(main(page)).not.toContainText(/ROI|lợi suất|cam kết lợi nhuận/i);
    if (!'13'.includes(key)) await expect(page.getByText('Kết quả đúng theo giả định đã nhập, không phải dự báo.')).toBeVisible();
  }
});
