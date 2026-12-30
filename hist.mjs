// Historique long des cours : un fichier par actif dans hist/ ({id, y1, y5, max, d5}), plus hist/index.json
// (variation sur 1 an, 5 ans, depuis le début) que build.mjs ajoute au relevé.
//   y1 = 1 an au jour le jour, y5 = 5 ans à la semaine, max = depuis le début au mois, d5 = 5 derniers jours en barres d'une heure.
// Sources : Yahoo Finance (actions, indices, matières, devises, taux US, cryptos sous CODE-USD), Binance puis CoinGecko pour les cryptos
// absentes de Yahoo, BCE pour les taux de la zone euro. Tout sans clé.
// Refait une fois par passage du relevé, en deux temps :
//   1) les courbes de TOUS les actifs, 20 symboles par appel (point d'accès « spark » de Yahoo : 3 appels pour 20 actifs) ;
//   2) dans le temps qui reste, action par action et fonds par fonds : volume moyen, dividendes et divisions du titre (relus par
//      stocks.mjs dans l'index), en commençant par les relevés les plus anciens : tout est couvert sur un ou plusieurs passages.
// Un actif qui ne répond pas garde son ancien fichier et sa ligne de l'index. Usage : node hist.mjs [data.json]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.HIST_DIR || join(here, 'hist');
const DATA = process.argv[2] || join(process.env.OUT_DIR || here, 'data.json');
const BUDGET = +(process.env.HIST_BUDGET || 330) * 1000; // au-delà, les actifs restants gardent leur ancien historique
const CONC = +(process.env.HIST_CONC || 5);
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36' };
const DAY = 86400;
export const histFile = id => id.replace(/[^A-Za-z0-9.-]/g, '_') + '.json';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r6 = v => +(+v).toPrecision(6);
const t0 = Date.now();

