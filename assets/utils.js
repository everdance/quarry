// Shared pure utilities — no DOM, no Vue dependency
var AppUtils = (function () {
  'use strict';

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Jo syntax highlighting
  var JO_TOKEN = new RegExp([
    '(?<c>\\/\\/+\\[[\\s\\S]*?\\/\\/+\\]|\\/\\/.*)',
    '(?<s>"""[\\s\\S]*?"""|"(?:\\\\.|[^"\\\\])*"|`(?:\\\\.|[^`\\\\\\n])*`|\'(?:\\\\.|[^\'\\\\])\')',
    '(?<n>\\b0[xX][0-9a-fA-F_]+\\b|\\b\\d[\\d_]*\\.\\d[\\d_]*(?:[eE][+-]?\\d+)?\\b|\\b\\d[\\d_]*\\b)',
    '(?<k>\\b(?:if|then|else|while|do|for|in|match|case|end|begin|return|break|continue|rescue|annotation|def|val|var|fun|type|class|object|interface|extension|pattern|union|param|section|allow|as|auto|defer|import|namespace|new|private|receives|view|is|with)\\b)',
    '(?<l>\\b(?:true|false|this)\\b)',
    '(?<t>\\b[A-Z][A-Za-z0-9_]*\\b)',
    '(?<o>=>|[+\\-*/%|&^><=:?!@~]+)'
  ].join('|'), 'g');

  var JO_CLASS = { c: 'hl-c', s: 'hl-s', n: 'hl-n', k: 'hl-k', l: 'hl-l', t: 'hl-t', o: 'hl-o' };

  function highlightJo(code) {
    var out = '', last = 0, m;
    JO_TOKEN.lastIndex = 0;
    while ((m = JO_TOKEN.exec(code)) !== null) {
      if (m[0].length === 0) { JO_TOKEN.lastIndex++; continue; }
      out += escapeHtml(code.slice(last, m.index));
      var key = Object.keys(m.groups).filter(function (g) { return m.groups[g] !== undefined; })[0];
      out += '<span class="' + JO_CLASS[key] + '">' + escapeHtml(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    return out + escapeHtml(code.slice(last));
  }

  var md = (typeof markdownit !== 'undefined')
    ? markdownit({
        linkify: false, breaks: true,
        highlight: function (code, lang) {
          return /^jo$/i.test(lang || '') ? highlightJo(code) : '';
        }
      })
    : null;

  // HTML for v-html. Without markdown-it (failed to load) the text is
  // escaped, never inserted raw: it comes from the model, which reads data.
  function renderMarkdown(src) {
    return md ? md.render(src) : escapeHtml(src).replace(/\n/g, '<br>');
  }

  return { escapeHtml: escapeHtml, highlightJo: highlightJo, renderMarkdown: renderMarkdown };
})();
