/* ==========================================================================
   ReyadMDX — محرك Markdown داخلي (تنقية المخرجات باستخدام DOMPurify)
   مصمم خصيصًا لدعم العربية + الإنجليزية + النص المختلط بدون مشاكل bidi.
   القاعدة الذهبية: كل عنصر كتلي ياخد dir="auto"، وكل نص لاتيني/كود
   ياخد عزل اتجاهي (bdi / unicode-bidi: isolate).
   ========================================================================== */
(function (global) {
  'use strict';

  /* ----------------------------- أدوات مساعدة ---------------------------- */

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escAttr(s) {
    return esc(s).replace(/'/g, '&#39;');
  }

  // روابط آمنة فقط
  function safeUrl(url) {
    var u = String(url || '').trim();
    if (/[\x00-\x1f]/.test(u) || (/^[a-z][a-z0-9+.\-]*:/i.test(u) && !/^(?:https?:\/\/|mailto:|data:)/i.test(u))) return '#';
    if (/^\s*data:/i.test(u) && !/^\s*data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml);/i.test(u)) return '#';
    return u;
  }

  // تنقية وسوم HTML المسموح بها من أي خصائص تنفيذية أو روابط خطرة
  function sanitizeTag(tagHtml) {
    if (/^<\s*\/|^<!--/i.test(tagHtml)) return tagHtml;
    return tagHtml.replace(/<([a-zA-Z0-9]+)([\s\S]*?)(\/?)>/, function (_, tag, attrs, selfClose) {
      if (!attrs) return '<' + tag + selfClose + '>';
      var clean = '';
      var attrRe = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      var m;
      while ((m = attrRe.exec(attrs))) {
        var name = m[1];
        var lname = name.toLowerCase();
        if (/^on/.test(lname)) continue;
        var val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : m[4]);
        if (val === undefined) {
          clean += ' ' + name;
        } else {
          if (lname === 'href' || lname === 'src' || lname === 'action' || lname === 'formaction' || lname === 'poster') {
            val = safeUrl(val);
          }
          clean += ' ' + name + '="' + escAttr(val) + '"';
        }
      }
      return '<' + tag + clean + selfClose + '>';
    });
  }

  function sanitizeHtmlBlock(raw) {
    return String(raw)
      .replace(/<\s*\/?\s*(?:script|style|object|embed|applet|base|meta|link|form)\b[^>]*>/gi, function (m) {
        return esc(m);
      })
      .replace(/<([a-zA-Z][a-zA-Z0-9-]*)(\s[^>]*?)?(\/?)>/g, function (m) {
        return sanitizeTag(m);
      });
  }

  // توليد معرّف (id) يدعم العربية
  function slugify(text, used) {
    var s = String(text)
      .replace(/<[^>]+>/g, '')
      .trim()
      .toLowerCase()
      .replace(/[\s ]+/g, '-')
      .replace(/[^؀-ۿݐ-ݿ\w\-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (!s) s = 'sec';
    if (used) {
      var base = s, n = 1;
      while (used[s]) { s = base + '-' + (++n); }
      used[s] = true;
    }
    return s;
  }

  // هل النص يبدأ بحرف عربي؟ (لتحديد الاتجاه يدويًا عند الحاجة)
  var RTL_RE = /[֑-߿יִ-﷽ﹰ-ﻼ]/;
  var LTR_RE = /[A-Za-zÀ-ɏ]/;

  // حروف عربية وحروف لاتينية (للعدّ، مش لأول حرف)
  var AR_G = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/g;
  var LA_G = /[A-Za-zÀ-ɏ]/g;

  // نسبة العربي اللي بعدها نعتبر النص عربي بالكامل (20%)
  var AR_RATIO = 0.2;

  // ينضّف النص من الكود والروابط والوسوم قبل العدّ
  function plainOf(text) {
    return String(text)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/~~~[\s\S]*?~~~/g, ' ')
      .replace(/`[^`]*`/g, ' ')
      .replace(/(!?\[[^\]]*\])\([^)]*\)/g, '$1')
      .replace(/(\[[^\]]*\])\[[^\]]*\]/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/<[^>]*>/g, ' ');
  }

  /* اتجاه النص الذكي:
     الاعتماد على "أول حرف" (dir=auto) بيكسر العناوين والجمل اللي بتبدأ
     بكلمة إنجليزية وباقيها عربي. فبنعدّ الحروف: لو نسبة العربي معتبرة
     يبقى البلوك كله RTL، ولو مفيش عربي خالص يبقى LTR. */
  function detectDir(text) {
    var t = plainOf(text);
    var ar = (t.match(AR_G) || []).length;
    var la = (t.match(LA_G) || []).length;
    if (!ar && !la) return 'auto';
    if (!ar) return 'ltr';
    if (!la) return 'rtl';
    return (ar / (ar + la) >= AR_RATIO) ? 'rtl' : 'ltr';
  }

  // وضع الاتجاه الحالي: smart | rtl | ltr | auto
  var DIRMODE = 'smart';

  // يرجّع سمة dir الجاهزة للحقن في الوسم (أو فراغ لو الأنسب يرث من الأب)
  function dattr(text) {
    if (DIRMODE === 'rtl') return ' dir="rtl"';
    if (DIRMODE === 'ltr') return ' dir="ltr"';
    if (DIRMODE === 'auto') return ' dir="auto"';
    var d = detectDir(text);
    return d === 'auto' ? '' : ' dir="' + d + '"';
  }

  /* --------------------------- المعالجة السطرية --------------------------- */

  var TEX_SYM = {
    '\\leftarrow': '←', '\\rightarrow': '→', '\\to': '→', '\\gets': '←',
    '\\Leftarrow': '⇐', '\\Rightarrow': '⇒', '\\leftrightarrow': '↔', '\\Leftrightarrow': '⇔',
    '\\uparrow': '↑', '\\downarrow': '↓', '\\longleftarrow': '⟵', '\\longrightarrow': '⟶',
    '\\times': '×', '\\div': '÷', '\\pm': '±', '\\approx': '≈', '\\neq': '≠',
    '\\le': '≤', '\\leq': '≤', '\\ge': '≥', '\\geq': '≥', '\\checkmark': '✓', '\\infty': '∞'
  };

  function matchClose(src, start, open, close) {
    // يرجّع فهرس القوس المغلق المطابق مع تخطي الهروب والكود السطري
    var depth = 0;
    for (var i = start; i < src.length; i++) {
      var c = src[i];
      if (c === '\\') { i++; continue; }
      if (c === '`' && open !== '(') {
        var run = /^`+/.exec(src.slice(i))[0];
        var closeRe = new RegExp('(^|[^`])' + run + '(?!`)');
        var cm = closeRe.exec(src.slice(i + run.length));
        if (cm) { i += run.length + cm.index + cm[1].length + run.length - 1; continue; }
        i += run.length - 1; continue;
      }
      if (c === open) depth++;
      else if (c === close) { depth--; if (depth === 0) return i; }
    }
    return -1;
  }

  function findDelimEnd(src, start, delim, isUnderscore) {
    var ch0 = delim[0];
    var dlen = delim.length;
    var runStart = start;
    while (runStart > 0 && src[runStart - 1] === ch0) runStart--;
    var runEnd = start + dlen;
    while (runEnd < src.length && src[runEnd] === ch0) runEnd++;

    var afterRun = src[runEnd];
    if (!afterRun || /\s/.test(afterRun)) return -1;
    if (isUnderscore && /[\p{L}\p{N}_]/u.test(src[runStart - 1] || '')) return -1;

    var j = start + dlen;
    while (j < src.length) {
      var ch = src[j];
      if (ch === '\\' && j + 1 < src.length) { j += 2; continue; }
      if (ch === '`') {
        var run = /^`+/.exec(src.slice(j))[0];
        var closeRe = new RegExp('(^|[^`])' + run + '(?!`)');
        var cm = closeRe.exec(src.slice(j + run.length));
        if (cm) { j += run.length + cm.index + cm[1].length + run.length; continue; }
        j += run.length; continue;
      }
      if (ch === '<') {
        var tm = /^<(?:!--[\s\S]*?--|(?:https?|ftp):\/\/[^>\s]+|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+|\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*)?\/?)>/.exec(src.slice(j));
        if (tm) { j += tm[0].length; continue; }
      }
      if (src.startsWith(delim, j) && j > start + dlen) {
        var cStart = j;
        while (cStart > start + dlen && src[cStart - 1] === ch0) cStart--;
        var cEnd = j + dlen;
        while (cEnd < src.length && src[cEnd] === ch0) cEnd++;
        if (delim === '**' && src[j + 2] === '*') {
          j = cEnd - 2;
        }
        var prev = src[cStart - 1];
        var next = src[cEnd] || '';
        if (prev && !/\s/.test(prev) && (!isUnderscore || !/[\p{L}\p{N}_]/u.test(next))) {
          return j;
        }
      }
      j++;
    }
    return -1;
  }

  function parseLinkDest(src, i) {
    // src[i] === '('  → يرجّع {href, title, end}
    var end = matchClose(src, i, '(', ')');
    if (end === -1) return null;
    var raw = src.slice(i + 1, end).trim();
    var href = raw, title = '';
    var tm = /^(<[^>]*>|\S+)\s+["'(]([\s\S]*)["')]$/.exec(raw);
    if (tm) { href = tm[1]; title = tm[2]; }
    href = href.replace(/^<|>$/g, '');
    return { href: href, title: title, end: end };
  }

  function inline(src, ctx) {
    var out = '';
    var i = 0;
    var n = src.length;

    while (i < n) {
      var c = src[i];

      /* --- هروب \x --- */
      if (c === '\\' && i + 1 < n && /[!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~]/.test(src[i + 1])) {
        out += esc(src[i + 1]); i += 2; continue;
      }

      /* --- كود سطري `code` : يُعزل اتجاهيًا دائمًا --- */
      if (c === '`') {
        var openRun = /^`+/.exec(src.slice(i))[0];
        var closeCodeRe = new RegExp('(^|[^`])' + openRun + '(?!`)');
        var afterOpenCode = src.slice(i + openRun.length);
        var cm = closeCodeRe.exec(afterOpenCode);
        if (cm) {
          var codeEnd = cm.index + cm[1].length;
          var code = afterOpenCode.slice(0, codeEnd);
          if (code.length >= 2 && /^ /.test(code) && / $/.test(code) && /[^ ]/.test(code)) code = code.slice(1, -1);
          out += '<code class="md-code-inline" dir="ltr">' + esc(code) + '</code>';
          i += openRun.length + codeEnd + openRun.length; continue;
        }
        out += esc(openRun); i += openRun.length; continue;
      }

      /* --- معادلة $$...$$ سطرية --- */
      if (c === '$' && src[i + 1] === '$') {
        var dmm = /^\$\$([^\n$](?:[\s\S]*?[^\s$])?)\$\$(?!\$)/.exec(src.slice(i));
        if (dmm) {
          out += '<span class="md-math md-math-display" dir="ltr">' + esc(dmm[1].trim()) + '</span>';
          i += dmm[0].length; continue;
        }
      }

      /* --- معادلة $...$ (تُعرض ككود مائل) --- */
      if (c === '$' && src[i - 1] !== '$' && src[i + 1] !== '$') {
        var mm = /^\$(\S(?:[^\n$]*?[^\s$])?)\$(?![\p{Nd}$])/u.exec(src.slice(i));
        // An amount ending in $ is common in RTL prose. A closing dollar
        // followed by a digit belongs to the next price, not this expression.
        if (/\p{Nd}/u.test(src[i - 1] || '')) mm = null;
        if (mm && (/،/.test(mm[1]) || (!/\\/.test(mm[1]) && /\p{Script=Arabic}/u.test(mm[1])) || /^\p{Nd}[\p{Nd}.,٫٬]*[،\s]+\p{Nd}/u.test(mm[1]))) mm = null;
        if (mm) {
          // رموز LaTeX البسيطة (زي $\leftarrow$) تتحول للرمز نفسه
          var sym = TEX_SYM[mm[1].trim()];
          if (sym) { out += sym; i += mm[0].length; continue; }
          out += '<span class="md-math" dir="ltr">' + esc(mm[1]) + '</span>';
          i += mm[0].length; continue;
        }
      }

      if (/[~$\p{Nd}]/u.test(c) && !/[\w\p{Nd}.$]/u.test(src[i - 1] || '')) {
        var amount = /^~?(?:\$\p{Nd}+(?:[.,٫٬]\p{Nd}+)*|\p{Nd}+(?:[.,٫٬]\p{Nd}+)*\$)/u.exec(src.slice(i));
        if (amount) {
          out += '<bdi dir="ltr">' + esc(amount[0]) + '</bdi>';
          i += amount[0].length; continue;
        }
      }

      /* --- صورة ![alt](src) --- */
      if (c === '!' && src[i + 1] === '[') {
        var ib = matchClose(src, i + 1, '[', ']');
        if (ib !== -1) {
          var caption = src.slice(i + 2, ib);
          var refMatch = /^\[([^\]]*)\]/.exec(src.slice(ib + 1));
          var imageRef = ctx.refs[((refMatch && refMatch[1]) || caption).trim().replace(/\s+/g, ' ').toLowerCase()];
          if (imageRef && src[ib + 1] !== '(') {
            out += '<img class="md-img" src="' + escAttr(safeUrl(imageRef.href)) + '" alt="' + escAttr(caption) + '"' +
              (imageRef.title ? ' title="' + escAttr(imageRef.title) + '"' : '') + ' loading="lazy">';
            i = ib + 1 + (refMatch ? refMatch[0].length : 0); continue;
          }
        }
        if (ib !== -1 && src[ib + 1] === '(') {
          var idest = parseLinkDest(src, ib + 1);
          if (idest) {
            var alt = src.slice(i + 2, ib);
            out += '<img class="md-img" src="' + escAttr(safeUrl(idest.href)) + '" alt="' + escAttr(alt) + '"' +
              (idest.title ? ' title="' + escAttr(idest.title) + '"' : '') + ' loading="lazy">';
            i = idest.end + 1; continue;
          }
        }
      }

      /* --- حاشية سفلية [^1] (فقط لو لها تعريف في المستند) --- */
      if (c === '[' && src[i + 1] === '^') {
        var fm = /^\[\^([^\]]+)\]/.exec(src.slice(i));
        if (fm && Object.prototype.hasOwnProperty.call(ctx.footnotes, fm[1])) {
          var key = fm[1];
          ctx.fnOrder = ctx.fnOrder || [];
          var idx = ctx.fnOrder.indexOf(key);
          if (idx === -1) { ctx.fnOrder.push(key); idx = ctx.fnOrder.length - 1; }
          out += '<sup class="md-fnref"><a href="#fn-' + escAttr(slugify(key)) + '" id="fnref-' +
            escAttr(slugify(key)) + '">[' + (idx + 1) + ']</a></sup>';
          i += fm[0].length; continue;
        }
      }

      /* --- رابط [نص](هدف)  أو  [نص][مرجع] --- */
      if (c === '[') {
        var b = matchClose(src, i, '[', ']');
        if (b !== -1) {
          var label = src.slice(i + 1, b);
          if (src[b + 1] === '(') {
            var dest = parseLinkDest(src, b + 1);
            if (dest) {
              out += '<a class="md-link" href="' + escAttr(safeUrl(dest.href)) + '"' +
                (dest.title ? ' title="' + escAttr(dest.title) + '"' : '') + '>' +
                inline(label, ctx) + '</a>';
              i = dest.end + 1; continue;
            }
          }
          var rm = /^\[([^\]]*)\]/.exec(src.slice(b + 1));
          var refKey = (rm ? (rm[1] || label) : label).trim().replace(/\s+/g, ' ').toLowerCase();
          var ref = Object.prototype.hasOwnProperty.call(ctx.refs, refKey) ? ctx.refs[refKey] : null;
          if (ref && (rm || !/^\[/.test(src.slice(b + 1)))) {
            out += '<a class="md-link" href="' + escAttr(safeUrl(ref.href)) + '"' +
              (ref.title ? ' title="' + escAttr(ref.title) + '"' : '') + '>' + inline(label, ctx) + '</a>';
            i = b + 1 + (rm ? rm[0].length : 0); continue;
          }
        }
      }

      /* --- تعليق HTML / رابط تلقائي / وسوم HTML مسموح بها --- */
      if (c === '<') {
        if (src.startsWith('<!--', i)) {
          var endCmt = src.indexOf('-->', i + 4);
          if (endCmt !== -1) { i = endCmt + 3; continue; }
        }
        var am = /^<((?:https?|ftp):\/\/[^>\s]+)>/.exec(src.slice(i));
        if (am) {
          out += '<a class="md-link" href="' + escAttr(safeUrl(am[1])) + '" dir="ltr">' + esc(am[1]) + '</a>';
          i += am[0].length; continue;
        }
        var em = /^<([^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)>/.exec(src.slice(i));
        if (em) {
          out += '<a class="md-link" href="mailto:' + escAttr(em[1]) + '" dir="ltr">' + esc(em[1]) + '</a>';
          i += em[0].length; continue;
        }
        // وسوم HTML مسموح بها بشكل محدود مع تنقية الخصائص
        var hm = /^<\/?(a|img|b|i|u|em|strong|sub|sup|br|hr|wbr|kbd|mark|small|span|del|ins|abbr|bdi|bdo|dir|ruby|rt|code|var|samp|q|cite|time)(\s[^<>]*)?\/?>/i.exec(src.slice(i));
        if (hm) { out += sanitizeTag(hm[0]); i += hm[0].length; continue; }
      }

      /* --- رابط عاري https://... --- */
      if ((c === 'h' || c === 'w') && (i === 0 || !/[A-Za-z0-9]/.test(src[i - 1])) && /^(https?:\/\/|www\.)/.test(src.slice(i))) {
        var bm = /^((?:https?:\/\/|www\.)[^\s<>\[\]«»"']+)/.exec(src.slice(i));
        if (bm) {
          var url = bm[1].replace(/[.,;:!?،؛؟]+$/, '');
          while (/\)$/.test(url) && (url.match(/\(/g) || []).length < (url.match(/\)/g) || []).length) {
            url = url.slice(0, -1).replace(/[.,;:!?،؛؟]+$/, '');
          }
          var full = /^www\./.test(url) ? 'https://' + url : url;
          out += '<a class="md-link" href="' + escAttr(safeUrl(full)) + '" dir="ltr">' + esc(url) + '</a>';
          i += url.length; continue;
        }
      }

      /* --- تشديد / مائل / شطب / تظليل --- */
      var endIdx;
      if (src.startsWith('***', i) && (endIdx = findDelimEnd(src, i, '***', false)) !== -1) {
        out += '<strong><em>' + inline(src.slice(i + 3, endIdx), ctx) + '</em></strong>'; i = endIdx + 3; continue;
      }
      if (src.startsWith('**', i) && (endIdx = findDelimEnd(src, i, '**', false)) !== -1) {
        out += '<strong>' + inline(src.slice(i + 2, endIdx), ctx) + '</strong>'; i = endIdx + 2; continue;
      }
      if (c === '*' && (endIdx = findDelimEnd(src, i, '*', false)) !== -1) {
        out += '<em>' + inline(src.slice(i + 1, endIdx), ctx) + '</em>'; i = endIdx + 1; continue;
      }
      if (src.startsWith('___', i) && (endIdx = findDelimEnd(src, i, '___', true)) !== -1) {
        out += '<strong><em>' + inline(src.slice(i + 3, endIdx), ctx) + '</em></strong>'; i = endIdx + 3; continue;
      }
      if (src.startsWith('__', i) && (endIdx = findDelimEnd(src, i, '__', true)) !== -1) {
        out += '<strong>' + inline(src.slice(i + 2, endIdx), ctx) + '</strong>'; i = endIdx + 2; continue;
      }
      if (c === '_' && (endIdx = findDelimEnd(src, i, '_', true)) !== -1) {
        out += '<em>' + inline(src.slice(i + 1, endIdx), ctx) + '</em>'; i = endIdx + 1; continue;
      }
      if (src.startsWith('~~', i) && (endIdx = findDelimEnd(src, i, '~~', false)) !== -1) {
        out += '<del>' + inline(src.slice(i + 2, endIdx), ctx) + '</del>'; i = endIdx + 2; continue;
      }
      if (src.startsWith('==', i) && (endIdx = findDelimEnd(src, i, '==', false)) !== -1) {
        out += '<mark>' + inline(src.slice(i + 2, endIdx), ctx) + '</mark>'; i = endIdx + 2; continue;
      }

      /* --- فاصل سطر --- */
      if (c === '\n') { out += '<br>'; i++; continue; }

      out += esc(c);
      i++;
    }

    return out;
  }

  /* ------------------------------ كتل المستند ----------------------------- */

  var BULLET = /^([ \t]*)([-*+])[ \t]+(.*)$/;
  var ORDERED = /^([ \t]*)(\d{1,9})([.)])[ \t]+(.*)$/;
  var ORDERED_ONE = /^[ \t]*1[.)][ \t]+/;
  var TABLE_SEP = /^[ \t]{0,3}\|?[ \t]*:?-{1,}:?[ \t]*(\|[ \t]*:?-{1,}:?[ \t]*)*\|?[ \t]*$/;
  var HR_RE = /^[ \t]{0,3}((\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/;
  var HEADING_ATX_RE = /^[ \t]{0,3}(#{1,6})(?:[ \t]+|$)/;
  var ANCHOR_LINE_RE = /^[ \t]{0,3}(?:<a\s+(?:[^>]*\b(?:id|name)\s*=\s*(?:"[^"]+"|'[^']+')[^>]*)(?:\/>|>\s*<\/a>)[ \t]*)+$/i;
  var HTML_OPEN_RE = /^[ \t]{0,3}<(svg|div|section|details|summary|table|thead|tbody|tr|th|td|figure|figcaption|p|center|iframe|video|audio|source|img|hr|br|dl|dt|dd|h[1-6]|ul|ol|li|blockquote|pre|article|aside|header|footer|main|nav|address|picture)\b/i;
  var HTML_CLOSE_RE = /^[ \t]{0,3}<\/(div|section|details|summary|table|figure|figcaption|p|center|dl|blockquote|article|aside|header|footer|main|nav|address|picture|ul|ol|li|h[1-6]|pre)>[ \t]*$/i;
  var CONTAINER_TAGS = /^(div|section|details|summary|center|figure|figcaption|blockquote|article|aside|header|footer|main|nav|address)$/i;
  var REF_DEF_RE = /^[ \t]{0,3}\[([^\]^]+)\]:[ \t]*(<[^>]*>|\S+)(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?[ \t]*$/;
  var FN_DEF_RE = /^[ \t]{0,3}\[\^([^\]]+)\]:[ \t]*(.*)$/;

  function indentOf(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === ' ') n++;
      else if (s[i] === '\t') n += 4;
      else break;
    }
    return n;
  }

  function parseFenceOpen(line) {
    var fm = /^([ \t]*)(`{3,}|~{3,})[ \t]*([^\s]*)[ \t]*(.*)$/.exec(line);
    if (!fm) return null;
    var fence = fm[2][0];
    if (fence === '`' && (fm[3] + fm[4]).indexOf('`') !== -1) return null;
    return { fence: fence, len: fm[2].length, lang: fm[3].toLowerCase() };
  }

  function isTableStart(lines, idx) {
    return lines[idx] && lines[idx].indexOf('|') !== -1 &&
      lines[idx + 1] && TABLE_SEP.test(lines[idx + 1]);
  }

  function isBlockInterrupt(lines, idx, allowAnyOrdered) {
    var l = lines[idx];
    if (l === undefined || /^[ \t]*$/.test(l)) return true;
    if (HEADING_ATX_RE.test(l)) return true;
    if (/^[ \t]{0,3}>/.test(l)) return true;
    if (parseFenceOpen(l)) return true;
    if (HR_RE.test(l)) return true;
    if (BULLET.test(l) || (allowAnyOrdered ? ORDERED.test(l) : ORDERED_ONE.test(l))) return true;
    if (isTableStart(lines, idx)) return true;
    if (/^[ \t]{0,3}\$\$/.test(l)) return true;
    if (/^[ \t]{0,3}<!--/.test(l) && (l.indexOf('-->') === -1 || /-->[ \t]*$/.test(l))) return true;
    if (ANCHOR_LINE_RE.test(l) || HTML_OPEN_RE.test(l) || HTML_CLOSE_RE.test(l)) return true;
    return false;
  }

  function hasUnclosedContainer(rawHtml) {
    var depth = 0;
    rawHtml.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^<>]*)?(\/?)>/g, function (_, close, tag, selfClose) {
      if (selfClose || !CONTAINER_TAGS.test(tag)) return;
      if (close) depth = Math.max(0, depth - 1);
      else depth++;
    });
    return depth > 0;
  }

  function collectDefinitions(lines, ctx) {
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var f = parseFenceOpen(line);
      if (f) {
        var cl = new RegExp('^[ \\t]*' + (f.fence === '`' ? '`' : '~') + '{' + f.len + ',}[ \\t]*$');
        i++;
        while (i < lines.length && !cl.test(lines[i])) i++;
        i++;
        continue;
      }
      var dm = REF_DEF_RE.exec(line);
      if (dm) {
        var refKey = dm[1].trim().replace(/\s+/g, ' ').toLowerCase();
        var href = dm[2].replace(/^<|>$/g, '');
        var title = dm[3] !== undefined ? dm[3] : (dm[4] !== undefined ? dm[4] : (dm[5] || ''));
        if (!title && lines[i + 1]) {
          var tm = /^[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\))[ \t]*$/.exec(lines[i + 1]);
          if (tm) {
            title = tm[1] !== undefined ? tm[1] : (tm[2] !== undefined ? tm[2] : (tm[3] || ''));
            i++;
          }
        }
        if (!Object.prototype.hasOwnProperty.call(ctx.refs, refKey)) {
          ctx.refs[refKey] = { href: href, title: title };
        }
        i++;
        continue;
      }
      var fdm = FN_DEF_RE.exec(line);
      if (fdm) {
        var body = [fdm[2]];
        var k = i + 1;
        while (k < lines.length && (/^[ \t]{4,}/.test(lines[k]) ||
          (!/^[ \t]*$/.test(lines[k]) && !/^\[\^/.test(lines[k]) && indentOf(lines[k]) > 0))) {
          body.push(lines[k].replace(/^[ \t]{1,4}/, ''));
          k++;
        }
        ctx.footnotes[fdm[1]] = body.join('\n');
        i = k;
        continue;
      }
      i++;
    }
  }

  function cleanTocText(txt) {
    return String(txt)
      .replace(/<[^>]+>/g, '')
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
      .replace(/\\([!"#$%&'()*+,\-./:;<=>?@\[\\\]^_`{|}~])/g, '$1')
      .replace(/[*_`~]/g, '')
      .trim();
  }

  function parseBlocks(lines, ctx) {
    var html = '';
    var i = 0;

    function isBlank(l) { return l === undefined || /^[ \t]*$/.test(l); }

    while (i < lines.length) {
      var line = lines[i];

      /* --- سطر فارغ --- */
      if (isBlank(line)) { i++; continue; }

      /* --- كتلة كود مسيّجة ``` أو ~~~ --- */
      var fm = parseFenceOpen(line);
      if (fm) {
        var fence = fm.fence, flen = fm.len, lang = fm.lang;
        var buf = [], j = i + 1;
        var cl = new RegExp('^[ \\t]*' + (fence === '`' ? '`' : '~') + '{' + flen + ',}[ \\t]*$');
        while (j < lines.length) {
          if (cl.test(lines[j])) break;
          buf.push(lines[j]); j++;
        }
        var codeText = buf.join('\n');
        html += '<div class="md-codeblock" data-lang="' + escAttr(lang) + '">' +
          '<div class="md-codebar"><span class="md-lang">' + esc(lang || 'text') + '</span>' +
          '<button class="md-copy" type="button" data-copy>نسخ</button></div>' +
          '<pre dir="ltr"><code class="lang-' + escAttr(lang) + '">' +
          highlight(codeText, lang) + '</code></pre></div>';
        i = j + 1; continue;
      }

      /* --- تعليق HTML --- */
      if (/^[ \t]{0,3}<!--/.test(line) && (line.indexOf('-->') === -1 || /-->[ \t]*$/.test(line))) {
        var hc = i;
        while (hc < lines.length && lines[hc].indexOf('-->') === -1) hc++;
        i = hc + 1; continue;
      }

      /* --- مرساة HTML مستقلة <a id="..."></a> أو <a name="..."></a> --- */
      if (ANCHOR_LINE_RE.test(line)) {
        var anchors = '';
        line.replace(/<a\s+([^>]*?)(?:\/>|>\s*<\/a>)/gi, function (_, attrs) {
          var idMatch = /\b(?:id|name)\s*=\s*(?:"([^"]+)"|'([^']+)')/i.exec(attrs);
          if (idMatch) {
            anchors += '<a id="' + escAttr(idMatch[1] || idMatch[2]) + '" class="md-anchor-target"></a>';
          }
        });
        html += anchors;
        i++; continue;
      }

      /* --- تعريف مرجع رابط --- */
      var dm = REF_DEF_RE.exec(line);
      if (dm) {
        var dmKey = dm[1].trim().replace(/\s+/g, ' ').toLowerCase();
        var dmHref = dm[2].replace(/^<|>$/g, '');
        var dmTitle = dm[3] !== undefined ? dm[3] : (dm[4] !== undefined ? dm[4] : (dm[5] || ''));
        if (!dmTitle && lines[i + 1] && /^[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\))[ \t]*$/.test(lines[i + 1])) {
          var tmNext = /^[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\))[ \t]*$/.exec(lines[i + 1]);
          dmTitle = tmNext[1] !== undefined ? tmNext[1] : (tmNext[2] !== undefined ? tmNext[2] : (tmNext[3] || ''));
          i++;
        }
        if (!Object.prototype.hasOwnProperty.call(ctx.refs, dmKey)) {
          ctx.refs[dmKey] = { href: dmHref, title: dmTitle };
        }
        i++; continue;
      }

      /* --- تعريف حاشية [^1]: نص --- */
      var fdm = FN_DEF_RE.exec(line);
      if (fdm) {
        var body = [fdm[2]];
        var k = i + 1;
        while (k < lines.length && (/^[ \t]{4,}/.test(lines[k]) || (!isBlank(lines[k]) && !/^\[\^/.test(lines[k]) && indentOf(lines[k]) > 0))) {
          body.push(lines[k].replace(/^[ \t]{1,4}/, '')); k++;
        }
        ctx.footnotes[fdm[1]] = body.join('\n');
        i = k; continue;
      }

      /* --- كتلة معادلة رياضية $$...$$ --- */
      if (/^[ \t]{0,3}\$\$/.test(line)) {
        var sameLineMath = /^[ \t]{0,3}\$\$(.+?)\$\$[ \t]*$/.exec(line);
        if (sameLineMath) {
          html += '<div class="md-math-block" dir="ltr">' + esc(sameLineMath[1].trim()) + '</div>';
          i++; continue;
        }
        if (/^[ \t]{0,3}\$\$[ \t]*$/.test(line)) {
          var mb = [], mj = i + 1;
          while (mj < lines.length && !/^[ \t]{0,3}\$\$[ \t]*$/.test(lines[mj])) {
            mb.push(lines[mj]); mj++;
          }
          if (mj < lines.length) {
            html += '<div class="md-math-block" dir="ltr">' + esc(mb.join('\n').trim()) + '</div>';
            i = mj + 1; continue;
          }
        }
      }

      /* --- خط فاصل --- */
      if (HR_RE.test(line)) {
        html += '<hr class="md-hr">'; i++; continue;
      }

      /* --- عنوان ATX --- */
      var hm = /^[ \t]{0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/.exec(line);
      if (hm && (hm[2] !== undefined || /^[ \t]{0,3}#{1,6}[ \t]*$/.test(line))) {
        var lvl = hm[1].length;
        var txt = (hm[2] || '').replace(/[ \t]+#+[ \t]*$/, '').trim();
        var inner = inline(txt, ctx);
        var id = slugify(txt, ctx.usedIds);
        ctx.toc.push({ level: lvl, text: cleanTocText(txt), id: id, dir: detectDir(txt) });
        html += '<h' + lvl + ' id="' + escAttr(id) + '" class="md-h md-h' + lvl + '"' + dattr(txt) + '>' +
          '<a class="md-anchor" href="#' + escAttr(id) + '" aria-hidden="true">#</a>' + inner + '</h' + lvl + '>';
        i++; continue;
      }

      /* --- عنوان Setext --- */
      if (!isBlank(lines[i + 1]) && /^[ \t]{0,3}(=+|-{2,})[ \t]*$/.test(lines[i + 1] || '') && !BULLET.test(line)) {
        var slvl = /=/.test(lines[i + 1]) ? 1 : 2;
        var sid = slugify(line, ctx.usedIds);
        ctx.toc.push({ level: slvl, text: cleanTocText(line), id: sid, dir: detectDir(line) });
        html += '<h' + slvl + ' id="' + escAttr(sid) + '" class="md-h md-h' + slvl + '"' + dattr(line) + '>' +
          '<a class="md-anchor" href="#' + escAttr(sid) + '" aria-hidden="true">#</a>' +
          inline(line.trim(), ctx) + '</h' + slvl + '>';
        i += 2; continue;
      }

      /* --- اقتباس --- */
      if (/^[ \t]{0,3}>/.test(line)) {
        var qb = [], q = i;
        while (q < lines.length && (/^[ \t]{0,3}>/.test(lines[q]) || (!isBlank(lines[q]) && qb.length && !isBlockInterrupt(lines, q, true)))) {
          qb.push(lines[q].replace(/^[ \t]{0,3}>[ ]?/, '')); q++;
        }
        var cls = 'md-quote';
        var first = qb[0] || '';
        var cm2 = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION|INFO|هام|تنبيه|ملاحظة)\]\s*(.*)$/i.exec(first);
        var title = '';
        if (cm2) {
          cls += ' md-callout md-callout-' + cm2[1].toLowerCase();
          title = cm2[1];
          qb[0] = cm2[2] || '';
        }
        html += '<blockquote class="' + cls + '"' + dattr(qb.join(' ')) + '>' +
          (title ? '<div class="md-callout-title"' + dattr(title) + '>' + esc(title) + '</div>' : '') +
          parseBlocks(qb, ctx) + '</blockquote>';
        i = q; continue;
      }

      /* --- جدول GFM --- */
      if (isTableStart(lines, i)) {
        var splitRow = function (r) {
          r = r.trim().replace(/^\|/, '').replace(/\|$/, '');
          var cells = [], cur = '', inCode = false;
          for (var x = 0; x < r.length; x++) {
            var ch = r[x];
            if (ch === '\\' && r[x + 1] === '|') { cur += '|'; x++; continue; }
            if (ch === '`') {
              if (!inCode && r.indexOf('`', x + 1) !== -1) inCode = true;
              else if (inCode) inCode = false;
            }
            if (ch === '|' && !inCode) { cells.push(cur); cur = ''; continue; }
            cur += ch;
          }
          cells.push(cur);
          return cells.map(function (s) { return s.trim(); });
        };
        var head = splitRow(line);
        var aligns = splitRow(lines[i + 1]).map(function (s) {
          if (/^:.*:$/.test(s)) return 'center';
          if (/^:/.test(s)) return 'start';
          if (/:$/.test(s)) return 'end';
          return '';
        });
        /* صف مقطوع: النسخ من صفحات الشات بيحوّل <br><br> جوه الخلية لأسطر
           فاضية، فالصف بيتقسم نصين. لو الهيدر بيقفل بـ | والصف لأ، نكمّل
           الصف من الأسطر اللي بعده (متخطين الفاضي) لحد ما يتقفل. */
        var pipeEnd = /\|[ \t]*$/;
        var headClosed = pipeEnd.test(line);
        var rows = [], r2 = i + 2;
        var tablePlain = [line];
        while (r2 < lines.length && !isBlank(lines[r2]) && lines[r2].indexOf('|') !== -1 &&
          (/^[ \t]*\|/.test(lines[r2]) || !isBlockInterrupt(lines, r2, true))) {
          var rowSrc = lines[r2], nxt = r2 + 1, joins = 0;
          while (headClosed && !pipeEnd.test(rowSrc) && joins < 8) {
            var nb = nxt;
            while (nb < lines.length && isBlank(lines[nb])) nb++;
            if (nb >= lines.length || lines[nb].indexOf('|') === -1 || /^[ \t]*\|/.test(lines[nb])) break;
            rowSrc += ' ' + lines[nb].trim();
            nxt = nb + 1; joins++;
          }
          tablePlain.push(rowSrc);
          rows.push(splitRow(rowSrc)); r2 = nxt;
        }
        var t = '<div class="md-tablewrap"' + dattr(tablePlain.join(' ')) + '><table class="md-table"><thead><tr>';
        head.forEach(function (h, ci) {
          t += '<th' + dattr(h) + (aligns[ci] ? ' style="text-align:' + aligns[ci] + '"' : '') + '>' + inline(h, ctx) + '</th>';
        });
        t += '</tr></thead><tbody>';
        rows.forEach(function (row) {
          t += '<tr>';
          for (var ci = 0; ci < head.length; ci++) {
            var cell = row[ci] === undefined ? '' : row[ci];
            t += '<td' + dattr(cell) + (aligns[ci] ? ' style="text-align:' + aligns[ci] + '"' : '') + '>' +
              inline(cell, ctx) + '</td>';
          }
          t += '</tr>';
        });
        t += '</tbody></table></div>';
        html += t; i = r2; continue;
      }

      /* --- قوائم --- */
      if (BULLET.test(line) || ORDERED.test(line)) {
        var res = parseList(lines, i, ctx);
        html += res.html; i = res.next; continue;
      }

      /* --- كود بمسافات بادئة (4) --- */
      if (/^(\t| {4})/.test(line) && !ctx.inListTight) {
        var ib2 = [], p = i;
        while (p < lines.length && (/^(\t| {4})/.test(lines[p]) || isBlank(lines[p]))) {
          ib2.push(lines[p].replace(/^(\t| {4})/, '')); p++;
        }
        while (ib2.length && isBlank(ib2[ib2.length - 1])) ib2.pop();
        html += '<div class="md-codeblock"><div class="md-codebar"><span class="md-lang">text</span>' +
          '<button class="md-copy" type="button" data-copy>نسخ</button></div>' +
          '<pre dir="ltr"><code>' + esc(ib2.join('\n')) + '</code></pre></div>';
        i = p; continue;
      }

      /* --- وسم إغلاق HTML خام مستقل --- */
      if (HTML_CLOSE_RE.test(line)) {
        html += line.trim();
        i++; continue;
      }

      /* --- HTML خام (كتلة) --- */
      if (HTML_OPEN_RE.test(line)) {
        if (/^\s*<svg\b/i.test(line)) {
          var endSvg = i;
          while (endSvg < lines.length && !/<\/svg\s*>/i.test(lines[endSvg])) endSvg++;
          if (endSvg < lines.length) {
            html += '<img class="md-img" alt="SVG" src="data:image/svg+xml;charset=utf-8,' +
              encodeURIComponent(lines.slice(i, endSvg + 1).join('\n').replace(/<svg\b(?![^>]*\bxmlns=)/i, '<svg xmlns="http://www.w3.org/2000/svg"')) + '">';
            i = endSvg + 1; continue;
          }
        }
        var hb = [], h2 = i;
        while (h2 < lines.length && !isBlank(lines[h2])) { hb.push(lines[h2]); h2++; }
        var rawBlock = sanitizeHtmlBlock(hb.join('\n'));
        if (hasUnclosedContainer(rawBlock)) html += rawBlock;
        else html += '<div class="md-rawhtml"' + dattr(hb.join(' ')) + '>' + rawBlock + '</div>';
        i = h2; continue;
      }

      /* --- فقرة --- */
      var pb = [], pi = i;
      while (pi < lines.length && (pi === i || !isBlockInterrupt(lines, pi, false))) {
        pb.push(lines[pi]); pi++;
      }
      if (!pb.length) { pb.push(lines[i]); pi = i + 1; }
      var ptxt = pb.join('\n').replace(/[ ]{2,}\n/g, '\n');
      html += '<p class="md-p"' + dattr(ptxt) + '>' + inline(ptxt.trim(), ctx) + '</p>';
      i = pi;
    }

    return html;
  }

  function parseList(lines, start, ctx) {
    var first = lines[start];
    var om = ORDERED.exec(first);
    var ordered = !!om;
    var baseIndent = indentOf(first);
    var startNum = ordered ? parseInt(om[2], 10) : 1;
    var items = [];
    var i = start;
    var loose = false;

    while (i < lines.length) {
      var l = lines[i];
      if (/^[ \t]*$/.test(l)) {
        // سطر فارغ: نتحقق هل القائمة مستمرة
        var k = i + 1;
        while (k < lines.length && /^[ \t]*$/.test(lines[k])) k++;
        if (k < lines.length && (indentOf(lines[k]) > baseIndent ||
          ((BULLET.test(lines[k]) || ORDERED.test(lines[k])) && indentOf(lines[k]) >= baseIndent))) {
          loose = true; i = k; continue;
        }
        break;
      }
      var bm2 = BULLET.exec(l), om2 = ORDERED.exec(l);
      var ind = indentOf(l);

      if ((bm2 || om2) && ind <= baseIndent + 1) {
        if (ind < baseIndent) break;
        var isOrd = !!om2;
        if (isOrd !== ordered && items.length) break;
        var content = isOrd ? om2[4] : bm2[3];
        items.push([content]);
        i++;
        continue;
      }
      if (!items.length) break;
      if (ind > baseIndent || /^[ \t]/.test(l)) {
        items[items.length - 1].push(l.replace(new RegExp('^[ \\t]{0,' + (baseIndent + 2) + '}'), ''));
        i++; continue;
      }
      if (isBlockInterrupt(lines, i, true)) break;
      // استمرار كسول للفقرة
      items[items.length - 1].push(l);
      i++;
    }

    var tag = ordered ? 'ol' : 'ul';
    var out = '<' + tag + ' class="md-list' + (loose ? ' md-loose' : '') + '"' +
      (ordered && startNum !== 1 ? ' start="' + startNum + '"' : '') + '>';
    var hasTask = false;

    items.forEach(function (itemLines) {
      var body = itemLines.join('\n');
      var task = /^\[([ xX])\]\s+([\s\S]*)$/.exec(body);
      var checked = false, isTask = false;
      if (task) {
        isTask = true; hasTask = true;
        checked = task[1].toLowerCase() === 'x';
        body = task[2];
      }
      var sub = parseBlocks(body.split('\n'), ctx);
      // في العناصر المضغوطة نشيل غلاف <p> الوحيد
      if (!loose) {
        var only = /^<p class="md-p"[^>]*>([\s\S]*?)<\/p>([\s\S]*)$/.exec(sub);
        if (only && only[2].indexOf('<p ') === -1) sub = only[1] + only[2];
      }
      out += '<li class="md-li' + (isTask ? ' md-task' : '') + '"' + dattr(body) + '>' +
        (isTask ? '<input type="checkbox" class="md-check" disabled' + (checked ? ' checked' : '') + '> ' : '') +
        sub + '</li>';
    });

    out += '</' + tag + '>';
    if (hasTask) out = out.replace('class="md-list', 'class="md-list md-tasklist');
    return { html: out, next: i };
  }

  /* --------------------------- تلوين الكود البسيط -------------------------- */

  var KEYWORDS = {
    js: 'const let var function return if else for while class new this async await import export from default try catch finally throw typeof instanceof null undefined true false extends super yield of in delete void switch case break continue do static get set',
    ts: 'const let var function return if else for while class new this async await import export from default try catch finally throw typeof instanceof null undefined true false interface type enum implements public private protected readonly extends super as satisfies',
    py: 'def class return if elif else for while import from as try except finally raise with lambda None True False and or not in is pass break continue global nonlocal yield async await assert del',
    sql: 'select from where insert update delete create table alter drop join left right inner outer on group by order having limit offset union all as and or not null primary key foreign references index values into set distinct case when then end',
    sh: 'if then else fi for while do done case esac function return export local echo cd ls mkdir rm cp mv cat grep sed awk sudo apt npm node git',
    json: 'true false null',
    html: '', css: '', text: ''
  };
  var ALIAS = {
    javascript: 'js', jsx: 'js', node: 'js', typescript: 'ts', tsx: 'ts',
    python: 'py', bash: 'sh', shell: 'sh', zsh: 'sh', console: 'sh',
    yml: 'yaml', md: 'text', markdown: 'text'
  };

  function highlight(code, lang) {
    lang = ALIAS[lang] || lang;
    var e = esc(code);
    var kw = KEYWORDS[lang];

    // تعليقات ونصوص أولًا عبر عناصر نائبة
    // عناصر نائبة من منطقة الاستخدام الخاص حتى لا تلمسها قواعد التلوين
    var store = [];
    var ph = function (html) {
      var id = String(store.push(html) - 1).split('').map(function (dg) {
        return String.fromCharCode(0xE000 + (+dg));
      }).join('');
      return '\u0000' + id + '\u0000';
    };

    e = e.replace(/(&quot;(?:\\.|(?!&quot;)[^\n])*?&quot;|`[^`\n]*?`|'(?:\\.|[^'\n])*?'|"(?:\\.|[^"\n])*?")/g, function (m) {
      return ph('<span class="tok-str">' + m + '</span>');
    });
    if (/^(js|ts|css|scss|less|c|cpp|java|go|rs|rust|cs|php|swift|kt|dart|sql)$/.test(lang)) {
      e = e.replace(/\/\*[\s\S]*?\*\//g, function (m) { return ph('<span class="tok-cmt">' + m + '</span>'); });
    }
    if (/^(js|ts|c|cpp|java|go|rs|rust|cs|php|swift|kt|dart|jsonc)$/.test(lang)) {
      e = e.replace(/(^|[^:])(\/\/[^\n]*)/g, function (_, pre, cmt) {
        return pre + ph('<span class="tok-cmt">' + cmt + '</span>');
      });
    }
    if (/^(py|sh|yaml|dotenv|env|toml|ini|conf|rb|r|pl|php|dockerfile|makefile)$/.test(lang)) {
      e = e.replace(/(^|[ \t])(#[^\n]*)/g, function (_, pre, cmt) {
        if (/^#[0-9a-fA-F]{3,8}\b/.test(cmt)) return _ ;
        return pre + ph('<span class="tok-cmt">' + cmt + '</span>');
      });
    }
    if (/^(sql|lua|hs)$/.test(lang)) {
      e = e.replace(/(^|[ \t])(--[^\n]*)/g, function (_, pre, cmt) {
        return pre + ph('<span class="tok-cmt">' + cmt + '</span>');
      });
    }

    if (kw) {
      var re = new RegExp('\\b(' + kw.trim().split(/\s+/).join('|') + ')\\b', 'g');
      e = e.replace(re, '<span class="tok-kw">$1</span>');
    }
    e = e.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
    e = e.replace(/([A-Za-z_$][\w$]*)\s*\(/g, '<span class="tok-fn">$1</span>(');

    e = e.replace(/\u0000([\uE000-\uE009]+)\u0000/g, function (_, k) {
      var idx = k.split('').map(function (ch) { return ch.charCodeAt(0) - 0xE000; }).join('');
      return store[+idx];
    });
    return e;
  }

  /* ------------------------------- الواجهة -------------------------------- */

  function render(src, opts) {
    opts = opts || {};
    DIRMODE = (['smart', 'rtl', 'ltr', 'auto'].indexOf(opts.dir) !== -1) ? opts.dir : 'smart';
    src = String(src == null ? '' : src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');

    var ctx = {
      refs: Object.create(null), footnotes: Object.create(null), toc: [], usedIds: Object.create(null), fnOrder: []
    };

    var frontMatter = null;
    var fmm = /^---\n([\s\S]*?)\n---\n?/.exec(src);
    if (fmm) { frontMatter = fmm[1]; src = src.slice(fmm[0].length); }

    var lines = src.split('\n');
    collectDefinitions(lines, ctx);
    var html = parseBlocks(lines, ctx);

    // الحواشي
    if (ctx.fnOrder.length) {
      var f = '<section class="md-footnotes"><hr class="md-hr"><ol>';
      ctx.fnOrder.forEach(function (key) {
        var txt = ctx.footnotes[key] || '';
        f += '<li id="fn-' + escAttr(slugify(key)) + '"' + dattr(txt) + '>' + inline(txt, ctx) +
          ' <a class="md-fnback" href="#fnref-' + escAttr(slugify(key)) + '">↩</a></li>';
      });
      f += '</ol></section>';
      html += f;
    }

    var fmHtml = '';
    if (frontMatter && opts.showFrontMatter !== false) {
      fmHtml = '<div class="md-frontmatter" dir="auto"><pre dir="ltr">' + esc(frontMatter) + '</pre></div>';
    }

    var clean = global.DOMPurify.sanitize(fmHtml + html, {
      USE_PROFILES: { html: true, svg: true, svgFilters: true },
      FORBID_TAGS: ['style', 'form', 'textarea', 'select', 'foreignObject'],
      FORBID_ATTR: ['srcset']
    });
    return { html: clean, toc: ctx.toc, frontMatter: frontMatter, docDir: detectDir(src.slice(0, 8000)) };
  }

  global.MDX = { render: render, slugify: slugify, escape: esc, detectDir: detectDir, dirAttr: dattr };

})(typeof window !== 'undefined' ? window : this);
