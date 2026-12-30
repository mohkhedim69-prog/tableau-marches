// Flux ajoutés à ceux de build.mjs. Même format de ligne :
// [thème, libellé, flux, média, filtre, nombre max, langue]. Tous testés le 30/12/2026 (flux public, vivant, lien direct https).
// Langues sources limitées à celles que translate.mjs sait traduire sur le serveur (en fr es pt de it ru), plus un flux arabe et un chinois.
// Nouveaux thèmes : 'entreprises', 'tech', 'immo', 'geo' (à ajouter aux libellés de la page).

const M = 'Bourse et marchés', C = 'Cryptos', P = 'Pétrole, or, matières', W = 'Économie mondiale', A = 'Asie', B = 'Banques centrales',
  E = 'Entreprises', T = 'Tech et IA', I = 'Immobilier', G = 'Commerce et géopolitique';

// Lisibles tels quels par la lecture actuelle de build.mjs
export const FEEDS_EXTRA = [
  // Entreprises et résultats
  ['entreprises', E, 'https://www.ft.com/companies?format=rss', 'Financial Times', '', 3, 'en'],
  ['entreprises', E, 'https://feeds.bloomberg.com/industries/news.rss', 'Bloomberg', '', 4, 'en'],
  ['entreprises', E, 'https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness', 'Wall Street Journal', 'en', 3, 'en'],
  ['entreprises', E, 'https://www.cnbc.com/id/10001147/device/rss/rss.html', 'CNBC', 'en', 3, 'en'],
  ['entreprises', E, 'https://www.handelsblatt.com/contentexport/feed/unternehmen', 'Handelsblatt', '', 2, 'de'],
  ['entreprises', E, 'https://e00-expansion.uecdn.es/rss/empresas.xml', 'Expansión', 'es', 2, 'es'],
  ['entreprises', E, 'https://www.lefigaro.fr/rss/figaro_societes.xml', 'Le Figaro', 'eco', 2],
  // Tech et IA, vues par l'économie
  ['tech', T, 'https://feeds.bloomberg.com/technology/news.rss', 'Bloomberg', '', 4, 'en'],
  ['tech', T, 'https://www.cnbc.com/id/19854910/device/rss/rss.html', 'CNBC', '', 3, 'en'],
  ['tech', T, 'https://services.lesechos.fr/rss/les-echos-tech-medias.xml', 'Les Echos', 'eco', 2],
  ['tech', T, 'https://www.ft.com/semiconductors?format=rss', 'Financial Times', '', 2, 'en'],
  ['tech', T, 'https://www.scmp.com/rss/36/feed', 'South China Morning Post', 'en', 2, 'en'],
  ['tech', T, 'https://www.digitimes.com/rss/daily.xml', 'DigiTimes', 'en', 2, 'en'],
  // Cryptos
  ['crypto', C, 'https://www.ft.com/cryptofinance?format=rss', 'Financial Times', '', 2, 'en'],
  ['crypto', C, 'https://unchainedcrypto.com/feed/', 'Unchained', '', 3, 'en'],
  ['crypto', C, 'https://protos.com/feed/', 'Protos', '', 2, 'en'],
  ['crypto', C, 'https://www.criptonoticias.com/feed/', 'CriptoNoticias', '', 2, 'es'],
  ['crypto', C, 'https://www.btc-echo.de/feed/', 'BTC-Echo', '', 2, 'de'],
  // Énergie, métaux, agriculture, transport maritime
  ['matieres', P, 'https://oilprice.com/rss/main', 'OilPrice.com', '', 3, 'en'],
  ['matieres', P, 'https://www.investing.com/rss/news_11.rss', 'Investing.com', '', 3, 'en'],
  ['matieres', P, 'https://www.mining-technology.com/feed/', 'Mining Technology', '', 2, 'en'],
  ['matieres', P, 'https://www.world-grain.com/rss/articles', 'World Grain', '', 2, 'en'],
  ['matieres', P, 'https://gcaptain.com/feed/', 'gCaptain', '', 2, 'en'],
  // Devises, obligations, conjoncture
  ['marches', M, 'https://www.ft.com/currencies?format=rss', 'Financial Times', '', 2, 'en'],
  ['marches', M, 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', 'Wall Street Journal', '', 3, 'en'],
  ['marches', M, 'https://www.investing.com/rss/news_1.rss', 'Investing.com', '', 3, 'en'],
  ['monde', W, 'https://www.investing.com/rss/news_95.rss', 'Investing.com', '', 3, 'en'],
  ['monde', W, 'https://feeds.content.dowjones.io/public/rss/socialeconomyfeed', 'Wall Street Journal', 'en', 3, 'en'],
  ['monde', W, 'https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml', 'New York Times', '', 2, 'en'],
  // Immobilier
  ['immo', I, 'https://www.ft.com/property?format=rss', 'Financial Times', 'en', 2, 'en'],
  ['immo', I, 'https://www.cnbc.com/id/10000115/device/rss/rss.html', 'CNBC', 'en', 2, 'en'],
  ['immo', I, 'https://www.credaily.com/feed/', 'CRE Daily', '', 2, 'en'],
  ['immo', I, 'https://www.lemonde.fr/immobilier/rss_full.xml', 'Le Monde', '', 2],
  // Commerce et géopolitique
  ['geo', G, 'https://feeds.bloomberg.com/politics/news.rss', 'Bloomberg', 'en', 3, 'en'],
  ['geo', G, 'https://www.ft.com/global-trade?format=rss', 'Financial Times', '', 2, 'en'],
  ['geo', G, 'https://services.lesechos.fr/rss/les-echos-monde.xml', 'Les Echos', 'eco', 2],
  // Afrique et Moyen-Orient
  ['monde', W, 'https://fr.hespress.com/economie/feed', 'Hespress', '', 2],
  ['monde', W, 'https://www.leconomistemaghrebin.com/feed/', "L'Économiste maghrébin", 'eco', 2],
  ['monde', W, 'https://www.dailynewsegypt.com/category/business/feed/', 'Daily News Egypt', '', 2, 'en'],
  ['monde', W, 'https://www.hurriyetdailynews.com/rss/economy', 'Hürriyet Daily News', '', 2, 'en'],
  ['monde', W, 'https://www.kbc.co.ke/category/business/feed/', 'KBC', 'en', 2, 'en'],
  ['monde', W, 'https://www.financialafrik.com/feed/', 'Financial Afrik', 'eco', 2],
  ['monde', W, 'https://aawsat.com/feed/economy', 'الشرق الأوسط', '', 2, 'ar'],
  ['monde', W, 'https://www.argaam.com/en/rss/ho-main-news?sectionid=1524', 'Argaam', 'en', 2, 'en'],
  // Asie
  ['asie', A, 'https://en.antaranews.com/rss/business-investment.xml', 'Antara', '', 2, 'en'],
  ['asie', A, 'https://e.vnexpress.net/rss/business.rss', 'VnExpress', 'en', 2, 'en'],
  ['asie', A, 'https://www.koreaherald.com/rss/kh_Business', 'The Korea Herald', 'en', 2, 'en'],
  ['asie', A, 'https://www.businesstimes.com.sg/rss/companies-markets', 'The Business Times', 'en', 2, 'en'],
  ['asie', A, 'https://www.chinanews.com.cn/rss/finance.xml', '中国新闻网', 'zh', 2, 'zh'],
  // Amérique latine
  ['monde', W, 'https://valor.globo.com/rss/valor', 'Valor Econômico', 'pt', 3, 'pt'],
  ['monde', W, 'https://buenosairesherald.com/economics/feed', 'Buenos Aires Herald', '', 2, 'en'],
  ['monde', W, 'https://www.latercera.com/arc/outboundfeeds/rss/category/pulso/?outputType=xml', 'La Tercera Pulso', 'es', 2, 'es'],
  ['monde', W, 'https://www.valoraanalitik.com/feed/', 'Valora Analitik', 'es', 2, 'es'],
  // Europe et Canada
  ['monde', W, 'https://eco.sapo.pt/feed/', 'ECO', 'pt', 2, 'pt'],
  ['monde', W, 'https://wbj.pl/feed', 'Warsaw Business Journal', 'en', 2, 'en'],
  ['monde', W, 'https://www.dutchnews.nl/category/business/feed/', 'DutchNews', 'en', 2, 'en'],
  ['monde', W, 'https://trends.levif.be/feed/', 'Trends-Tendances', 'eco', 2],
  ['monde', W, 'https://www.letemps.ch/economie.rss', 'Le Temps', 'eco', 2],
  ['monde', W, 'https://www.cbc.ca/webfeed/rss/rss-business', 'CBC News', 'en', 2, 'en'],
  // Institutions (rares mais officielles)
  ['banques', B, 'https://www.sec.gov/news/pressreleases.rss', 'SEC', '', 2, 'en'],
  ['banques', B, 'https://apps.bea.gov/rss/rss.xml', 'BEA', '', 2, 'en'],
  ['banques', B, 'https://www.riksbank.se/en-gb/rss/press-releases/', 'Banque de Suède', '', 2, 'en'],
  ['banques', B, 'https://www.bok.or.kr/eng/bbs/E0000634/news.rss?menuNo=400069', 'Banque de Corée', '', 2, 'en'],
  ['banques', B, 'https://www.amf-france.org/fr/flux-rss/display/21', 'AMF', '', 2],
];

// Ceux-ci demandent parseFeed() ci-dessous (Atom, dates dc:date, liens http) : la lecture actuelle les rendrait vides ou sans date
export const FEEDS_EXTRA_PLUS = [
  ['banques', B, 'https://www.bankofcanada.ca/content_type/press-releases/feed/', 'Banque du Canada', '', 2, 'en'],
  ['banques', B, 'https://www.rba.gov.au/rss/rss-cb-media-releases.xml', "Banque d'Australie", '', 2, 'en'],
  ['banques', B, 'https://www.bis.org/doclist/all_pressrels.rss', 'BRI', '', 2, 'en'],
  ['banques', B, 'https://www.fca.org.uk/news/rss.xml', 'FCA', '', 2, 'en'],
  ['banques', B, 'https://www.bls.gov/feed/cpi.rss', 'BLS', '', 1, 'en'],
  ['banques', B, 'https://www150.statcan.gc.ca/n1/rss/dai-quo/0-eng.atom', 'Statistique Canada', '', 2, 'en'],
  ['banques', B, 'https://ec.europa.eu/eurostat/en/search?p_p_id=estatsearchportlet_WAR_estatsearchportlet&p_p_lifecycle=2&p_p_state=maximized&p_p_mode=view&p_p_resource_id=atom&_estatsearchportlet_WAR_estatsearchportlet_collection=CAT_EURNEW', 'Eurostat', '', 2, 'en'],
  ['banques', B, 'https://www.bcb.gov.br/api/feed/sitebcb/sitefeeds/notasImprensa', 'Banque du Brésil', '', 2, 'pt'],
];

// Lecture d'un flux RSS, RDF ou Atom → [{ title, link, t, desc, raw }]. `raw` = le bloc d'origine, pour chercher la photo.
// Corrige ce que la lecture actuelle perd : Atom, <dc:date>, <a10:updated>, liens en http:// (passés en https), dates du futur.
const dec = t => String(t || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
const text = t => dec(dec(t).replace(/<[^>]+>/g, ' ')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export function parseFeed(xml, now = Date.now() / 1000) {
  const out = [];
  for (const m of String(xml).matchAll(/<(item|entry)[\s>]([\s\S]*?)<\/\1>/g)) {
    const b = m[2], g = tag => (b.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>')) || [])[1];
    let link = dec(g('link'));
    if (!/^https?:/.test(link)) { const L = [...b.matchAll(/<link\b[^>]*>/g)].map(x => x[0]); const a = L.find(x => /rel=["']alternate/.test(x)) || L.find(x => !/rel=/.test(x)) || ''; link = dec((a.match(/href=["']([^"']+)/) || [])[1] || (/^https?:/.test(dec(g('guid'))) ? g('guid') : '')); }
    link = link.replace(/^http:/, 'https:');
    const d = text(g('pubDate') || g('dc:date') || g('published') || g('a10:updated') || g('updated') || '');
    // « Wednesday, December 23, 2026 - 10:30 » et « 2026-12-10T15:45+10:00 » ne passent pas toujours tels quels
    let t = Date.parse(d); if (isNaN(t)) t = Date.parse(d.replace(/^\w+,\s*/, '').replace(/\s*[-–]\s*(\d\d?:\d\d)/, ' $1'));
    t = isNaN(t) ? null : Math.floor(t / 1000); if (t && t > now + 900) t = t > now + 86400 ? null : Math.floor(now);
    const title = text(g('title'));
    if (title && /^https:\/\//.test(link)) out.push({ title, link, t, desc: text(g('description') || g('summary') || g('content')), raw: b });
  }
  return out;
}
// Texte d'une réponse, avec son vrai jeu de caractères (certains flux ne sont pas en UTF-8)
export async function feedText(res) {
  const buf = await res.arrayBuffer(), head = new TextDecoder('latin1').decode(buf.slice(0, 200));
  const cs = (head.match(/encoding=["']([\w-]+)/i) || (res.headers.get('content-type') || '').match(/charset=([\w-]+)/i) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs).decode(buf); } catch { return new TextDecoder().decode(buf); }
}
