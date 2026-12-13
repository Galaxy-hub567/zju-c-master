import katex from 'katex';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const C_KEYWORDS = new Set([
  'auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum',
  'extern', 'for', 'goto', 'if', 'register', 'return', 'sizeof', 'static', 'struct',
  'switch', 'typedef', 'union', 'volatile', 'while', 'NULL', 'true', 'false', 'bool',
]);

const C_TYPES = new Set([
  'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned', 'size_t', 'FILE',
]);

export function highlightCCode(code: string): string {
  const esc = escapeHtml(code);
  const tokens: string[] = [];
  const stash = (html: string) => {
    tokens.push(html);
    return `\x00T${tokens.length - 1}\x00`;
  };

  let s = esc;
  // Blank slots /* 空(1) */ or {{BLANK_1}}
  s = s.replace(/\/\*\s*空\((\d+)\)\s*\*\/|\{\{BLANK_(\d+)\}\}/g, (_, a, b) =>
    stash(`<span class="tok-blank">空(${a || b})</span>`)
  );
  // Comments
  s = s.replace(/\/\*[\s\S]*?\*\//g, (m) => stash(`<span class="tok-cm">${m}</span>`));
  s = s.replace(/\/\/[^\n]*/g, (m) => stash(`<span class="tok-cm">${m}</span>`));
  // Strings & chars
  s = s.replace(/&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;/g, (m) => stash(`<span class="tok-str">${m}</span>`));
  s = s.replace(/'(?:\\.|[^'\\])*'/g, (m) => stash(`<span class="tok-str">${m}</span>`));
  // Preprocessor lines
  s = s.replace(/(^|\n)(#\s*(?:include|define|ifdef|ifndef|endif|else|elif|undef|pragma)[^\n]*)/g, (_, pre, dir) =>
    pre + stash(`<span class="tok-pp">${dir}</span>`)
  );
  // Numbers
  s = s.replace(/\b(?:0[xX][0-9a-fA-F]+|0[0-7]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b/g, (m) =>
    stash(`<span class="tok-num">${m}</span>`)
  );
  // Identifiers -> keywords / types
  s = s.replace(/\b[A-Za-z_][A-Za-z0-9_]*\b/g, (word) => {
    if (C_KEYWORDS.has(word)) return `<span class="tok-kw">${word}</span>`;
    if (C_TYPES.has(word)) return `<span class="tok-type">${word}</span>`;
    return word;
  });

  return s.replace(/\x00T(\d+)\x00/g, (_, idx) => tokens[Number(idx)]);
}

function renderInline(raw: string): string {
  if (!raw) return '';
  const tokens: string[] = [];
  const stash = (html: string) => {
    tokens.push(html);
    return `\x00I${tokens.length - 1}\x00`;
  };

  let s = raw;

  // Images ![alt](src) — resolve relative to BASE_URL so both GitHub Pages subpath & root domain work cleanly
  const baseUrl = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
  s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, src) => {
    const cleanSrc = src.startsWith('http')
      ? src
      : `${baseUrl}images/${src.split('/').pop()}`;
    return stash(`<img src="${escapeHtml(cleanSrc)}" alt="${escapeHtml(alt || '题图')}" loading="lazy" />`);
  });

  // Display math $$...$$
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
    try {
      return stash(katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false }));
    } catch {
      return stash(escapeHtml(expr));
    }
  });

  // Inline math $...$
  s = s.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_, expr) => {
    try {
      return stash(katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false }));
    } catch {
      return stash(escapeHtml(expr));
    }
  });

  // Inline code `...`
  s = s.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // Escape remaining HTML
  s = escapeHtml(s);

  // Bold **...**
  s = s.replace(/\*\*([^\*\n]+)\*\*/g, '<strong>$1</strong>');

  // Inline blank pills `[空1]`
  s = s.replace(/\[空(\d+)\]/g, '<span class="tok-blank">空 $1</span>');

  return s.replace(/\x00I(\d+)\x00/g, (_, idx) => tokens[Number(idx)]);
}

export function renderMarkdown(md: string): string {
  if (!md) return '';
  const norm = md.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const parts = norm.split(/(```[^\n]*\n[\s\S]*?```)/g);
  const htmlParts: string[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      const m = part.match(/^```([^\n]*)\n([\s\S]*?)```$/);
      const lang = (m?.[1] || '').trim().toLowerCase();
      const body = (m?.[2] || '').replace(/\n$/, '');
      const highlighted = lang === 'text' || lang === 'in' || lang === 'out' ? escapeHtml(body) : highlightCCode(body);
      htmlParts.push(`<pre><code>${highlighted}</code></pre>`);
    } else {
      const blocks = part.trim().split(/\n{2,}/);
      for (const blk of blocks) {
        const trimmed = blk.trim();
        if (!trimmed) continue;
        const lines = trimmed.split('\n');
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          const lis = lines.map((l) => `<li>${renderInline(l.trim().replace(/^[-*]\s+/, ''))}</li>`).join('');
          htmlParts.push(`<ul>${lis}</ul>`);
        } else {
          htmlParts.push(`<p>${lines.map(renderInline).join('<br />')}</p>`);
        }
      }
    }
  }
  return htmlParts.join('\n');
}
