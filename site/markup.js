'use strict';
// Static renderer for the lesson mini-markup and the cheat sheet blocks, for the public
// SEO pages. Mirrors engine/app.js (renderBody, inline, csBlock) rule for rule, and
// tests/site.js proves parity against the real engine for every public lesson, so a
// change to the app's renderer that is not copied here fails the suite.
//
// The one deliberate difference: an acronym becomes <abbr title="full. tip"> instead of
// the app's click span, because a static page has no acronym modal to open.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function makeRenderer(acronyms) {
  const ACR = acronyms || {};
  const KEYS = Object.keys(ACR).filter(k => ACR[k] && ACR[k].full).sort((a, b) => b.length - a.length || a.localeCompare(b));
  const RE = KEYS.length ? new RegExp('(^|[^A-Za-z0-9_])(' + KEYS.map(k => k.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&')).join('|') + ')(s|es)?(?![A-Za-z0-9_])', 'g') : null;
  // An entry may carry a second meaning (alt: { full, tip, more, when }) that applies when
  // the surrounding text matches `when` -- the same 160-character window the app uses.
  const whenRe = new Map();
  const altWhen = key => {
    if (whenRe.has(key)) return whenRe.get(key);
    const w = ACR[key].alt && ACR[key].alt.when;
    const re = !w ? null : typeof w === 'string' ? new RegExp(w, 'i') : w.source ? new RegExp(w.source, w.flags.replace('g', '')) : null;
    whenRe.set(key, re); return re;
  };
  const entry = (key, text, at) => { const re = altWhen(key); return re && re.test(text.slice(Math.max(0, at - 160), at + 160)) ? ACR[key].alt : ACR[key]; };
  const wrap = html => !RE ? html : html.split(/(<code>[\s\S]*?<\/code>)/).map(part => part.startsWith('<code>') ? part
    : part.replace(RE, (m, pre, key, pl, at) => { const a = entry(key, part, at + pre.length); return `${pre}<abbr title="${esc(a.full)}${a.tip ? '. ' + esc(a.tip) : ''}">${key}${pl || ''}</abbr>`; })).join('');
  const inline = s => wrap(esc(s).replace(/\{\{(.+?)\}\}/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'));

  // A fenced block whose lines sit in columns (text runs split by 2+ spaces) renders as a table, so it wraps
  // on a narrow screen instead of clipping; anything else, such as a diagram or a worked layout, stays
  // preformatted. Each text run goes to the right-most column whose header starts at or left of it (2
  // characters of slack), never left of the run before it; a line with an empty first column continues the
  // row above; a run past the last column means it is not a table.
  function mdTable(lines) {
    const rows = lines.filter(l => l.trim() && !/^[\s=-]+$/.test(l));
    if (rows.length < 2 || rows.some(l => /-->|<--|<==|==>|[|+]-{2,}|-{4,}|^\s*[|\u2502]|\S--|--\S/.test(l))) return '';
    const runs = l => { const out = []; const re = /\S+(?: \S+)*/g; let m; while ((m = re.exec(l))) out.push({ at: m.index, text: m[0] }); return out; };
    const hr = runs(rows[0]);
    if (hr.length < 2) return '';
    const starts = (hr[0].at >= 4 ? [0] : []).concat(hr.map(r => r.at)); const n = starts.length;
    const place = l => {
      const cells = Array(n).fill(''); let col = -1;
      for (const r of runs(l)) {
        let c = 0; for (let i = 0; i < n; i++) if (starts[i] <= r.at + 2) c = i;
        c = Math.max(c, col + 1); if (c >= n) return null;
        cells[c] = r.text; col = c;
      }
      return cells;
    };
    const grid = [];
    for (const l of rows) {
      const c = place(l); if (!c) return '';
      if (!c[0] && grid.length > 1) grid[grid.length - 1] = grid[grid.length - 1].map((x, i) => c[i] ? (x ? x + ' ' + c[i] : c[i]) : x);
      else grid.push(c);
    }
    if (grid.length < 2 || !grid.slice(1).some(r => r[0])) return '';
    // The first line is a header only when it reads like one: short labels, no list punctuation, no figures.
    const isHead = grid[0].every(c => !c || (!/[,;:=]/.test(c) && !/^\d/.test(c) && c.split(' ').length <= 8));
    // Cells are literal text, as the preformatted block was: escaped, acronyms linked, no ** or {{ }} markup.
    const tr = (r, tag) => `<tr>${r.map(c => `<${tag}>${lit(c)}</${tag}>`).join('')}</tr>`;
    const body = isHead ? grid.slice(1) : grid;
    return `<div class="table-wrap"><table class="cs-table md-table">${isHead ? `<thead>${tr(grid[0], 'th')}</thead>` : ''}<tbody>${body.map(r => tr(r, 'td')).join('')}</tbody></table></div>`;
  }
  const lit = s => wrap(esc(s));

  function renderBody(md) {
    const lines = String(md || '').split('\n'); let html = ''; let list = []; let olist = []; let pre = null;
    const flush = () => {
      if (list.length) { html += '<ul>' + list.map(li => `<li>${inline(li)}</li>`).join('') + '</ul>'; list = []; }
      if (olist.length) { html += '<ol>' + olist.map(li => `<li>${inline(li)}</li>`).join('') + '</ol>'; olist = []; }
    };
    for (const raw of lines) {
      if (pre !== null) { if (raw.trim().startsWith('```')) { html += mdTable(pre) || `<pre>${esc(pre.join('\n'))}</pre>`; pre = null; } else pre.push(raw); continue; }
      const line = raw.trim();
      if (line.startsWith('```')) { flush(); pre = []; continue; }
      if (!line) { flush(); continue; }
      if (line.startsWith('## ')) { flush(); html += `<h3>${inline(line.slice(3))}</h3>`; }
      else if (line.startsWith('- ')) { if (olist.length) flush(); list.push(line.slice(2)); }
      else if (/^\d+\. /.test(line)) { if (list.length) flush(); olist.push(line.replace(/^\d+\. /, '')); }
      else if (line.startsWith('> ')) { flush(); html += `<div class="tip">${inline(line.slice(2))}</div>`; }
      else { flush(); html += `<p>${inline(line)}</p>`; }
    }
    if (pre !== null) html += mdTable(pre) || `<pre>${esc(pre.join('\n'))}</pre>`;
    flush(); return html;
  }

  function csBlock(b) {
    if (b.type === 'table') return `${b.title ? `<h3>${inline(b.title)}</h3>` : ''}<div class="table-wrap"><table class="cs-table"><thead><tr>${b.cols.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (b.type === 'list') return `<div class="cs-list ${b.cols === 2 ? 'two' : ''}">${b.title ? `<h3>${inline(b.title)}</h3>` : ''}<ul>${b.items.map(i => `<li>${inline(i)}</li>`).join('')}</ul></div>`;
    if (b.type === 'note') return `<div class="tip">${inline(b.text)}</div>`;
    return '';
  }

  // Plain text of a markup line: markup stripped, no HTML. For meta descriptions.
  const plain = s => String(s || '').replace(/\{\{(.+?)\}\}/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').trim();

  return { esc, inline, renderBody, csBlock, plain, keys: KEYS, acronyms: ACR };
}

// Strip both acronym markups to plain text so engine output and static output can be
// compared. Used by tests/site.js; exported here so the rule lives beside the renderer.
function stripAcronyms(html) {
  return String(html)
    .replace(/<span class="acr" data-act="acr" data-arg="[^"]*" data-sense="\d" role="button" tabindex="0">([^<]*)<\/span>/g, '$1')
    .replace(/<abbr title="[^"]*">([^<]*)<\/abbr>/g, '$1');
}

module.exports = { esc, makeRenderer, stripAcronyms };
