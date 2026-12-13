// Proves both contract branches build clean, then breaks copies of the project and expects the gates to object.
// Every mutation reads the current record or file at run time, so none depends on the contract's state today.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { bigrams, htmlStrings, hash, ALLOWED } from './copytext.mjs';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const WORK = join(ROOT, '.work/test');
const FIXTURE = '0x' + '1234567890'.repeat(4);
const PARTS = ['src', 'scripts', 'brand', 'docs', 'reference/SAMPUL POLYXIUM JPG.jpg.jpeg', 'register.json', 'README.md', 'LICENSE', 'package.json', '.gitignore'];

const run = (dir, script, env = {}) => spawnSync(process.execPath, [join(dir, 'scripts', script)], { env: { ...process.env, PX_OUT: '', PX_REGISTER: '', ...env }, encoding: 'utf8' });
const buildAndGate = (dir, env) => {
  const b = run(dir, 'build.mjs', env);
  if (b.status !== 0) return { code: b.status, log: b.stderr };
  const g = run(dir, 'gate.mjs', env);
  return { code: g.status, log: g.stdout + g.stderr };
};

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
let failures = 0;

const current = JSON.parse(readFileSync(join(ROOT, 'register.json'), 'utf8'));
for (const state of ['absent', 'stated']) {
  const reg = structuredClone(current);
  reg.ca = state === 'stated' ? { state, value: FIXTURE } : { state };
  const file = join(WORK, `register-${state}.json`);
  writeFileSync(file, JSON.stringify(reg));
  const r = buildAndGate(ROOT, { PX_REGISTER: file, PX_OUT: join(WORK, `dist-${state}`) });
  console.log(`branch ${state}: exit ${r.code}  ${r.log.trim().split('\n').pop()}`);
  if (r.code !== 0) { failures++; console.log(r.log); }
}

const edit = (dir, file, fn) => {
  const p = join(dir, file), before = readFileSync(p, 'utf8'), after = fn(before);
  if (after === before) throw new Error(`mutation anchor not found in ${file}`);
  writeFileSync(p, after);
};
const register = (dir, fn) => edit(dir, 'register.json', (s) => { const r = JSON.parse(s); fn(r); return JSON.stringify(r, null, 1); });
const inPage = (markup) => (dir) => edit(dir, 'src/index.html', (s) => s.replace('</main>', markup + '</main>'));
const append = (file, extra) => (dir) => edit(dir, file, (s) => s + extra);

const mutations = {
  'unknown record state': (d) => register(d, (r) => { r.app.state = 'maybe'; }),
  'inert record given a value': (d) => register(d, (r) => { const k = Object.keys(r).find((n) => r[n].state !== 'stated') ?? 'ca'; r[k] = { state: 'absent', value: 'leak' }; }),
  'contract in upper case': (d) => register(d, (r) => { r.ca = { state: 'stated', value: '0x' + 'ABCDEF0123'.repeat(4) }; }),
  'plain http url': (d) => register(d, (r) => { r.domain.url = r.domain.url.replace(/^https?:/, 'http:'); }),
  'unregistered address': inPage(`<p>0x${'9f'.repeat(20)}</p>`),
  'unregistered outbound link': inPage('<a href="https://example.org/">elsewhere</a>'),
  'social given a link': (d) => edit(d, 'scripts/build.mjs', (s) => s.replace('class="social" data-social="${k}" role="img"', 'class="social" data-social="${k}" href="#" role="img"').replace("reg[k] && reg[k].state === 'stated'", "reg[k] && reg[k].state === 'stated'")),
  'social icon removed': (d) => edit(d, 'src/index.html', (s) => s.replace('{{social:github}}', '')),
  'contract bar removed': (d) => edit(d, 'src/index.html', (s) => s.replace('{{caBar}}', '')),
  'own row made a link': (d) => edit(d, 'src/index.html', (s) => s.replace('data-f="symbol">', 'data-f="symbol"><a href="#x">t</a>')),
  'visible date': inPage('<p>Checked 2031-01-02</p>'),
  'colour outside tokens': append('src/styles/site.css', '\n.z { color: #123456; }\n'),
  'ch unit': append('src/styles/site.css', '\n.z { width: 40ch; }\n'),
  'reduced motion removed': (d) => edit(d, 'src/styles/motion.css', (s) => s.replaceAll('prefers-reduced-motion: reduce', 'prefers-reduced-motion: no-preference')),
  'logo reference dropped': (d) => edit(d, 'src/index.html', (s) => s.replace('brand/polyxium-logo.png', 'brand/polyxium-mark.png')),
  'root-relative asset': (d) => edit(d, 'src/index.html', (s) => s.replace('href="styles.css"', 'href="/styles.css"')),
  'favicon comment': (d) => edit(d, 'scripts/build.mjs', (s) => s.replace('${cells.join(\'\')}</svg>', '<!-- note -->${cells.join(\'\')}</svg>')),
  'wrong network id': append('src/js/market.js', "\nvar wrong = 'robinhood_chain';\n"),
  'assistant file added': (d) => writeFileSync(join(d, 'CLA' + 'UDE.md'), 'notes\n'),
  'word pair from the reference': (d) => {
    const pair = [...bigrams(htmlStrings(readFileSync(join(d, 'src/index.html'), 'utf8')))].find((g) => !ALLOWED.has(g));
    edit(d, 'scripts/ref-bigrams.json', (s) => JSON.stringify([...JSON.parse(s), hash(pair)]));
  },
};

let caught = 0, n = 0;
for (const [name, mutate] of Object.entries(mutations)) {
  const dir = join(WORK, `mutant-${++n}`);
  for (const part of PARTS) cpSync(join(ROOT, part), join(dir, part), { recursive: true });
  mutate(dir);
  const r = buildAndGate(dir);
  const ok = r.code !== 0;
  if (ok) caught++; else failures++;
  console.log(`${ok ? 'caught' : 'MISSED'}  ${name}  (exit ${r.code})  ${(r.log.match(/^FAIL.*$/m) || [''])[0].slice(0, 90)}`);
  rmSync(dir, { recursive: true, force: true });
}
console.log(`\n${caught}/${n} mutations caught, ${failures} problem(s)`);
process.exit(failures ? 1 : 0);
