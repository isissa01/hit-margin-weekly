// Small Markdown renderer for articles (no dependency). Supports what the article files use:
// ## headings, paragraphs, - / 1. lists, > quotes, pipe tables, **bold**, *italic*, `code`, [links](url),
// and raw HTML blocks (a line starting with "<" is passed through until the next blank line).
// Also parses a simple front-matter block:  ---\nkey: value\nlist:\n- item\n---

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// The only raw HTML articles may contain: a stat strip of <div><b>figure</b><span>label</span></div> cells.
// It is parsed and rebuilt with escaped text; any other HTML in an article renders as plain text.
const STAT_CELL = /<div><b>([^<>]*)<\/b><span>([^<>]*)<\/span><\/div>/g;
function statBlock(src) {
    const s = src.replace(/\s+/g, ' ').trim();
    if (!/^<div class="stat">(\s*<div><b>[^<>]*<\/b><span>[^<>]*<\/span><\/div>\s*)+<\/div>$/.test(s)) return null;
    const un = (t) => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
    return `<div class="stat">${[...s.matchAll(STAT_CELL)].map((m) => `<div><b>${esc(un(m[1]))}</b><span>${esc(un(m[2]))}</span></div>`).join('')}</div>`;
}

export function slugifyHeading(s) {
    return String(s).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** Inline markup. Append {sponsored} to an external Markdown link to mark it as paid. */
export function inline(text) {
    let s = esc(text);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/(?![\/\\]))[^\s)]+)\)(\{sponsored\})?/g, (_, label, href, sponsored) => {
        const ext = /^https?:/.test(href);
        return `<a href="${href}"${ext ? ` rel="${sponsored ? 'sponsored nofollow ' : ''}noopener" target="_blank"` : ''}>${label}</a>${ext ? '' : sponsored ?? ''}`;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*?)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[Number(i)])}</code>`);
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** Render Markdown to HTML. Returns { html, toc } where toc lists the ## headings. */
export function renderMarkdown(md) {
    const lines = String(md).replace(/\r\n/g, '\n').split('\n');
    const out = [];
    const toc = [];
    let i = 0;
    while (i < lines.length) {
        const line = lines[i];
        if (!line.trim()) { i++; continue; }
        if (/^<[a-zA-Z!]/.test(line.trim())) { // HTML block: only the stat strip is allowed, else shown as text
            const buf = [];
            while (i < lines.length && lines[i].trim()) buf.push(lines[i++]);
            out.push(statBlock(buf.join('\n')) ?? `<p>${esc(buf.join(' '))}</p>`);
            continue;
        }
        const h = /^(#{2,4})\s+(.*)$/.exec(line);
        if (h) {
            const level = h[1].length;
            const id = slugifyHeading(h[2]);
            if (level === 2) toc.push({ id, text: h[2].replace(/\*\*/g, '') });
            out.push(`<h${level} id="${id}">${inline(h[2])}</h${level}>`);
            i++;
            continue;
        }
        if (/^\|.*\|\s*$/.test(line) && /^\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) { // table
            const head = cells(line);
            const align = cells(lines[i + 1]).map((c) => (/^-*:$/.test(c) ? 'n' : ''));
            i += 2;
            const rows = [];
            while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) rows.push(cells(lines[i++]));
            const th = head.map((c, k) => `<th${align[k] ? ' class="n"' : ''}>${inline(c)}</th>`).join('');
            const tb = rows.map((r) => `<tr>${r.map((c, k) => `<td${align[k] ? ' class="n"' : ''}>${inline(c)}</td>`).join('')}</tr>`).join('');
            out.push(`<div class="tbl"><table><thead><tr>${th}</tr></thead><tbody>${tb}</tbody></table></div>`);
            continue;
        }
        if (/^>\s?/.test(line)) {
            const buf = [];
            while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
            out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`);
            continue;
        }
        if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
            const ordered = /^\s*\d+\./.test(line);
            const items = [];
            while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
                let item = lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, '');
                while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) item += ` ${lines[i++].trim()}`;
                items.push(`<li>${inline(item)}</li>`);
            }
            out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
            continue;
        }
        const buf = [];
        while (i < lines.length && lines[i].trim() && !/^(#{2,4}\s|>|\s*([-*]|\d+\.)\s|\|.*\|\s*$|<[a-zA-Z!])/.test(lines[i])) buf.push(lines[i++].trim());
        out.push(`<p>${inline(buf.join(' '))}</p>`);
    }
    return { html: out.join('\n'), toc };
}

/** Split "---\nfront matter\n---\nbody". Values: strings; "- item" lines under a key become arrays. */
export function parseFrontMatter(text) {
    const src = String(text).replace(/^﻿/, '').replace(/\r\n/g, '\n');
    const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(src);
    if (!m) return { data: {}, body: src };
    const data = {};
    let listKey = null;
    for (const raw of m[1].split('\n')) {
        if (!raw.trim() || raw.trim().startsWith('#')) continue;
        const item = /^\s*-\s+(.*)$/.exec(raw);
        if (item && listKey) { data[listKey].push(item[1].trim()); continue; }
        const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(raw);
        if (!kv) continue;
        const [, key, val] = kv;
        if (val === '') { data[key] = []; listKey = key; } else { data[key] = val.trim().replace(/^"(.*)"$/, '$1'); listKey = null; }
    }
    return { data, body: m[2] };
}

/** Serialize front matter in the same format parseFrontMatter reads. */
export function stringifyFrontMatter(data) {
    const lines = ['---'];
    for (const [k, v] of Object.entries(data)) {
        if (v == null || v === '') continue;
        if (Array.isArray(v)) { if (!v.length) continue; lines.push(`${k}:`, ...v.map((x) => `- ${x}`)); } else lines.push(`${k}: ${String(v).replace(/\n/g, ' ')}`);
    }
    lines.push('---', '');
    return lines.join('\n');
}
