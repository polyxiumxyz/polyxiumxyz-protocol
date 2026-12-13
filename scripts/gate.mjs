// Release checks over the register, the source and the built output. Exit 1 if any gate fails.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlStrings, jsStrings, bigrams, hash, ALLOWED } from './copytext.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const OUT = resolve(ROOT, process.env.PX_OUT || 'dist');
const reg = JSON.parse(readFileSync(resolve(ROOT, process.env.PX_REGISTER || 'register.json'), 'utf8'));

const walk = (dir, skip = []) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (skip.includes(e.name) ? [] : e.isDirectory() ? walk(join(dir, e.name), skip) : [join(dir, e.name)])) : []);
const text = (p) => readFileSync(p, 'utf8');
const dist = Object.fromEntries(walk(OUT).filter((p) => /\.(html|css|js|svg)$/.test(p)).map((p) => [relative(OUT, p).replaceAll('\\', '/'), text(p)]));
const html = dist['index.html'] || '';
const css = dist['styles.css'] || '';
const scripts = ['config.js', 'ui.js', 'market.js'].map((n) => dist[n] || '').join('\n');
const all = Object.values(dist).join('\n');
const stated = (k) => reg[k]?.state === 'stated';
const records = Object.entries(reg);

let count = 0, failed = 0;
function gate(name, problems) {
  count++;
  const bad = [problems].flat().filter(Boolean);
  if (bad.length) failed++;
  console.log(`${bad.length ? 'FAIL' : 'pass'}  G${String(count).padStart(2, '0')} ${name}${bad.length ? ' -> ' + bad.slice(0, 40).join(' | ') : ''}`);
}

