/* Run against an unlocked emulator/device with the debug APK installed.
   Requires adb on PATH; native picker labels below assume English system UI. */
const { _android } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

(async () => {
  const device = (await _android.devices())[0];
  assert.ok(device, 'Connect an Android device/emulator first');
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || (process.platform === 'win32' ? path.join(os.homedir(), 'AppData/Local/Android/Sdk') : '');
  const adb = sdk ? path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb') : 'adb';
  async function shell(command) { return execFileSync(adb, ['-s', device.serial(), 'shell', '-T', command], { timeout: 30000 }); }
  function readSavedFile(name) {
    const target = path.resolve('test-results', name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    // adb pull preserves bytes; shell cat can translate line endings on Windows.
    execFileSync(adb, ['-s', device.serial(), 'pull', '/sdcard/Download/' + name, target], { stdio: 'pipe' });
    return fs.readFileSync(target, 'utf8');
  }
  const stem = 'RMDX-' + String(Date.now()).slice(-6);
  const filename = stem + '.md', copyName = stem + '-copy.md';
  const original = '# اختبار عربي\n\nOpened with Android\n\n~~~mermaid\nflowchart LR\nA[بداية] --> B[نهاية]\n~~~\n\n- اشتراك ~100$/شهر → نص ~17$/شهر\n';
  const changed = '# محفوظ\n\n' + Array.from({ length: 200 }, (_, i) => 'سطر ' + i + ': example();').join('\n');
  try {
    device.setDefaultTimeout(15000);
    // cmd input works on newer Android images where the legacy input wrapper fails.
    async function nodes() {
      await shell('uiautomator dump /sdcard/reyad-check-ui.xml');
      const xml = (await shell('cat /sdcard/reyad-check-ui.xml')).toString();
      return [...xml.matchAll(/<node\b[^>]*>/g)].map(match => match[0]);
    }
    async function nativeTap(attribute, value) {
      let element;
      for (let attempt = 0; attempt < 6 && !element; attempt++) {
        // Drawers are last in the hierarchy; their labels can duplicate the background toolbar.
        element = (await nodes()).findLast(node => node.includes(attribute + '="' + value + '"'));
      }
      assert.ok(element, 'Native control missing: ' + value);
      const [x1, y1, x2, y2] = element.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);
      await shell('cmd input tap ' + Math.round((x1 + x2) / 2) + ' ' + Math.round((y1 + y2) / 2));
    }
    async function documentPage(name) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const resumed = await currentPage();
          resumed.setDefaultTimeout(15000);
          await resumed.waitForFunction(expected => document.getElementById('fileName')?.textContent === expected, name);
          return resumed;
        } catch (error) {
          if (attempt === 2 || !/closed|destroyed/i.test(error.message)) throw error;
        }
      }
    }
    async function currentPage() {
      let pid;
      for (let attempt = 0; attempt < 20 && !pid; attempt++) {
        pid = (await shell('pidof dev.reyad.mdx || true')).toString().trim();
        if (!pid) await new Promise(resolve => setTimeout(resolve, 250));
      }
      assert.ok(pid, 'Android did not resume the Activity');
      return (await device.webView({ socketName: 'webview_devtools_remote_' + pid })).page();
    }
    await shell('am force-stop com.microsoft.playwright.androiddriver');
    await shell('am force-stop dev.reyad.mdx');
    await device.push(Buffer.from(original), '/sdcard/Download/' + filename);
    await shell('am start -W -f 0x10008000 -n dev.reyad.mdx/.MainActivity');
    let page = await currentPage();
    page.setDefaultTimeout(15000);
    await page.waitForFunction(() => !!window.mdxNative);
    assert.deepEqual(await page.evaluate(() => window.mdxNative.getAppInfo()), {
      version: require('../package.json').version, platform: 'android', portable: false
    });
    assert.equal(await page.locator('#btnVersion').textContent(), 'v' + require('../package.json').version);
    // Start independently of drafts left by a previous interrupted smoke test.
    await page.evaluate(() => { window.smokeConfirm = window.confirm; window.confirm = () => true; });
    await page.locator('#btnNew').click();
    await page.waitForFunction(() => document.getElementById('editor').value === '');
    await page.evaluate(() => { window.confirm = window.smokeConfirm; });
    const fontWidths = [];
    await page.locator('#btnSettings').click();
    await page.locator('#btnResetSettings').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'sepia');
    assert.equal(await page.locator('#fontSel').inputValue(), '"Almarai","Segoe UI",sans-serif');
    assert.equal(await page.locator('#fontSel option').count(), 4, 'Android should offer only available fonts');
    for (const family of ['Cairo', 'Almarai', 'Tajawal']) {
      await page.locator('#fontSel').selectOption('"' + family + '","Segoe UI",sans-serif');
      const font = await page.evaluate(async family => {
        const sample = 'اختبار العربية للتأكد من تغير الخط English';
        const normal = await document.fonts.load('16px ' + family, sample);
        const bold = await document.fonts.load('bold 16px ' + family, sample);
        const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
        context.font = '24px ' + family;
        return { loaded: normal.length > 0 && bold.length > 0 && normal.concat(bold).every(f => f.status === 'loaded'),
          editor: getComputedStyle(document.getElementById('editor')).fontFamily,
          preview: getComputedStyle(document.getElementById('preview')).fontFamily,
          width: context.measureText(sample).width };
      }, family);
      assert.ok(font.loaded, family + ' must load actual Arabic/Latin glyphs inside Android CSP');
      assert.ok(font.editor.includes(family) && font.preview.includes(family), 'Font must apply to editor and preview');
      fontWidths.push(font.width);
    }
    assert.equal(new Set(fontWidths).size, 3, 'The three fonts must render differently');
    await page.locator('#btnCloseSettings').click();
    console.log('PASS: Android Sepia/Almarai defaults and bundled normal/bold fonts in editor and preview');
    assert.equal(await page.locator('#dirSel').inputValue(), 'rtl');
    for (const extension of ['md', 'markdown', 'mdown', 'mkd', 'mdx', 'txt']) {
      for (const mime of ['text/plain', 'application/octet-stream']) {
        const matches = await shell('cmd package query-activities --brief -a android.intent.action.VIEW -t ' + mime + ' -d content://example/documents/sample.' + extension);
        assert.ok(matches.toString().includes('dev.reyad.mdx'), 'Missing file association: ' + extension + ' / ' + mime);
      }
    }
    await page.locator('#btnOpen').click();
    await nativeTap('content-desc', 'Show roots');
    await nativeTap('text', device.model());
    await nativeTap('text', 'Download');
    await nativeTap('text', filename);
    page = await documentPage(filename);
    await page.locator('[data-view="preview"]').click();
    assert.deepEqual(await page.locator('#preview .md-li bdi').allTextContents(), ['~100$', '~17$']);
    await page.waitForFunction(() => document.querySelector('#preview .md-diagram img')?.naturalWidth > 0);
    console.log('PASS: Offline Mermaid in Android WebView');
    async function selectPrice() {
      await page.locator('#preview .md-li bdi').first().evaluate(price => {
        const range = document.createRange();
        range.selectNodeContents(price);
        window.getSelection().removeAllRanges();
        window.getSelection().addRange(range);
      });
    }
    await selectPrice();
    await page.locator('[data-highlight="yellow"]').click();
    await page.locator('#preview mark.mdx-highlight[data-color="yellow"]').waitFor();
    await page.locator('#btnSave').click();
    await page.waitForFunction(() => !document.getElementById('pathbar').classList.contains('is-dirty'));
    assert.match(readSavedFile(filename), /<!-- reyadmdx-highlights-v1:/);
    // Let WebView flush its asynchronous localStorage writes before terminating the process.
    await shell('input keyevent KEYCODE_HOME');
    await new Promise(resolve => setTimeout(resolve, 1500));
    await shell('am force-stop dev.reyad.mdx');
    await shell('am start -W -n dev.reyad.mdx/.MainActivity');
    page = await documentPage(filename);
    assert.equal(await page.locator('#preview mark.mdx-highlight').textContent(), '~100$');
    await selectPrice();
    await page.locator('[data-highlight="remove"]').click();
    await page.locator('#preview mark.mdx-highlight').waitFor({ state: 'detached' });
    console.log('PASS: WebView RTL pricing, color selection, and native save persisted after restart');

    const editor = page.locator('#editor');
    assert.equal(await editor.inputValue(), original);
    await page.locator('[data-view="editor"]').click();
    await editor.fill(changed);
    await page.locator('#btnUndo').click(); assert.equal(await editor.inputValue(), original);
    await page.locator('#btnRedo').click(); assert.equal(await editor.inputValue(), changed);
    await editor.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
    await page.locator('#btnScrollEdge').click(); assert.equal(await editor.evaluate(el => el.scrollTop), 0);
    await page.locator('#btnScrollEdge').click(); assert.ok(await editor.evaluate(el => el.scrollTop > 100));
    await page.locator('#btnSave').click();
    await page.waitForFunction(() => !document.getElementById('pathbar').classList.contains('is-dirty'));
    assert.equal(readSavedFile(filename), changed);
    console.log('PASS: file associations, native open, UTF-8, undo/redo, scroll, save');

    await page.locator('#btnSaveAs').click();
    await nativeTap('class', 'android.widget.EditText');
    await shell('cmd input keyevent KEYCODE_MOVE_END');
    await shell('cmd input keyevent ' + Array(80).fill('KEYCODE_DEL').join(' '));
    await shell('cmd input text ' + copyName);
    await nativeTap('text', 'SAVE');
    page = await documentPage(copyName);
    assert.equal(readSavedFile(copyName), changed);
    console.log('PASS: native Save As and document filename');

    await shell('am start -W -n dev.reyad.mdx/.MainActivity -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT received-shared-text');
    await page.waitForFunction(() => document.getElementById('editor').value === 'received-shared-text');
    console.log('PASS: warm-start shared text intent');
    await page.locator('#btnNew').click();
    await page.waitForFunction(() => document.getElementById('editor').value === '');
    assert.equal(await page.locator('#editor').inputValue(), '');
    assert.equal(await page.evaluate(() => localStorage.getItem('mdx.android.draft')), null);
    await page.locator('#editor').fill('new unsaved draft');
    await page.evaluate(() => { window.confirm = () => false; });
    await page.locator('#btnCloseDoc').click();
    assert.equal(await page.locator('#editor').inputValue(), 'new unsaved draft');
    await page.evaluate(() => { window.confirm = () => true; });
    await page.locator('#btnCloseDoc').click();
    await page.waitForFunction(() => document.getElementById('editor').value === '');
    await shell('am force-stop dev.reyad.mdx');
    await shell('am start -W -n dev.reyad.mdx/.MainActivity');
    page = await currentPage();
    await page.waitForFunction(() => !!window.mdxNative);
    assert.equal(await page.locator('#editor').inputValue(), '');
    assert.equal(await page.locator('#fontSel').inputValue(), '"Tajawal","Segoe UI",sans-serif');
    console.log('PASS: New/Close document, discard cancellation, cold restart stays empty, font choice persists');
    await page.locator('[data-view="preview"]').click();
    fs.mkdirSync(path.resolve('test-results'), { recursive: true });
    fs.writeFileSync(path.resolve('test-results/android-smoke.png'), await device.screenshot());
  } finally {
    await shell('rm -f /sdcard/Download/' + filename + ' /sdcard/Download/' + copyName + ' /sdcard/Download/' + copyName + '.txt /sdcard/reyad-check-ui.xml');
    await device.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
