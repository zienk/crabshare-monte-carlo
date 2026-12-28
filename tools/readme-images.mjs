// Makes every picture of the README in docs/images from the engine and the real pages:
//   npm run readme-images
// The moving picture is put together from its frames by Python (needs `pip install pillow`):
//   python tools/readme-gif.py
import { mkdir, rm } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const OUT = 'docs/images';
const FRAMES = 'test-results/readme-frames';
const PORT = 5198;
const BASE = `http://localhost:${PORT}`;

const TEXT = {
  vi: {
    title: 'Mô phỏng CrabShare',
    line: 'Thử 100.000 lô cua<br>trước khi bỏ tiền thật',
    loss: 'Lỗ',
    gain: 'Lời',
    caption: (n) => `Mỗi ô là một lô cua gạch. Tính gộp cả ba bên, ${n} trên 100 lô lỗ`,
    products: { meat: 'Cua thịt', roe: 'Cua gạch' },
    parties: { investor: 'Nhà đầu tư', farmer: 'Người nuôi', total: 'Cả ba bên cộng lại' },
    count: (share) => `${share > 0.99 ? 'Hơn 99' : Math.round(share * 100)} trên 100 lô lỗ`,
    mean: (v) => `Trung bình ${v < 0 ? 'lỗ' : 'lời'} ${millions(v).replace('.', ',')} triệu mỗi lô`,
    steps: ['Số đầu vào từ<br>báo, nghiên cứu<br>và giả định', 'Bốc ngẫu nhiên<br>giá, tỷ lệ sống,<br>chi phí', 'Nuôi và bán<br>một lô cua', 'Chia tiền<br>theo quy tắc<br>CrabShare', 'Đếm số lô lỗ<br>của từng bên'],
    loop: 'Lặp lại 100.000 lần',
  },
  en: {
    title: 'CrabShare simulator',
    line: 'Try 100,000 crab batches<br>before spending real money',
    loss: 'Loss',
    gain: 'Gain',
    caption: (n) => `Each box is one roe crab batch. All parties combined, ${n} in 100 lose`,
    products: { meat: 'Meat crab', roe: 'Roe crab' },
    parties: { investor: 'Investor', farmer: 'Farmer', total: 'All three parties together' },
    count: (share) => `${share > 0.99 ? 'More than 99' : Math.round(share * 100)} in 100 batches lose`,
    mean: (v) => `Average ${v < 0 ? 'loss' : 'gain'} ${millions(v)} million đ per batch`,
    steps: ['Inputs from news, studies and assumptions', 'Draw prices, survival and costs at random', 'Raise and sell<br>one batch', 'Share the money by CrabShare’s rules', 'Count each party’s losing batches'],
    loop: 'Repeated 100,000 times',
  },
};
const millions = (v) => (Math.abs(v) / 1e6).toFixed(2);

const fonts = ['latin', 'vietnamese']
  .flatMap((set) => [400, 600].map((weight) => `<link rel="stylesheet" href="/node_modules/@fontsource/be-vietnam-pro/${set}-${weight}.css">`))
  .join('');
const html = (style, body) =>
  `<!doctype html><meta charset="utf-8">${fonts}<style>*{box-sizing:border-box;margin:0}body{font-family:'Be Vietnam Pro';width:max-content}${style}</style>${body}`;

const WIDTH = 600; // of the chart in the banner
function banner(t, lot, layoutRack) {
  const rack = layoutRack(lot.dots, WIDTH);
  const scale = 1;
  const box = rack.box * scale;
  const top = Math.min(...rack.boxes.map((b) => b.y));
  const height = (rack.height - top) * scale;
  const boxes = rack.boxes
    .map((b) => `<rect x="${b.x * scale}" y="${(b.y - top) * scale}" width="${box}" height="${box}" rx="3.5" fill="${b.value < 0 ? '#ff6a36' : '#4cc38a'}"/>`)
    .join('');
  const zero = rack.zeroX * scale;
  const width = WIDTH * scale;
  return html(
    `#shot{width:1280px;height:400px;border-radius:20px;background:#092924;color:#f3efe7;display:flex;align-items:center;justify-content:space-between;padding:0 64px}
     h1{font-size:46px;font-weight:600;letter-spacing:-.02em;margin-top:24px;white-space:nowrap}
     p{font-size:25px;line-height:1.4;margin-top:10px;color:#cfd6cd}`,
    `<div id="shot"><div><img src="/favicon.svg" width="60" height="60" style="border-radius:12px;outline:1px solid rgba(243,239,231,.25)"><h1>${t.title}</h1><p>${t.line}</p></div>
     <svg width="${width}" height="${height + 78}" font-family="Be Vietnam Pro" fill="#f3efe7">
       <g transform="translate(0 32)">${boxes}</g>
       <path d="M0 ${height + 34}H${width}" stroke="rgba(243,239,231,.4)"/><path d="M${zero} 4V${height + 34}" stroke="#f3efe7" stroke-width="1.5"/>
       <text x="${zero - 10}" y="17" text-anchor="end" font-size="16" font-weight="600">${t.loss}</text><text x="${zero + 10}" y="17" font-size="16" font-weight="600">${t.gain}</text>
       <text x="${width / 2}" y="${height + 66}" text-anchor="middle" font-size="16" fill="#cfd6cd">${t.caption(Math.round(lot.total.loss * 100))}</text>
     </svg></div>`,
  );
}

