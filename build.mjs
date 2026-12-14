// Tableau de bord des marchés : récupère les données publiques gratuites
// (Yahoo Finance, CoinGecko, Skinport pour les skins CS2, flux RSS de médias, tout sans clé)
// et fabrique index.html.
// Usage : node build.mjs   →   écrit index.html à côté de ce fichier.
import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { translateAll, LANGS } from './translate.mjs';
import { withCsp } from './secure.mjs';
import { prerender, sitemap } from './seo.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
const DAY = 86400;

// Paires exotiques retirées (dirham, dinar tunisien, riyal) : données Yahoo peu fiables.
const YAHOO = [
  // [catégorie, symbole Yahoo, nom affiché, code court]
  ['indice', '^GSPC', 'S&P 500', 'SPX'],
  ['indice', '^IXIC', 'Nasdaq Composite', 'NDX'],
  ['indice', '^DJI', 'Dow Jones', 'DJI'],
  ['indice', '^FCHI', 'CAC 40', 'CAC'],
  ['indice', '^GDAXI', 'DAX', 'DAX'],
  ['indice', '^STOXX50E', 'Euro Stoxx 50', 'SX5E'],
  ['indice', '^FTSE', 'FTSE 100', 'FTSE'],
  ['indice', '^N225', 'Nikkei 225', 'N225'],
  ['indice', '^HSI', 'Hang Seng', 'HSI'],
  ['indice', '000001.SS', 'Shanghai Composite', 'SSE'],
  ['indice', '^NSEI', 'Nifty 50 (Inde)', 'NIFTY'],
  ['indice', '^BVSP', 'Bovespa (Brésil)', 'BVSP'],
  ['indice', '^VIX', 'VIX (indice de la peur)', 'VIX'],
  ['action', 'NVDA', 'Nvidia', 'NVDA'],
  ['action', 'AAPL', 'Apple', 'AAPL'],
  ['action', 'MSFT', 'Microsoft', 'MSFT'],
  ['action', 'AMZN', 'Amazon', 'AMZN'],
  ['action', 'GOOGL', 'Alphabet (Google)', 'GOOGL'],
  ['action', 'META', 'Meta', 'META'],
  ['action', 'AVGO', 'Broadcom', 'AVGO'],
  ['action', 'TSLA', 'Tesla', 'TSLA'],
  ['action', 'BRK-B', 'Berkshire Hathaway', 'BRK.B'],
  ['action', 'JPM', 'JPMorgan Chase', 'JPM'],
  ['action', 'LLY', 'Eli Lilly', 'LLY'],
  ['action', 'V', 'Visa', 'V'],
  ['action', 'TSM', 'TSMC', 'TSM'],
  ['action', 'AMD', 'AMD', 'AMD'],
  ['action', 'NFLX', 'Netflix', 'NFLX'],
  ['action', 'PLTR', 'Palantir', 'PLTR'],
  ['action', 'COIN', 'Coinbase', 'COIN'],
  ['action', 'XOM', 'ExxonMobil', 'XOM'],
  ['action', 'MC.PA', 'LVMH', 'MC'],
  ['action', 'RMS.PA', 'Hermès', 'RMS'],
  ['action', 'OR.PA', "L'Oréal", 'OR'],
  ['action', 'TTE.PA', 'TotalEnergies', 'TTE'],
  ['action', 'AIR.PA', 'Airbus', 'AIR'],
  ['action', 'SU.PA', 'Schneider Electric', 'SU'],
  ['action', 'SAN.PA', 'Sanofi', 'SAN'],
  ['action', 'BNP.PA', 'BNP Paribas', 'BNP'],
  ['matiere', 'GC=F', 'Or (once)', 'OR'],
  ['matiere', 'SI=F', 'Argent (once)', 'ARG'],
  ['matiere', 'BZ=F', 'Pétrole Brent (baril)', 'BRENT'],
  ['matiere', 'CL=F', 'Pétrole WTI (baril)', 'WTI'],
  ['matiere', 'NG=F', 'Gaz naturel (MMBtu)', 'GAZ'],
  ['matiere', 'HG=F', 'Cuivre (livre)', 'CUIVRE'],
  ['matiere', 'ZW=F', 'Blé (boisseau, cents)', 'BLÉ'],
  ['matiere', 'PL=F', 'Platine (once)', 'PLAT'],
  ['matiere', 'ZC=F', 'Maïs (boisseau, cents)', 'MAÏS'],
  ['matiere', 'KC=F', 'Café (livre, cents)', 'CAFÉ'],
  ['matiere', 'CC=F', 'Cacao (tonne)', 'CACAO'],
  ['matiere', 'SB=F', 'Sucre (livre, cents)', 'SUCRE'],
  ['taux', '^TNX', 'Taux US 10 ans (%)', 'US10A'],
  ['taux', '^TYX', 'Taux US 30 ans (%)', 'US30A'],
  ['taux', '^IRX', 'Taux US 3 mois (%)', 'US3M'],
  ['devise', 'EURUSD=X', 'Euro / Dollar', 'EUR/USD'],
  ['devise', 'EURDZD=X', 'Euro / Dinar algérien', 'EUR/DZD'],
  ['devise', 'USDDZD=X', 'Dollar / Dinar algérien', 'USD/DZD'],
  ['devise', 'GBPUSD=X', 'Livre / Dollar', 'GBP/USD'],
  ['devise', 'USDJPY=X', 'Dollar / Yen', 'USD/JPY'],
  ['devise', 'USDCHF=X', 'Dollar / Franc suisse', 'USD/CHF'],
  ['devise', 'USDCNY=X', 'Dollar / Yuan', 'USD/CNY'],
  ['devise', 'USDTRY=X', 'Dollar / Livre turque', 'USD/TRY'],
];

