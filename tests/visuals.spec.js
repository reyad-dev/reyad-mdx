const {test, expect} = require('@playwright/test');
const {pathToFileURL} = require('node:url');
const path = require('node:path');

async function preview(page, source) {
  await page.goto(pathToFileURL(path.resolve('MDX-Reader-Standalone.html')).href);
  await page.locator('[data-view="editor"]').click();
  await page.locator('#editor').fill(source);
  await page.locator('[data-view="preview"]').click();
}

test('offline diagrams, SVG, fallback and reference images', async ({page, context}) => {
  await context.setOffline(true);
  const svg = '<svg viewBox="0 0 100 45"><circle cx="20" cy="20" r="15"/></svg>';
  await preview(page, ['~~~mermaid','flowchart LR','A[بداية] --> B[نهاية]','~~~','',
    '~~~mermaid','pie','"Yes" : 42','"No" : 15','~~~','',
    '~~~mermaid','bad chart','~~~','','~~~svg',svg,'~~~','',svg,'',
    '![رسم][figure]','','[figure]: https://example.org/image.png'].join('\n'));
  await expect(page.locator('#preview .md-diagram > img')).toHaveCount(3,{timeout:12000});
  await expect(page.locator('#preview a[href="https://example.org/image.png"]')).toContainText('رسم');
  await expect(page.getByText('bad chart')).toBeVisible();
  await page.locator('#btnSettings').click();
  const download = page.waitForEvent('download');
  await page.locator('#btnExportHtml').click();
  const html = require('fs').readFileSync(await (await download).path(),'utf8');
  expect(html.match(/class="md-diagram"/g)).toHaveLength(3);
  expect(await page.locator('#preview img[src^="data:"]').evaluateAll(list=>list.map(i=>i.naturalWidth>0))).toEqual([true,true,true,true]);
});

test('routes web and email links without treating local documents as domains',async ({page})=>{
  await preview(page,'[web](//example.org/a) [mail](mailto:test@example.org) [file](notes.md) [bad](javascript:alert) https://example.org/b،');
  await page.evaluate(()=>{window.opened=[]; window.open=url=>window.opened.push(url);});
  await expect(page.locator('#preview a')).toHaveCount(5);
  for(const a of await page.locator('#preview a').all()) await a.click();
  expect(await page.evaluate(()=>window.opened)).toEqual(['https://example.org/a','mailto:test@example.org','https://example.org/b']);
});

test('Windows resolves adjacent images and linked Arabic documents', async ({}, info) => {
  const fs = require('node:fs');
  const dir = info.outputPath('ملفات تجريبية');
  fs.mkdirSync(dir, {recursive:true});
  const first = path.join(dir, 'start.md');
  fs.writeFileSync(first, '![صورة](./رسم%20جديد.svg)\n\n[التالي](التالي.md#section)');
  fs.writeFileSync(path.join(dir, 'رسم جديد.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><circle r="10"/></svg>');
  fs.writeFileSync(path.join(dir, 'التالي.md'), '# Section');
  const {ELECTRON_RUN_AS_NODE, ...env} = process.env;
  const app = await require('@playwright/test')._electron.launch({args:['.', '--no-sandbox', '--user-data-dir='+dir, first],env});
  try {
    const page = await app.firstWindow();
    await page.locator('[data-view="preview"]').click();
    await expect.poll(()=>page.locator('#preview img').evaluate(img=>img.naturalWidth)).toBe(80);
    await page.getByText('التالي',{exact:true}).click();
    await expect(page.locator('#preview #section')).toContainText('Section');
  } finally { await app.close(); }
});