function results(t, lots, dark) {
  const ink = dark ? '#f0f3f6' : '#15130f';
  const muted = dark ? '#9aa4af' : '#6b655a';
  const [loss, gain] = dark ? ['#f4683a', '#34a873'] : ['#dc4a1c', '#1d8a5a'];
  const cell = (product, party) => {
    const { loss: share, mean } = lots[product][party];
    const lost = Math.round(share * 100);
    const boxes = Array.from({ length: 100 }, (_, i) => `<rect x="${(i % 20) * 18}" y="${Math.floor(i / 20) * 18}" width="15" height="15" rx="3" fill="${(i % 20) * 5 + Math.floor(i / 20) < lost ? loss : gain}"/>`).join('');
    return `<div class="cell"><b>${t.count(share)}</b><svg width="357" height="87">${boxes}</svg><span>${t.mean(mean)}</span></div>`;
  };
  const row = (party) => `<div class="name">${t.parties[party]}</div>${cell('meat', party)}${cell('roe', party)}`;
  return html(
    `body{background:transparent}#shot{width:1160px;padding:4px 8px;display:grid;grid-template-columns:250px 1fr 1fr;column-gap:48px;color:${ink}}
     .head{font-size:24px;font-weight:600;padding-bottom:14px}.name{font-size:20px;font-weight:600;padding-top:20px}
     .name,.cell{border-top:1px solid ${dark ? 'rgba(240,243,246,.2)' : 'rgba(21,19,15,.15)'};padding-bottom:22px}
     .cell{padding-top:20px;display:grid;gap:10px}.cell b{font-size:20px;font-weight:600}.cell span{font-size:17px;color:${muted}}`,
    `<div id="shot"><div></div><div class="head">${t.products.meat}</div><div class="head">${t.products.roe}</div>${['investor', 'farmer', 'total'].map(row).join('')}</div>`,
  );
}

function steps(t, dark) {
  const ink = dark ? '#f0f3f6' : '#15130f';
  const line = dark ? '#7d8792' : '#8a8478';
  const arrow = `<svg width="38" height="14"><path d="M0 7H34M27 1.5L35 7L27 12.5" fill="none" stroke="${line}" stroke-width="2"/></svg>`;
  const [first, draw, raise, share, last] = t.steps.map((text) => `<div class="step">${text}</div>`);
  return html(
    `body{background:transparent}#shot{width:1160px;padding:18px 2px 4px;display:flex;align-items:center;justify-content:space-between;color:${ink}}
     .step{width:174px;height:112px;border:1.5px solid ${line};border-radius:8px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:18px;line-height:1.4;padding:0 8px;text-wrap:balance}
     .loop{position:relative;display:flex;align-items:center;gap:7px;border:2px dashed ${line};border-radius:12px;padding:28px 16px}
     .loop b{position:absolute;top:-14px;left:50%;transform:translateX(-50%);background:${dark ? '#0d1117' : '#ffffff'};padding:0 12px;font-size:19px;font-weight:600;white-space:nowrap}`,
    `<div id="shot">${first}${arrow}<div class="loop"><b>${t.loop}</b>${draw}${arrow}${raise}${arrow}${share}</div>${arrow}${last}</div>`,
  );
}

await mkdir(OUT, { recursive: true });
await rm(FRAMES, { recursive: true, force: true });
await mkdir(FRAMES, { recursive: true });
const vite = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' });
await vite.listen();
const browser = await chromium.launch({ channel: 'msedge' });