async function getJSON(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.status === 429 && i < tries) { await new Promise(s => setTimeout(s, 4000 * (i + 1))); continue; }
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return await r.json();
    } catch (e) { if (i >= tries) throw e; await new Promise(s => setTimeout(s, 1500)); }
  }
}

async function yahoo(sym) {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=3mo&interval=1d`);
  const res = j.chart.result[0];
  const m = res.meta, ts = res.timestamp || [], cl = res.indicators.quote[0].close || [];
  const pts = ts.map((t, i) => [t, cl[i]]).filter(p => p[1] != null);
  return { meta: m, pts };
}

const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
// Dernière clôture au plus tard à `t`
function closeAt(pts, t) { let v = null; for (const [x, c] of pts) { if (x <= t) v = c; else break; } return v; }
const sameDay = (a, b) => new Date(a * 1000).toISOString().slice(0, 10) === new Date(b * 1000).toISOString().slice(0, 10);


// Actualités : flux RSS publics de médias (liens directs vers l'article, avec image)
// [thème, libellé, flux, média, filtre, nombre max] : filtre 'eco' = garder seulement les titres qui
// parlent de marchés, d'argent ou d'entreprises ; 'dz' = Algérie, seulement l'énergie et la macro.
const FEEDS = [
  ['marches', 'Bourse et marchés', 'https://www.lefigaro.fr/rss/figaro_bourse.xml', 'Le Figaro Bourse', '', 6],
  ['marches', 'Bourse et marchés', 'https://www.latribune.fr/rss/rubriques/bourse.html', 'La Tribune', '', 5],
  ['marches', 'Bourse et marchés', 'https://fr.investing.com/rss/news_25.rss', 'Investing.com', '', 4],
  ['marches', 'Bourse et marchés', 'https://www.lemonde.fr/argent/rss_full.xml', 'Le Monde Argent', 'eco', 4],
  ['crypto', 'Cryptos', 'https://www.bfmtv.com/rss/crypto/', 'BFM Crypto', '', 7],
  ['crypto', 'Cryptos', 'https://journalducoin.com/feed/', 'Journal du Coin', '', 6],
  ['crypto', 'Cryptos', 'https://cryptoast.fr/feed/', 'Cryptoast', '', 6],
  ['crypto', 'Cryptos', 'https://www.cointribune.com/feed/', 'Cointribune', '', 4],
  ['crypto', 'Cryptos', 'https://fr.investing.com/rss/news_301.rss', 'Investing.com', '', 4],
  ['matieres', 'Pétrole, or, matières', 'https://fr.investing.com/rss/news_11.rss', 'Investing.com', '', 5],
  ['monde', 'Économie mondiale', 'https://fr.investing.com/rss/news_14.rss', 'Investing.com', 'eco', 4],
  ['monde', 'Économie mondiale', 'https://fr.investing.com/rss/news_1.rss', 'Investing.com', 'eco', 3],
  ['monde', 'Économie mondiale', 'https://www.rfi.fr/fr/economie/rss', 'RFI', 'eco', 5],
  ['monde', 'Économie mondiale', 'https://www.bfmtv.com/rss/economie/', 'BFM Éco', 'eco', 4],
  ['monde', 'Économie mondiale', 'https://www.france24.com/fr/%C3%A9co-tech/rss', 'France 24', 'eco', 4],
  ['monde', 'Économie mondiale', 'https://www.lefigaro.fr/rss/figaro_economie.xml', 'Le Figaro', 'eco', 4],
  ['monde', 'Économie mondiale', 'https://www.lemonde.fr/economie/rss_full.xml', 'Le Monde', 'eco', 4],
  ['monde', 'Économie mondiale', 'https://www.tsa-algerie.com/feed/', 'TSA Algérie', 'dz', 2],
  // Grande presse internationale (sections marchés et économie seulement)
  ['marches', 'Bourse et marchés', 'https://feeds.bloomberg.com/markets/news.rss', 'Bloomberg', '', 5, 'en'],
  ['marches', 'Bourse et marchés', 'https://www.ft.com/markets?format=rss', 'Financial Times', '', 4, 'en'],
  ['marches', 'Bourse et marchés', 'https://feeds.content.dowjones.io/public/rss/mw_topstories', 'MarketWatch', '', 3, 'en'],
  ['marches', 'Bourse et marchés', 'https://www.cnbc.com/id/100727362/device/rss/rss.html', 'CNBC', '', 3, 'en'],
  ['marches', 'Bourse et marchés', 'https://www.cnbc.com/id/15839069/device/rss/rss.html', 'CNBC', '', 2, 'en'],
  ['marches', 'Bourse et marchés', 'https://www.handelsblatt.com/contentexport/feed/finanzen', 'Handelsblatt', '', 2, 'de'],
  ['crypto', 'Cryptos', 'https://www.theblock.co/rss.xml', 'The Block', '', 3, 'en'],
  ['crypto', 'Cryptos', 'https://decrypt.co/feed', 'Decrypt', '', 3, 'en'],
  ['crypto', 'Cryptos', 'https://cointelegraph.com/rss', 'Cointelegraph', '', 3, 'en'],
  ['matieres', 'Pétrole, or, matières', 'https://www.ft.com/commodities?format=rss', 'Financial Times', '', 3, 'en'],
  ['matieres', 'Pétrole, or, matières', 'https://www.cnbc.com/id/19836768/device/rss/rss.html', 'CNBC', '', 3, 'en'],
  ['matieres', 'Pétrole, or, matières', 'https://www.eia.gov/rss/todayinenergy.xml', 'EIA', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://feeds.bloomberg.com/economics/news.rss', 'Bloomberg', '', 4, 'en'],
  ['monde', 'Économie mondiale', 'https://www.ft.com/global-economy?format=rss', 'Financial Times', '', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://feeds.bbci.co.uk/news/business/rss.xml', 'BBC', 'en', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://www.theguardian.com/business/economics/rss', 'The Guardian', '', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', 'New York Times', 'en', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://www.economist.com/finance-and-economics/rss.xml', 'The Economist', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.cnbc.com/id/20910258/device/rss/rss.html', 'CNBC', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.scmp.com/rss/318421/feed', 'South China Morning Post', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada', 'El País', '', 2, 'es'],
  ['monde', 'Économie mondiale', 'https://www.spiegel.de/wirtschaft/index.rss', 'Der Spiegel', '', 2, 'de'],
  // Banques centrales et institutions (communiqués officiels)
  ['banques', 'Banques centrales', 'https://www.federalreserve.gov/feeds/press_monetary.xml', 'Réserve fédérale', '', 3, 'en'],
  ['banques', 'Banques centrales', 'https://www.ecb.europa.eu/rss/press.html', 'BCE', '', 3, 'en'],
  ['banques', 'Banques centrales', 'https://www.bankofengland.co.uk/rss/news', "Banque d'Angleterre", '', 2, 'en'],
  ['banques', 'Banques centrales', 'https://www.wto.org/library/rss/latest_news_e.xml', 'OMC', '', 2, 'en'],
];
// filtre « économie » pour les flux anglais généralistes
const ECO_EN = /stocks?|shares|markets?|bonds?|yields?|treasur|inflation|interest rates?|central bank|\bFed\b|\bECB\b|dollar|euro\b|currenc|oil|brent|crude|\bgas\b|gold|commodit|bitcoin|crypto|earnings|profit|revenue|billion|\bGDP\b|growth|recession|debt|tariff|trade|IPO|merger|acquisition|Wall Street|Nasdaq|S&P|Dow|economy|economic|jobs|unemployment|OPEC|IMF/i;
const DZ = /dinar|hydrocarbure|Sonatrach|p[ée]trol|\bgaz\b|\bFMI\b|r[ée]serves de change|investissements? (étrangers|directs)/i;
const ECO = /bourse|march[ée]s? (financiers?|boursiers?|actions|obligataires?|des changes|p[ée]trolier)|\bactions?\b|\bcours\b|\btaux\b|inflation|banque|\bBCE\b|\bFed\b|dollar|\beuro\b|devise|forex|p[ée]trol|brent|\bgaz\b|\bl[’']or\b|\bonce\b|mati[èe]res? premi|bitcoin|crypto|\bether|investi|placement|r[ée]sultats|b[ée]n[ée]fice|chiffre d[’']affaires|milliards?|croissance|r[ée]cession|\bPIB\b|\bdette|douane|tarifs? douaniers?|nvidia|apple|tesla|microsoft|\bIA\b|semi-conducteur|\bpuces?\b|valorisation|introduction en bourse|\bIPO\b|fusion|rachat|acquisition|\bOpep|banque centrale|wall street|\bCAC\b|nasdaq|\bOCDE\b|\bFMI\b|ch[ôo]mage|emploi am[ée]ricain/i;
const POLITIQUE = /pr[ée]sidentielle|[ée]lection|M[ée]lenchon|Le Pen|Bardella|Zemmour|Retailleau|Lisnard|[ÉE]douard Philippe|\bLFI\b|\bRN\b|sondage|municipales|l[ée]gislatives|faits divers|meurtre|proc[èe]s/i;
const HORS_SUJET = /march[ée]s? de No[ëe]l|climatoscept|gr[èe]ve|cheptel|\blait|laiti|recette|m[ée]t[ée]o|football|cin[ée]ma|tourisme/i;
const POL_EN = /election|campaign|deport|immigra|asylum|militia|disarm|Hamas|Hezbollah|ceasefire|airstrike|shooting|murder|abortion|Supreme Court|impeach|midterm|Democrats?\b|Republicans?\b|senator|governor|wildfire|hurricane|football|NFL|NBA/i;
const PUB = /warrant|turbo|cashback|code promo|parrainage|bonus de bienvenue|meilleurs? (courtier|broker|plateforme)|offre exclusive|jeu concours/i;
const SKINS = /case|caisse|skin|collection|operation|armory|market|trade|sticker|knife|couteau|glove|gant|souvenir|charm/i;
const PER_FEED = 6;
const unesc = t => t.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
const strip = t => unesc(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

// Les flux donnent souvent une vignette minuscule (BBC 240 px, Le Monde 644 px…) : la photo devient floue en grand.
// On prend la plus large des images proposées, puis on demande la grande version aux serveurs qui le permettent.
function bigImage(u) {
  if (!u || /\/emoji\/|s\.w\.org\/images|72x72|gravatar|\/logo[-_./]|social-default|boe-default/i.test(u)) return null;
  return u
    .replace(/(ichef\.bbci\.co\.uk\/[^/]+\/standard\/)\d+\//, '$11024/')                       // BBC
    .replace(/(img\.lemde\.fr\/(?:\d+\/){7})\d+\/\d+\//, (m, a) => a + '1440/720/')             // Le Monde
    .replace(/-(\d{2,3})x(\d{2,3})(\.(?:jpe?g|png|webp))$/i, '$3');                                // WordPress : -300x200.jpg → original
}
function imageOf(item) {
  // plusieurs <media:content width="…"> : le plus large
  const many = [...item.matchAll(/<media:content[^>]*>/g)].map(x => x[0]).filter(x => /url="/.test(x));
  if (many.length > 1) { many.sort((a, b) => (+(b.match(/width="(\d+)"/) || [])[1] || 0) - (+(a.match(/width="(\d+)"/) || [])[1] || 0)); item = many[0] + item; }
  const m = item.match(/<media:content[^>]*url="([^"]+)"/) || item.match(/<media:thumbnail[^>]*url="([^"]+)"/)
    || item.match(/<enclosure[^>]*url="([^"]+)"/) || unesc(item).match(/<img[^>]+src="([^"]+)"/);
  if (!m) return null;
  let u = unesc(m[1]); if (/^https%3A/i.test(u)) u = decodeURIComponent(u);
  return /^https:\/\//.test(u) ? bigImage(u) : null;
}

// Calendrier économique de la semaine (Forex Factory, flux public). Relu au plus une fois par heure, comme le demande le service.
const calTr = (prev, title) => ((prev && prev.cal && prev.cal.ev) || []).find(e => e.title === title && e.tr)?.tr;
async function calendrier(prev) {
  const old = prev && prev.cal;
  if (old && old.at && Date.now() / 1000 - old.at < 3600) return old;
  try {
    const r = await fetchTimeout('https://nfs.faireconomy.media/ff_calendar_thisweek.json', 20000);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const ev = j.filter(e => e.impact === 'High' || e.impact === 'Medium').map(e => ({
      t: Math.floor(Date.parse(e.date) / 1000), c: e.country, title: String(e.title).slice(0, 120), imp: e.impact === 'High' ? 'H' : 'M',
      f: String(e.forecast || '').slice(0, 20), p: String(e.previous || '').slice(0, 20), a: String(e.actual || '').slice(0, 20),
      tr: calTr(prev, e.title) })).filter(e => e.t);
    console.log(`Calendrier : ${ev.length} rendez-vous (moyens et forts).`);
    return { at: Math.floor(Date.now() / 1000), src: 'Forex Factory', link: 'https://www.forexfactory.com/calendar', ev };
  } catch (e) { console.log('Calendrier indisponible :', e.message); return old || { at: 0, ev: [] }; }
}

async function fetchTimeout(url, ms, headers = UA) {
  const c = new AbortController(); const id = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { headers, signal: c.signal, redirect: 'follow' }); } finally { clearTimeout(id); }
}

async function news(prevNews = []) {
  const items = [], seen = new Set(), pool = [];
  const known = new Map(prevNews.flatMap(g => g.items || []).map(i => [i.link, i]));
  for (const [cat, label, url, src, filtre, max, lang = 'fr'] of FEEDS) {
    try {
      const xml = await (await fetchTimeout(url, 15000)).text();
      let n = 0;
      for (const m of xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
        const g = tag => (m[1].match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>')) || [])[1];
        const title = strip(g('title')), link = unesc(g('link') || '').trim();
        const t = Math.floor(Date.parse(strip(g('pubDate'))) / 1000) || null;
        let desc = strip(g('description')); if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s\S*$/, '') + '…'; // extrait très court (droits voisins)
        const key = title.toLowerCase().slice(0, 60);
        if (!title || !/^https:\/\//.test(link) || seen.has(key)) continue;
        if (t && Date.now() / 1000 - t > 10 * 86400) continue; // trop ancien
        if (PUB.test(title) || POLITIQUE.test(title) || HORS_SUJET.test(title) || (lang !== 'fr' && POL_EN.test(title))) continue;
        if (filtre === 'eco' && !ECO.test(title + ' ' + desc)) continue;
        if (filtre === 'dz' && !DZ.test(title + ' ' + desc)) continue;
        if (filtre === 'en' && !ECO_EN.test(title + ' ' + desc)) continue;
        seen.add(key); pool.push({ src, title, t, link, lang });
        if (n < (max || PER_FEED)) { n++; items.push({ cat, label, src, title, link, t, desc, lang, imgUrl: imageOf(m[1]) }); }
      }
    } catch (e) { console.error('Flux', src, e.message); }
  }
  // Images : adresse de la photo publiée par le média (dans le flux, sinon balise og:image de l'article).
  // La page la charge directement chez le média (sans envoyer d'en-tête Referer) ; si elle refuse, vignette du thème.
  for (const i of items) { const p = known.get(i.link); if (p && p.imgTried && (!p.img || /^https:/.test(p.img))) { i.img = bigImage(p.img) || undefined; i.imgTried = true; i.reuse = true; } }
  const todo = items.filter(i => !i.reuse);
  let k = 0;
  async function shareImage(link) {
    try {
      const r = await fetchTimeout(link, 12000);
      if (!r.ok || !/html/.test(r.headers.get('content-type') || '')) return null;
      const html = (await r.text()).slice(0, 400000);
      const m = html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:image|twitter:image)["']/i);
      const u = m && unesc(m[1]);
      return u && /^https:\/\//.test(u) ? u : null;
    } catch { return null; }
  }
  async function worker() {
    while (k < todo.length) {
      const i = todo[k++];
      i.img = i.imgUrl || bigImage(await shareImage(i.link)) || undefined;
      i.imgTried = true; delete i.imgUrl;
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  for (const i of items) { delete i.reuse; delete i.imgUrl; }
  buzz(items, pool);
  // regroupées par thème, dans l'ordre des flux
  const groups = [];
  for (const i of items) { let g = groups.find(x => x.id === i.cat); if (!g) groups.push(g = { id: i.cat, label: i.label, items: [] }); g.items.push(i); }
  for (const g of groups) g.items.sort((a, b) => (b.t || 0) - (a.t || 0));
  return groups;
}

// « À chaud » : un sujet repris par plusieurs médias différents dans les dernières 24 h.
// Deux titres parlent du même sujet s'ils partagent au moins deux mots importants.
const VIDES = new Set('avec dans pour plus moins apres avant depuis entre leur leurs cette selon sous mais comme sont fait faire font tout tous toute toutes encore deja quand alors aussi chez notre votre elle elles nous vous ils dont etre avoir premier premiere nouveau nouvelle nouvelles nouveaux contre pourquoi comment quels quelle quelles jour jours mois annee semaine hausse baisse euros dollars dollar millions milliards fois face vers lors '
  + 'with from that this will have after ahead over into says said amid what their more than about first could would year years week month '
  + 'wall street stocks stock market markets shares share news live update updates report deal deals price prices million billion '
  + 'trump biden president government plan plans says über nach wird nicht eine einen sind'.split(' '));
const mots = t => new Set(t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !VIDES.has(w) && !/^\d+$/.test(w)));
function buzz(items, pool = items) {
  const now = Date.now() / 1000, recent = pool.filter(i => !i.t || now - i.t < 86400);
  const M = new Map(recent.map(i => [i, mots(i.title)]));
  for (const i of items) if (!M.has(i) && (!i.t || now - i.t < 86400)) M.set(i, mots(i.title));
  for (const i of items) {
    const w = M.get(i); if (!w) { i.buzz = 1; continue; }
    const nom = x => x.src.replace(/ (Bourse|Argent|Crypto)$/, '');
    const src = new Set([nom(i)]), alt = new Map();
    for (const [j, wj] of M) { if (j === i) continue; let c = 0; for (const x of w) if (wj.has(x) && ++c >= 2) break;
      if (c >= 2) { src.add(nom(j)); const o = alt.get(nom(j)); if (nom(j) !== nom(i) && (!o || (j.t || 0) > (o.t || 0))) alt.set(nom(j), j); } }
    i.buzz = src.size; delete i.alt;
    if (src.size > 1) {
      i.buzzSrc = [...src].slice(0, 8);
      // les autres articles sur le même sujet, pour choisir son média (et sa langue)
      i.alt = [...alt.values()].filter(j => /^https:\/\//.test(j.link || "")).slice(0, 8).map(j => ({ s: j.src, l: j.link, g: j.lang || "fr" }));
    }
  }
}

// Fil officiel : comptes Bluesky vérifiés des grands médias et des banques centrales (API publique, sans clé).
// X/Twitter n'a pas d'accès gratuit : on ne l'utilise pas.
const SOCIAL = [
  ['reuters.com', 'Reuters', 1], ['bloomberg.com', 'Bloomberg', 1], ['financialtimes.com', 'Financial Times', 1],
  ['wsj.com', 'Wall Street Journal', 1], ['economist.com', 'The Economist', 1], ['cnbc.com', 'CNBC', 0],
  ['marketwatch.com', 'MarketWatch', 0], ['alphaville.ft.com', 'FT Alphaville', 0], ['fortune.com', 'Fortune', 1],
  ['apnews.com', 'AP', 1], ['afp.com', 'AFP', 1], ['lesechosfr.bsky.social', 'Les Echos', 0, 'fr'],
  ['lemonde.fr', 'Le Monde', 1, 'fr'], ['federalreserve.gov', 'Federal Reserve', 0], ['ecb.europa.eu', 'ECB', 0],
  ['bundesbank.de', 'Bundesbank', 0], ['bankofcanada.ca', 'Bank of Canada', 0], ['insee.fr', 'Insee', 0, 'fr'], ['wto.org', 'WTO', 0],
];
async function social() {
  const posts = [], now = Date.now() / 1000;
  await Promise.all(SOCIAL.map(async ([h, name, generaliste, lang = 'en']) => {
    try {
      const r = await fetchTimeout('https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=' + h + '&limit=15&filter=posts_no_replies', 12000);
      if (!r.ok) return;
      for (const { post: p, reason } of (await r.json()).feed || []) {
        if (reason || p.author.handle !== h) continue; // pas les reposts
        const text = (p.record.text || '').trim(), t = Math.floor(Date.parse(p.record.createdAt) / 1000) || 0;
        const ex = p.embed && (p.embed.external || (p.embed.media && p.embed.media.external));
        const blob = text + ' ' + (ex ? ex.title + ' ' + ex.description : '');
        if (!text || now - t > 2 * DAY) continue;
        if (generaliste && !(ECO.test(blob) || ECO_EN.test(blob))) continue;
        if (POLITIQUE.test(blob) || POL_EN.test(blob) || PUB.test(blob)) continue;
        const img = p.embed && ((ex && ex.thumb) || (p.embed.images && p.embed.images[0] && p.embed.images[0].thumb));
        posts.push({ h, name, lang, avatar: /^https:/.test(p.author.avatar || '') ? p.author.avatar : undefined, text: text.slice(0, 300), t,
          url: 'https://bsky.app/profile/' + h + '/post/' + p.uri.split('/').pop(),
          link: ex && /^https:\/\//.test(ex.uri) ? ex.uri : undefined, linkTitle: ex ? (ex.title || '').slice(0, 160) : undefined,
          img: /^https:/.test(img || '') ? img : undefined, likes: p.likeCount || 0, reposts: p.repostCount || 0 });
      }
    } catch (e) { console.error('Bluesky', h, e.message); }
  }));
  return posts.sort((a, b) => b.t - a.t).slice(0, 60);
}

// Indicateurs clés (sources officielles, sans clé)
async function indicateurs() {
  const out = [], J = async u => { const r = await fetchTimeout(u, 20000); if (!r.ok) throw new Error(r.status); return r.json(); };
  const T = async u => { const r = await fetchTimeout(u, 20000); if (!r.ok) throw new Error(r.status); return r.text(); };
  const ecb = async (k) => { const l = (await T('https://data-api.ecb.europa.eu/service/data/' + k + '?lastNObservations=1&format=csvdata&detail=dataonly')).trim().split(/\r?\n/); const h = l[0].split(','), v = l[l.length - 1].split(','); return { v: +v[h.indexOf('OBS_VALUE')], d: v[h.indexOf('TIME_PERIOD')] }; };
  const tasks = [
    async () => { const d = (await J('https://api.alternative.me/fng/?limit=2')).data; out.push({ id: 'fng', label: 'Peur et avidité (crypto)', value: +d[0].value, prev: +d[1].value, unit: '/100', note: { 'Extreme Fear': 'Peur extrême', Fear: 'Peur', Neutral: 'Neutre', Greed: 'Avidité', 'Extreme Greed': 'Avidité extrême' }[d[0].value_classification] || d[0].value_classification, date: +d[0].timestamp, src: 'alternative.me', link: 'https://alternative.me/crypto/fear-and-greed-index/' }); },
    async () => { const g = (await J('https://api.coingecko.com/api/v3/global')).data; out.push({ id: 'mcap', label: 'Capitalisation crypto', value: g.total_market_cap.usd, unit: '$', chg: g.market_cap_change_percentage_24h_usd, date: g.updated_at, src: 'CoinGecko', link: 'https://www.coingecko.com/fr/global-charts' }); out.push({ id: 'btcd', label: 'Part du bitcoin', value: g.market_cap_percentage.btc, unit: '%', date: g.updated_at, src: 'CoinGecko', link: 'https://www.coingecko.com/fr/global-charts' }); },
    async () => { const d = await ecb('FM/D.U2.EUR.4F.KR.DFR.LEV'); out.push({ id: 'bce', label: 'Taux de dépôt BCE', value: d.v, unit: '%', date: Date.parse(d.d) / 1000, src: 'BCE', link: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.fr.html' }); },
    async () => { const j = await J('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=1'); const per = Object.keys(j.dimension.time.category.index)[0]; out.push({ id: 'hicp', label: 'Inflation zone euro', value: j.value[Object.keys(j.value)[0]], unit: '%', note: 'sur un an, ' + per, date: Date.parse(per + '-01') / 1000, src: 'Eurostat', link: 'https://ec.europa.eu/eurostat/web/hicp' }); },
    async () => { const d = (await J('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=1')).data[0]; out.push({ id: 'dette', label: 'Dette publique des États-Unis', value: +d.tot_pub_debt_out_amt, unit: '$', date: Date.parse(d.record_date) / 1000, src: 'Trésor américain', link: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/' }); },
    async () => { const f = await J('https://mempool.space/api/v1/fees/recommended'); out.push({ id: 'frais', label: 'Frais bitcoin (rapide)', value: f.fastestFee, unit: 'sat/vB', date: Math.floor(Date.now() / 1000), src: 'mempool.space', link: 'https://mempool.space/' }); },
  ];
  await Promise.all(tasks.map(f => f().catch(e => console.error('Indicateur', e.message))));
  const ordre = ['fng', 'mcap', 'btcd', 'bce', 'hicp', 'dette', 'frais'];
  return out.filter(x => Number.isFinite(x.value)).sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id));
}

// Skins CS2 : statistiques de ventes Skinport (médianes 24 h / 7 j / 30 j / 90 j)
async function skins() {
  const r = await fetchTimeout('https://api.skinport.com/v1/sales/history?app_id=730&currency=USD', 60000, { ...UA, 'Accept-Encoding': 'br' });
  if (!r.ok) throw new Error('Skinport ' + r.status);
  const all = await r.json();
  const med = (x, k) => x[k] && x[k].median;
  const liquid = all.filter(x => x.last_30_days.volume >= 100 && med(x, 'last_7_days') && med(x, 'last_30_days') && med(x, 'last_90_days'));
  const now = Math.floor(Date.now() / 1000);
  const mk = (x, cat) => {
    const p24 = med(x, 'last_24_hours') || med(x, 'last_7_days');
    return {
      id: 'cs2:' + x.market_hash_name, cat: 'skin', name: x.market_hash_name, code: cat, cur: 'USD', price: p24, t: now,
      c24: pct(p24, med(x, 'last_7_days')), c7: pct(med(x, 'last_7_days'), med(x, 'last_30_days')), c30: pct(med(x, 'last_30_days'), med(x, 'last_90_days')),
      vol: x.last_7_days.volume / 7 * p24, sales24: x.last_24_hours.volume, link: /^https:\/\//.test(x.item_page) ? x.item_page : null,
      hist: [[now - 45 * DAY, med(x, 'last_90_days')], [now - 15 * DAY, med(x, 'last_30_days')], [now - 3.5 * DAY, med(x, 'last_7_days')], [now, p24]],
      src: 'Skinport',
    };
  };
  // les plus échangés en valeur (couteaux, gants, armes chères) + les caisses les plus vendues
  const byValue = liquid.filter(x => !/Case$|Capsule$|Package$|Sticker|Graffiti|Music Kit|Patch/.test(x.market_hash_name))
    .sort((a, b) => b.last_30_days.volume * med(b, 'last_30_days') - a.last_30_days.volume * med(a, 'last_30_days')).slice(0, 18).map(x => mk(x, 'Skin'));
  const cases = liquid.filter(x => /Case$/.test(x.market_hash_name)).sort((a, b) => b.last_30_days.volume - a.last_30_days.volume).slice(0, 7).map(x => mk(x, 'Caisse'));
  // Indice du marché : somme des médianes des 100 objets les plus échangés en valeur
  const top = liquid.filter(x => med(x, 'last_24_hours')).sort((a, b) => b.last_30_days.volume * med(b, 'last_30_days') - a.last_30_days.volume * med(a, 'last_30_days')).slice(0, 100);
  const sum = k => top.reduce((s, x) => s + med(x, k), 0);
  const i24 = sum('last_24_hours'), i7 = sum('last_7_days'), i30 = sum('last_30_days'), i90 = sum('last_90_days');
  const base = i90 / 100;
  const index = {
    id: 'cs2:index', cat: 'skin', name: 'Indice skins CS2 (100 objets)', code: 'Indice', cur: '', price: i24 / base, t: now,
    c24: pct(i24, i7), c7: pct(i7, i30), c30: pct(i30, i90), vol: null,
    hist: [[now - 45 * DAY, 100], [now - 15 * DAY, i30 / base], [now - 3.5 * DAY, i7 / base], [now, i24 / base]], src: 'Skinport',
  };
  return [index, ...byValue, ...cases];
}

async function main() {
  const out = [];
  let eurusd = 1.08;
  for (const [cat, sym, name, code] of YAHOO) {
    try {
      const { meta: m, pts } = await yahoo(sym);
      const price = m.regularMarketPrice, t = m.regularMarketTime;
      const last = pts[pts.length - 1];
      const prevIdx = last && sameDay(last[0], t) ? pts.length - 2 : pts.length - 1;
      const prev = pts[prevIdx]?.[1];
      if (sym === 'EURUSD=X') eurusd = price;
      const shares = cat === "action" ? m.regularMarketVolume || null : null;
      out.push({
        id: sym, cat, name, code, cur: m.currency, price, t,
        c24: pct(price, prev), c7: pct(price, closeAt(pts, t - 7 * DAY)), c30: pct(price, closeAt(pts, t - 30 * DAY)),
        vol: null, shares,
        hist: pts.map(([x, c]) => [x, +c.toPrecision(6)]),
        src: 'Yahoo Finance',
      });
    } catch (e) { console.error('Échec', sym, e.message); }
  }
  // volume de la dernière séance en dollars (titres × prix × change)
  for (const a of out) { if (a.shares) a.vol = a.shares * a.price * (a.cur === "EUR" ? eurusd : 1); delete a.shares; }

  // Cryptos : top par capitalisation (CoinGecko), sans stablecoins ni jetons « enveloppés »
  const cg = await getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=90&page=1&sparkline=true&price_change_percentage=24h,7d,30d');
  const skip = /usd|eur|dai|wrapped|staked|bridged|restaked|liquid|weth|wbtc|steth|eeth|tether|gold|paxg|xaut|bsc-usd|buidl/i;
  const coins = cg.filter(c => !skip.test(c.id) && !skip.test(c.symbol) && !skip.test(c.name)
    && !/heloc|usyc|yield|treasury/i.test(c.id + c.name)
    // un actif qui ne bouge presque pas sur 7 et 30 jours est en pratique indexé (stablecoin, jeton de rendement)
    && !(Math.abs(c.price_change_percentage_30d_in_currency ?? 0) < 4 && Math.abs(c.price_change_percentage_7d_in_currency ?? 0) < 1.5)).slice(0, 30);
  for (const c of coins) {
    let hist = null;
    try {
      const { pts } = await yahoo(c.symbol.toUpperCase() + '-USD');
      const lastP = pts[pts.length - 1]?.[1];
      if (pts.length > 40 && lastP && Math.abs(lastP / c.current_price - 1) < 0.15) hist = pts.map(([x, v]) => [x, +v.toPrecision(6)]);
    } catch { /* pas sur Yahoo */ }
    if (!hist && c.sparkline_in_7d?.price?.length) {
      const sp = c.sparkline_in_7d.price, now = Math.floor(Date.now() / 1000), n = sp.length;
      hist = sp.map((v, i) => [now - (n - 1 - i) * 3600, +v.toPrecision(6)]);
    }
    out.push({
      id: c.id, cat: 'crypto', name: c.name, code: c.symbol.toUpperCase(), cur: 'USD', price: c.current_price,
      t: Math.floor(Date.parse(c.last_updated) / 1000), rank: c.market_cap_rank, mcap: c.market_cap,
      c24: c.price_change_percentage_24h_in_currency, c7: c.price_change_percentage_7d_in_currency, c30: c.price_change_percentage_30d_in_currency,
      vol: c.total_volume, hist, src: 'CoinGecko',
    });
  }

  // Skins CS2 (Skinport)
  let skinsN = 0;
  try { const sk = await skins(); out.push(...sk); skinsN = sk.length; } catch (e) { console.error('Skins CS2', e.message); }

  // Actualités : refaites au plus toutes les NEWS_MIN minutes (10 par défaut) ; les vignettes déjà faites
  // sont reprises du relevé précédent (PREV_FILE = fichier local, sinon PREV_URL = data.json en ligne).
  let prev = null;
  try {
    if (process.env.PREV_FILE) prev = JSON.parse(await readFile(process.env.PREV_FILE, 'utf8'));
    else if (process.env.PREV_URL) prev = await (await fetchTimeout(process.env.PREV_URL + '?t=' + Date.now(), 20000)).json();
  } catch { prev = null; /* premier relevé */ }
  const NEWS_MIN = +(process.env.NEWS_MIN || 10);
  let actus = null, newsAt = Math.floor(Date.now() / 1000);
  if (prev && prev.news && prev.newsAt && Date.now() / 1000 - prev.newsAt < NEWS_MIN * 60) { actus = prev.news; newsAt = prev.newsAt; console.log('Actualités reprises du relevé précédent.'); }
  if (!actus) actus = await news(prev && prev.news || []);
  const [posts, indic, cal] = await Promise.all([social(), indicateurs(), calendrier(prev)]);

  // Traductions des titres et des posts dans les 9 langues du site ; celles déjà faites sont reprises
  const oldTr = new Map();
  for (const i of (prev && prev.news || []).flatMap(g => g.items || [])) if (i.tr) oldTr.set(i.link, i.tr);
  for (const p of (prev && prev.social || [])) if (p.tr) oldTr.set(p.url, p.tr);
  const items = actus.flatMap(g => g.items);
  const entries = [...items.map(i => ({ key: i.link, text: i.title, lang: i.lang || 'fr', cached: i.tr || oldTr.get(i.link) })),
    ...posts.map(p => ({ key: p.url, text: p.text, lang: p.lang, cached: oldTr.get(p.url) })),
    ...cal.ev.map(e => ({ key: 'cal:' + e.title, text: e.title, lang: 'en', cached: e.tr || calTr(prev, e.title) }))].filter(e => e.key && e.text);
  const tr = await translateAll(entries, { budgetMs: 120000 });
  for (const i of items) { const x = tr.get(i.link); if (x && Object.keys(x).length) i.tr = x; }
  for (const p of posts) { const x = tr.get(p.url); if (x && Object.keys(x).length) p.tr = x; }
  for (const e of cal.ev) { const x = tr.get('cal:' + e.title); if (x && Object.keys(x).length) e.tr = x; }
  const data = { generated: Math.floor(Date.now() / 1000), newsAt, eurusd, assets: out, news: actus, social: posts, indic, cal };
  const tpl = await readFile(join(here, 'template.html'), 'utf8');
  const outDir = process.env.OUT_DIR || here;
  await mkdir(outDir, { recursive: true });
  // la page charge data.json elle-même (squelettes pendant le chargement) ; le kit d'animations ui/ est intégré
  const ixCss = await readFile(join(here, 'ui', 'interactions.css'), 'utf8'), ixJs = await readFile(join(here, 'ui', 'interactions.js'), 'utf8');
  const ui = {}; for (const l of LANGS) { try { ui[l] = JSON.parse(await readFile(join(here, 'i18n', l + '.json'), 'utf8')); } catch { /* langue absente */ } }
  const i18n = JSON.stringify({ ui, assets: JSON.parse(await readFile(join(here, 'i18n', 'assets.json'), 'utf8')) }).replace(/</g, '\\u003c');
  const logos = (await readFile(join(here, 'logos', 'index.json'), 'utf8')).trim();
  const page = tpl.replace('/*__LOGOS__*/{}', () => logos).replace('/*__I18N__*/{ui:{en:{}},assets:{}}', () => i18n).replace('/*__IXCSS__*/', () => ixCss).replace('/*__IXJS__*/', () => ixJs.replace(/<\/script/gi, '<\\/script')); // fonctions : pas d'interprétation de « $' »
  await writeFile(join(outDir, 'index.html'), withCsp(prerender(page, data)));
  await writeFile(join(outDir, 'sitemap.xml'), sitemap());
  // fichiers fixes du site : polices hébergées chez nous, mentions légales
  if (outDir !== here) { await cp(join(here, 'fonts'), join(outDir, 'fonts'), { recursive: true }); await cp(join(here, 'legal.html'), join(outDir, 'legal.html')); await cp(join(here, 'logos'), join(outDir, 'logos'), { recursive: true }); await cp(join(here, 'og.png'), join(outDir, 'og.png')); }
  await writeFile(join(outDir, 'data.json'), JSON.stringify(data)); // la page en ligne le relit toute seule
  console.log(`index.html écrit : ${out.length} actifs (${coins.length} cryptos), ${skinsN} skins CS2, ${actus.reduce((n, x) => n + x.items.length, 0)} actualités (${actus.reduce((n, x) => n + x.items.filter(i => i.img).length, 0)} avec image), ${posts.length} posts officiels, ${indic.length} indicateurs.`);
}

main().catch(e => { console.error(e); process.exit(1); });
