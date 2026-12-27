// Takes screenshots of pages in Edge: npm run shots -- <address> <folder> [page ...]
// e.g. npm run shots -- http://127.0.0.1:5181 C:/temp/shots lo quy-tac
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const [address, folder, ...pages] = process.argv.slice(2);
if (!folder) throw new Error('Usage: npm run shots -- <address> <folder> [page ...]');
const names = pages.length ? pages : ['lo', 'on-khong', 'quy-tac', 'nen-tang', 'gia-dinh', 'tin-cay', 'trinh-bay'];
const SIZES = [
  [1366, 768],
  [1920, 1080],
  [390, 844],
];

await mkdir(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
await Promise.all(
  SIZES.map(async ([width, height]) => {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'vi-VN' });
    for (const name of names) {
      await page.goto(`${address}/#/${name}`);
      await page.locator('h1').first().waitFor();
      await page.waitForTimeout(1_000);
      await page.screenshot({ path: `${folder}/${name}-${width}.png` });
      await page.screenshot({ path: `${folder}/${name}-${width}-full.png`, fullPage: true });
    }
  }),
);
await browser.close();