/** The default batches of both products, as the pages work them out. */
async function engineResults() {
  const load = (path) => vite.ssrLoadModule(path);
  const [{ SCENARIOS, SEED, RUNS }, { createClient }, { Pool }, { answer }, { quantileDots }, { layoutRack }] = await Promise.all(
    ['/src/pages/present/results.ts', '/src/worker/client.ts', '/src/worker/pool.ts', '/src/worker/protocol.ts', '/src/engine/stats.ts', '/src/charts/rackLayout.ts'].map(load),
  );
  const inline = () => {
    const port = { onmessage: null, onerror: null, onmessageerror: null, terminate() {}, postMessage: (r) => queueMicrotask(() => port.onmessage?.({ data: answer(r) })) };
    return port;
  };
  const client = createClient(new Pool(inline, 1));
  const lots = {};
  for (const product of ['meat', 'roe']) {
    const { parties, total, totalSorted } = await client.lot(SCENARIOS[product], SEED, RUNS);
    lots[product] = { ...parties, total, dots: quantileDots(totalSorted, 100) };
  }
  return { lots, layoutRack };
}

async function drawn() {
  const { lots, layoutRack } = await engineResults();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(`${BASE}/favicon.svg`);
  await page.goto(`${BASE}/`);
  const draw = async (name, content) => {
    await page.setContent(content, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('#shot').screenshot({ path: `${OUT}/${name}.png`, omitBackground: true });
  };
  for (const [language, t] of Object.entries(TEXT)) {
    const end = language === 'vi' ? '' : `-${language}`;
    await draw(`banner${end}`, banner(t, lots.roe, layoutRack));
    await draw(`results-light${end}`, results(t, lots, false));
    await draw(`results-dark${end}`, results(t, lots, true));
    await draw(`steps-light${end}`, steps(t, false));
    await draw(`steps-dark${end}`, steps(t, true));
  }
}

const settled = async (page) => {
  await page.locator('main h1, main h2').first().waitFor();
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
  await page.waitForTimeout(1_500);
};
const roe = (page) => page.getByText('Cua gạch', { exact: true }).first().click();

const PAGES = {
  lo: { file: 'mot-lo-cua', before: roe },
  'on-khong': { file: 'co-on-khong' },
  'quy-tac': {
    file: 'so-sanh-quy-tac',
    before: async (page) => {
      await roe(page);
      await page.getByRole('button', { name: 'Định mức sát thực tế', exact: true }).click();
      await page.mouse.move(1350, 840);
    },
  },
  'nen-tang': { file: 'ca-nen-tang' },
  'gia-dinh': {
    file: 'gia-dinh-va-nguon',
    before: async (page) => {
      await roe(page);
      const heading = page.getByRole('heading', { name: 'Giá thật ghi được theo từng tháng' });
      await heading.waitFor();
      await heading.evaluate((node) => window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY - 88));
    },
  },
  'trinh-bay': { file: 'trinh-bay', before: (page) => page.keyboard.press('5') },
};

async function pages(names) {
  const page = await browser.newPage({ viewport: { width: 1366, height: 854 }, deviceScaleFactor: 1.4, locale: 'vi-VN' });
  for (const name of names) {
    await page.goto(`${BASE}/#/${name}`);
    await settled(page);
    await PAGES[name].before?.(page);
    await settled(page);
    await page.screenshot({ path: `${OUT}/${PAGES[name].file}.png` });
  }
}

/** One frame per day of the page "Từng ngày". */
async function frames() {
  const page = await browser.newPage({ viewport: { width: 1366, height: 1_500 }, deviceScaleFactor: 1.5, locale: 'vi-VN' });
  await page.goto(`${BASE}/#/tung-ngay`);
  await settled(page);
  await roe(page);
  await settled(page);
  const slider = page.getByRole('slider', { name: 'Ngày' });
  // The row of small buttons and the help line would only take room in a film.
  await page.getByRole('button', { name: 'Xem bảng số' }).first().evaluate((node) => node.parentElement.remove());
  await page.getByText('Bấm vào một đường trên hình').evaluate((node) => node.remove());
  const chart = await page.getByRole('main').getByRole('figure').first().boundingBox();
  const lastFact = await page.getByRole('main').getByText('Số ngày nuôi', { exact: true }).boundingBox();
  const clip = { x: chart.x - 20, y: chart.y - 12, width: chart.width + 40, height: lastFact.y + lastFact.height + 36 - chart.y };
  const last = Number(await slider.getAttribute('max'));
  for (let day = 0; day <= last; day++) {
    await slider.fill(String(day));
    await page.screenshot({ path: `${FRAMES}/${String(day).padStart(3, '0')}.png`, clip, animations: 'disabled' });
  }
}

try {
  await Promise.all([drawn(), pages(['lo', 'quy-tac', 'gia-dinh']), pages(['on-khong', 'nen-tang', 'trinh-bay'])]);
  await frames();
} finally {
  await browser.close();
  await vite.close();
}
