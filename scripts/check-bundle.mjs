// Fails if the built client bundle contains anything key-like or server-only.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const dist = 'dist';
if (!existsSync(dist)) { console.error('dist/ missing: run npm run build first'); process.exit(1); }
const files = []; (function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(dist);
const BAD = [[/AIza[0-9A-Za-z_-]{30,}/, 'Google-style API key'], [/GEMINI_API_KEY/, 'GEMINI_API_KEY name'], [/x-goog-api-key/i, 'x-goog-api-key header'],
  [/generativelanguage\.googleapis\.com/, 'direct Gemini endpoint'], [/VITE_GEMINI/, 'VITE_GEMINI']];
let bad = 0, total = 0;
for (const f of files) { const s = readFileSync(f, 'utf8'); total += s.length;
  for (const [re, name] of BAD) if (re.test(s)) { console.error(`FAIL ${f}: contains ${name}`); bad++; } }
// Also make sure any secret in a local env file is absent from the bundle (value is never printed).
for (const envf of ['.env', '.env.local']) if (existsSync(envf)) for (const l of readFileSync(envf, 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*GEMINI_API_KEY\s*=\s*(.+)\s*$/); const v = m && m[1].replace(/^["']|["']$/g, '');
  if (v && v.length > 8) for (const f of files) if (readFileSync(f, 'utf8').includes(v)) { console.error(`FAIL ${f}: contains the local API key value`); bad++; } }
console.log(`check:bundle scanned ${files.length} files (${(total / 1024).toFixed(1)} kB): ${bad ? 'FAILED' : 'OK, no key-like or server-only text'}`);
process.exit(bad ? 1 : 0);
