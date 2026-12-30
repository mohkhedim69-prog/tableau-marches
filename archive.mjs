// Archive du jour : tout ce qui est passé dans le fil, jour par jour (date UTC de l'article).
//   days/index.json      = { days: ["2026-12-22", "2026-12-21", …] }, du plus récent au plus ancien, 120 jours gardés
//   days/AAAA-MM-JJ.json = { date, updated, items:[articles du fil], movers:{up, down}, events:[rendez-vous du calendrier] }
// Les articles s'ajoutent au fil de la journée (fusion par lien : on garde les derniers buzz, tr, alt, img).
// movers = plus fortes variations du jour au dernier relevé de ce jour. Lancé après chaque relevé réussi.
// Usage : node archive.mjs [data.json] [dossier days]   (sinon DAYS_DIR, sinon <OUT_DIR ou ici>/days)
import { readFile, writeFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DATA = process.argv[2] || join(process.env.OUT_DIR || here, 'data.json');
const DIR = process.argv[3] || process.env.DAYS_DIR || join(process.env.OUT_DIR || here, 'days');
const KEEP = 120, DAY = 86400, CAP = 3000;
const day = t => new Date(t * 1000).toISOString().slice(0, 10);
const readJSON = async (f, d) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return d; } };
const FIELDS = ['cat', 'label', 'src', 'title', 'link', 't', 'desc', 'lang', 'img', 'tr', 'buzz', 'alt', 'w'];
const pick = i => Object.fromEntries(FIELDS.filter(k => i[k] !== undefined && i[k] !== null).map(k => [k, i[k]]));

const data = JSON.parse(await readFile(DATA, 'utf8'));
// l'archive n'est complète qu'à partir de sa mise en route : les jours d'avant (bribes du fil) ne sont pas gardés
const START = process.env.ARCHIVE_START || '2026-12-22';
const now = data.generated || Math.floor(Date.now() / 1000), today = day(now);
const oldest = [day(now - (KEEP - 1) * DAY), START].sort().pop();
await mkdir(DIR, { recursive: true });

// articles du relevé, rangés par jour (sans date ou daté du futur : aujourd'hui)
const byDay = new Map([[today, []]]);
for (const i of (data.news || []).flatMap(g => g.items || [])) {
  if (!i.link || !i.title) continue;
  const d = i.t && i.t <= now + 3600 ? day(i.t) : today;
  if (d < oldest) continue;
  if (!byDay.has(d)) byDay.set(d, []);
  byDay.get(d).push(pick(i));
}
// rendez-vous du calendrier économique (avec le chiffre publié quand il est sorti)
const evDay = new Map();
for (const e of (data.cal && data.cal.ev) || []) {
  const d = day(e.t); if (d < oldest || d > today) continue;
  if (!evDay.has(d)) evDay.set(d, []); evDay.get(d).push(e);
  if (!byDay.has(d)) byDay.set(d, []);
}
// plus fortes hausses et baisses du jour, toutes catégories
const live = (data.assets || []).filter(a => a.c24 != null && isFinite(a.c24) && !a.stale);
const mv = a => ({ id: a.id, name: a.name, cat: a.cat, cur: a.cur, price: a.price, c24: +a.c24.toFixed(2) });
const movers = { up: [...live].sort((a, b) => b.c24 - a.c24).slice(0, 10).map(mv), down: [...live].sort((a, b) => a.c24 - b.c24).slice(0, 10).map(mv) };

let added = 0;
for (const [d, fresh] of byDay) {
  const f = join(DIR, d + '.json');
  const old = await readJSON(f, null) || { date: d, items: [], movers: null, events: [] };
  const m = new Map((old.items || []).map(i => [i.link, i]));
  for (const i of fresh) {
    const o = m.get(i.link);
    if (!o) { m.set(i.link, i); added++; continue; }
    // déjà archivé : on garde la première version et on met à jour ce qui évolue
    if (i.buzz != null) o.buzz = i.buzz;
    if (i.tr) o.tr = { ...(o.tr || {}), ...i.tr };
    if (i.alt) o.alt = i.alt;
    if (i.img) o.img = i.img;
  }
  const items = [...m.values()].sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, CAP);
  const ev = new Map((old.events || []).map(e => [e.t + '|' + e.c + '|' + e.title, e]));
  for (const e of evDay.get(d) || []) ev.set(e.t + '|' + e.c + '|' + e.title, e);
  const out = { date: d, updated: now, items, movers: d === today ? movers : old.movers || null, events: [...ev.values()].sort((a, b) => a.t - b.t) };
  await writeFile(f, JSON.stringify(out));
}

// index : jours présents dans le dossier, 120 au plus ; les plus anciens sont effacés
const files = (await readdir(DIR)).filter(n => /^\d{4}-\d{2}-\d{2}\.json$/.test(n));
const days = files.map(n => n.slice(0, 10)).sort().reverse();
const kept = days.filter(d => d >= oldest).slice(0, KEEP);
for (const d of days) if (!kept.includes(d)) await unlink(join(DIR, d + '.json')).catch(() => {});
await writeFile(join(DIR, 'index.json'), JSON.stringify({ days: kept }));
const n = (await readJSON(join(DIR, today + '.json'), { items: [] })).items.length;
console.log(`Archive : ${added} articles ajoutés, ${n} aujourd'hui (${today}), ${kept.length} jours gardés.`);
