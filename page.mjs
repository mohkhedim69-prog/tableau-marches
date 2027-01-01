// Assemblage de la page : template.html + styles + textes + scripts → index.html et fichiers fixes du site.
// Utilisé par build.mjs après chaque relevé, ou seul (« node page.mjs ») pour refaire la page avec le data.json présent.
import { readFile, writeFile, mkdir, cp, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withCsp } from './secure.mjs';
import { prerender, sitemap } from './seo.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const LANGS = ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja'];
export const APPS = ['kit', 'search', 'map', 'markets', 'asset', 'crypto', 'economy', 'agenda'];
const txt = (...p) => readFile(join(here, ...p), 'utf8');
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 8);
const json = async (...p) => { try { return JSON.parse(await txt(...p)); } catch { return null; } };

export async function writePage(outDir, data) {
  await mkdir(join(outDir, 'lang'), { recursive: true });
  // textes : l'anglais est dans la page ; chaque autre langue est un petit fichier chargé au besoin (lang/xx.json)
  const names = await json('i18n', 'assets.json') || {}, sectors = await json('i18n', 'sectors.json') || {}, topics = await json('i18n', 'topics.json') || {};
  const ver = {}; let en = null;
  for (const l of LANGS) {
    const ui = await json('i18n', l + '.json'); if (!ui) continue;
    const pick = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && (v[l] ?? v.en)]).filter(([, v]) => v));
    const body = JSON.stringify({ ui, assets: pick(names), sectors: pick(sectors.sec || {}), inds: pick({ ...sectors.ind, ...Object.fromEntries(Object.entries(sectors.etf || {}).map(([k, v]) => ['etf-' + k, v])) }), topics: pick(topics) });
    if (l === 'en') en = body; else { await writeFile(join(outDir, 'lang', l + '.json'), body); ver['lang/' + l] = hash(body); }
  }
  // scripts des pages (marchés, crypto, économie…) : chargés seulement quand on ouvre la page
  await mkdir(join(outDir, 'app'), { recursive: true });
  for (const a of APPS) { try { const s = await txt('app', a + '.js'); ver['app/' + a] = hash(s); if (outDir !== here) await writeFile(join(outDir, 'app', a + '.js'), s); } catch { /* module absent */ } }
  try { ver.world = hash(await txt('static', 'world.json')); } catch { /* pas de carte */ }

  // sociétés sans logo rond dans logos/co : la carte thermique affiche alors seulement le code
  try { const has = new Set(await readdir(join(here, 'logos', 'co'))); ver.noco = (data.assets || []).filter(a => a.cat === 'action' && !has.has(a.id.replace(/[^A-Za-z0-9.-]/g, '_') + '.webp')).map(a => a.id); } catch { /* pas de logos */ }

  const safe = s => s.replace(/</g, '\\u003c');
  const put = { '/*__CORE__*/': await txt('ui', 'core.js'),
    '/*__IXCSS__*/': await txt('ui', 'interactions.css'), '/*__CSS__*/': await txt('ui', 'app.css'),
    '/*__LOGOS__*/{}': (await txt('logos', 'index.json')).trim(), '/*__EN__*/{ui:{},assets:{}}': safe(en), '/*__VER__*/{}': JSON.stringify(ver),
    '/*__IXJS__*/': (await txt('ui', 'interactions.js')).replace(/<\/script/gi, '<\\/script') };
  let page = await txt('template.html');
  for (const k in put) { if (!page.includes(k)) console.error('page.mjs : repère absent ' + k); page = page.replace(k, () => put[k]); }
  await writeFile(join(outDir, 'index.html'), withCsp(prerender(page, data)));
  await writeFile(join(outDir, 'sitemap.xml'), sitemap());
  if (outDir !== here) for (const f of ['fonts', 'logos', 'static']) await cp(join(here, f), join(outDir, f), { recursive: true });
  if (outDir !== here) for (const f of ['legal.html', 'og.png']) await cp(join(here, f), join(outDir, f));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await writePage(process.env.OUT_DIR || here, JSON.parse(await txt('data.json')));
  console.log('page refaite');
}
