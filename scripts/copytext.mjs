// Pulls the human-readable strings out of pages, scripts and documents, as word pairs.
import { createHash } from 'node:crypto';

const ENTITIES = { '&rarr;': ' ', '&ndash;': ' ', '&amp;': '&', '&nbsp;': ' ' };

export function htmlStrings(html) {
  const bare = html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const out = [];
  for (const m of bare.matchAll(/\s(?:alt|aria-label|title|content|data-done|placeholder)="([^"]*)"/g)) if (!/^(#|width=)/.test(m[1])) out.push(m[1]);
  const flat = bare.replace(/<\/?(span|b|i|a|small|em|strong)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '\n');
  out.push(...flat.split('\n'));
  return out.map((s) => s.replace(/&\w+;/g, (e) => ENTITIES[e] ?? ' '));
}

export function jsStrings(js) {
  const code = js.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
  return [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]);
}

export function bigrams(strings) {
  const set = new Set();
  for (const s of strings) for (const segment of s.toLowerCase().split(/[.,:;!?()|·–—"“”\n/]+/)) {
    const words = segment.match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
    for (let i = 1; i < words.length; i++) set.add(words[i - 1] + ' ' + words[i]);
  }
  return set;
}

export const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 12);

// names the brief itself requires: the network, and the third deposit layout
export const ALLOWED = new Set(['robinhood chain', 'bid ask']);
