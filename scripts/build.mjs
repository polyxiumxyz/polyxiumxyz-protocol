// Renders src/ and the register into dist/.  PX_REGISTER and PX_OUT override the defaults (used by the tests).
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, encode, bbox, resize } from './png.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const OUT = resolve(ROOT, process.env.PX_OUT || 'dist');
const REGISTER = resolve(ROOT, process.env.PX_REGISTER || 'register.json');
const LOGO = 'brand/LOGO POLYXIUM PNG...png';
const SCENE = 'reference/SAMPUL POLYXIUM JPG.jpg.jpeg';

const reg = JSON.parse(readFileSync(REGISTER, 'utf8'));
const stated = (k) => (reg[k] && reg[k].state === 'stated' ? reg[k] : null);
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const tokensCss = read('src/styles/tokens.css');
const token = (name) => tokensCss.match(new RegExp(`--color-${name}: (#[0-9a-f]{6})`))[1];

const ICONS = {
  x: { name: 'X', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>' },
  github: { name: 'GitHub', svg: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>' },
};
const link = (url) => `href="${esc(url)}" target="_blank" rel="noopener noreferrer"`;
const social = (k) => (stated(k)
  ? `<a class="social" data-social="${k}" ${link(reg[k].url)} aria-label="${ICONS[k].name}">${ICONS[k].svg}</a>`
  : `<span class="social" data-social="${k}" role="img" aria-disabled="true" aria-label="${ICONS[k].name}, pending">${ICONS[k].svg}</span>`);
const foot = (k) => (stated(k) ? `<a ${link(reg[k].url)}>${ICONS[k].name}</a>` : `<span class="off">${ICONS[k].name} pending</span>`);

const ca = stated('ca') ? String(reg.ca.value) : null;
const caSlot = ca
  ? `<button class="ca-value ca-copy" type="button" data-copy="${esc(ca)}" data-done="Copied">${esc(ca)}</button><span class="ca-hint" role="status">Click copies</span>`
  : '<span class="ca-value ca-pending">pending</span>';

const chain = stated('chain') ? reg.chain.value : null;
if (!chain) throw new Error('chain record must be stated');

const vars = {
  theme: token('bg'),
  'social:x': social('x'), 'social:github': social('github'),
  'foot:x': foot('x'), 'foot:github': foot('github'),
  caBar: `<div class="ca-bar" id="ca-bar"><div class="ca-in"><span class="ca-label">Token address</span>${caSlot}</div></div>`,
  caBand: `<div class="ca-in"><span class="ca-label">Token address</span>${caSlot}</div>`,
  followX: stated('x') ? `<a class="btn btn-ghost" ${link(reg.x.url)}>Follow on X</a>` : '<span class="btn btn-ghost" aria-disabled="true">X pending</span>',
  tokenHead: ca ? 'is addressable' : 'is pending',
  ownNote: ca ? 'Looking up its pool' : 'Listing pending',
  wordmark: [...reg.name.value].map((c) => `<span aria-hidden="true">${c}</span>`).join(''),
  domain: stated('domain') ? esc(reg.domain.value) : '',
  chainId: chain.id, chainHex: chain.hex, rpc: esc(chain.rpc),
};

const html = read('src/index.html').replace(/\{\{([\w:]+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error('unknown placeholder ' + m);
  return vars[k];
});

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'brand'), { recursive: true });
writeFileSync(join(OUT, 'index.html'), html);
writeFileSync(join(OUT, 'styles.css'), ['tokens', 'site', 'motion'].map((n) => read(`src/styles/${n}.css`)).join('\n'));
copyFileSync(join(ROOT, 'src/js/ui.js'), join(OUT, 'ui.js'));
copyFileSync(join(ROOT, 'src/js/market.js'), join(OUT, 'market.js'));

// only stated, public values reach the browser
const src = stated('market-source');
const config = { ca, market: src ? { api: src.url, network: src.value } : null };
writeFileSync(join(OUT, 'config.js'), `window.PX = ${JSON.stringify(config)};\n`);

// brand files
copyFileSync(join(ROOT, LOGO), join(OUT, 'brand/polyxium-logo.png'));
copyFileSync(join(ROOT, SCENE), join(OUT, 'brand/polyxium-scene.jpg'));
const logo = decode(readFileSync(join(ROOT, LOGO)));
const box = bbox(logo);
writeFileSync(join(OUT, 'brand/polyxium-mark.png'), encode(resize(logo, box, 800)));
writeFileSync(join(OUT, 'brand/polyxium-mark-96.png'), encode(resize(logo, box, 96)));

// favicon: the mark's own pixel grid at 32x32, each cell snapped to the nearest sampled brand colour
const grid = resize(logo, box, 32);
const swatches = ['accent', 'accent-2', 'accent-3', 'amber', 'gold', 'rust', 'rust-2'].map((n) => token(n));
const nearest = (r, g, b) => swatches.reduce((best, hex) => {
  const d = [r, g, b].reduce((s, v, i) => s + (v - parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)) ** 2, 0);
  return d < best[1] ? [hex, d] : best;
}, ['', Infinity])[0];
const cells = [];
for (let y = 0; y < 32; y++) {
  let run = null;
  for (let x = 0; x <= 32; x++) {
    let key = null;
    if (x < 32) {
      const k = (y * 32 + x) * 4, a = Math.round((grid.px[k + 3] / 255) * 10) / 10;
      if (a > 0) key = `fill="${nearest(grid.px[k], grid.px[k + 1], grid.px[k + 2])}"${a < 1 ? ` opacity="${a}"` : ''}`;
    }
    if (run && run.key === key) { run.n++; continue; }
    if (run) cells.push(`<rect x="${run.x}" y="${y}" width="${run.n}" height="1" ${run.key}/>`);
    run = key ? { key, x, n: 1 } : null;
  }
}
writeFileSync(join(OUT, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges">${cells.join('')}</svg>\n`);

console.log(`built ${OUT} (contract ${ca ? 'stated' : 'absent'})`);
