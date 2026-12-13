/* يبني نسختين HTML مستقلتين تمامًا: نسخة محلية ونسخة GitHub Pages */
const fs = require('fs');
const path = require('path');
require('./scripts/sync-version');

const dir = path.join(__dirname, 'app');
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const fontsCss = fs.existsSync(path.join(dir, 'fonts.css')) ? fs.readFileSync(path.join(dir, 'fonts.css'), 'utf8') : '';
const css = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
const mobileCss = fs.readFileSync(path.join(dir, 'mobile.css'), 'utf8');
const md = fs.readFileSync(path.join(dir, 'markdown.js'), 'utf8');
const js = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const mobileJs = fs.readFileSync(path.join(dir, 'mobile.js'), 'utf8');

// دالة بدل نص عادي: تمنع تفسير $& و $' و $1 داخل المحتوى المحقون
function inject(src, needle, content) {
  if (src.indexOf(needle) === -1) throw new Error('placeholder not found: ' + needle);
  return src.replace(needle, function () { return content; });
}

const icon = fs.readFileSync(path.join(dir, 'repo-icon.svg')).toString('base64');
let out = inject(html, 'repo-icon.svg?v=2', 'data:image/svg+xml;base64,' + icon);
for (const name of ['mermaid', 'purify']) {
  const license = fs.readFileSync(path.join(dir, name + '.LICENSE'), 'utf8');
  out = inject(out, '</head>', '<!-- ' + name + '\n' + license.replace(/--/g, '—') + ' -->\n</head>');
}
if (fontsCss) {
  out = inject(
    out,
    '<link rel="stylesheet" href="fonts.css">',
    '<style>\n' + fontsCss + '\n</style>'
  );
}
out = inject(
  out,
  '<link rel="stylesheet" href="styles.css">',
  '<style>\n' + css + '\n</style>'
);
out = inject(out, '<link rel="stylesheet" href="mobile.css">', '<style>\n' + mobileCss + '\n</style>');
out = inject(out, '<script src="markdown.js"></script>', '<script>\n' + md + '\n</script>');
out = inject(
  out,
  '<script src="app.js"></script>',
  '<script>\n' + js + '\n</script>'
);
out = inject(out, '<script src="mobile.js"></script>', '<script>\n' + mobileJs + '\n</script>');
for (const file of ['version.js', 'updates.js', 'purify.min.js', 'mermaid.min.js', 'diagrams.js']) {
  out = inject(out, '<script src="' + file + '"></script>',
    '<script>\n' + fs.readFileSync(path.join(dir, file), 'utf8') + '\n</script>');
}

const targets = [
  path.join(__dirname, 'MDX-Reader-Standalone.html'),
  path.join(__dirname, 'docs', 'index.html')
];

fs.mkdirSync(path.join(__dirname, 'docs'), { recursive: true });
targets.forEach(function (target) {
  fs.writeFileSync(target, out, 'utf8');
  console.log('OK ->', target, (out.length / 1024).toFixed(1) + ' KB');
});
