const { test, expect, _electron } = require('@playwright/test');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
const os = require('os');

const standalone = pathToFileURL(path.resolve('MDX-Reader-Standalone.html')).href;
const longText = '# عنوان عربي\n\n' + Array.from({ length: 200 }, (_, i) => `السطر ${i}: const example = "text";`).join('\n\n');

async function edit(page) {
  await page.locator('[data-view="editor"]').click();
  return page.locator('#editor');
}

test('RTL preview keeps subscription prices in the sentence and still renders math', async ({ page }) => {
  await page.goto(standalone);
  const editor = await edit(page);
  await editor.fill(['**2. اشتراكات العيلة / الطالب**', '',
    '- اشتراك العيلة (6 أفراد) بـ ~100$/شهر → كل واحد بيقبض ~17$/شهر',
    '- مقارنة $100/شهر و $17/شهر', '', 'معادلة $2+2$ ورمز $\\leftarrow$'].join('\n'));
  await page.locator('[data-view="preview"]').click();
  await expect(page.locator('#preview strong')).toHaveText('2. اشتراكات العيلة / الطالب');
  await expect(page.locator('#preview .md-li bdi')).toHaveText(['~100$', '~17$', '$100', '$17']);
  await expect(page.locator('#preview .md-math')).toHaveText('2+2');
  await expect(page.locator('#preview')).toContainText('ورمز ←');
});

test('preview highlight survives save and reopen, supports undo, and can be removed', async ({ page }, testInfo) => {
  await page.addInitScript(() => { window.showSaveFilePicker = undefined; });
  await page.goto(standalone);
  const editor = await edit(page);
  const source = 'أول **نص** عربي و English آخر';
  await editor.fill(source);
  await page.locator('[data-view="preview"]').click();
  const paragraph = page.locator('#preview .md-p');
  await expect(paragraph).toContainText('نص عربي');
  const select = async (start, startOffset, end, endOffset) => {
    await paragraph.evaluate((p, [start, startOffset, end, endOffset]) => {
      const node = i => p.childNodes[i].firstChild || p.childNodes[i];
      const range = document.createRange();
      range.setStart(node(start), startOffset);
      range.setEnd(node(end), endOffset);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    }, [start, startOffset, end, endOffset]);
  };

  await select(1, 0, 2, 5);
  await page.locator('[data-highlight="green"]').click();
  const marks = page.locator('#preview .mdx-highlight');
  await expect(marks).toHaveText(['نص', 'عربي']);
  await expect(marks.first()).toHaveCSS('background-color', 'rgb(164, 230, 176)');
  await page.locator('#btnUndo').click();
  await expect(marks).toHaveCount(0);
  await page.locator('#btnRedo').click();
  await expect(marks).toHaveCount(2);

  const saved = page.waitForEvent('download');
  await page.locator('#btnSave').click();
  const filename = testInfo.outputPath('highlights.md');
  await (await saved).saveAs(filename);
  expect(fs.readFileSync(filename, 'utf8')).toContain('<!-- reyadmdx-highlights-v1:');
  await page.reload();
  await page.locator('#filePicker').setInputFiles(filename);
  await expect(marks).toHaveText(['نص', 'عربي']);
  await page.locator('#btnSettings').click();
  const exported = page.waitForEvent('download');
  await page.locator('#btnExportHtml').click();
  expect(fs.readFileSync(await (await exported).path(), 'utf8')).toContain('<mark class="mdx-highlight" data-color="green">نص</mark>');
  await page.locator('#btnCloseSettings').click();
  await page.locator('[data-view="split"]').click();
  await expect(editor).toHaveValue(source);
  await editor.fill('سطر جديد\n\n' + source);
  await expect(page.locator('#preview .md-p').first()).toHaveText('سطر جديد');
  await expect(marks).toHaveCount(2);
  await marks.first().evaluate(mark => {
    const range = document.createRange();
    range.selectNodeContents(mark);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
  });
  await page.locator('[data-highlight="remove"]').click();
  await expect(marks).toHaveText(['عربي']);
});

test('RTL default migrates once, and explicit alternatives persist', async ({ page }) => {
  await page.goto(standalone);
  await expect(page.locator('#dirSel')).toHaveValue('rtl');
  await expect(page.locator('#editor')).toHaveAttribute('dir', 'rtl');
  await page.locator('#dirSel').selectOption('ltr');
  await page.reload();
  await expect(page.locator('#dirSel')).toHaveValue('ltr');
  await page.evaluate(() => localStorage.setItem('mdx.settings', JSON.stringify({ _v: 2, dir: 'smart' })));
  await page.reload();
  await expect(page.locator('#dirSel')).toHaveValue('rtl');
  await page.locator('#dirSel').selectOption('smart');
  await page.reload();
  await expect(page.locator('#dirSel')).toHaveValue('smart');
});

