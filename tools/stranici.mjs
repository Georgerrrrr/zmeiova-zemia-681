// docs/PRIVACY.md и docs/PRAVILA.md → cloud/priyateli-stranici.js: страниците /privacy и /rules, които Microsoft Store и играта показват. Пускане: node tools/stranici.mjs
import fs from 'node:fs';
const root = new URL('../', import.meta.url), esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const line = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*([^*]+)\*/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, '<a href="$2">$1</a>').replace(/(^|[\s(])([\w.]+@[\w.]+\w)/g, '$1<a href="mailto:$2">$2</a>');
/** Малкото Markdown, което тези два файла ползват. */
export function html(md) {
  const out = []; let list = false, table = 0; const end = () => { if (list) out.push('</ul>'); if (table) out.push('</table>'); list = false; table = 0; };
  for (const raw of md.split('\n')) {
    const s = raw.trim(); if (!s) { end(); continue; }
    const head = /^(#{1,3}) (.+)/.exec(s);
    if (head) { end(); out.push(`<h${head[1].length}>${line(head[2])}</h${head[1].length}>`); } else if (s.startsWith('- ')) { if (!list) { end(); out.push('<ul>'); list = true; } out.push(`<li>${line(s.slice(2))}</li>`); } else if (s[0] === '|') { if (/^\|[-| :]+\|$/.test(s)) continue; if (!table) { end(); out.push('<table>'); } const c = table++ ? 'td' : 'th'; out.push(`<tr>${s.slice(1, -1).split('|').map((x) => `<${c}>${line(x.trim())}</${c}>`).join('')}</tr>`); } else { end(); out.push(`<p>${line(s)}</p>`); }
  }
  end(); return out.join('\n');
}
const CSS = 'body{max-width:46rem;margin:0 auto;padding:1.5rem 1rem 4rem;background:#17120d;color:#eee3cd;font:17px/1.6 Georgia,serif}h1{font-size:1.8rem;line-height:1.25}h2{margin-top:2rem;font-size:1.3rem}a{color:#f0b95a}table{border-collapse:collapse;width:100%}th,td{border:1px solid #54452f;padding:.45rem .6rem;text-align:left;vertical-align:top}code{overflow-wrap:anywhere}nav{border-bottom:1px solid #54452f;padding-bottom:.7rem}';
function page(file, title) {
  const [bg, en] = fs.readFileSync(new URL('docs/' + file, root), 'utf8').split(/\n---\n/).map((s) => s.replace(' The English text is below.', '')); if (!en) throw new Error(file + ': липсва английската половина');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><style>${CSS}</style><nav><a href="#en">English</a> · <a href="#bg">Български</a> · <a href="/privacy">Privacy</a> · <a href="/rules">Rules</a></nav><main id="en">${html(en)}</main><hr><section id="bg" lang="bg">${html(bg)}</section></html>`;
}
export const make = () => `// Прави се от tools/stranici.mjs. Не се редактира на ръка.\nexport const PAGES = ${JSON.stringify({ '/privacy': page('PRIVACY.md', '681: Land of Dragons - Privacy policy'), '/rules': page('PRAVILA.md', '681: Land of Dragons - Code of conduct') }, null, 1)};\n`;
if (process.argv[1] === new URL(import.meta.url).pathname) fs.writeFileSync(new URL('cloud/priyateli-stranici.js', root), make());
