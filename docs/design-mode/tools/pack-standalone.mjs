#!/usr/bin/env node
// pack-standalone.mjs - inline every local asset of an HTML file as a data URI.
// No external dependencies. Original files are never modified.
//
// Usage:
//   node tools/pack-standalone.mjs                 # build the default set into ./download
//   node tools/pack-standalone.mjs in.html out.html [more-in more-out ...]
//   node tools/pack-standalone.mjs --outdir <dir>  # change default output folder
//
// Rules:
//   - CSS url(...) and src="..." / poster="..." attributes that point to local files
//     are replaced by base64 data URIs (woff2/png/jpg/svg/...).
//   - <a href="local-image"> wrappers are removed (the inner content stays), because
//     browsers block top-level navigation to data: URLs. Other local hrefs are inlined.
//   - http(s):, data:, mailto:, #fragment and javascript: references are left as is.
//   - Query-parameter toggle scripts in the page are left untouched.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MIME = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const DEFAULT_SET = [
  ['mock-b-excel.html', '견적서시안-B-엑셀형.html'],
  ['mock-c-traditional.html', '견적서시안-C-전통양식.html'],
  ['mock-d-business.html', '견적서시안-D-비즈니스형.html'],
  ['mock-e-guide.html', '견적서시안-E-가이드적용.html'],
  ['share.html', '견적서시안-비교.html'],
];

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg)$/i;
const isRemote = (ref) => /^(data:|https?:|\/\/|mailto:|tel:|#|javascript:|about:)/i.test(ref.trim());

function makeInliner(baseDir, stats) {
  const cache = new Map();
  return function toDataUri(ref) {
    const clean = ref.split(/[?#]/)[0];
    const file = path.resolve(baseDir, decodeURI(clean));
    if (cache.has(file)) return cache.get(file);
    if (!fs.existsSync(file)) throw new Error(`missing asset: ${ref} (${file})`);
    const mime = MIME[path.extname(file).toLowerCase()];
    if (!mime) throw new Error(`unsupported asset type: ${ref}`);
    const uri = `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
    cache.set(file, uri);
    stats.assets.add(path.relative(baseDir, file).replace(/\\/g, '/'));
    return uri;
  };
}

export function packFile(inPath, outPath) {
  const baseDir = path.dirname(inPath);
  const stats = { assets: new Set(), css: 0, attr: 0, anchorsRemoved: 0 };
  const toDataUri = makeInliner(baseDir, stats);
  let html = fs.readFileSync(inPath, 'utf8');

  // 1) unwrap <a href="local-image"> ... </a> (no nested anchors in HTML, so non-greedy is safe)
  html = html.replace(/<a\b([^>]*?)\shref=(["'])([^"']+)\2([^>]*)>([\s\S]*?)<\/a>/gi, (m, _a, _q, href, _b, inner) => {
    if (isRemote(href) || !IMAGE_EXT.test(href.split(/[?#]/)[0])) return m;
    stats.anchorsRemoved++;
    return inner;
  });

  // 2) CSS url(...)  (quoted or not)
  html = html.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi, (m, _q, ref) => {
    if (isRemote(ref)) return m;
    stats.css++;
    return `url("${toDataUri(ref)}")`;
  });

  // 3) src / poster / remaining local href attributes
  html = html.replace(/\b(src|poster|href)=(["'])([^"']+)\2/gi, (m, attr, q, ref) => {
    if (isRemote(ref)) return m;
    if (attr.toLowerCase() === 'href' && !MIME[path.extname(ref.split(/[?#]/)[0]).toLowerCase()]) return m;
    stats.attr++;
    return `${attr}=${q}${toDataUri(ref)}${q}`;
  });

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  return { size: fs.statSync(outPath).size, ...stats, assets: [...stats.assets] };
}

function main() {
  const args = process.argv.slice(2);
  let outDir = path.join(ROOT, 'download');
  const i = args.indexOf('--outdir');
  if (i >= 0) outDir = path.resolve(args.splice(i, 2)[1]);

  let jobs;
  if (args.length) {
    if (args.length % 2) throw new Error('arguments must be in/out pairs');
    jobs = [];
    for (let k = 0; k < args.length; k += 2) jobs.push([path.resolve(args[k]), path.resolve(args[k + 1])]);
  } else {
    jobs = DEFAULT_SET.map(([a, b]) => [path.join(ROOT, a), path.join(outDir, b)]);
  }

  for (const [src, dst] of jobs) {
    const r = packFile(src, dst);
    console.log(`${path.basename(src)} -> ${dst}`);
    console.log(`  ${(r.size / 1024).toFixed(0)} KB | css url ${r.css} | attr ${r.attr} | anchors removed ${r.anchorsRemoved} | assets ${r.assets.length}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
