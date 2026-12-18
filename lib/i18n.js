'use strict';
/* English / Kiswahili for the public pages.
   Pages are written in English. For Kiswahili the rendered HTML is passed through a dictionary
   (lib/i18n/sw.json, keyed by the English text), so every sentence can be reviewed in one file.
   Text that is not in the dictionary (for example content an admin has edited) stays in English. */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'i18n', 'sw.json');
let dict = {};
const load = () => { try { dict = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { dict = {}; } };
load();

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&rsquo;': '\u2019', '&lsquo;': '\u2018',
  '&mdash;': '\u2014', '&ndash;': '\u2013', '&middot;': '\u00b7', '&nbsp;': ' ', '&rarr;': '\u2192', '&larr;': '\u2190', '&times;': '\u00d7', '&hellip;': '\u2026' };
const decode = (t) => t.replace(/&(?:#(\d+)|#x([0-9a-f]+)|[a-z]+);/gi, (m, d, h) => ENT[m] !== undefined ? ENT[m] : d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : m);
const norm = (t) => decode(t).replace(/\s+/g, ' ').trim();
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (t) => esc(t).replace(/"/g, '&quot;');

const SKIP = new Set(['script', 'style', 'svg', 'noscript', 'textarea', 'code', 'pre']);
const ATTRS = /(\s(?:alt|title|aria-label|placeholder|content|data-caption)=)"([^"]*)"/g;
const NO_LANG = /^\/(?:admin|api|docs|images|uploads|media|css|js|fonts|sitemap|robots|llms|healthz|google|BingSiteAuth)/;

function walk(html, onText, onAttr, onTag) {
  const parts = html.split(/(<!--[\s\S]*?-->|<[^>]+>)/);
  let skip = null;
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    if (i % 2 === 0) { if (!skip) parts[i] = onText(seg); continue; }
    if (seg.startsWith('<!--')) continue;
    const m = /^<(\/?)([a-zA-Z][a-zA-Z0-9-]*)/.exec(seg);
    if (!m) continue;
    const name = m[2].toLowerCase();
    if (skip) { if (m[1] && name === skip) skip = null; continue; }
    if (!m[1] && SKIP.has(name) && !/\/>$/.test(seg)) { skip = name; }
    let tag = seg.replace(ATTRS, (all, pre, val) => pre + '"' + onAttr(val, all) + '"');
    if (onTag) tag = onTag(tag, name);
    parts[i] = tag;
  }
  return parts.join('');
}

/* numbered and composed strings (photo captions, page titles) that would otherwise need hundreds of entries */
const lookup = (key) => {
  if (dict[key]) return dict[key];
  let m;
  if ((m = /^Enlarge photo (\d+) of (\d+)$/.exec(key))) return 'Kuza picha ya ' + m[1] + ' kati ya ' + m[2];
  if ((m = /^(\d+) photos? \u00b7 View project$/.exec(key))) return 'Picha ' + m[1] + ' \u00b7 Tazama mradi';
  if ((m = /^(.+), photo (\d+)$/.exec(key))) return m[1] + ', picha ya ' + m[2];
  if ((m = /^Photos of (.+)$/.exec(key)) && !dict[key]) return 'Picha za ' + (dict[m[1]] || m[1]);
  if ((m = /^(.+) \| M & I Dynamic Engineering$/.exec(key))) return (dict[m[1]] || m[1]) + ' | M & I Dynamic Engineering';
  return null;
};

function translate(html) {
  return walk(html,
    (seg) => {
      const key = norm(seg); if (!key) return seg;
      const tr = lookup(key); if (!tr) return seg;
      return seg.match(/^\s*/)[0] + esc(tr) + seg.match(/\s*$/)[0];
    },
    (val) => { const tr = lookup(norm(val)); return tr ? escAttr(tr) : val; },
    (tag, name) => name === 'a' || name === 'link'
      ? tag.replace(/(\shref=)"(\/[^"#?]*)(#[^"]*)?"/, (all, pre, p, h) => NO_LANG.test(p) || name === 'link' ? all : pre + '"' + p + '?lang=sw' + (h || '') + '"')
      : tag);
}

/* every translatable English string in a page (used by the extraction script) */
function collect(html, into) {
  walk(html, (seg) => { const k = norm(seg); if (k) into.add(k); return seg; }, (val) => { const k = norm(val); if (k) into.add(k); return val; });
  return into;
}

function middleware(req, res, next) {
  const q = String(req.query.lang || '').toLowerCase();
  const cookie = /(?:^|;\s*)lang=(sw|en)\b/.exec(req.headers.cookie || '');
  const asked = q === 'sw' || q === 'en' ? q : null;
  const lang = asked || (cookie && cookie[1]) || 'en';
  if (asked && (!cookie || cookie[1] !== asked)) res.append('Set-Cookie', 'lang=' + asked + '; Path=/; Max-Age=31536000; SameSite=Lax');
  res.locals.lang = lang;
  res.locals.langUrl = (l) => req.path + '?lang=' + l;
  res.vary('Cookie');
  if (lang === 'sw' && !NO_LANG.test(req.path)) {
    const render = res.render.bind(res);
    res.render = (view, opts, cb) => {
      if (typeof opts === 'function') { cb = opts; opts = undefined; }
      render(view, opts, (err, html) => {
        if (err) return cb ? cb(err) : req.next(err);
        html = translate(html);
        if (cb) return cb(null, html);
        res.send(html);
      });
    };
  }
  next();
}

module.exports = { middleware, translate, collect, norm, reload: load };