gate('every record has a known state', records.filter(([, r]) => !['stated', 'absent', 'unconfirmed'].includes(r.state)).map(([k]) => k));
gate('inert records carry no value or url', records.filter(([, r]) => r.state !== 'stated' && ('value' in r || 'url' in r)).map(([k]) => k));
gate('stated contract is lowercase EVM form', stated('ca') && !/^0x[0-9a-f]{40}$/.test(reg.ca.value) && `ca=${reg.ca.value}`);
gate('stated urls are https', records.filter(([, r]) => r.url && !/^https:\/\//.test(r.url)).map(([k]) => k));

const registry = new Set(records.filter(([, r]) => r.state === 'stated').flatMap(([, r]) => JSON.stringify(r.value ?? '').match(/0x[0-9a-fA-F]{40}/g) || []));
gate('address-shaped strings are all registered', [...new Set(all.match(/0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/g) || [])].filter((a) => !registry.has(a)));

const urls = new Set(records.filter(([, r]) => r.state === 'stated' && r.url).map(([, r]) => r.url));
gate('outbound hrefs come from stated records', [...html.matchAll(/href="((?:https?:)?\/\/[^"]*)"/g)].map((m) => m[1]).filter((u) => !urls.has(u)));

gate('inert socials render without href', ['x', 'github'].map((k) => {
  const tag = html.match(new RegExp(`<(a|span) class="social" data-social="${k}"[^>]*>`));
  if (!tag) return `${k} missing`;
  if (stated(k)) return !tag[0].includes(`href="${reg[k].url}"`) && `${k} lacks its url`;
  return (tag[1] !== 'span' || /href=/.test(tag[0]) || !/aria-disabled="true"/.test(tag[0])) && `${k} is not inert`;
}));

const headRight = html.match(/<div class="top-right">([\s\S]*?)<\/div>/)?.[1] || '';
gate('both social icons sit top right, icon only', [
  (headRight.match(/<svg/g) || []).length !== 2 && 'need two icons',
  headRight.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim() && 'text label present',
  /\.social[^{]*\{[^}]*display:\s*none/.test(css) && 'a rule hides them',
]);

const bar = html.match(/<div class="ca-bar"[\s\S]*?<\/header>/)?.[0] || '';
gate('contract slot follows the record', stated('ca')
  ? [!bar.includes(`data-copy="${reg.ca.value}"`) && 'no copy target', !bar.includes(`>${reg.ca.value}</button>`) && 'full address not shown']
  : [!/ca-pending">pending</.test(bar) && 'no pending label', /data-copy|<button|href=/.test(bar) && 'slot is not inert']);

const ownRow = html.match(/<div class="row own" id="own-row"[\s\S]*?<div id="rows"/)?.[0] || '';
const board = html.slice(html.indexOf('class="board '));
gate('own token is row 1, brand logo, no link', [
  !ownRow && 'row missing',
  !/brand\/polyxium-mark-96\.png/.test(ownRow) && 'brand logo missing',
  /href=|<a[\s>]|<button/.test(ownRow) && 'row is clickable',
  board.indexOf('class="row own"') !== board.search(/class="row(?! head)[ "]/) && 'not the first row',
  !/own\.dataset\.live/.test(dist['market.js'] || '') && 'live branch missing',
  !/\.row\.own \{[^}]*border-left: 2px solid var\(--color-accent\)[^}]*ownPulse/.test(css) && 'accent style missing',
]);

const visible = [...htmlStrings(html), ...jsStrings(scripts)].join('\n') + '\n' + [...html.matchAll(/(?:aria-label|title|alt)="([^"]*)"/g)].map((m) => m[1]).join('\n');
const DATE = /\b(19|20)\d\d-\d\d-\d\d\b|\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,4}\b|\b20[2-9]\d\b|\b\d{1,2}:\d\d\s?(AM|PM|UTC|GMT)\b|\bas of\b|last (checked|updated)|toLocale(Date|Time)String/i;
gate('no dates or clock strings', [visible.match(DATE)?.[0], /toLocale(Date|Time)String|new Date\(/.test(scripts) && 'script formats a date', /"recorded"|pool_created_at/.test(all) && 'record dates leaked']);

const tokens = new Set((text(join(ROOT, 'src/styles/tokens.css')).match(/#[0-9a-f]{6}\b/gi) || []).map((h) => h.toLowerCase()));
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const outsideTokens = walk(join(ROOT, 'src')).filter((p) => !p.endsWith('tokens.css')).flatMap((p) => text(p).match(HEX) || []);
gate('colour literals live in tokens.css only', [...outsideTokens, ...(all.match(HEX) || []).filter((h) => !tokens.has(h.toLowerCase())), ...(walk(join(ROOT, 'src')).flatMap((p) => text(p).match(/\b(rgba?|hsla?)\(/g) || []))]);

gate('no ch units', css.match(/[\d.]+ch\b/g));
gate('reduced motion stops all animation and transition', !/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\*, \*::before, \*::after \{ animation: none !important; transition: none !important; \}/.test(css) && 'global switch missing');

const logoSrc = join(ROOT, 'brand/LOGO POLYXIUM PNG...png'), logoOut = join(OUT, 'brand/polyxium-logo.png');
gate('brand logo is copied to dist and referenced relatively', [
  !(existsSync(logoOut) && readFileSync(logoOut).equals(readFileSync(logoSrc))) && 'copy missing or differs',
  !/src="brand\/polyxium-logo\.png"/.test(html) && 'index.html does not reference it',
]);

const local = [...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]).filter((u) => !/^[a-z]+:/i.test(u));
gate('local references are relative and resolve', local.filter((u) => u.startsWith('/') || !existsSync(join(OUT, u)) || !statSync(join(OUT, u)).size));

const icon = dist['favicon.svg'] || '';
gate('favicon is a 32x32 svg without comments', [!/viewBox="0 0 32 32"/.test(icon) && 'wrong viewBox', /<!--/.test(icon) && 'has a comment', !/<rect /.test(icon) && 'empty']);

gate('network id is never the 404 spelling', /robinhood_chain/.test(all) && 'found');

// repository hygiene: no assistant files or attribution anywhere that would be committed
const words = new RegExp(`\\b(${['cla' + 'ude', 'anthro' + 'pic', 'co-auth' + 'ored-by', 'artificial intelli' + 'gence', 'generated ' + 'with'].join('|')})\\b`, 'i');
const short = new RegExp('\\bA' + 'I\\b');
const repo = walk(ROOT, ['.work', '.git', 'node_modules', 'brand', 'reference']);
gate('no assistant files or attribution', repo.flatMap((p) => {
  const name = relative(ROOT, p).replaceAll('\\', '/');
  if (new RegExp('(^|/)(\\.cla' + 'ude/|cla' + 'ude\\.md$)', 'i').test(name)) return name;
  if (/\.(png|jpe?g)$/i.test(p)) return [];
  const body = text(p);
  return words.test(body) || short.test(body) ? name : [];
}));

const banned = new Set(JSON.parse(text(join(ROOT, 'scripts/ref-bigrams.json'))));
const ours = bigrams([...htmlStrings(html), ...jsStrings(scripts).filter((s) => /[A-Za-z]+ [A-Za-z]+/.test(s) && !/[<>{}=\[\]]|^[.#(]|\)$|px\b|ms\b/.test(s)), ...['README.md', 'docs/whitepaper.md'].filter((f) => existsSync(join(ROOT, f))).flatMap((f) => text(join(ROOT, f)).replace(/\]\([^)]*\)/g, ']').split(/[\n#*\[\]`]+/))]);
gate('copy shares no word pair with the reference', [...ours].filter((g) => !ALLOWED.has(g) && !/^\w \w$/.test(g) && banned.has(hash(g))));

console.log(`\n${count - failed}/${count} gates passed`);
process.exit(failed ? 1 : 0);
