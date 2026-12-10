// Real Gemini check using .env.local (never prints the key). Run: npm run check:gemini
import { readFileSync, existsSync } from 'node:fs';
for (const f of ['.env.local', '.env']) if (existsSync(f)) for (const l of readFileSync(f, 'utf8').split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const { callGemini, getModel } = await import('../api/_gemini.js');
if (!process.env.GEMINI_API_KEY) { console.error('GEMINI_API_KEY missing in .env.local'); process.exit(1); }
console.log('model:', getModel());
const schema = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'] };
const t0 = Date.now();
const r = await callGemini({ input: 'कापसाला पाणी केव्हा द्यावे? एका वाक्यात सांगा.', system: 'Answer in Marathi, one sentence. Return JSON {"answer": string}.', schema, timeoutMs: 150000 });
const s = ((Date.now() - t0) / 1000).toFixed(1);
if (r.ok) { console.log(`TEXT OK in ${s}s:`, r.data.answer); }
else { console.error(`TEXT FAILED in ${s}s: ${r.kind}${r.status ? ' (HTTP ' + r.status + ')' : ''}`); process.exit(1); }
