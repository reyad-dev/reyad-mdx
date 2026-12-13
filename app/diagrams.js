/* Offline diagrams. Keep generated SVG in an image context, outside the document DOM. */
(function () {
  'use strict';
  var sequence = 0;
  if (window.mermaid) {
    mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true,
      htmlLabels: false, maxTextSize: 50000, maxEdges: 500,
      secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'maxEdges', 'suppressErrorRendering']
    });
  }

  async function toImage(source, lang) {
    if (lang === 'mermaid') {
      source = (await mermaid.render('mdxDiagram' + (++sequence), source)).svg;
    }
    var img = new Image();
    img.alt = lang === 'mermaid' ? 'Mermaid' : 'SVG';
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
      source.replace(/<svg\b(?![^>]*\bxmlns=)/i, '<svg xmlns="http://www.w3.org/2000/svg"'));
    await img.decode();
    return img;
  }

  window.renderDiagrams = async function (root, english) {
    var blocks = root.querySelectorAll('.md-codeblock[data-lang="mermaid"], .md-codeblock[data-lang="svg"]');
    for (var block of blocks) {
      if (!root.contains(block)) return;
      var code = block.querySelector('pre code');
      if (!code) continue;
      try {
        var img = await toImage(code.textContent, block.dataset.lang);
        if (!root.contains(block)) return;
        var figure = document.createElement('figure');
        figure.className = 'md-diagram';
        var details = document.createElement('details');
        var summary = document.createElement('summary');
        summary.textContent = english ? 'Source' : 'الكود الأصلي';
        details.append(summary);
        figure.append(img, details);
        block.replaceWith(figure);
        details.append(block);
      } catch (error) {
        var label = block.querySelector('.md-lang');
        if (label) label.textContent += english ? ' · Cannot render diagram' : ' · تعذّر عرض الرسم';
      }
    }
  };
})();