// Quand un service répond 429, tous les appels vers lui attendent un peu. CoinGecko (gratuit, très limité) : un appel toutes les 4 s.
const pause = new Map(), gap = { 'api.coingecko.com': 4000 }, nextSlot = new Map();
async function getJSON(url, tries = 3) {
  const host = new URL(url).host;
  for (let i = 0; i < tries; i++) {
    if (gap[host]) { const s = Math.max(Date.now(), nextSlot.get(host) || 0); nextSlot.set(host, s + gap[host]); await sleep(s - Date.now()); }
    const wait = (pause.get(host) || 0) - Date.now(); if (wait > 0) await sleep(wait);
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.status === 429) { pause.set(host, Date.now() + 6000 * (i + 1)); continue; }
      if (r.status === 404 || r.status === 400) return null;
      if (!r.ok) { await sleep(1000); continue; }
      return await r.json();
    } catch { await sleep(1500); }
  }
  return null;
}
async function yahoo(sym, range, interval) {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`);
  const res = j?.chart?.result?.[0]; if (!res) return { pts: [], off: 0 };
  const ts = res.timestamp || [], cl = res.indicators?.quote?.[0]?.close || [];
  return { pts: ts.map((t, k) => [t, cl[k]]).filter(p => p[1] != null && isFinite(p[1]) && p[1] > 0).map(([t, c]) => [t, r6(c)]), off: res.meta?.gmtoffset || 0 };
}
// dernière valeur de chaque jour (heure locale), de chaque semaine, de chaque mois
const lastBy = (pts, key) => { const m = new Map(); for (const p of pts) m.set(key(p[0]), p); return [...m.values()]; };
const daily = (pts, off = 0) => lastBy(pts, t => new Date((t + off) * 1000).toISOString().slice(0, 10));
const weekly = pts => lastBy(pts, t => Math.floor((t / DAY + 3) / 7));
const monthly = pts => lastBy(pts, t => new Date(t * 1000).toISOString().slice(0, 7));
const from = (pts, t) => pts.filter(p => p[0] >= t);
const shape = (days, max, d5 = []) => { const now = days[days.length - 1][0]; return { y1: from(days, now - 366 * DAY), y5: weekly(from(days, now - 5 * 366 * DAY)), max: max || monthly(days), d5 }; };

// Courbes par paquets de 20 : lots.get('5y').get(symbole) = { pts, off }. Un paquet raté laisse ses symboles à l'appel individuel.
const LOTS = [['5y', '1d'], ['max', '1mo'], ['5d', '60m']], lots = new Map(LOTS.map(([r]) => [r, new Map()]));
async function yahooLots(syms) {
  const jobs = [];
  for (const [range, interval] of LOTS) for (let i = 0; i < syms.length; i += 20) jobs.push([range, interval, syms.slice(i, i + 20)]);
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (jobs.length) {
      const [range, interval, b] = jobs.shift();
      const j = await getJSON(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${b.map(encodeURIComponent).join(',')}&range=${range}&interval=${interval}`);
      for (const x of j?.spark?.result || []) {
        const r = x.response?.[0]; if (!r) continue;
        const cl = r.indicators?.quote?.[0]?.close || [];
        lots.get(range).set(x.symbol, { pts: (r.timestamp || []).map((t, k) => [t, cl[k]]).filter(p => p[1] != null && isFinite(p[1]) && p[1] > 0).map(([t, c]) => [t, r6(c)]), off: r.meta?.gmtoffset || 0 });
      }
      await sleep(100);
    }
  }));
}
const lot = async (sym, range, interval) => lots.get(range).get(sym) || yahoo(sym, range, interval);
async function fromYahoo(sym, solo = true) {
  if (!solo && !lots.get('5y').get(sym)) return null; // crypto inconnue de Yahoo : pas d'appel individuel
  const [d, mx, h] = await Promise.all(LOTS.map(([r, i]) => lot(sym, r, i)));
  let days = d.pts;
  // places sans historique journalier chez Yahoo (Varsovie, Riyad, Le Caire, Bangkok…) : clôtures refaites à partir des barres d'une heure
  if (days.length < 20) { const hh = await yahoo(sym, '2y', '60m'); if (hh.pts.length) days = daily(hh.pts, hh.off); }
  if (days.length < 20) return null;
  return shape(days, mx.pts.length > 2 && mx.pts[0][0] < days[0][0] ? mx.pts : null, h.pts);
}
// Binance (miroir public des données de marché, sans clé, accessible depuis les serveurs de GitHub), en paire USDT
async function binance(code, interval, limit) {
  const j = await getJSON(`https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(code)}USDT&interval=${interval}&limit=${limit}`, 2);
  return Array.isArray(j) ? j.map(k => [Math.floor(k[0] / 1000), r6(+k[4])]).filter(p => p[1] > 0) : [];
}
async function fromBinance(code) {
  const [days, mx, h] = await Promise.all([binance(code, '1d', 1000), binance(code, '1M', 1000), binance(code, '1h', 120)]);
  return days.length < 20 ? null : shape(days, mx.length > 2 ? mx : null, h);
}
// CoinGecko en dernier recours : gratuit sans clé = 365 jours au plus, très peu d'appels par minute ; abandon après deux refus
let cgRefus = 0;
async function fromCoinGecko(id) {
  if (cgRefus >= 2) return null;
  const j = await getJSON(`https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=365`, 1);
  if (!j) { cgRefus++; return null; }
  const days = daily((j.prices || []).filter(p => p[1] > 0).map(([t, c]) => [Math.floor(t / 1000), r6(c)]));
  return days.length < 20 ? null : shape(days);
}
// Fiche titre d'une action ou d'un fonds, sur 2 ans : volume moyen des 63 dernières séances (av, en titres), dividendes détachés sur
// 12 mois (dv, dans la monnaie du cours), divisions du titre (spl : [date, rapport]), date du relevé (dt)
async function detail(sym) {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=2y&interval=1d&events=div,splits`);
  const r = j?.chart?.result?.[0]; if (!r) return null;
  const now = Math.floor(Date.now() / 1000), v = (r.indicators?.quote?.[0]?.volume || []).filter(x => x > 0).slice(-63);
  const div = Object.values(r.events?.dividends || {}).filter(x => x.date > now - 365 * DAY && x.date <= now && x.amount > 0);
  const spl = Object.values(r.events?.splits || {}).filter(x => x.numerator > 0 && x.denominator > 0).map(x => [x.date, r6(x.numerator / x.denominator)]);
  return { av: v.length >= 15 ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null, dv: r6(div.reduce((s, x) => s + x.amount, 0)), ...(spl.length ? { spl } : {}), dt: now };
}
const near = (h, price) => { const last = h && h.y1[h.y1.length - 1]; return last && Math.abs(last[1] / price - 1) <= 0.15 ? h : null; };
// la BCE est parfois très lente : appel lancé dès le début, attendu après les autres actifs
let ecbAll = null;
const ecbStart = () => (ecbAll ||= (async () => {
    try {
      const r = await fetch('https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_2Y+SR_5Y+SR_10Y+SR_30Y?format=csvdata&detail=dataonly', { signal: AbortSignal.timeout(150000) });
      if (!r.ok) return new Map();
      const l = (await r.text()).trim().split(/\r?\n/), h = l[0].split(','), iT = h.indexOf('TIME_PERIOD'), iV = h.indexOf('OBS_VALUE'), iK = h.indexOf('DATA_TYPE_FM');
      const m = new Map();
      for (const v of l.slice(1).map(x => x.split(','))) {
        const t = Math.floor(Date.parse(v[iT] + 'T16:00:00Z') / 1000), k = v[iK].replace('SR_', '');
        if (t && isFinite(+v[iV])) { if (!m.has(k)) m.set(k, []); m.get(k).push([t, r6(+v[iV])]); }
      }
      for (const p of m.values()) p.sort((a, b) => a[0] - b[0]);
      return m;
    } catch { return new Map(); }
  })());
async function fromECB(tenor) {
  const days = (await ecbStart()).get(tenor) || [];
  return days.length < 20 ? null : shape(days);
}

const at = (pts, t) => { let v = null; for (const [x, c] of pts) { if (x <= t) v = c; else break; } return v; };
const pct = (a, b) => (a != null && b ? +((a / b - 1) * 100).toFixed(2) : null);
// taux d'intérêt : une variation relative depuis un taux proche de zéro ou négatif n'a pas de sens (-1000 %, +8000 %…)
const pctOf = a => a.cat === 'taux' ? (x, b) => (b > 0.5 ? pct(x, b) : null) : pct;

const data = JSON.parse(await readFile(DATA, 'utf8'));
await mkdir(OUT, { recursive: true });
let index = {};
try { index = JSON.parse(await readFile(join(OUT, 'index.json'), 'utf8')).assets || {}; } catch { /* premier passage */ }
const assets = data.assets.filter(a => a.cat !== 'skin' && a.src !== 'BCE'), bce = data.assets.filter(a => a.src === 'BCE');
if (bce.length) ecbStart();
let ok = 0, k = 0, late = 0;
const failed = [];
const cgQueue = [];
async function one(a, cg = false) {
  let h = null;
  if (a.src === 'BCE') h = await fromECB(a.id.replace(/^ECB-/, ''));
  else if (a.cat === 'crypto') {
    // un même code peut être un autre jeton : on vérifie chaque fois que le prix colle. Yahoo, puis Binance, puis CoinGecko
    if (cg) h = near(await fromCoinGecko(a.id), a.price);
    else {
      h = near(await fromYahoo(a.code + '-USD', false), a.price) || near(await fromBinance(a.code), a.price);
      if (!h) { cgQueue.push(a); return; }
    }
  } else h = await fromYahoo(a.id);
  if (!h || !h.y1.length) { failed.push(a.id); return; }
  await writeFile(join(OUT, histFile(a.id)), JSON.stringify({ id: a.id, ...h }));
  const { y1, y5, max } = h, now = y1[y1.length - 1], first = max[0] || y5[0] || y1[0], pct = pctOf(a);
  const { av, dv, spl, dt } = index[a.id] || {}; // fiche titre du passage précédent
  index[a.id] = {
    c1y: y1[0][0] <= now[0] - 350 * DAY ? pct(now[1], at(y1, now[0] - 365 * DAY) ?? y1[0][1]) : null,
    c5y: y5.length && y5[0][0] < now[0] - 4.5 * 365 * DAY ? pct(now[1], at(y5, now[0] - 5 * 365 * DAY) ?? y5[0][1]) : null,
    since: first[0], cmax: pct(now[1], first[1]),
    ...(dt ? { av, dv, ...(spl ? { spl } : {}), dt } : {}),
  };
  ok++;
}
const total = assets.length + bce.length;
await yahooLots(assets.map(a => (a.cat === 'crypto' ? a.code + '-USD' : a.id)));
await Promise.all(Array.from({ length: CONC }, async () => {
  while (k < assets.length) {
    const a = assets[k++];
    if (Date.now() - t0 > BUDGET) { late++; continue; }
    try { await one(a); } catch { failed.push(a.id); }
  }
}));
// taux de la zone euro (BCE)
for (const a of bce) { try { await one(a); } catch { failed.push(a.id); } }
// cryptos absentes de Yahoo et de Binance : CoinGecko, une à la fois (service gratuit très limité)
for (const a of cgQueue) {
  if (Date.now() - t0 > BUDGET) { late++; continue; }
  try { await one(a, true); } catch { failed.push(a.id); }
}
// fiches titres : les plus anciennes d'abord, tant qu'il reste du temps
const fiches = assets.filter(a => (a.cat === 'action' || a.cat === 'etf') && index[a.id]).sort((a, b) => (index[a.id].dt || 0) - (index[b.id].dt || 0));
let nf = 0, kf = 0;
await Promise.all(Array.from({ length: CONC }, async () => {
  while (kf < fiches.length && Date.now() - t0 < BUDGET) {
    const a = fiches[kf++];
    try { const d = await detail(a.id); if (d) { delete index[a.id].spl; Object.assign(index[a.id], d); nf++; } } catch { /* fiche précédente gardée */ }
    await sleep(100);
  }
}));
// les actifs sortis du relevé disparaissent de l'index
const ids = new Set([...assets, ...bce].map(a => a.id));
for (const id of Object.keys(index)) if (!ids.has(id)) delete index[id];
await writeFile(join(OUT, 'index.json'), JSON.stringify({ generated: Math.floor(Date.now() / 1000), assets: index }));
console.log(`Historique : ${ok} actifs sur ${total} en ${((Date.now() - t0) / 1000).toFixed(0)} s` + (late ? `, ${late} remis au prochain passage` : '') + `, ${nf} fiches titres sur ${fiches.length}` + (failed.length ? ` ; sans historique : ${failed.join(' ')}` : ''));
