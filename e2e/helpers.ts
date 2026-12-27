import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Opens a page of the app, e.g. open(page, '#/lo'), and waits for its heading. Returns the list of
 * console errors, which goes on growing: `expect(errors).toEqual([])` at the end of a test.
 */
export async function open(page: Page, hash: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.goto(`/${hash}`);
  await expect(page.locator('h1').first()).toBeVisible();
  return errors;
}

/** The box of a single number, by the name above it. */
export const numberField = (page: Page, label: string): Locator =>
  page.getByRole('textbox', { name: new RegExp(`^${label}`) });

/** One of the three boxes of an uncertain number. */
export const rangeField = (page: Page, label: string, level: 'Thấp' | 'Thường gặp' | 'Cao'): Locator =>
  page.getByRole('group', { name: new RegExp(`^${label}`) }).getByLabel(level, { exact: true });

/** Below 900 px: the button that opens and closes the input zone. */
export const panelToggle = (page: Page): Locator =>
  page.getByRole('complementary').getByRole('button', { name: /(Mở để sửa số|Thu gọn)$/ });

/** Text in a field counts as wrong only 400 ms after typing stops; `toBeVisible` waits longer than that. */
export const wrongInput = (page: Page): Locator => page.getByText('Có ô nhập sai, nên kết quả vẫn theo bộ số hợp lệ gần nhất.');

// The project has no Node types; this is all the tests need of them.
declare const Buffer: { from(text: string): any; concat(parts: Uint8Array[]): { toString(): string } };

/** Opens a scenario file, as after choosing it with "Mở kịch bản". */
export const openFile = (page: Page, name: string, text: string): Promise<void> =>
  page.getByLabel('Tệp kịch bản').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });

/** Clicks something that saves a file and returns its name and text. */
export async function savedFile(page: Page, button: Locator): Promise<{ name: string; text: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  const parts: Uint8Array[] = [];
  for await (const part of await download.createReadStream()) parts.push(part);
  return { name: download.suggestedFilename(), text: Buffer.concat(parts).toString() };
}

/** The app menu in the top bar: runs, seed, scenario file, reset. */
export async function openMenu(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /mở trình đơn/ }).click();
  const menu = page.getByRole('dialog', { name: 'Trình đơn' });
  await expect(menu).toBeVisible();
  return menu;
}

/** The saved state: what the app would calculate with. */
export const savedState = (page: Page): Promise<any> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('crabshare-monte-carlo') ?? '{"state":null}').state);

export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
}