test('typing, formatting, Tab, undo/redo and branching preserve document content', async ({ page }) => {
  await page.goto(standalone);
  const editor = await edit(page);
  await editor.pressSequentially('hello');
  await expect(page.locator('#btnUndo')).toBeEnabled();
  await page.locator('#btnUndo').click();
  await expect(editor).toHaveValue('');
  await page.locator('#btnRedo').click();
  await expect(editor).toHaveValue('hello');
  await editor.press('Control+a');
  await editor.press('Control+b');
  await expect(editor).toHaveValue('**hello**');
  await editor.press('Control+z');
  await expect(editor).toHaveValue('hello');
  await editor.press('Control+Shift+z');
  await expect(editor).toHaveValue('**hello**');
  await editor.press('End');
  await editor.press('Tab');
  await expect(editor).toHaveValue('**hello**  ');
  await editor.press('Control+z');
  await expect(editor).toHaveValue('**hello**');
  await editor.pressSequentially('!');
  await expect(page.locator('#btnRedo')).toBeDisabled();
});

test('large paste scrolls the textarea; one edge button toggles both directions', async ({ page }) => {
  await page.goto(standalone);
  const editor = await edit(page);
  await editor.fill(longText);
  // Pasting typically leaves the caret and textarea at the bottom.
  await editor.evaluate(el => { el.setSelectionRange(el.value.length, el.value.length); el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
  const edge = page.locator('#btnScrollEdge');
  await expect(edge).toBeVisible();
  await expect(edge).toHaveAttribute('data-edge', 'top');
  await edge.click();
  await expect.poll(() => editor.evaluate(el => el.scrollTop)).toBe(0);
  await expect(edge).toHaveAttribute('data-edge', 'bottom');
  await edge.click();
  await expect.poll(() => editor.evaluate(el => el.scrollTop > 100)).toBe(true);
  await page.locator('[data-view="split"]').click();
  await editor.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => page.locator('#panePreview').evaluate(el => el.scrollTop > 100)).toBe(true);
});

test('opening a different file resets history; TXT works on a phone layout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(standalone);
  const editor = await edit(page);
  await editor.fill('old content');
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#filePicker').setInputFiles({ name: 'ملاحظات.txt', mimeType: 'text/plain', buffer: Buffer.from(longText) });
  await expect(editor).toHaveValue(longText);
  await expect(page.locator('#fileName')).toHaveText('ملاحظات.txt');
  await expect(page.locator('#btnUndo')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('#btnToc').click();
  await expect(page.locator('#btnToc')).toHaveAttribute('aria-expanded', 'true');
});

test('Electron clipboard paste, native context menu, menu undo/redo and branding', async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'reyad-mdx-test-'));
  const { ELECTRON_RUN_AS_NODE, ...env } = process.env;
  const electron = await _electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=' + userData], cwd: process.cwd(), env });
  try {
    const page = await electron.firstWindow();
    await expect(page).toHaveTitle(/ReyadMDX/);
    const editor = await edit(page);
    await editor.focus();
    await electron.evaluate(({ clipboard }) => clipboard.writeText('مرحبا من الحافظة\nconst value = 42;'));
    await editor.press('Control+v');
    await expect(editor).toHaveValue('مرحبا من الحافظة\nconst value = 42;');
    await editor.press('Control+z');
    await expect(editor).toHaveValue('');
    await editor.press('Control+y');
    await expect(editor).toHaveValue('مرحبا من الحافظة\nconst value = 42;');
    await electron.evaluate(({ Menu }) => {
      const build = Menu.buildFromTemplate;
      Menu.buildFromTemplate = function (template) {
        global.contextItems = template.map(item => ({ label: item.label, enabled: item.enabled, role: item.role }));
        const menu = build.call(this, template);
        menu.popup = () => {};
        return menu;
      };
    });
    await editor.press('Control+a');
    await editor.click({ button: 'right' });
    await expect.poll(() => electron.evaluate(() => global.contextItems || [])).toEqual(expect.arrayContaining([
      expect.objectContaining({ role: 'copy', enabled: true }),
      expect.objectContaining({ role: 'paste', enabled: true }),
      expect.objectContaining({ label: 'تراجع / Undo', enabled: true })
    ]));
    await electron.evaluate(({ Menu }) => Menu.getApplicationMenu().items[1].submenu.items[0].click());
    await expect(editor).toHaveValue('');
    await electron.evaluate(({ Menu }) => Menu.getApplicationMenu().items[1].submenu.items[1].click());
    await expect(editor).toHaveValue('مرحبا من الحافظة\nconst value = 42;');
    await page.locator('[data-view="preview"]').click();
    await page.locator('#preview').evaluate(el => {
      const range = document.createRange(); range.selectNodeContents(el);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    });
    await page.locator('#preview').click({ button: 'right' });
    const items = await electron.evaluate(() => global.contextItems);
    expect(items.some(item => item.role === 'copy')).toBe(true);
    expect(items.some(item => item.role === 'paste')).toBe(false);
  } finally {
    await electron.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(win => win.destroy()));
    await electron.close();
  }
});

