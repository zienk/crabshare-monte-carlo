// Writes fixtures/demo-results.json, the results the presenter screens show when the calculation
// cannot run: npm run demo-fixture
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';

const read = async (name) => JSON.parse(await readFile(`fixtures/${name}`, 'utf8'));
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { makeSaved } = await vite.ssrLoadModule('/src/pages/present/saved.ts');
  const saved = await makeSaved(await read('settlement-golden.json'), await read('python-check.json'));
  await writeFile('fixtures/demo-results.json', `${JSON.stringify(saved, null, 2)}\n`);
} finally {
  await vite.close();
}
