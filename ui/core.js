// Cœur de la page : langue, devises, données, routes, et les trois vues lues en premier (accueil, actualités, journal).
// Les autres pages (marchés, crypto, économie, agenda…) sont dans app/ et chargées quand on les ouvre, via window.MS.
{
const PACK = {en: /*__EN__*/{ui:{},assets:{}}};
const VER = /*__VER__*/{};
const LANGN = {en:'English',fr:'Français',es:'Español',pt:'Português',de:'Deutsch',it:'Italiano',ar:'العربية',zh:'中文',ja:'日本語'};
const LANGS = Object.keys(LANGN).filter(l => l === 'en' || VER['lang/' + l]);
const LOC = {en:'en-US',fr:'fr-FR',es:'es-ES',pt:'pt-BR',de:'de-DE',it:'it-IT',ar:'ar-u-nu-latn',zh:'zh-CN',ja:'ja-JP'};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const okUrl = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u);
const store = { get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// ---------- langue du visiteur : celle de son navigateur, sinon l'anglais ; il peut la changer ----------
function pickLang(){
  const u = new URLSearchParams(location.search).get('lang'); if (LANGS.includes(u)) return u; // lien partagé : ?lang=es
  const s = store.get('lang', null); if (LANGS.includes(s)) return s;
  return 'en'; // le site s'ouvre en anglais ; le visiteur change la langue en haut
}
// langue du visiteur (navigateur) : ses médias locaux s'ajoutent aux grands titres anglais, même si le site reste en anglais
const HOME = (() => { for (const l of (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'])) { const c = String(l).slice(0, 2).toLowerCase(); if (LANGS.includes(c)) return c; } return 'en'; })();
let L = pickLang();
// textes d'une langue : petit fichier chargé au besoin ; en cas de panne, la page reste en anglais
async function loadPack(l){
  if (PACK[l]) return true;
  for (let k = 0; k < 2; k++) try { const r = await fetch('lang/' + l + '.json?v=' + (VER['lang/' + l] || ''), {signal:AbortSignal.timeout(9000)}); if (r.ok) { PACK[l] = await r.json(); return true; } } catch {}
  return false;
}
const P = k => (PACK[L] || PACK.en)[k] || {};
const tx = (k, v) => { let s = P('ui')[k] ?? PACK.en.ui[k] ?? k; if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x]); return s; };
const has = k => PACK.en.ui[k] != null;
const aname = a => P('assets')[a.id] || PACK.en.assets[a.id] || a.name;
const indName = k => P('inds')[k] || (PACK.en.inds || {})[k] || '';
const secName = k => P('sectors')[k] || (PACK.en.sectors || {})[k] || k;
const srcLang = i => (i.lang || 'fr').slice(0, 2);
// extrait très court (droits voisins de la presse) : la première phrase, 160 caractères au plus
const brief = d => { let t = String(d || '').replace(/\s+/g, ' ').trim(); const m = t.match(/^.{40,160}?[.!?](\s|$)/); if (m) return m[0].trim(); return t.length > 160 ? t.slice(0, 157).replace(/\s+\S*$/, '') + '…' : t; };
// haut de page : l'international (médias anglophones de référence et institutions), quelle que soit la langue du visiteur
const okIntl = i => srcLang(i) === 'en' || i.cat === 'banques';
const okLang = i => allLangs || okIntl(i);
let showOrig = store.get('orig', false);
const hasTr = i => !!(i.tr && i.tr[L]) && srcLang(i) !== L;
const isTr = i => !showOrig && hasTr(i);
const ttl = i => isTr(i) ? i.tr[L] : i.title;
const ptxt = p => isTr(p) ? p.tr[L] : p.text;

const SYM = {USD:'$',EUR:'€',GBP:'£',JPY:'¥',USX:'¢',RUB:'₽',CNY:'CN¥',INR:'₹',KRW:'₩',HKD:'HK$'};
// devise d'affichage (dollar par défaut) ; LOC = chaque actif dans sa devise d'origine
const CURS = ['USD','EUR','JPY','RUB','GBP','CNY','LOC'];
let CUR = CURS.includes(store.get('cur', 'USD')) ? store.get('cur', 'USD') : 'USD';
const usdPer = c => { if (c === 'USD') return 1; if (c === 'USX') return 0.01; if (c === 'HKD') return 1 / 7.8;
  if (c === 'GBp' || c === 'ZAc' || c === 'ILA') { const u = usdPer({GBp:'GBP', ZAc:'ZAR', ILA:'ILS'}[c]); return u && u / 100; } // cotées en centièmes
  const d = byId(c + 'USD=X'); if (d && d.price) return d.price; const i = byId('USD' + c + '=X'); return i && i.price ? 1 / i.price : null; };
const convOk = a => CUR !== 'LOC' && a.cur && a.cat !== 'indice' && a.cat !== 'devise' && a.cat !== 'taux' && usdPer(a.cur) && usdPer(CUR);
const cv = (a, v = a.price) => v == null || !convOk(a) ? v : v * usdPer(a.cur) / usdPer(CUR);
// bandeau : les grands repères toujours en tête, puis les mouvements urgents du jour
const KEYS = ['^GSPC','^IXIC','^DJI','^FCHI','bitcoin','ethereum','^GDAXI','^STOXX50E','^FTSE','^N225','^HSI','GC=F','BZ=F','EURUSD=X','USDJPY=X','^TNX','^VIX'];
const WATCH = ['^GSPC','^IXIC','^STOXX50E','^N225','bitcoin','ethereum','GC=F','BZ=F','EURUSD=X','^TNX'];
let DATA = null, A = [], NEWS = [], POSTS = [];
const ACATS = ['indice','action','etf','crypto','matiere','taux','devise'];
let live = false, lastLive = null;
let newsCat = '', allLangs = store.get('allLangs', false), shown = 20, postsShown = 5;
let favs = new Set(store.get('watch', WATCH));
const lastPrice = new Map();

const nf = (v, d) => (+v).toLocaleString(LOC[L], {minimumFractionDigits:d, maximumFractionDigits:d});
function parts(a, v = a.price){
  if (a.cat === 'taux') return {d:2, suffix:' %'};
  const d = v >= 1000 ? (a.cat === 'devise' ? 2 : 0) : v >= 10 ? 2 : v >= 1 ? (a.cat === 'devise' ? 4 : 3) : v >= 0.01 ? 4 : 6;
  if (a.cat === 'indice' || a.cat === 'devise' || !a.cur) return {d, suffix:''};
  const c = convOk(a) ? CUR : a.cur, s = SYM[c]; return {d, suffix:' ' + (s || c)};
}
// en arabe (de droite à gauche), les chiffres signés restent lisibles de gauche à droite
const iso = s => L === 'ar' ? '\u2066' + s + '\u2069' : s;
const fmtP = (a, v = a.price) => { if (v == null) return '—'; v = cv(a, v); const p = parts(a, v); return iso(nf(v, p.d) + p.suffix); };
const fmtC = v => v == null || isNaN(v) ? '—' : iso((v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), Math.abs(v) < 10 ? 2 : 1) + ' %');
const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
const fmtV = v => { if (!v) return '—'; const c = CUR === 'LOC' || !usdPer(CUR) ? 'USD' : CUR; return iso((+v / usdPer(c)).toLocaleString(LOC[L], {notation:'compact', maximumFractionDigits:1}) + ' ' + SYM[c]); };
const hm = t => new Date(t * 1000).toLocaleTimeString(LOC[L], {hour:'2-digit', minute:'2-digit'});
const when = t => new Date(t * 1000).toLocaleString(LOC[L], {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'});
function ago(t){ const m = Math.round((Date.now()/1000 - t) / 60); if (!(m >= 0)) return ''; if (m < 1) return tx('ago.now'); if (m < 60) return tx('ago.m', {n:m}); const h = Math.round(m / 60); return h < 48 ? tx('ago.h', {n:h}) : tx('ago.d', {n:Math.round(h / 24)}); }
const hue = s => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const mono = s => { const w = s.replace(/^(The|Le|La|Les|Der|El)\s+/i, '').split(/[\s.'’-]+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : (w[0] || '')[1] || '')).toUpperCase(); };
const avatar = name => `<li class="ix-av" style="--ix-c:hsl(${hue(name)} 55% 40%)" data-name="${esc(name)}"><span aria-hidden="true">${esc(mono(name))}</span><span class="ix-sr">${esc(name)}</span></li>`;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
const COPY = '<span class="ix-ics"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2"/></svg><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
// prix et montants en dollars venus des fichiers x/ : affichés dans la devise choisie
const USD = {cat:'crypto', cur:'USD'};
const px = v => v == null ? '—' : fmtP(USD, v);
const nc = (v, d = 1) => v == null || isNaN(v) ? '—' : iso((+v).toLocaleString(LOC[L], {notation:'compact', maximumFractionDigits:d}));
const pct = (v, d = 1) => v == null || isNaN(v) ? '—' : iso((v < 0 ? '−' : '') + nf(Math.abs(v), d) + ' %');
// une date sans heure (« 2027-01-14 », ou minuit UTC pile) se lit en UTC : sinon elle recule d'un jour à l'ouest de Greenwich
const dt = (t, o) => { const jour = typeof t === 'number' ? t % 86400 === 0 : /^\d{4}-\d{2}-\d{2}$/.test(t); return new Date(typeof t === 'number' ? t * 1000 : t).toLocaleDateString(LOC[L], {...(o || {day:'numeric', month:'short', year:'numeric'}), ...(jour ? {timeZone:'UTC'} : {})}); };
// Windows n'affiche pas les drapeaux (il montre les lettres du code) : on s'en passe là-bas
const FLAGS = !/Windows/.test(navigator.userAgent);
const flag = c => FLAGS && /^[A-Z]{2}$/.test(c || '') ? String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) : '';
// pas de photo : vignette au logo du média (icône officielle du site, sinon ses initiales)
const LOGOS = /*__LOGOS__*/{};
const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };
const PH = i => { const f = LOGOS[hostOf(i.link)];
  return `<span class="phd" aria-hidden="true"><span class="lg">${f ? `<img src="logos/${esc(f)}" alt="" decoding="async">` : `<span class="mono">${esc(mono(i.src))}</span>`}</span><b>${esc(i.src)}</b><small>${esc(tx('cat.' + i.cat))}</small></span>`; };
const IMG = u => okUrl(u) ? `<img src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
const href = u => okUrl(u) ? esc(u) : '#';
const EXT = 'target="_blank" rel="noopener noreferrer"';
// image refusée par le média : la vignette du média reste dessous
document.addEventListener('error', e => { const t = e.target; if (!t || t.tagName !== 'IMG' || !t.closest('.im,.who')) return; const a = t.closest('#lead a.im,#trend a.im'); t.remove(); if (a) { lowRes.add(a.dataset.link); clearTimeout(reLead); reLead = setTimeout(() => keepFocus(() => { leadView(); coverage(); wire(); }), 80); } }, true);
// « traduit · anglais » : un clic montre les titres d'origine (et inversement)
const trBtn = i => !hasTr(i) ? '' : `<button type="button" class="trl" data-orig title="${esc(showOrig ? i.tr[L] : i.title)}">${GLOBE}${esc(showOrig ? tx('showTranslation') : tx('translatedFrom', {lang: tx('lang.' + srcLang(i))}))}</button>`;

const RAWB = 'https://raw.githubusercontent.com/mohkhedim69-prog/tableau-marches/data/', ONLINE = /\.github\.io$/.test(location.hostname), BASE = ONLINE ? RAWB : '';
const HIST = new Map(), HBASE = BASE + 'hist/';
const histFile = id => id.replace(/[^A-Za-z0-9.-]/g, '_') + '.json';
function longHist(a){
  if (HIST.has(a.id)) return Promise.resolve(HIST.get(a.id));
  // false = pas d'historique (404) ; une panne passagère n'est pas retenue, on réessaiera
  const p = fetch(HBASE + histFile(a.id), {signal:AbortSignal.timeout(10000)}).then(r => r.ok ? r.json() : r.status === 404 ? false : null).catch(() => null)
    .then(h => { if (h == null) HIST.delete(a.id); else HIST.set(a.id, h); return h; });
  HIST.set(a.id, p); return p;
}
// courbe d'un actif : fichier hist/<actif>.json chargé à la demande ; null = pas encore chargé, [] = pas d'historique
function series(a, per){
  const h = HIST.get(a.id); if (h === false) return per !== 'max' && per <= 90 ? sparkSeries(a).slice(-Math.max(2, Math.round(per * (a.cat === 'crypto' ? 1 : 5 / 7)))) : []; if (!h || h instanceof Promise) return null;
  let s;
  if (per === 7) s = h.d5 && h.d5.length > 4 ? h.d5 : (h.y1 || []).filter(p => p[0] >= Date.now() / 1000 - 9 * 86400);
  else if (per === 30 || per === 90) s = (h.y1 || []).filter(p => p[0] >= Date.now() / 1000 - per * 86400);
  else s = per === 'max' ? h.max : per === 1825 ? h.y5 : h.y1;
  const out = (s || []).slice(), lt = a.t || (DATA && DATA.generated); // on raccroche le dernier cours connu
  if (a.price != null && lt && out.length && lt > out[out.length - 1][0] + 600) out.push([lt, a.price]);
  return out;
}
// sans fichier d'historique : les 30 dernières clôtures, datées jour par jour
function sparkSeries(a){ const s = a.spark || [], end = a.t || (DATA && DATA.generated) || Date.now() / 1000; return s.map((v, i) => [end - (s.length - 1 - i) * 86400, v]); }
function sparkOf(ys){
  if (!ys || ys.length < 2) return '<svg class="sp" aria-hidden="true"></svg>';
  const lo = Math.min(...ys), r = Math.max(...ys) - lo || 1, n = ys.length - 1;
  return `<svg class="sp" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${ys.map((v, i) => (i / n * 100).toFixed(1) + ',' + (28 - (v - lo) / r * 26).toFixed(1)).join(' ')}" fill="none" stroke="${ys[n] >= ys[0] ? 'var(--up)' : 'var(--down)'}" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const spark = (a, days = 30) => sparkOf((a.spark || []).slice(-Math.max(2, days)));
let IDX = new Map();
const byId = id => IDX.get(id);

// ---------- heures des bourses (heure locale de chaque place ; jours fériés non comptés) ----------
const EXCH = [
  ['New York', 'America/New_York', [[570, 960]]],
  ['São Paulo', 'America/Sao_Paulo', [[600, 1020]]],
  ['London', 'Europe/London', [[480, 990]]],
  ['Paris · Frankfurt', 'Europe/Paris', [[540, 1050]]],
  ['Mumbai', 'Asia/Kolkata', [[555, 930]]],
  ['Shanghai', 'Asia/Shanghai', [[570, 690], [780, 900]]],
  ['Hong Kong', 'Asia/Hong_Kong', [[570, 720], [780, 960]]],
  ['Tokyo', 'Asia/Tokyo', [[540, 690], [750, 930]]],
  ['Seoul', 'Asia/Seoul', [[540, 930]]],
  ['Taipei', 'Asia/Taipei', [[540, 810]]],
  ['Sydney', 'Australia/Sydney', [[600, 960]]],
  ['Toronto', 'America/Toronto', [[570, 960]]],
  ['Johannesburg', 'Africa/Johannesburg', [[540, 1020]]],
  ['Istanbul', 'Europe/Istanbul', [[600, 1080]]],
];
const IDX_EX = {'^GSPC':0,'^IXIC':0,'^DJI':0,'^BVSP':1,'^FTSE':2,'^FCHI':3,'^GDAXI':3,'^STOXX50E':3,'^NSEI':4,'000001.SS':5,'399001.SZ':5,'^HSI':6,'^N225':7,'^KS11':8,'^TWII':9,'^AXJO':10,'^GSPTSE':11,'^J200.JO':12,'XU100.IS':13,'FTSEMIB.MI':3,'^IBEX':3,'^AEX':3,'^SSMI':3};
function tzOff(tz, now){ const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit'}).formatToParts(now).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - now.getTime(); }
const dur = m => { m = Math.max(1, Math.round(m)); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60; return d ? `${d}d ${h}h` : h ? `${h}h${String(mm).padStart(2, '0')}` : `${mm} min`; };
function exState(k, now = new Date()){
  const [, tz, S] = EXCH[k], w = new Date(now.getTime() + tzOff(tz, now)), day = w.getUTCDay(), m = w.getUTCHours() * 60 + w.getUTCMinutes();
  const local = String(w.getUTCHours()).padStart(2, '0') + ':' + String(w.getUTCMinutes()).padStart(2, '0');
  if (day > 0 && day < 6) for (const [a, b] of S) if (m >= a && m < b) return {on:true, txt:tx('session.closesIn', {d:dur(b - m)}), local};
  for (let dd = 0; dd < 8; dd++) { const wd = (day + dd) % 7; if (wd === 0 || wd === 6) continue;
    for (const [a] of S) { const until = dd * 1440 + a - m; if (until > 0) {
      const lunch = dd === 0 && S.some(([, y]) => m >= y && m < a);
      return {on:false, soon:until <= 120, lunch, weekend:day === 0 || day === 6, txt:tx('session.opensIn', {d:dur(until)}), local}; } } }
  return {on:false, txt:'', local};
}

// ---------- bandeau et liste de suivi ----------
function ticker(){
  const U = new Set(urgents().map(u => u.a.id));
  const ids = [...KEYS, ...[...U].filter(id => !KEYS.includes(id))];
  const items = ids.map(byId).filter(Boolean).map(a => `<button type="button" class="tk${U.has(a.id) ? ' hot' : ''}" data-id="${esc(a.id)}" tabindex="-1"><b>${esc(aname(a))}</b><span class="num">${esc(fmtP(a))}</span><span class="num ${cls(a.c24)}">${esc(fmtC(a.c24))}</span></button>`).join('');
  $('#ticker').innerHTML = items + items.replace(/class="tk/g, 'aria-hidden="true" class="tk');
}
function rowBtn(a){
  return `<button type="button" class="row-btn" data-id="${esc(a.id)}"><span class="n">${esc(aname(a))}</span><span class="p" data-id="${esc(a.id)}" data-ix-value="${+cv(a, lastPrice.get(a.id) ?? a.price)}">${esc(fmtP(a))}</span><span class="s">${spark(a, 7)}</span><span class="c ${cls(a.c24)}">${esc(fmtC(a.c24))}</span></button>`;
}
function popNumbers(box){ box.querySelectorAll('.p[data-id]').forEach(el => { const a = byId(el.dataset.id); if (!a || a.price == null) return; const v = cv(a), p = parts(a, v); IX.setNumber(el, v, {decimals:p.d, suffix:p.suffix, locale:LOC[L]}); }); }
function watch(){
  const box = $('#wl'), F = [...favs].map(byId).filter(Boolean);
  box.innerHTML = F.map(a => `<li><button class="ix-like" type="button" data-fav="${esc(a.id)}" aria-pressed="true" aria-label="${esc(tx('watch.remove'))} : ${esc(aname(a))}"><span class="ix-like-ic">${STAR}</span></button>${rowBtn(a)}</li>`).join('')
    || `<li><span class="empty">${esc(tx('watch.empty'))}</span></li>`;
  popNumbers(box);
}
// étoile dans le tableau : ajoute à la liste de suivi
const starBtn = a => `<button class="ix-like" type="button" data-fav="${esc(a.id)}" aria-pressed="${favs.has(a.id)}" aria-label="${esc(tx(favs.has(a.id) ? 'watch.remove' : 'watch.add'))} : ${esc(aname(a))}" style="width:32px;height:32px;vertical-align:middle;background:none;border:0;box-shadow:none"><span class="ix-like-ic">${STAR}</span></button>`;

// ---------- pouls : quelques chiffres clés de l'économie ----------
function pulse(){
  const I = (DATA && DATA.indic) || [];
  $('#pulse').innerHTML = I.map(i => {
    const val = i.id === 'mcap' || i.id === 'dette' ? fmtV(+i.value) : i.unit === '%' ? pct(+i.value, i.id === 'btcd' ? 1 : 2) : nf(+i.value, 0) + (i.unit ? ' ' + i.unit : '');
    const extra = i.id === 'fng' ? `<span class="gauge" aria-hidden="true"><i style="left:${Math.max(0, Math.min(100, +i.value || 0))}%"></i></span>` : '';
    const note = i.id === 'fng' ? tx('fng.' + Math.min(4, Math.floor((+i.value || 0) / 20.01))) : i.chg != null ? fmtC(i.chg) + ', ' + tx('p.24h') : i.date ? dt(i.date) : '';
    return `<a class="kpi" href="${/^(bce|hicp|dette)$/.test(i.id) ? '#/economy' : '#/crypto'}"><span class="l">${esc(tx('ind.' + i.id))}</span><span class="v">${esc(val)}</span>${extra}<span class="n">${esc(note)}</span></a>`; }).join('');
}

// ---------- gros mouvements : variation comparée à l'agitation habituelle de l'actif ----------
const usualMove = a => a.sd > 0 ? a.sd : null; // écart type quotidien, calculé par le relevé
const ALIAS = {'GC=F':['l’or',"l'or",'gold'],'SI=F':['silver'],'BZ=F':['pétrole','brent','opep','oil','crude'],'CL=F':['pétrole','wti','oil','crude'],'NG=F':['gaz','natural gas'],
  '^GSPC':['wall street','s&p'],'^IXIC':['nasdaq','wall street'],'^DJI':['dow jones','wall street'],'^FCHI':['cac 40'],'^GDAXI':['dax'],'^N225':['nikkei','japon','japan'],
  '^HSI':['hang seng','hong kong'],'000001.SS':['shanghai','chine','china'],'^VIX':['vix','volatil'],'EURUSD=X':['euro'],'^TNX':['treasury','yields'],
  'bitcoin':['bitcoin','btc'],'ethereum':['ethereum','ether'],'ripple':['xrp','ripple'],'solana':['solana'],'binancecoin':['bnb','binance'],'dogecoin':['dogecoin','doge']};
function newsFor(a){
  let keys = ALIAS[a.id];
  if (!keys) { if (a.cat === 'devise' || a.cat === 'taux' || a.cat === 'etf') return null; const w = a.name.split(/[\s(/]+/)[0]; keys = w.length >= 4 ? [w.toLowerCase()] : []; }
  if (!keys.length) return null;
  const res = keys.map(k => new RegExp('(^|[^a-zà-ÿ])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-zà-ÿ])', 'i'));
  return allItems().filter(i => okLang(i) && res.some(r => r.test(i.title))).sort((x, y) => (y.t || 0) - (x.t || 0))[0] || null;
}
function movers(){
  const out = [];
  for (const a of A) { if (!moveOk(a) || a.stale) continue; const sd = usualMove(a); if (!sd) continue;
    const z24 = a.c24 != null ? Math.abs(a.c24) / sd : 0, z7 = a.c7 != null ? Math.abs(a.c7) / (sd * Math.sqrt(a.cat === 'crypto' || a.cat === 'devise' ? 7 : 5)) : 0;
    const p = z24 >= z7 ? 'c24' : 'c7', z = Math.max(z24, z7); if (z >= 1.5 && z < 15) out.push({a, z, per:p}); }
  out.sort((x, y) => y.z - x.z);
  // pas assez de mouvements inhabituels : on complète avec les plus fortes variations du jour
  if (out.length < 6) for (const a of A.filter(a => a.c24 != null && moveOk(a) && !a.stale).sort((x, y) => Math.abs(y.c24) - Math.abs(x.c24))) { if (out.length >= 6) break; if (!out.some(o => o.a === a)) out.push({a, z:null, per:'c24'}); }
  return out.slice(0, 7);
}
// ---------- urgent : variation hors norme du jour (seuil fixe ET au moins 3× l'agitation habituelle) ----------
const FLOOR = {indice:2.5, action:7, etf:5, matiere:4, taux:5, devise:1.2, crypto:8};
// devises : seules les grandes paires comptent (les petites et celles à cours fixe ont des écarts de cotation trompeurs)
const FXMAJ = new Set(['EURUSD=X','USDJPY=X','GBPUSD=X','USDCNY=X','USDCHF=X','AUDUSD=X','USDCAD=X','DX-Y.NYB','EURJPY=X','EURGBP=X','USDINR=X','USDBRL=X','USDMXN=X','USDKRW=X']);
const moveOk = a => a.cat !== 'devise' || FXMAJ.has(a.id);
let urgCache = null;
function urgents(){
  if (urgCache && urgCache.d === DATA && urgCache.n === A) return urgCache.v;
  const out = [];
  for (const a of A) { if (a.c24 == null || !(a.cat in FLOOR) || !moveOk(a) || a.stale) continue;
    const floor = a.cat === 'crypto' && !KEYS.includes(a.id) ? (a.mcap >= 5e9 ? 15 : Infinity) /* petites cryptos : trop faciles à manipuler */ : FLOOR[a.cat], sd = usualMove(a), z = sd ? Math.abs(a.c24) / sd : null;
    if (Math.abs(a.c24) >= floor && (z == null ? Math.abs(a.c24) >= floor * 1.6 : z >= 3)) out.push({a, z}); }
  out.sort((x, y) => (y.z || 0) - (x.z || 0) || Math.abs(y.a.c24) - Math.abs(x.a.c24));
  urgCache = {d:DATA, n:A, v:out.slice(0, 4)}; return urgCache.v;
}
// dernière minute : un sujet repris par au moins 3 médias depuis moins de 3 heures
const breaking = () => allItems().filter(i => (i.urg != null ? i.urg : i.buzz >= 3) && i.t && Date.now()/1000 - i.t < 3 * 3600).sort((a, b) => b.t - a.t).slice(0, 2);
function urgentView(){
  const U = urgents().slice(0, 3), B = breaking().slice(0, 1), box = $('#urgent');
  box.hidden = !U.length && !B.length; if (box.hidden) { box.innerHTML = ''; return; }
  box.innerHTML = `<span class="tag">${esc(tx('urgent'))}</span><div class="ucards">` + B.map(i => { const p = primary(i); return `<article class="ucard"><h3><a href="${href(p.link)}" ${EXT}>${esc(ttl(p))}</a></h3><span class="usub">${esc(p.src)}, ${esc(ago(p.t || i.t))}</span></article>`; }).join('')
    + U.map(({a, z}) => `<div class="ucard"><button type="button" data-id="${esc(a.id)}" class="row-lk"><span class="nm">${esc(aname(a))}</span></button><span class="big ${cls(a.c24)}">${esc(fmtC(a.c24))}</span>${z ? `<span class="usub">${esc(tx('urgent.move', {x: nf(z, 1)}))}</span>` : ''}</div>`).join('') + '</div>';
}

// ---------- l'essentiel du jour ----------
const span = s => { const m = Math.max(0, Math.round(s / 60)), h = Math.floor(m / 60); return h ? h + ' h ' + String(m % 60).padStart(2, '0') : m + ' min'; };
const calEv = () => ((DATA && DATA.cal && DATA.cal.ev) || []).map(e => (e.lang = 'en', e.link = 'cal:' + e.title, e));
const mkRow = a => `<button type="button" class="mkr" data-id="${esc(a.id)}"><span class="n">${esc(aname(a))}</span>${spark(a, 30)}<span class="p">${esc(fmtP(a))}</span><span class="c ${cls(a.c24)}">${esc(fmtC(a.c24))}</span></button>`;
function briefView(){
  if (!DATA) return;
  const mk = ['^GSPC','^IXIC','^STOXX50E','^FCHI','^N225','^HSI','bitcoin','GC=F','BZ=F','EURUSD=X'].map(byId).filter(x => x && x.price != null).map(mkRow).join('');
  const now = Date.now() / 1000, nx = calEv().filter(e => e.imp === 'H' && e.t > now - 300).sort((a, b) => a.t - b.t)[0];
  const vix = byId('^VIX'), vl = vix && vix.price != null ? (vix.price < 15 ? 0 : vix.price < 20 ? 1 : vix.price < 30 ? 2 : 3) : null;
  $('#brief').innerHTML = `<div class="bh"><h2 id="brief-h">${esc(tx('brief.markets'))}</h2><span>${esc(new Date().toLocaleDateString(LOC[L], {weekday:'long', day:'numeric', month:'long'}))}</span></div>
    <div style="padding-bottom:12px">${mk}</div>
    <div class="bt"><span class="l">${esc(tx('brief.next'))}</span>${nx ? `<span class="ev">${esc(ttl(nx))} (${esc(nx.c)})</span><span class="cd">${esc(nx.t > now ? tx('brief.in', {t: iso(span(nx.t - now))}) : tx('ago.now'))}</span>${nx.f || nx.p ? `<span class="s">${nx.f ? esc(tx('cal.f')) + ' ' + esc(nx.f) : ''}${nx.f && nx.p ? ', ' : ''}${nx.p ? esc(tx('cal.p')) + ' ' + esc(nx.p) : ''}</span>` : ''}` : `<span class="s">${esc(tx('cal.empty'))}</span>`}</div>
    ${vl != null ? `<div class="bt"><span class="l">${esc(tx('brief.mood'))}</span><span class="mood ${vl >= 2 ? 'down' : vl === 0 ? 'up' : ''}">${esc(tx('vix.' + vl))}</span><span class="s">${esc(tx('brief.vix', {v: nf(vix.price, 1)}))}</span></div>` : ''}`;
}
function moversView(){
  $('#mv').innerHTML = movers().map(({a, z, per}) => { const n = newsFor(a), v = a[per];
    return `<li><button type="button" class="row-btn" data-id="${esc(a.id)}"><span class="n">${esc(aname(a))}</span><span class="x">${per === 'c24' ? '' : esc(tx('p.7d'))}</span><span class="c ${cls(v)}">${esc(fmtC(v))}</span>${n ? `<span class="why">${esc(ttl(n))}</span>` : ''}</button></li>`; }).join('');
}

// ---------- actualités ----------
const hot = i => i.buzz >= 2 && (!i.t || Date.now()/1000 - i.t < 86400);
const allItems = () => NEWS.flatMap(n => n.items);
// sujets à la une : ceux couverts en anglais d'abord, puis par nombre de médias
const hotList = () => allItems().filter(hot).map(i => ({i, p: primary(i)})).filter(o => okLang(o.p))
  .sort((a, b) => (srcLang(a.p) !== 'en') - (srcLang(b.p) !== 'en') || (b.i.sc ?? b.i.buzz) - (a.i.sc ?? a.i.buzz) || (b.i.t || 0) - (a.i.t || 0)).map(o => o.i);
let usedTop = new Set();
// photo trop petite (floue en grand) ou refusée : l'article passe après ceux qui ont une belle photo
const lowRes = new Set();
const sharp = i => okUrl(i.img) && !lowRes.has(i.link);
let reLead = 0;
document.addEventListener('load', e => { const t = e.target; if (!t || t.tagName !== 'IMG') return; const box = t.closest('#lead,#trend'); if (!box) return;
  const min = box.id === 'lead' ? 720 : 420, a = t.closest('a.im');
  if (t.naturalWidth && t.naturalWidth < min && a) { lowRes.add(a.dataset.link); clearTimeout(reLead); reLead = setTimeout(() => keepFocus(() => { leadView(); coverage(); wire(); }), 80); } }, true);
// ---------- un même sujet chez plusieurs médias : l'anglais d'abord, puis la langue du visiteur, puis les autres ----------
const langRank = g => g === 'en' ? 0 : g === L || g === HOME ? 1 : 2;
function outlets(i){
  const byLink = new Map(allItems().map(x => [x.link, x]));
  // média repris sans son propre titre chez nous : on garde le titre du sujet et toutes ses traductions
  const tr = Object.assign({}, i.tr, {[srcLang(i)]: i.title});
  const all = [i, ...(i.alt || []).map(a => byLink.get(a.l) || {src:a.s, link:a.l, lang:a.g, title:tr[a.g] || i.title, tr, t:i.t})];
  const seen = new Set();
  return all.filter(x => x && okUrl(x.link) && !seen.has(x.src) && seen.add(x.src)).map((x, k) => ({x, k})).sort((a, b) => langRank(srcLang(a.x)) - langRank(srcLang(b.x)) || a.k - b.k).map(o => o.x);
}
const primary = i => outlets(i)[0] || i;
function chooser(i, max){
  const o = outlets(i).slice(1); if (!o.length) return '';
  const shown = o.slice(0, max || 8), more = o.length - shown.length;
  return `<div class="pick"><span>${esc(tx('readAt'))}</span><ul>${shown.map(x => `<li><a href="${href(x.link)}" ${EXT} class="${srcLang(x) === L || srcLang(x) === HOME ? 'mine' : ''}" title="${esc(ttl(x))}">${esc(x.src)}<small>${esc(srcLang(x).toUpperCase())}</small></a></li>`).join('')}${more > 0 ? `<li class="more">+${more}</li>` : ''}</ul></div>`;
}

function leadView(){
  const H = hotList(), recentImg = allItems().filter(i => sharp(i) && okLang(i)).sort((a, b) => (b.t || 0) - (a.t || 0));
  const lead = H.find(sharp) || recentImg[0] || H[0];
  const box = $('#lead');
  box && box.classList.toggle('text', !!lead && !sharp(lead)); if (box && lead) { const n = ttl(primary(lead)).length; box.classList.toggle('long', n > 75); box.classList.toggle('xlong', n > 115); }
  if (!lead) { box.hidden = true; $('#trend').innerHTML = ''; usedTop = new Set(); return; }
  box.hidden = false;
  const P = primary(lead);
  box.innerHTML = `${sharp(lead) ? `<a class="im" href="${href(P.link)}" data-link="${esc(lead.link)}" ${EXT} tabindex="-1" aria-hidden="true">${PH(lead)}${IMG(lead.img)}</a>` : ''}
    <div class="tx"><h2><a href="${href(P.link)}" ${EXT}>${esc(ttl(P))}</a></h2>
      ${P.desc && srcLang(P) === L ? `<p>${esc(brief(P.desc))}</p>` : ''}
      <div class="meta"><b>${esc(P.src)}</b>${P.t ? `<span>${esc(ago(P.t))}</span>` : ''}${lead.buzz >= 2 ? `<span>${esc(tx('outlets', {n:+lead.buzz}))}</span>` : ''}${trBtn(P)}</div>
      ${chooser(lead, 6)}</div>`;
  usedTop = new Set([lead.link]);
  // un sujet n'apparaît qu'une fois à la une, même si plusieurs de ses articles sont bien notés
  const story = new Set([lead.link, ...(lead.alt || []).map(a => a.l)]), T = [];
  for (const i of [...H.filter(sharp), ...recentImg, ...H]) { if (T.length === 3) break; if (story.has(i.link) || (i.alt || []).some(a => story.has(a.l)) || (i.cat === 'crypto' && [lead, ...T].some(x => x.cat === 'crypto'))) continue; // une seule crypto à la une
    T.push(i); usedTop.add(i.link); story.add(i.link); for (const a of i.alt || []) story.add(a.l); }
  $('#trend').innerHTML = T.map(i => { const P = primary(i); return `<article class="tr-card"><a class="im" href="${href(P.link)}" data-link="${esc(i.link)}" ${EXT} tabindex="-1" aria-hidden="true">${PH(i)}${sharp(i) ? IMG(i.img) : ''}</a>
    <div class="tx"><h3><a href="${href(P.link)}" ${EXT}>${esc(ttl(P))}</a></h3><div class="meta"><b>${esc(P.src)}</b>${P.t ? `<span>${esc(ago(P.t))}</span>` : ''}${trBtn(P)}</div>${chooser(i, 3)}</div></article>`; }).join('');
}
function coverage(){
  const seen = new Set(), out = [];
  for (const i of hotList()) { const key = (i.buzzSrc || [i.src]).slice().sort().join('|') + '#' + i.buzz; if (seen.has(key)) continue; seen.add(key); out.push(i); if (out.length >= 6) break; }
  $('#cov').innerHTML = out.map(i => { const P = primary(i); return `<li><span class="q">${+i.buzz}<small>${esc(tx('cov.unit'))}</small></span><a href="${href(P.link)}" ${EXT}>${esc(ttl(P))}</a>${chooser(i, 3) || `<span class="meta">${esc(P.src)}</span>`}</li>`; }).join('')
    || `<li class="empty">—</li>`;
}
// pays du média (fil seulement) : on y voit tous ses articles, quelle que soit leur langue
const CTY = {US:/(^|\.)bloomberg\.com|cnbc|marketwatch|nytimes|federalreserve|eia\.gov|decrypt\.co|theblock|fortune|forbes|www\.investing\.com/, GB:/\bft\.com|bbc\.|(^|\.)economist\.com|bankofengland|theguardian/,
  FR:/lefigaro|lemonde|lesechos|latribune|bfmtv|rfi\.fr|france24|fr\.investing|journalducoin|cryptoast|cointribune/, DE:/handelsblatt|spiegel|dw\.com/, ES:/elpais|expansion\.com/, CA:/financialpost/,
  JP:/nikkei|japantimes|toyokeizai|boj\.or\.jp/, CN:/scmp\.com|ftchinese/, IN:/economictimes|livemint/, RU:/moscowtimes|kommersant|vedomosti|cbr\.ru/, DZ:/tsa-algerie/, EU:/ecb\.europa/,
  IT:/ilsole24ore/, NG:/businessday\.ng/, ZA:/moneyweb/, AFR:/jeuneafrique|theafricareport/, AE:/thenationalnews/, QA:/aljazeera/,
  LATAM:/bloomberglinea/, BR:/infomoney/, MX:/eleconomista\.com\.mx/, AU:/abc\.net\.au/};
const ctyOf = i => { let u = ''; try { u = new URL(i.link).hostname; } catch {} for (const c in CTY) if (CTY[c].test(u)) return c; return ''; };
let cty = '';
const regionName = c => c === 'AFR' ? tx('zone.africa') : c === 'LATAM' ? tx('zone.latam') : (() => { try { return new Intl.DisplayNames([LOC[L]], {type:'region'}).of(c); } catch { return c; } })();
// ---------- où est le visiteur : pays (fuseau horaire, sinon langue du navigateur) et continent ----------
const TZC = {Paris:'FR',Berlin:'DE',Madrid:'ES',London:'GB',Rome:'IT',Lisbon:'PT',Brussels:'BE',Amsterdam:'NL',Zurich:'CH',Vienna:'AT',Warsaw:'PL',Moscow:'RU',Kiev:'UA',Kyiv:'UA',Athens:'GR',Stockholm:'SE',Oslo:'NO',Copenhagen:'DK',Helsinki:'FI',Dublin:'IE',Prague:'CZ',Budapest:'HU',Bucharest:'RO',Luxembourg:'LU',Monaco:'MC',Istanbul:'TR',
  Algiers:'DZ',Casablanca:'MA',Tunis:'TN',Cairo:'EG',Lagos:'NG',Johannesburg:'ZA',Nairobi:'KE',Abidjan:'CI',Dakar:'SN',Accra:'GH',Kinshasa:'CD',Douala:'CM',
  Dubai:'AE',Riyadh:'SA',Qatar:'QA',Kuwait:'KW',Bahrain:'BH',Tehran:'IR',Jerusalem:'IL',Beirut:'LB',Amman:'JO',Baghdad:'IQ',
  Tokyo:'JP',Shanghai:'CN',Hong_Kong:'HK',Seoul:'KR',Taipei:'TW',Kolkata:'IN',Calcutta:'IN',Singapore:'SG',Jakarta:'ID',Bangkok:'TH',Manila:'PH',
  New_York:'US',Chicago:'US',Denver:'US',Los_Angeles:'US',Phoenix:'US',Anchorage:'US',Toronto:'CA',Vancouver:'CA',Montreal:'CA',Mexico_City:'MX',Bogota:'CO',Lima:'PE',Santiago:'CL',Buenos_Aires:'AR',Sao_Paulo:'BR',Caracas:'VE',
  Sydney:'AU',Melbourne:'AU',Brisbane:'AU',Perth:'AU',Auckland:'NZ'};
const CONT = {europe:'FR DE ES GB IT PT BE NL CH AT PL RU UA GR SE NO DK FI IE CZ HU RO LU MC EU', africa:'DZ MA TN EG NG ZA KE CI SN GH CD CM AFR', mideast:'AE SA QA KW BH IR IL LB JO IQ TR',
  asia:'JP CN HK KR TW IN SG ID TH PH', americas:'US CA MX CO PE CL AR BR VE LATAM', oceania:'AU NZ'};
const contOf = c => Object.keys(CONT).find(k => CONT[k].split(' ').includes(c)) || '';
const ME = (() => { let tz = ''; try { tz = new URLSearchParams(location.search).get('tz') || Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  let c = TZC[tz.split('/').pop()] || '';
  if (!c) for (const l of (navigator.languages || [navigator.language || ''])) { const m = String(l).match(/-([A-Za-z]{2})$/); if (m) { c = m[1].toUpperCase(); break; } }
  const k = contOf(c) || (/^Europe/.test(tz) ? 'europe' : /^Africa/.test(tz) ? 'africa' : /^America/.test(tz) ? 'americas' : /^(Australia|Pacific)/.test(tz) ? 'oceania' : /^Asia/.test(tz) ? 'asia' : '');
  return {c, k}; })();
// local = le pays du visiteur en Europe (s'il a ses médias ici), sinon son continent
const byCountry = () => ME.k === 'europe' && ME.c in CTY;
const isLocal = i => { const o = ctyOf(i); if (!o || !ME.k) return false; return byCountry() ? o === ME.c : contOf(o) === ME.k; };
const place = () => byCountry() ? regionName(ME.c) : tx('zone.' + ME.k);
let wmode = ME.k ? store.get('wmode', 'mix') : 'intl';
function segView(){
  const b = $('#wseg'); if (!b) return;
  if (!ME.k) { b.hidden = true; return; }
  const opts = [['intl', tx('wire.intl')], ['mix', tx('wire.mix', {place:place()})], ['local', place()]];
  b.innerHTML = opts.map(([v, l]) => `<button type="button" data-wmode="${v}" aria-pressed="${wmode === v}">${esc(l)}</button>`).join('');
}
function ctyView(){
  segView();
  const have = Object.keys(CTY).filter(c => NEWS.some(n => n.items.some(i => ctyOf(i) === c)));
  if (cty && !have.includes(cty)) cty = '';
  const old = $('#ctyDD'), n = document.createElement('span'); n.id = 'ctyDD'; old.replaceWith(n);
  IX.dropdown(n, {label:tx('wire.country'), value:cty, options:[{value:'', label:tx('wire.allCountries')}, ...have.map(c => ({value:c, label:regionName(c)})).sort((a, b) => a.label.localeCompare(b.label, LOC[L]))],
    onChange: v => { cty = v; shown = 20; keepFocus(wire); fillTr(); }});
}
function wireList(){
  const pick = f => { const lists = NEWS.filter(n => !newsCat || n.id === newsCat).map(n => n.items.filter(i => !usedTop.has(i.link) && f(i)));
    const out = []; while (lists.some(l => l.length)) for (const l of lists) if (l.length) out.push(l.shift());
    return out.sort((a, b) => (b.t || 0) - (a.t || 0)); };
  if (cty) return pick(i => ctyOf(i) === cty);
  if (wmode === 'local') { // le local d'abord ; s'il y en a peu, l'international prend le relais
    const loc = pick(isLocal); return loc.length >= 8 ? loc : loc.concat(pick(i => !isLocal(i) && okLang(i)));
  }
  return pick(i => okLang(i) || (wmode === 'mix' && isLocal(i)));
}
function wireFilters(){
  $('#wcat').innerHTML = [['', tx('mk.all')], ...NEWS.filter(n => n.items.length).map(n => [n.id, tx('cat.' + n.id)])].map(([v, l]) => `<button type="button" class="chip" data-ncat="${esc(v)}" aria-pressed="${newsCat === v}">${esc(l)}</button>`).join('');
  const f = $('#wf'), lg = f.querySelector('legend').outerHTML;
  f.innerHTML = lg + `<label class="ix-check"><input type="checkbox" id="allLangs" ${allLangs ? 'checked' : ''}> ${esc(tx('wire.langAll'))}</label><label class="ix-check"><input type="checkbox" id="origOnly" ${showOrig ? 'checked' : ''}> ${esc(tx('showOriginal'))}</label>`;
  IX.init(f);  ctyView();
}
function wire(){
  const all = wireList(), list = all.slice(0, shown), box = $('#wl2');
  box.innerHTML = list.map((i, k) => { const d = i.desc && srcLang(i) === L;
    return `<li class="wi"><span class="tm">${i.t ? esc(hm(i.t)) : ''}<small>${i.t ? esc(ago(i.t)) : ''}</small></span>
    <div><h3><a href="${href(i.link)}" ${EXT}>${esc(ttl(i))}</a></h3>
      ${d ? `<div class="ix-collapse" id="d${k}"><div><p>${esc(brief(i.desc))}</p></div></div>` : ''}
      <div class="meta"><b>${esc(i.src)}</b><span>${esc(tx('cat.' + i.cat))}</span>${hot(i) ? `<span class="tag ghost">${esc(tx('outlets', {n:+i.buzz}))}</span>` : ''}${trBtn(i)}
        <span class="acts">${d ? `<button class="ix-plus" type="button" aria-expanded="false" aria-controls="d${k}"><span class="ix-sr">${esc(tx('wire.summary'))}</span></button>` : ''}<button class="ix-icon-btn ix-iconswap" type="button" data-ix-copy="${okUrl(i.link) ? esc(i.link) : ''}" data-ix-copied="${esc(tx('wire.copied'))}" aria-label="${esc(tx('wire.copy'))}">${COPY}</button></span></div></div>
    <a class="im" href="${href(i.link)}" ${EXT} tabindex="-1" aria-hidden="true">${PH(i)}${IMG(i.img)}</a></li>`; }).join('')
    || `<li class="empty">${esc(tx('wire.none'))}</li>`;
  IX.init(box);
  $('#wmore').parentNode.hidden = all.length <= shown;
  $('#wire-n').textContent = tx('wire.count', {n:all.length}) + ', ' + (DATA ? tx('updated', {time: hm(DATA.newsAt || DATA.generated)}) : '');
}
function postsView(){
  const PO = POSTS.filter(okLang);
  if (!PO.length) { $('#official').hidden = true; return; }
  $('#official').hidden = false;
  $('#posts').innerHTML = PO.slice(0, postsShown).map(p => `<li class="post"><div class="who">${okUrl(p.avatar) ? `<img src="${esc(p.avatar)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="mono2" style="background:hsl(${hue(p.name)} 55% 40%)">${esc(mono(p.name))}</span>`}<span><b>${esc(p.name)}</b><small>${esc(ago(p.t))}</small></span></div>
    <p>${esc(ptxt(p))}</p><div class="foot">${trBtn(p)}<span>♥ ${esc(nf(+p.likes || 0, 0))}</span><span>↻ ${esc(nf(+p.reposts || 0, 0))}</span>${okUrl(p.url) ? `<a href="${esc(p.url)}" ${EXT}>Bluesky ↗</a>` : ''}</div></li>`).join('');
  $('#pmore').parentNode.hidden = PO.length <= postsShown;
}

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// ---------- accueil : les dernières dépêches (le fil complet est dans « Actualités ») ----------
function latestView(){
  const list = wireList().slice(0, 14);
  $('#latest').innerHTML = list.map(i => `<li><span class="tm">${i.t ? esc(hm(i.t)) : ''}</span><div><h3><a href="${href(i.link)}" ${EXT}>${esc(ttl(i))}</a></h3><div class="meta"><b>${esc(i.src)}</b><span>${esc(tx('cat.' + i.cat))}</span>${hot(i) ? `<span class="tag ghost">${esc(tx('outlets', {n:+i.buzz}))}</span>` : ''}${trBtn(i)}</div></div></li>`).join('')
    || `<li class="empty">${esc(tx('wire.none'))}</li>`;
}

// ---------- journal : tout ce qui est passé dans la journée, jour par jour (archive sur la branche data) ----------
const DBASE = BASE + 'days/';
let JDAYS = null, jday = '', jq = '', jcat = '', jshown = 80, JVIS = [];
const JD = new Map();
const utcDay = t => new Date(t * 1000).toISOString().slice(0, 10);
// archive absente (premier jour, test local) : la journée en cours est reconstituée depuis le relevé
function dayFromNews(d){
  const items = allItems().filter(i => i.t && utcDay(i.t) === d);
  const mv = A.filter(a => a.c24 != null), s = mv.slice().sort((x, y) => y.c24 - x.c24), pk = a => ({id:a.id, name:a.name, cat:a.cat, cur:a.cur, price:a.price, c24:a.c24});
  return {date:d, live:1, items, movers:{up:s.slice(0, 10).map(pk), down:s.slice(-10).reverse().map(pk)}, events:calEv().filter(e => utcDay(e.t) === d)};
}
async function journalInit(){
  if (!JDAYS) {
    try { const r = await fetch(DBASE + 'index.json?m=' + Math.floor(Date.now() / 300000), {signal:AbortSignal.timeout(8000)}); if (r.ok) JDAYS = (await r.json()).days || []; } catch {}
    if (!JDAYS) JDAYS = [];
  }
  const today = utcDay(Date.now() / 1000);
  if (!JDAYS.includes(today)) JDAYS.unshift(today);
  if (!jday) jday = JDAYS[0];
  journalDays(); await loadDay(jday);
}
async function loadDay(d){
  const today = utcDay(Date.now() / 1000), old = JD.get(d);
  // aujourd'hui : relu toutes les 5 min ; un jour reconstitué depuis le relevé n'est pas gardé une fois passé
  if (old && ((d === today && Date.now() - (old.fetched || 0) > 300000) || (d !== today && old.live))) JD.delete(d);
  if (!JD.has(d)) {
    $('#jtl').innerHTML = `<li class="empty">${esc(tx('chart.loading'))}</li>`;
    let day = null;
    try { const r = await fetch(DBASE + d + '.json?m=' + Math.floor(Date.now() / 300000), {signal:AbortSignal.timeout(10000)}); if (r.ok) day = await r.json(); } catch {}
    if (!day && d === utcDay(Date.now() / 1000) && DATA) day = dayFromNews(d);
    if (!day) { if (d !== jday) return; $('#jtl').innerHTML = `<li class="empty">${esc(tx('journal.err'))}</li>`; for (const id of ['#jsum', '#jtop', '#jmv', '#jev', '#jcats']) $(id).innerHTML = ''; $('#jmore').parentNode.hidden = true; return; }
    JD.set(d, Object.assign(day, {fetched:Date.now()}));
  }
  if (d === jday) journalView();
}
function journalDays(){
  const today = utcDay(Date.now() / 1000), yest = utcDay(Date.now() / 1000 - 86400);
  $('#jdays').innerHTML = (JDAYS || []).map(d => `<button type="button" class="chip" data-jday="${d}" aria-pressed="${d === jday}">${esc(d === today ? tx('cal.today') : d === yest ? tx('journal.yesterday') : new Date(d + 'T12:00:00Z').toLocaleDateString(LOC[L], {weekday:'short', day:'numeric', month:'short'}))}</button>`).join('');
}
function journalView(){
  const day = JD.get(jday); if (!day) return;
  // la journée en cours : on ajoute ce que le relevé a de plus récent que le fichier d'archive
  let items = (day.items || []).slice();
  if (day.date === utcDay(Date.now() / 1000) && DATA) { const seen = new Set(items.map(i => i.link)); for (const i of allItems()) if (i.t && utcDay(i.t) === day.date && !seen.has(i.link)) items.push(i); }
  items = items.filter(i => okUrl(i.link) && i.title && (okLang(i) || isLocal(i) || srcLang(i) === L)).sort((a, b) => (b.t || 0) - (a.t || 0));
  const srcs = new Set(items.map(i => i.src)), top = items.filter(i => i.buzz >= 2).sort((a, b) => (b.w ?? b.buzz) - (a.w ?? a.buzz) || b.buzz - a.buzz || (b.t || 0) - (a.t || 0));
  const seenTop = new Set(), tops = top.filter(i => { if (seenTop.has(i.link) || (i.alt || []).some(a => seenTop.has(a.l))) return false; seenTop.add(i.link); for (const a of i.alt || []) seenTop.add(a.l); return true; }).slice(0, 8);
  const ev = (day.events || []).map(e => Object.assign({lang:'en', link:'cal:' + e.title}, e));
  const date = new Date(day.date + 'T12:00:00Z').toLocaleDateString(LOC[L], {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  $('#jsum').innerHTML = [[items.length, tx('journal.stories')], [srcs.size, tx('journal.outlets')], [tops.length, tx('journal.topics')], [ev.length, tx('journal.figures')]]
    .map(([n, l]) => `<div class="jstat"><b>${esc(nf(n, 0))}</b><span>${esc(l)}</span></div>`).join('');
  $('#jtop').innerHTML = tops.map(i => `<li><a href="${href(i.link)}" ${EXT}>${esc(ttl(i))}</a><div class="meta"><b>${esc(i.src)}</b><span>${esc(tx('outlets', {n:+i.buzz}))}</span>${i.t ? `<span>${esc(hm(i.t))}</span>` : ''}${trBtn(i)}</div></li>`).join('') || `<li class="empty">—</li>`;
  const mv = day.movers || {}, mvl = (xs, c) => (xs || []).slice(0, 8).map(m => { const a = byId(m.id) || m; return `<li><span>${esc(aname(a))}</span><b class="${cls(m.c24)}">${esc(fmtC(m.c24))}</b></li>`; }).join('');
  $('#jmv').innerHTML = (mv.up || mv.down) ? `<div><h3>${esc(tx('rank.gainers'))}</h3><ol>${mvl(mv.up)}</ol></div><div><h3>${esc(tx('rank.losers'))}</h3><ol>${mvl(mv.down)}</ol></div>` : `<p class="empty">—</p>`;
  $('#jev').innerHTML = ev.sort((a, b) => a.t - b.t).map(e => `<li class="ev ${e.imp || ''}"><span>${esc(hm(e.t))}</span><b>${esc(e.c || '')}</b><span><span class="imp" aria-hidden="true"><i></i><i></i><i></i></span>${esc(ttl(e))}</span>${e.a ? `<span class="v">${esc(tx('cal.a'))} <b>${esc(e.a)}</b>${e.f ? ' · ' + esc(tx('cal.f')) + ' ' + esc(e.f) : ''}</span>` : ''}</li>`).join('') || `<li class="empty">${esc(tx('cal.empty'))}</li>`;
  // fil heure par heure, filtrable par rubrique et par mot
  const cats2 = [...new Set(items.map(i => i.cat))];
  if (jcat && !cats2.includes(jcat)) jcat = '';
  $('#jcats').innerHTML = [['', tx('mk.all'), items.length], ...cats2.map(c => [c, tx('cat.' + c), items.filter(i => i.cat === c).length])].map(([c, l, n]) => `<button type="button" class="chip" data-jcat="${esc(c)}" aria-pressed="${jcat === c}">${esc(l)}<small>${n}</small></button>`).join('');
  const w = norm(jq), list = items.filter(i => (!jcat || i.cat === jcat) && (!w || norm(i.title + ' ' + ttl(i) + ' ' + i.src).includes(w)));
  JVIS = list.slice(0, jshown).concat(tops);
  let lastH = '';
  $('#jtl').innerHTML = list.slice(0, jshown).map(i => { const h = i.t ? new Date(i.t * 1000).toLocaleTimeString(LOC[L], {hour:'2-digit'}) : ''; let hd = '';
    if (h !== lastH) { lastH = h; hd = `<li class="hr">${esc(i.t ? new Date(new Date(i.t * 1000).setMinutes(0, 0, 0)).toLocaleTimeString(LOC[L], {hour:'2-digit', minute:'2-digit'}) : '—')}</li>`; }
    return hd + `<li class="it"><span class="tm">${i.t ? esc(hm(i.t)) : ''}</span><div><h3><a href="${href(i.link)}" ${EXT}>${esc(ttl(i))}</a></h3><div class="meta"><b>${esc(i.src)}</b><small class="lg">${esc(srcLang(i).toUpperCase())}</small><span>${esc(tx('cat.' + i.cat))}</span>${i.buzz >= 2 ? `<span class="tag ghost">${esc(tx('outlets', {n:+i.buzz}))}</span>` : ''}${trBtn(i)}</div></div></li>`; }).join('')
    || `<li class="empty">${esc(w ? tx('all.noResult', {q:jq}) : tx('wire.none'))}</li>`;
  $('#jmore').parentNode.hidden = list.length <= jshown;
  $('#jtl-n').textContent = date;
}

// ---------- données complémentaires (x/crypto.json, x/stocks.json, x/eco.json…), chargées par les pages qui en ont besoin ----------
const XC = new Map();
async function xdata(f, maxAge = 300){
  const c = XC.get(f); if (c && (c.p || Date.now() - c.at < maxAge * 1000)) return c.p || c.d;
  const p = (async () => { let d = null; try { const r = await fetch(BASE + 'x/' + f + '?m=' + Math.floor(Date.now() / 300000), {signal:AbortSignal.timeout(12000)}); if (r.ok) d = await r.json(); if (f === 'crypto.json') liveCoins(d = flatCrypto(d)); if (f === 'stocks.json') d = flatStocks(d); } catch {}
    d = d || (c && c.d) || null; XC.set(f, {d, at: d ? Date.now() : 0}); return d; })();
  XC.set(f, {d: c && c.d, p, at:0}); return p;
}
// x/crypto.json : chaque bloc porte sa date ({at, list}) ; les pages lisent des listes simples
const flatCrypto = d => { if (!d || Array.isArray(d.coins)) return d; const l = x => Array.isArray(x) ? x : (x && x.list) || [];
  const cross = Object.fromEntries(Object.entries(d.cross || {}).filter(([, v]) => Array.isArray(v)));
  const at = Object.fromEntries(Object.entries(d).filter(([, v]) => v && v.at > 0).map(([k, v]) => [k, v.at]));
  return {...d, at, coins:l(d.coins), venues:l(d.venues), cats:l(d.cats), trend:l(d.trend), fng:l(d.fng), cross, spread:(d.cross || {}).spread || {}, stablesTotal:(d.stables || {}).hist || [], stables:l(d.stables)}; };
// x/stocks.json : mêmes blocs datés ({at, ev}) ; les sociétés-écrans (SPAC) sont écartées des introductions en Bourse
const flatStocks = d => { if (!d || !d.meta) return d; const l = x => Array.isArray(x) ? x : (x && x.ev) || [], I = d.ipo || {};
  return {...d, earn:l(d.earn), divs:l(d.divs), splits:l(d.splits), sectors:((d.sectors || {}).all || {}).s || null, ipo:[...(I.up || []), ...(I.priced || [])].filter(e => !e.spac).map(e => ({...e, price:e.p, value:e.usd}))}; };
const xnow = f => (XC.get(f) || {}).d || null;
const stat = new Map();
function fileOnce(f){ if (!stat.has(f)) stat.set(f, fetch('static/' + f + '?v=' + (VER.world || '')).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { stat.delete(f); return null; })); return stat.get(f); }
const scr = new Map();
function load(n){
  if (!scr.has(n)) scr.set(n, new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'app/' + n + '.js?v=' + (VER['app/' + n] || ''); s.onload = ok; s.onerror = () => { scr.delete(n); s.remove(); ko(new Error(n)); }; document.head.append(s); }));
  return scr.get(n);
}

// ---------- pages : #/, #/news, #/markets/heatmap, #/crypto/defi, #/asset/NVDA, #/country/FRA… ----------
const VIEWS = {home:0, news:0, journal:0, markets:['kit','markets'], crypto:['kit','crypto'], economy:['kit','map','economy'], agenda:['kit','agenda'], asset:['kit','asset'], country:['kit','map','economy']};
const PARENT = {asset:'markets', country:'economy'};
const MODS = {}; // une page se déclare avec MS.page('crypto', (box, args) => …)
let VIEW = '', ARGS = [], seq = 0;
const boxOf = v => $('.view[data-view="' + v + '"]');
function route(){
  if (location.hash && !/^#(\/|$)/.test(location.hash)) return; // ancre interne (#main) : pas un changement de page
  const parts = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  const v = parts[0] in VIEWS ? parts[0] : 'home', changed = v !== VIEW || v === 'asset' || v === 'country', sub = parts.slice(1).join('/') !== ARGS.join('/');
  VIEW = v; ARGS = parts.slice(1);
  document.querySelectorAll('.view').forEach(el => { el.hidden = el.dataset.view !== v; });
  const cur = PARENT[v] || v;
  document.querySelectorAll('.views a,.tabbar a,.ix-drawer a').forEach(a => a.dataset.view === cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (v === 'journal' && DATA) journalInit();
  if ((changed || sub) && routed) { if (changed) window.scrollTo(0, 0); }
  if (routed && changed) { const h = boxOf(v).querySelector('h2'); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({preventScroll:true}); } }
  routed = true; title(); openPage();
  if (DATA) { fillTr(); if (ready && cryptoPage() && Date.now() / 1000 - lastWide > 45) (rBusy || Promise.resolve()).then(() => { if (cryptoPage() && Date.now() / 1000 - lastWide > 45) refresh(); }); } // la page s'ouvre avec les cours du moment
}
let routed = false;
// ouvre (ou rafraîchit) la page chargée à la demande
async function openPage(soft){
  const v = VIEW, need = VIEWS[v]; if (!need || !DATA) return;
  const my = ++seq, host = boxOf(v);
  // chaque visite a son propre conteneur : une réponse tardive de la page quittée écrit dans l'ancien, plus affiché
  let box = host.firstElementChild;
  if (!soft || !box) { box = document.createElement('div'); box.className = 'vin'; host.replaceChildren(box); }
  if (!box.childElementCount) box.innerHTML = `<p class="note">${esc(tx('loading'))}</p>`;
  try { for (const n of need) await load(n); } catch { if (my === seq) box.innerHTML = `<p class="empty">${esc(tx('error'))}</p>`; return; }
  if (my !== seq || VIEW !== v) return;
  const f = MODS[v]; if (!f) return;
  const back = soft ? holdFocus() : null;
  try { await f(box, ARGS, !!soft); } catch (e) { console.error(e); }
  if (back && box.isConnected) back();
  if (my === seq) { IX.init(box); title(); fillTr(); }
}
const ptitle = {};
function title(){ const t = VIEW === 'home' ? tx('seo.title') : (ptitle[VIEW] && ptitle[VIEW](ARGS)) || tx('nav.' + (PARENT[VIEW] || VIEW)); document.title = VIEW === 'home' ? 'Macroscope: ' + t : t + ' | Macroscope'; }
addEventListener('hashchange', route);
const go = h => { if (location.hash === h) route(); else location.hash = h; };
const assetHref = id => '#/asset/' + encodeURIComponent(id);

// ---------- textes de la page dans la langue choisie ----------
function applyLang(){
  document.documentElement.lang = L; document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = tx(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', tx(el.dataset.i18nAria)));
  document.querySelectorAll('[data-i18n-ph]').forEach(el => el.setAttribute('placeholder', tx(el.dataset.i18nPh)));
  const md = document.querySelector('meta[name=description]'); if (md) md.setAttribute('content', tx('seo.desc'));
  Object.assign(IX.strings, {menuOpen:tx('menu.open'), menuClose:tx('menu.close'), done:tx('uptodate'), clear:tx('all.clear'), themeDark:tx('theme.dark'), themeLight:tx('theme.light'), copied:tx('wire.copied')});
  $('#maj').title = tx('refresh'); $('#themeBtn').setAttribute('aria-label', tx('theme.dark')); if (IX.syncTheme) IX.syncTheme();
  const b = $('.ix-burger'); b.setAttribute('aria-label', b.getAttribute('aria-expanded') === 'true' ? tx('menu.close') : tx('menu.open'));
  dd('#langDD', {label:tx('language'), value:L, options:LANGS.map(l => ({value:l, label:LANGN[l]})), onChange: async v => { if (v === L) return; if (!await loadPack(v)) { IX.toast(tx('error'), {type:'error'}); applyLang(); return; } L = v; store.set('lang', v); applyLang(); everything(); openPage(); const b = $('#langDD .ix-dd-btn'); if (b) b.focus({preventScroll:true}); }});
  const curOpts = CURS.map(c => ({value:c, label:c === 'LOC' ? tx('cur.native') : SYM[c] + ' ' + c}));
  const setCur = v => { if (v === CUR) return; CUR = v; store.set('cur', v); lastPrice.clear(); setTimeout(() => { applyLang(); prices(); openPage(true); const b = $(matchMedia('(max-width:1240px)').matches ? '#curDD2 .ix-dd-btn' : '#curDD .ix-dd-btn'); if (b) b.focus(); }, 0); };
  dd('#curDD', {label:tx('currency'), value:CUR, options:curOpts, onChange:setCur});
  dd('#curDD2', {label:tx('currency'), value:CUR, options:curOpts, onChange:setCur});
  title();
}
// liste déroulante du kit, refaite à chaque fois (nouvelle langue, nouvelles options)
function dd(id, cfg){ const old = typeof id === 'string' ? $(id) : id; if (!old) return; const n = document.createElement('div'); n.id = old.id; old.replaceWith(n); IX.dropdown(n, cfg); return n; }

function keepFocus(fn){ const back = holdFocus(); fn(); back(); }
function holdFocus(){
  const f = document.activeElement, el = f && f.closest && f.closest('[data-id],[data-fav],[data-orig],[data-jcat],[data-jday],[data-ncat],[data-wmode],[data-k],a[href]');
  const box = el && el.parentElement && el.parentElement.closest('[id]'), boxId = box && box.id;
  const dk = el && ['jcat', 'jday', 'ncat', 'wmode', 'k'].find(k => k in el.dataset);
  const key = !el ? null : dk ? `[data-${dk}="${CSS.escape(el.dataset[dk])}"]` : el.dataset.fav ? '[data-fav="' + CSS.escape(el.dataset.fav) + '"]' : el.dataset.id ? el.tagName.toLowerCase() + '[data-id="' + CSS.escape(el.dataset.id) + '"]'
    : el.dataset.orig ? '[data-orig="' + CSS.escape(el.dataset.orig) + '"]' : 'a[href="' + CSS.escape(el.getAttribute('href')) + '"]';
  // résumés ouverts dans le fil : rester ouverts après le rafraîchissement
  const open = [...document.querySelectorAll('#wl2 .ix-plus[aria-expanded="true"]')].map(b => b.closest('.wi') && b.closest('.wi').querySelector('h3 a') && b.closest('.wi').querySelector('h3 a').getAttribute('href')).filter(Boolean);
  return () => {
  for (const h of open) { const w = [...document.querySelectorAll('#wl2 .wi')].find(w => { const a = w.querySelector('h3 a'); return a && a.getAttribute('href') === h; }); const b = w && w.querySelector('.ix-plus[aria-expanded="false"]'); if (b) b.click(); }
  if (key && !document.contains(f)) { const root = (boxId && document.getElementById(boxId)) || document; const n = root.querySelector(key); if (n) n.focus({preventScroll:true}); }
  };
}
function mapView(){ load('kit').then(() => load('map')).then(() => MODS.map && MODS.map($('#map'))).catch(() => {}); }
function prices(){ urgCache = null; keepFocus(() => { ticker(); urgentView(); briefView(); watch(); pulse(); moversView(); }); if (VIEW === 'home') mapView(); for (const a of A) lastPrice.set(a.id, a.price); }
function newsViews(){ urgentView(); leadView(); coverage(); wire(); latestView(); postsView(); if (VIEW === 'journal' && JD.has(jday)) journalView(); }
function everything(){ if (!DATA) return; prices(); wireFilters(); newsViews(); status(); if (VIEW === 'journal') { journalDays(); journalView(); } fillTr(); }
function status(){
  if (!DATA) return;
  $('#live').hidden = !live && !(Date.now()/1000 - DATA.generated < 1800);
  $('#foot-gen').textContent = tx('updated', {time: when(DATA.generated)});
  $('#map-n').textContent = tx('updated', {time: hm(DATA.generated)});
  $('#legal-a').href = 'legal.html#' + (L === 'fr' ? 'fr' : 'en');
}

// ---------- données : sur github.io, la branche data (refaite toutes les 5 min) ; sinon data.json à côté ----------
async function fetchData(){
  for (const s of ONLINE ? [RAWB + 'data.json', 'data.json'] : ['data.json']) { try { const r = await fetch(s + '?m=' + Math.floor(Date.now() / 60000), {cache:'no-cache', signal:AbortSignal.timeout(8000)}); if (r.ok) { const d = await r.json(); if (d && Array.isArray(d.assets)) return d; } } catch {} }
  return null;
}
let first = true;
async function loadData(manual){
  const d = await fetchData();
  if (!d) { if (first) $('#wl2').innerHTML = `<li class="empty">${esc(tx('error'))}</li>`; else if (manual) IX.toast(tx('error'), {type:'error'}); return false; }
  if (DATA && !(d.generated > DATA.generated)) return false;
  const oldLinks = new Set(allItems().map(i => i.link)), keep = live ? A.filter(a => a.cat === 'crypto') : [];
  DATA = d; A = d.assets; IDX = new Map(A.map(a => [a.id, a])); NEWS = d.news || []; POSTS = d.social || [];
  for (const k of keep) { const a = byId(k.id); if (a && lastLive && lastLive > d.generated) Object.assign(a, {price:k.price, c24:k.c24, c7:k.c7, c30:k.c30, vol:k.vol}); }
  prices(); wireFilters(); newsViews(); status();
  if (first) { first = false; if (VIEW === 'journal') journalInit(); openPage(); }
  else { openPage(true); const fresh = allItems().filter(i => !oldLinks.has(i.link)).length; if (manual) IX.toast(fresh ? tx('wire.newStories', {n:fresh}) : tx('uptodate'), {type:'success', timeout:3500}); }
  fillTr();
  return true;
}
// cryptos en direct (CoinGecko), chaque minute : bandeau et listes, et sur les pages crypto les 250 premières d'un coup
const LC = new Map(); let lastWide = 0, wideAt = 0, rBusy = null; // wideAt : heure des cours, donnée par CoinGecko
const cryptoPage = () => VIEW === 'crypto' || (VIEW === 'markets' && ARGS[0] === 'heatmap');
// reporte le direct dans x/crypto.json, pour que cartes et tableaux disent la même chose que le bandeau
function liveCoins(d){
  if (!d || !Array.isArray(d.coins)) return; const at = (d.at || {}).coins || 0;
  for (const c of d.coins) { const q = LC.get(c.id); if (q && q.t > at) Object.assign(c, q.v); }
}
function refresh(){ return rBusy || (rBusy = refreshNow().finally(() => { rBusy = null; })); }
async function refreshNow(){
  // hors pages crypto : les 40 premières + celles suivies (une liste d'identifiants plus longue est refusée)
  const wide = cryptoPage(), ids = A.filter(a => a.cat === 'crypto' && ((a.rank || 999) <= 40 || favs.has(a.id))).map(a => a.id).slice(0, 50); if (!ids.length) return false;
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&' + (wide ? 'order=market_cap_desc&per_page=250&page=1' : 'ids=' + ids.join(',')) + '&price_change_percentage=1h,24h,7d,30d,1y', {cache:'no-store', signal:AbortSignal.timeout(wide ? 9000 : 6000)});
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(), now = Math.floor(Date.now() / 1000);
    for (const c of j) { if (c.current_price == null) continue; const a = byId(c.id), ch = k => c['price_change_percentage_' + k + '_in_currency'];
      const v = {p:c.current_price, c1:ch('1h'), c24:ch('24h'), c7:ch('7d'), c30:ch('30d'), c1y:ch('1y'), mcap:c.market_cap, vol:c.total_volume}; for (const k in v) if (v[k] == null) delete v[k];
      LC.set(c.id, {t:now, v});
      if (a) Object.assign(a, {t:now, price:c.current_price, c24:ch('24h'), c7:ch('7d'), c30:ch('30d'), vol:c.total_volume}); }
    live = true; lastLive = now; if (wide) { lastWide = now; wideAt = Math.max(0, ...j.slice(0, 20).map(c => Date.parse(c.last_updated) / 1000 || 0)); } liveCoins(xnow('crypto.json')); prices(); status(); if (cryptoPage() || VIEW === 'asset') openPage(true); return true;
  } catch { live = false; status(); return false; }
}

// Titres visibles pas encore traduits par le relevé : traduits par la page via MyMemory (gratuit, sans clé),
// gardés dans le navigateur pour ne pas les redemander ; en cas d'échec ils restent dans leur langue.
let trBusy = false, trAgain = false;
const trCache = store.get('trc', {});
function visibleItems(){
  const ids = new Set([...document.querySelectorAll('#lead a[href], #trend h3 a, #cov a, #wl2 h3 a, #latest h3 a, #urgent a, .view:not([hidden]) .mnews a')].map(x => x.getAttribute('href')));
  // une carte peut pointer vers un autre média du même sujet (version anglaise) : on reconnaît aussi ces liens
  return [...(VIEW === 'journal' ? JVIS : []), ...allItems().filter(i => ids.has(i.link) || (i.alt || []).some(x => ids.has(x.l))), ...POSTS.slice(0, postsShown), ...calEv()];
}
async function fillTr(){
  if (!DATA) return; if (trBusy) { trAgain = true; return; } trBusy = true; trAgain = false;
  const lang = L; let changed = false;
  try {
    const need = [...new Set(visibleItems())].filter(i => srcLang(i) !== lang && !(i.tr && i.tr[lang]));
    for (const i of need) { const c = trCache[lang + '|' + (i.link || i.url)]; if (c) { i.tr = Object.assign({}, i.tr, {[lang]: c}); changed = true; } }
    const todo = need.filter(i => !(i.tr && i.tr[lang])).slice(0, 30);
    let k = 0;
    await Promise.all([0, 1, 2].map(async () => {
      while (k < todo.length && lang === L) {
        const i = todo[k++], text = String(i.title || i.text).replace(/\s+/g, ' ').trim().slice(0, 450), g = c => c === 'zh' ? 'zh-CN' : c;
        const r = await fetch('https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + g(srcLang(i)) + '|' + g(lang));
        if (!r.ok) return;
        const j = await r.json(); if (j.quotaFinished || j.responseStatus !== 200) { k = todo.length; return; }
        const v = String(j.responseData && j.responseData.translatedText || '').replace(/\s+/g, ' ').trim().slice(0, 400);
        if (v && v !== text && !/^(MYMEMORY|PLEASE SELECT|INVALID)/i.test(v)) { i.tr = Object.assign({}, i.tr, {[lang]: v}); trCache[lang + '|' + (i.link || i.url)] = v; changed = true; }
      }
    }));
  } catch { /* pas de traduction : les titres restent dans leur langue */ }
  finally {
    trBusy = false; if (trAgain) setTimeout(fillTr, 50);
    const keys = Object.keys(trCache); if (keys.length > 500) for (const x of keys.slice(0, keys.length - 500)) delete trCache[x];
    store.set('trc', trCache);
    if (changed && lang === L) keepFocus(() => { newsViews(); briefView(); moversView(); if (VIEW === 'journal') journalView(); }); if (changed && lang === L && VIEW === 'agenda') openPage(true);
  }
}

// ---------- pour les pages chargées à la demande ----------
window.MS = {VER, $, fresh:c => c ? Math.max(wideAt, ((xnow('crypto.json') || {}).at || {}).coins || 0) : DATA ? DATA.generated : 0, esc, tx, has, nf, nc, pct, px, dt, flag, fmtP, fmtC, fmtV, cls, cv, parts, iso, hm, when, ago, dur, span, aname, indName, secName, byId, ttl, href, EXT, LOC, SYM, spark, sparkOf, series, longHist, starBtn, mkRow, moveOk, norm,
  regionName, exState, EXCH, IDX_EX, contOf, ME, calEv, hot, okLang, srcLang, trBtn, allItems, PH, IMG, sharp, primary, xdata, xnow, fileOnce, go, assetHref, dd, store, ACATS, usdPer, load, openPage, title, ptitle,
  page: (n, f) => { MODS[n] = f; },
  get L(){ return L; }, get A(){ return A; }, get DATA(){ return DATA; }, get CUR(){ return CUR; }, get favs(){ return favs; }, get VIEW(){ return VIEW; }};

// ---------- mise en place ----------
IX.init();
IX.skeleton($('#wl2'), 'news', 6); IX.skeleton($('#latest'), 'news', 6);
document.addEventListener('click', e => {
  const wm = e.target.closest('[data-wmode]'); if (wm) { wmode = wm.dataset.wmode; store.set('wmode', wmode); shown = 20; keepFocus(() => { segView(); wire(); latestView(); }); fillTr(); return; }
  const nc = e.target.closest('[data-ncat]'); if (nc) { newsCat = nc.dataset.ncat; shown = 20; keepFocus(() => { wireFilters(); wire(); }); fillTr(); return; }
  if (e.target.closest('[data-orig]')) { showOrig = !showOrig; store.set('orig', showOrig); wireFilters(); newsViews(); moversView(); openPage(true); return; }
  if (e.target.closest('[data-fav]')) return;
  const pk = e.target.closest('button[data-id],[data-pick]'); if (pk) { go(assetHref(pk.dataset.id || pk.dataset.pick)); return; }
  const gt = e.target.closest('[data-go]'); if (gt && !e.target.closest('a')) { go(gt.dataset.go); return; }
  if (e.target.closest('a,button,input,label')) return;
  const tr = e.target.closest('tr[data-id]'); if (tr) go(assetHref(tr.dataset.id));
});
// étoile : ajoute / retire de la liste de suivi (confettis la toute première fois)
document.addEventListener('ix:like', e => {
  const b = e.target.closest && e.target.closest('[data-fav]'); if (!b) return;
  const id = b.dataset.fav, on = b.getAttribute('aria-pressed') === 'true', a = byId(id);
  if (on) favs.add(id); else favs.delete(id);
  store.set('watch', [...favs]);
  if (on && !store.get('watch-first', false)) { store.set('watch-first', true); IX.confetti(b); }
  IX.toast(tx(on ? 'watch.added' : 'watch.removed', {name: a ? aname(a) : ''}), {type: on ? 'success' : 'info', timeout:2500});
  setTimeout(() => keepFocus(() => { watch(); document.querySelectorAll('.view:not([hidden]) [data-fav]').forEach(x => { const f = favs.has(x.dataset.fav), a2 = byId(x.dataset.fav); x.setAttribute('aria-pressed', f); x.setAttribute('aria-label', tx(f ? 'watch.remove' : 'watch.add') + ' : ' + (a2 ? aname(a2) : '')); }); }), 650);
});
$('#wf').addEventListener('change', e => {
  const t = e.target; if (t.type !== 'checkbox') return;
  if (t.id === 'allLangs') { allLangs = t.checked; store.set('allLangs', allLangs); keepFocus(() => { urgentView(); leadView(); coverage(); postsView(); moversView(); latestView(); }); }
  else if (t.id === 'origOnly') { showOrig = t.checked; store.set('orig', showOrig); keepFocus(() => { urgentView(); leadView(); coverage(); postsView(); moversView(); latestView(); }); }
  shown = 20; wire(); fillTr();
});
$('#wmore').addEventListener('click', () => { shown += 20; wire(); fillTr(); });
$('#jmore').addEventListener('click', () => { jshown += 80; journalView(); fillTr(); });
$('#jq').addEventListener('input', e => { jq = e.target.value.trim(); jshown = 80; journalView(); fillTr(); });
document.addEventListener('click', e => {
  const d = e.target.closest('[data-jday]'); if (d) { jday = d.dataset.jday; jshown = 80; journalDays(); loadDay(jday).then(fillTr); const b = $(`#jdays [data-jday="${jday}"]`); if (b) b.focus(); return; }
  const c = e.target.closest('[data-jcat]'); if (c) { jcat = c.dataset.jcat; jshown = 80; journalView(); fillTr(); const b = $(`#jcats [data-jcat="${CSS.escape(jcat)}"]`); if (b) b.focus(); }
});
$('#pmore').addEventListener('click', () => { postsShown += 6; postsView(); fillTr(); });
// recherche : bouton, Ctrl K ou /
const search = () => load('search').then(() => MODS.search()).catch(() => IX.toast(tx('error'), {type:'error'}));
$('#sbtn').addEventListener('click', search);
addEventListener('keydown', e => { if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); search(); } else if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); search(); } });
document.addEventListener('ix:theme', () => { if (VIEW === 'home') mapView(); openPage(true); });
const btn = $('#maj');
btn.addEventListener('click', async () => {
  if (btn.disabled) return; btn.disabled = true;
  const r = await Promise.race([Promise.allSettled([loadData(true), refresh()]), new Promise(r => setTimeout(() => r(null), 6000))]);
  btn.disabled = false; if (r && !r[0].value) IX.toast(tx('uptodate'), {type:'success', timeout:2000});
});
let ready = false; // rien ne s'affiche avant que la langue soit chargée
(async () => {
  const lang = L; if (lang !== 'en' && !await loadPack(lang)) L = 'en';
  ready = true; applyLang(); route();
  await loadData(); refresh();
})();
setInterval(() => { if (DATA && !document.hidden) keepFocus(briefView); }, 30000);
setInterval(async () => { if (ready && !document.hidden) { await loadData(); await refresh(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (ready && !document.hidden) { loadData(); if (Date.now() / 1000 - (lastLive || 0) > 45) refresh(); } });
}