test('renders anchors, HTML blocks/comments, edge-case Markdown, Arabic/English bidi and search accurately', async ({ page }) => {
  await page.goto(standalone);
  const editor = await edit(page);
  const sample = [
    '\uFEFF# الرئيسية',
    '',
    '| القسم | الرابط |',
    '|---|---|',
    '| 1 | [كيف تستخدم هذا الملف؟](#section-1) |',
    '| 2 | [Main](#main) |',
    '| 3 | [المرجع][guide] |',
    '',
    '<!-- تعليق مخفي -->',
    '',
    '<a id="section-1"></a>',
    '',
    '## 1. كيف تستخدم هذا الملف؟',
    '',
    '<a name="main"></a>',
    '',
    '### Main Section',
    '',
    'النص يُبنى على `max_items` و public/_redirects مع /_admin/delete وحساب 2 ** 3 و 4 ** 5.',
    '',
    '**نص غامق مع `كود ** داخلي` في السطر** ومقارنة من $10، 20$ دولار.',
    '',
    'النمط [^a-z] في النص لا يتحول لحاشية بينما المرجع الحقيقي[^1] يعمل.',
    '',
    '<details>',
    '<summary>تفاصيل إضافية</summary>',
    '',
    'فقرة **مهمة** داخل التفاصيل مع <a href="javascript:alert(1)" onclick="evil()">رابط منقّى</a>.',
    '',
    '</details>',
    '',
    '```sh',
    'npx --no-install supabase --linked',
    '```',
    '',
    '```dotenv',
    'VITE_URL=https://example.com',
    '```',
    '',
    '$$',
    'E = mc^2',
    '$$',
    '',
    '- عنصر قائمة',
    '## C#',
    '',
    '[guide]: https://example.com "الدليل"',
    '[^1]: حاشية فعلية.'
  ].join('\n');

  await editor.fill(sample);
  await page.locator('[data-view="preview"]').click();

  const preview = page.locator('#preview');
  await expect(preview.locator('h1.md-h1')).toHaveText(/الرئيسية/);
  await expect(preview).not.toContainText('<a id="section-1">');
  await expect(preview).not.toContainText('<a name="main">');
  await expect(preview).not.toContainText('تعليق مخفي');
  await expect(preview).not.toContainText('</details>');

  await expect(preview.locator('#section-1')).toHaveCount(1);
  await expect(preview.locator('#main')).toHaveCount(1);
  await expect(preview.locator('a[href="https://example.com"]')).toHaveText('المرجع');
  await expect(preview.locator('details summary')).toHaveText('تفاصيل إضافية');
  await expect(preview.locator('details p strong')).toHaveText('مهمة');
  const sanitizedLink = preview.locator('details a');
  await expect(sanitizedLink).toHaveAttribute('href', '#');
  expect(await sanitizedLink.getAttribute('onclick')).toBeNull();

  await expect(preview).toContainText('2 ** 3 و 4 ** 5');
  await expect(preview).toContainText('public/_redirects');
  await expect(preview.locator('strong', { hasText: 'نص غامق مع' })).toHaveCount(1);
  await expect(preview.locator('.md-p bdi')).toHaveText(['$10', '20$']);
  await expect(preview).toContainText('[^a-z]');
  await expect(preview.locator('.md-fnref')).toHaveCount(1);
  await expect(preview.locator('.md-footnotes li')).toHaveCount(1);
  await expect(preview.locator('.md-math-block')).toHaveText('E = mc^2');
  await expect(preview.locator('h2.md-h2', { hasText: 'C#' })).toContainText('C#');
  await expect(preview.locator('code.lang-sh .tok-cmt')).toHaveCount(0);
  await expect(preview.locator('code.lang-dotenv .tok-cmt')).toHaveCount(0);

  // Clicking #section-1 and #main inside preview scrolls without colliding with app #main
  await preview.locator('a[href="#section-1"]').click();
  await preview.locator('a[href="#main"]').click();

  // Arabic search with Tashkeel highlights the exact word
  await page.locator('#search').fill('يبنى');
  await expect(page.locator('#preview .search-hit')).toHaveText(['يُبنى']);
});
