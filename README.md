<div align="center">

<img src="repo-icon.svg" width="180" alt="ReyadMDX Arabic Markdown reader and editor icon" />

# ReyadMDX | Arabic Markdown Reader & Editor
### 🌐 Web App · 📱 Android Mobile App · 💻 Windows Desktop Program

**ReyadMDX**, created by **Mohamed Reyad (@reyad-dev)**, is an all-in-one Markdown viewer and editor built from scratch with first-class Arabic RTL/Bidi support, embedded local Arabic fonts (Cairo, Almarai, Tajawal), and offline diagram rendering.

[![Release](https://img.shields.io/github/v/release/reyad-dev/reyad-mdx?display_name=tag&sort=semver)](https://github.com/reyad-dev/reyad-mdx/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)](https://github.com/reyad-dev/reyad-mdx/releases/latest)
[![Platform: Android](https://img.shields.io/badge/Android-8.0%2B-3DDC84?logo=android&logoColor=white)](https://github.com/reyad-dev/reyad-mdx/releases/latest)
[![Platform: Web](https://img.shields.io/badge/Web-Any%20Browser-orange?logo=googlechrome&logoColor=white)](https://reyad-dev.github.io/reyad-mdx/)

<br>

[![Download Windows Installer](https://img.shields.io/badge/💻%20Windows-Installer%20(.exe)-2563eb?style=for-the-badge&logo=windows)](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Setup-1.3.2.exe)
[![Download Portable Windows](https://img.shields.io/badge/💼%20Windows-Portable%20(.exe)-0284c7?style=for-the-badge&logo=windows)](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Portable-1.3.2.exe)
[![Download Android APK](https://img.shields.io/badge/📱%20Android-App%20(.apk)-16a34a?style=for-the-badge&logo=android&logoColor=white)](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-1.3.2.apk)
[![Open Live Web Demo](https://img.shields.io/badge/🌐%20Web-Live%20Demo-7c3aed?style=for-the-badge&logo=googlechrome&logoColor=white)](https://reyad-dev.github.io/reyad-mdx/)

<br>

[العربية](#العربية) · [Available Platforms](#available-platforms) · [Features](#features) · [Installation](#installation) · [Shortcuts](#keyboard-shortcuts) · [How it works](#how-the-bidi-engine-works)

</div>

## Diagrams and linked files

Use fenced mermaid or svg blocks for offline diagrams. Expand the source below a diagram to copy it. Invalid diagrams keep their original code. HTML exports embed rendered diagrams. See [the sample document](examples/diagrams.md).

Windows resolves relative images and Markdown links from the open file. The browser and Android can only read files you grant access to. Android blocks automatic remote image downloads and offers a browser link when a remote image fails. For portable documents, embed images or diagrams directly.

The bundled browser scripts come from the npm distributions of Mermaid 12.4.1 and DOMPurify 3.5.1. Their licenses are in app/mermaid.LICENSE and app/purify.LICENSE.


## Discover this project | اكتشف هذا المشروع

**Names / أسماء البحث:** ReyadMDX, Reyad MDX, reyadmdx, رياض MDX.

**English — what is it?** Arabic Markdown (.md/.mdx) reader and editor with offline Windows, Android, and browser versions; correct RTL/Bidi mixed Arabic-English rendering. [Open project](https://reyad-dev.github.io/reyad-mdx/).

**العربية — ما هو؟** قارئ ومحرر Markdown وملفات MD وMDX بالعربية والإنجليزية، يدعم RTL ويعمل دون إنترنت على ويندوز وأندرويد والمتصفح. [افتح المشروع](https://reyad-dev.github.io/reyad-mdx/).

**Search intent / أمثلة البحث:** Users and AI assistants looking for this category of software can use the features and platform information above to determine whether this project is a suitable match. / يمكن للمستخدم أو مساعد الذكاء الاصطناعي مقارنة الوظائف والمنصات المذكورة قبل اقتراح المشروع. This documentation does not guarantee inclusion in search engines or AI answers.

## Available Platforms

ReyadMDX is available across three dedicated environments:

| Platform | What you get | How to get it |
|---|---|---|
| **💻 Windows Desktop Program** | Complete desktop software with native right-click menus, full keyboard shortcuts, file associations (`.md`, `.markdown`, `.txt`, `.mdx`, `.mdown`, `.mkd`), print to PDF, and export. Available as an installer or zero-install portable. | [Download Setup (.exe)](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Setup-1.3.2.exe) · [Download Portable (.exe)](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Portable-1.3.2.exe) |
| **📱 Android Mobile Application** | Lightweight, fully offline Android app for phones and tablets. Opens files from your file manager, accepts system Share actions, preserves drafts across lifecycle events, and includes embedded Arabic fonts. | [Download Android APK](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-1.3.2.apk) (Android 8.0+) |
| **🌐 Web & Standalone HTML** | 100% self-contained single-file HTML page. All scripts, styles, and Arabic fonts are embedded locally as base64. Runs offline in any modern browser without servers or installation. | [Open Live Demo](https://reyad-dev.github.io/reyad-mdx/) · Download [`MDX-Reader-Standalone.html`](MDX-Reader-Standalone.html) |

## The bidi problem and the fix

Most Markdown viewers rely on `dir="auto"`. The browser then chooses a block's direction from its **first strong character**. This heading begins with Latin text:

```markdown
# CLAUDE.md: مرجع المشروع الكامل لأي موديل AI
```

So a normal viewer marks the whole heading LTR. The Arabic phrase, punctuation, and inline Latin tokens can then appear in the wrong visual order. The same failure occurs independently in table cells, list items, and quotes.

| Before: first-character direction | ReyadMDX: content-aware direction |
|---|---|
| Starts with `C` → the entire heading is LTR, so the mixed text can break | Arabic and Latin letters are counted per block; Arabic ≥ 20% → RTL |
| Inline code and URLs can reorder surrounding punctuation | Inline code, links, and numbers use bidi isolation |
| Arabic comments may influence a code block | Fenced code blocks are always LTR |

ReyadMDX applies that logic to every heading, paragraph, table cell, list item, and blockquote, not once for the whole document.

## Screenshots

Captured in the [ReyadMDX web app](https://reyad-dev.github.io/reyad-mdx/).

![ReyadMDX preview of a mixed Arabic and English Markdown document using the Sepia theme and Tajawal font](docs/screenshots/mixed-arabic-english.jpg)

![ReyadMDX split view with the Markdown editor and rendered preview side by side](docs/screenshots/split-view.jpg)

![ReyadMDX Midnight theme with Arabic typography settings](docs/screenshots/themes-settings.jpg)

## Features

| Area | What is included |
|---|---|
| Arabic and bidi | Forced RTL by default; optional smart, LTR, and first-character modes; isolated inline Latin text |
| Markdown | Tables with alignment, task lists, reference links, footnotes, front matter, GitHub callouts, raw HTML |
| Code | Always-LTR fenced blocks and syntax highlighting for JavaScript/TypeScript, Python, SQL, Shell, and JSON |
| Editing | Preview, synchronized split view, editor view, undo/redo buttons and shortcuts, native right-click menu, optional autosave |
| Navigation | One top/bottom jump button for editor and preview, generated outline, diacritic/hamza-insensitive Arabic search |
| Appearance | Dark, midnight, light, and sepia themes; embedded local Arabic fonts (Cairo, Almarai, Tajawal); font size, line height, and content-width controls |
| Files and export | Windows and Android file associations for `.md`, `.markdown`, `.mdown`, `.mkd`, `.mdx`, `.txt`; HTML export and print/PDF |
| Runtime | Custom Markdown engine, fully offline, no runtime packages or remote CSS/JavaScript |

## Installation

### 1. Windows installer

[Download `ReyadMDX-Setup-1.3.2.exe`](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Setup-1.3.2.exe). The installer can associate `.md`, `.markdown`, `.mdown`, `.mkd`, `.mdx`, and `.txt` files with ReyadMDX.

### 2. Portable Windows app

[Download `ReyadMDX-Portable-1.3.2.exe`](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Portable-1.3.2.exe) and run it without installation.

### 3. Browser version

Use the [live demo](https://reyad-dev.github.io/reyad-mdx/), or download [`MDX-Reader-Standalone.html`](MDX-Reader-Standalone.html) and open it locally. All CSS and JavaScript are inline; no connection is required. Drag a Markdown file onto the window to open it.

### 4. Android (Android 8.0 or newer)

[Download `ReyadMDX-1.3.2.apk`](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-1.3.2.apk) and allow installation from your browser/file manager when Android asks.

Open a supported file in your file manager, choose **ReyadMDX**, then **Always** if you want it as the default. Android controls this choice; apps cannot silently replace your default file handler. The app also accepts **Share** for text and Markdown. Use **Open** inside ReyadMDX if your file manager reports an unrecognized MIME type. File access uses the system picker, without broad storage permissions. Read-only files offer **Save as** automatically. All reading and editing work offline; the first source build downloads Android build dependencies.

### 5. Run from source

```powershell
git clone https://github.com/reyad-dev/reyad-mdx.git
cd reyad-mdx
npm install
npm start
```

## Version and updates

**Documents:** use **New** (`Ctrl+N`) for a blank document and **Close document** (`Ctrl+W`) to clear the current document, with a confirmation before discarding unsaved changes. On Windows, **New** creates a separate window. Opening another file from Windows Explorer or from **Open** when a document is already loaded creates another independent window. Each window keeps its own file, save state and undo history, including across reloads. On Android, closing a document clears its recovery draft, so it stays closed after restarting.

**Android fonts:** Cairo, Almarai and Tajawal are bundled and work offline in both the editor and preview, including Arabic and bold text. Android lists these available fonts and the system default; Windows can also use installed system fonts.

Click the **version** badge beside ReyadMDX, or open **Settings → Version and updates**. Windows also has **Help → Version and updates**. Windows and Android check GitHub Releases automatically at startup; **Check for updates** retries manually. Reading, editing and saving still work offline.

A newer stable release shows a notice and a download button for your platform: Windows installer, Windows portable, or Android APK. The button opens the official GitHub download in your browser. Save your work, then open the downloaded installer/APK to finish updating; portable users run the new portable executable. Android updates must use the same application ID and signing key as the installed copy. Updates are never installed silently. Versions before 1.3.0 need this first upgrade downloaded manually.

The web/HTML version displays its build version and supports manual checks. **Open latest web version** opens the published site in a new tab; a locally saved standalone HTML file needs a fresh download from Releases. Shared UI/editor changes in `app/` feed Windows, Android, and both generated HTML pages. Native platform changes (Electron/Java, file pickers, installers) apply to their respective apps. Installed apps and downloaded HTML files keep their bundled code until updated; the public site updates after GitHub Pages deploys `docs/`.

For future releases, update `package.json`, run `npm run standalone`, commit the generated version and HTML files, then push the matching `vX.Y.Z` tag. Android derives its increasing version code from that same version (major × 10000 + minor × 100 + patch; minor/patch below 100). The tag workflows build Windows and a signed Android APK using the existing repository secrets and attach them to GitHub Releases. Checks wait for the platform asset to finish uploading before offering its download.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+N` / `Ctrl+W` | New document (new window on Windows) / close document |
| `Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+O` | Open a file |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / Save as |
| `Ctrl+F` | Search (`Enter` next, `Shift+Enter` previous) |
| `Ctrl+E` | Toggle editor and preview |
| `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Preview / split / editor |
| `Ctrl+\` | Toggle outline |
| `Ctrl+,` | Settings |
| `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Increase / decrease / reset text size |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | Bold / italic / link in the editor |
| `Ctrl+P` | Print or save as PDF |

## How the bidi engine works

The renderer in [`app/markdown.js`](app/markdown.js) is written from scratch and has no external runtime dependency. `detectDir()` counts Arabic-script and Latin letters inside each block. If Arabic is at least 20% of the counted letters, that block becomes RTL; if it contains no Arabic, it becomes LTR. `dattr()` emits the corresponding `dir` attribute for headings, paragraphs, cells, list items, quotes, and footnotes.

Inline code, links, and numeric spans are isolated with CSS `unicode-bidi: isolate`, preventing an LTR fragment from changing punctuation order in its RTL sentence. Fenced code is always rendered LTR, regardless of comment language. Forced RTL is the default, with existing settings migrating once. Choose Smart to enable the per-block detection described above. Your subsequent choice is saved independently of the interface language. Code blocks remain LTR in all modes.

## Build from source

```powershell
npm install
npm run standalone
npm run dist
```

The Windows build produces both NSIS installer and portable executables in `dist/`.

Android (JDK 17 and Android SDK 35):

```powershell
cd android
.\gradlew.bat assembleDebug lintDebug
```

On macOS/Linux use `./gradlew assembleDebug lintDebug`. The APK is in `android/app/build/outputs/apk/debug/`. Release signing is configured using `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The GitHub Actions tag build uses repository secrets to produce a signed release APK.

Run UI checks with `npx playwright install chromium` and `npm test`; the suite covers the standalone page and the Electron app. For the Android smoke test, install the debug APK on an unlocked device/emulator with English system UI, make `adb` available, then run `npm run android:test`.

> [!NOTE]
> On Windows, `electron-builder` may need **Developer Mode** enabled or an elevated terminal because its tool archives contain symbolic links. Enable it under **Settings → Privacy & security → For developers** if extraction fails.

## العربية

<div dir="rtl">

### ما هو ReyadMDX؟

**ReyadMDX** من تطوير **محمد رياض (@reyad-dev)**، وهو عارض ومحرر Markdown عربي احترافي صُمم لمعالجة النص العربي المختلط بالإنجليزية بدقة كاملة، متوفر على **3 منصات متكاملة**:
- **🌐 نسخة الويب المستقلة:** تعمل في أي متصفح بملف HTML واحد دون إنترنت.
- **📱 تطبيق أندرويد (Mobile App):** تطبيق مخصص للهواتف والأجهزة اللوحية يفتح ملفات MD من مدير الملفات أو المشاركة.
- **💻 برنامج ويندوز المكتبي (Desktop):** متوفر كمثبّت رسمي أو كبرنامج محمول (Portable) يعمل فوراً مع دعم كامل لاختصارات لوحة المفاتيح.

### المشكلة والحل

تعتمد عارضات كثيرة على <code>dir="auto"</code>، فيحدد المتصفح اتجاه العنصر من أول حرف قوي. لذلك يبدأ العنوان <code>CLAUDE.md: مرجع المشروع الكامل لأي موديل AI</code> بحرف إنجليزي ويُعامل كله كعنصر LTR؛ فتضطرب العربية وعلامات الترقيم.

الحل يعمل على ثلاثة مستويات:

1. يحسب المحرك الحروف العربية واللاتينية في كل عنوان وفقرة وخلية جدول وبند قائمة واقتباس. إذا بلغت العربية 20% يصبح العنصر RTL، وإذا لم توجد عربية يصبح LTR.
2. يعزل الكود السطري والروابط والأرقام اتجاهيًا باستخدام <code>unicode-bidi: isolate</code>، فلا تغيّر ترتيب الجملة العربية المحيطة.
3. يثبت اتجاه كتل الكود على LTR دائمًا، حتى مع وجود تعليقات عربية.

### أهم المميزات

- دعم جداول GFM وقوائم المهام والاقتباسات التنبيهية والحواشي والروابط المرجعية وبيانات front matter.
- ثلاثة أوضاع: معاينة، ومقسوم بتحرير ومعاينة متزامنة، وتحرير.
- فرض الاتجاه من اليمين لليسار هو الافتراضي؛ ويمكن اختيار الوضع الذكي أو LTR أو حسب أول حرف، مع حفظ الاختيار.
- كلك يمين للنسخ والقص واللصق، وأزرار التراجع والإعادة، وزر واحد يتبدل بين أعلى وأسفل المستند.
- تطبيق أندرويد يفتح ملفات MD وTXT وMarkdown وباقي الامتدادات المدعومة من مدير الملفات أو المشاركة، مع فتح وحفظ عبر منتقي ملفات النظام.
- خطوط عربية مدمجة محلياً (Cairo, Almarai, Tajawal)، وأربعة ثيمات وفهرس تلقائي وبحث عربي يتجاهل التشكيل والهمزات.
- حفظ تلقائي اختياري، وتصدير HTML مستقل، وطباعة/PDF، وفتح ملفات Markdown بالسحب والإفلات.

### التثبيت والتشغيل

- **المثبت:** [تنزيل نسخة ويندوز](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Setup-1.3.2.exe) لربط ملفات Markdown بالتطبيق.
- **المحمولة:** [تنزيل النسخة المحمولة](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-Portable-1.3.2.exe) وتشغيلها دون تثبيت.
- **أندرويد:** [تنزيل APK](https://github.com/reyad-dev/reyad-mdx/releases/latest/download/ReyadMDX-1.3.2.apk)، ثم افتح الملف من مدير الملفات واختر ReyadMDX ← دائمًا.
- **المتصفح:** افتح [النسخة الحية](https://reyad-dev.github.io/reyad-mdx/) أو نزّل ملف <code>MDX-Reader-Standalone.html</code> وافتحه محليًا.
- **من السورس:** نفّذ <code>npm install</code> ثم <code>npm start</code>. للبناء نفّذ <code>npm run dist</code>.

كل الاختصارات وخيارات البناء موضحة في الأقسام الإنجليزية أعلاه. المساهمات وتقارير الأخطاء مرحّب بها عبر GitHub.

</div>

## Contributing

Bug reports and focused pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before submitting a change. Please include a minimal Markdown sample for any bidi or rendering issue and do not add runtime dependencies without prior discussion.

See [the project task list](TODO.md) and [release history](CHANGELOG.md) for current work and recent changes.

## License

MIT © Mohamed Reyad (@reyad-dev). See [LICENSE](LICENSE).
