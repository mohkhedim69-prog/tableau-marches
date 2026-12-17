// Historique long des cours (1 an au jour le jour, 5 ans à la semaine, depuis le début au mois).
// Un fichier par actif dans hist/, plus hist/index.json (variation sur 1 an, depuis le début) que build.mjs
// ajoute au relevé. Refait à chaque passage du relevé (4 fois par jour) : l'historique n'a pas besoin des 5 min.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.HIST_DIR || join(here, 'hist');
const DATA = process.argv[2] || join(process.env.OUT_DIR || here, 'data.json');
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
const DAY = 86400;
export const histFile = id => id.replace(/[^A-Za-z0-9.-]/g, '_') + '.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function series(sym, range, interval) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`, { headers: UA, signal: AbortSignal.timeout(15000) });
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue; }
      if (!r.ok) return [];
      const res = (await r.json()).chart?.result?.[0]; if (!res) return [];
      const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
      return ts.map((t, k) => [t, cl[k]]).filter(p => p[1] != null && isFinite(p[1]) && p[1] > 0).map(([t, c]) => [t, +c.toPrecision(6)]);
    } catch { await sleep(1500); }
  }
  return [];
}
const at = (pts, t) => { let v = null; for (const [x, c] of pts) { if (x <= t) v = c; else break; } return v; };
const pct = (a, b) => (a != null && b ? +((a / b - 1) * 100).toFixed(2) : null);

const data = JSON.parse(await readFile(DATA, 'utf8'));
await mkdir(OUT, { recursive: true });
const index = {};
let ok = 0;
for (const a of data.assets) {
  if (a.cat === 'skin') continue;
  const sym = a.cat === 'crypto' ? a.code + '-USD' : a.id;
  const y1 = await series(sym, '1y', '1d');
  if (y1.length < 20) continue;
  // une crypto Yahoo du même code peut être un autre jeton : on vérifie que le prix colle
  if (a.cat === 'crypto' && Math.abs(y1[y1.length - 1][1] / a.price - 1) > 0.15) continue;
  const y5 = await series(sym, '5y', '1wk'), mx = await series(sym, 'max', '1mo');
  const now = y1[y1.length - 1];
  const first = mx[0] || y5[0] || y1[0];
  await writeFile(join(OUT, histFile(a.id)), JSON.stringify({ id: a.id, y1, y5, max: mx }));
  index[a.id] = { c1y: pct(now[1], at(y1, now[0] - 365 * DAY) ?? y1[0][1]), c5y: y5.length && y5[0][0] < now[0] - 4.5 * 365 * DAY ? pct(now[1], at(y5, now[0] - 5 * 365 * DAY) ?? y5[0][1]) : null, since: first[0], cmax: pct(now[1], first[1]) };
  ok++;
  await sleep(150);
}
await writeFile(join(OUT, 'index.json'), JSON.stringify({ generated: Math.floor(Date.now() / 1000), assets: index }));
console.log(`Historique : ${ok} actifs`);
