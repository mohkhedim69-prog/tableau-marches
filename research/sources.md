# Sources vérifiées pour le tableau des marchés

Tout a été testé le 14/12/2026 vers 19 h 40 UTC avec
`curl -sL -m 15 -A "Mozilla/5.0 (compatible; tableau-marches/1.0)"`, sans clé, sans compte, sans en-tête falsifié.
Le format des flux a été vérifié avec une copie de l'analyseur de `build.mjs` (`<item>`, lien en `https://`, `pubDate`, image `https`).

## Points à savoir sur build.mjs (avant de coller les entrées)

1. **Le filtre `'eco'` est une expression régulière en français.** Sur un flux anglais, il ne garde que les titres
   contenant des mots partagés (inflation, Fed, dollar, Nasdaq, Apple, Nvidia, crypto…), et rejette presque tout le reste.
   Pour les flux anglais ou étrangers, il faut soit `''` (flux déjà centrés sur la finance), soit ajouter un filtre `'en'` dans `build.mjs`, par exemple :
   `const ECO_EN = /stocks?|shares|markets?|bonds?|yields?|treasur|inflation|interest rates?|central bank|\bFed\b|\bECB\b|dollar|euro\b|currenc|oil|brent|crude|\bgas\b|gold|commodit|bitcoin|crypto|earnings|profit|revenue|billion|\bGDP\b|growth|recession|debt|tariff|trade|IPO|merger|acquisition|Wall Street|Nasdaq|S&P|Dow|economy|economic|jobs|unemployment|OPEC|IMF/i;`
   Les regex `POLITIQUE` et `HORS_SUJET` sont aussi en français et ne filtrent pas l'anglais.
2. **L'analyseur ne lit que `<item>` (RSS)** : les flux Atom (`<entry>`, ex. Business Insider) donnent 0 article.
3. **Seule `pubDate` sert de date.** Les flux RDF ou `dc:date` (Nikkei Asia, BIS, DW) passent avec `t = null` : pas de date affichée et pas de filtre « trop ancien ».
4. Beaucoup de flux anglais n'ont pas d'image dans le flux (FT rubriques, Bloomberg, CNBC). `build.mjs` cherche alors l'`og:image` de l'article : ça marche pour CNBC, mais c'est peu probable pour FT et Bloomberg (pages payantes ou protégées contre les robots). Il faut prévoir la vignette du thème.

## 1. Flux RSS (presse, agences, institutions, crypto)

Légende : « Img » = image `https` dans le flux (media:content / media:thumbnail / enclosure) ; « 48 h » = articles des 48 dernières heures au moment du test.

### Fonctionnent (HTTP 200, données valides)

| Source | URL | Articles | 48 h | Img | Langue | Remarque |
|---|---|---|---|---|---|---|
| Financial Times – une internationale | https://www.ft.com/rss/home/international | 11 | 11 | oui (thumbnail) | en | contient de la politique, payant |
| FT – Markets | https://www.ft.com/markets?format=rss | 25 | 19 | non | en | finance pure, payant (titres seulement) |
| FT – Global Economy | https://www.ft.com/global-economy?format=rss | 25 | 20 | non | en | macro |
| FT – Commodities | https://www.ft.com/commodities?format=rss | 25 | 7 | non | en | matières premières |
| Bloomberg – Markets | https://feeds.bloomberg.com/markets/news.rss | 20 | 20 | non | en | **un flux officiel existe bien** (feeds.bloomberg.com) ; articles payants |
| Bloomberg – Economics | https://feeds.bloomberg.com/economics/news.rss | 20 | 20 | non | en | macro |
| Bloomberg – Industries | https://feeds.bloomberg.com/industries/news.rss | 20 | 20 | non | en | entreprises |
| Bloomberg – Crypto | https://feeds.bloomberg.com/crypto/news.rss | 3 | – | non | en | trop maigre |
| The Economist – Finance & economics | https://www.economist.com/finance-and-economics/rss.xml | 300 | 1 | non | en | hebdomadaire, payant |
| The Economist – Business | https://www.economist.com/business/rss.xml | 300 | 1 | non | en | hebdomadaire |
| BBC Business | https://feeds.bbci.co.uk/news/business/rss.xml | 54 | 21 | oui (thumbnail) | en | gratuit, fiable |
| The Guardian – Business | https://www.theguardian.com/uk/business/rss | 40 | 36 | oui | en-gb | grand public, parfois social, consommation |
| The Guardian – Economics | https://www.theguardian.com/business/economics/rss | 20 | 7 | oui | en-gb | macro |
| NYT – Business | https://rss.nytimes.com/services/xml/rss/nyt/Business.xml | 48 | 26 | oui (45/48) | en-us | payant |
| NYT – Economy | https://rss.nytimes.com/services/xml/rss/nyt/Economy.xml | 20 | 0 | oui | en-us | peu fréquent |
| CNBC – Top News | https://www.cnbc.com/id/100003114/device/rss/rss.html | 30 | 28 | non | en-us | contient de la politique US |
| CNBC – World / International | https://www.cnbc.com/id/100727362/device/rss/rss.html | 30 | 28 | non | en-us | marchés mondiaux |
| CNBC – Economy | https://www.cnbc.com/id/20910258/device/rss/rss.html | 30 | 3 | non | en-us | |
| CNBC – Investing | https://www.cnbc.com/id/15839069/device/rss/rss.html | 30 | – | non | en-us | |
| CNBC – Finance | https://www.cnbc.com/id/10000664/device/rss/rss.html | 30 | 2 | non | en-us | |
| CNBC – Energy | https://www.cnbc.com/id/19836768/device/rss/rss.html | 30 | 8 | non | en-us | pétrole et gaz |
| CNBC – Europe / Asia | https://www.cnbc.com/id/19794221/device/rss/rss.html · https://www.cnbc.com/id/19832390/device/rss/rss.html | 30 / 30 | – | non | en-us | |
| MarketWatch – Top stories | https://feeds.content.dowjones.io/public/rss/mw_topstories | 10 | 10 | oui | en-us | (www.marketwatch.com/rss/topstories redirige vers le même) |
| Fortune | https://fortune.com/feed/ | 10 | 10 | oui | en-US | business généraliste |
| Nikkei Asia | https://asia.nikkei.com/rss/feed/nar | 50 | ? | non | en-GB | RDF **sans dates**, mélange de politique ; rubriques business/markets en 404 |
| South China Morning Post – Business | https://www.scmp.com/rss/92/feed | 50 | 17 | oui | en | |
| SCMP – Economy | https://www.scmp.com/rss/318421/feed | 50 | 11 | oui | en | Chine, commerce |
| Economic Times – Markets (Inde) | https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms | 50 | 37 | oui | en | très centré sur l'Inde (actions indiennes) |
| Economic Times – Economy | https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms | 50 | 16 | oui | en | Inde |
| Handelsblatt – Finanzen | https://www.handelsblatt.com/contentexport/feed/finanzen | 20 | 18 | oui (enclosure) | de | |
| Der Spiegel – Wirtschaft | https://www.spiegel.de/wirtschaft/index.rss | 20 | 13 | oui | de | économie grand public |
| El País – Economía | https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada | 42 | 26 | oui | es | |
| Al Jazeera – tout | https://www.aljazeera.com/xml/rss/all.xml | 25 | 25 | non | en | **surtout de la politique et des conflits**, à éviter (le flux économie est en 404) |
| DW – Business | https://rss.dw.com/rdf/rss-en-bus | 20 | ? | non | en | RDF, pas de pubDate, mélange de géopolitique |
| France 24 – Business/Tech (EN) | https://www.france24.com/en/business-tech/rss | 30 | 1 | oui | en | peu fréquent |
| Le Monde – Économie mondiale | https://www.lemonde.fr/economie-mondiale/rss_full.xml | 20 | 1 | oui | fr | |
| Le Monde in English – Economy | https://www.lemonde.fr/en/economy/rss_full.xml | 20 | 8 | oui | en | contient des sujets hors économie |
| Le Figaro – Conjoncture | https://www.lefigaro.fr/rss/figaro_conjoncture.xml | 20 | 11 | oui | fr | macro française |
| OilPrice.com | https://oilprice.com/rss/main | 15 | 15 | non | en | énergie, ton parfois militant, de second rang |
| Réserve fédérale – tous les communiqués | https://www.federalreserve.gov/feeds/press_all.xml | 20 | 0 | non | en | inclut sanctions bancaires |
| Fed – politique monétaire | https://www.federalreserve.gov/feeds/press_monetary.xml | 15 | 0 | non | en | décisions FOMC, rare mais essentiel |
| Fed – discours | https://www.federalreserve.gov/feeds/speeches.xml | 15 | 0 | non | en | |
| BCE – communiqués | https://www.ecb.europa.eu/rss/press.html | 15 | 2 | non | en | communiqués, discours, interviews |
| BCE – statistiques | https://www.ecb.europa.eu/rss/statpress.html | 15 | 0 | non | en | |
| BCE – blog | https://www.ecb.europa.eu/rss/blog.html | 15 | 0 | non | en | |
| Banque d'Angleterre – news | https://www.bankofengland.co.uk/rss/news | 50 | 0 | non | en | |
| BRI (BIS) – communiqués | https://www.bis.org/doclist/all_pressrels.rss | 5 | ? | non | en | `dc:date` seulement |
| BRI – discours de banquiers centraux | https://www.bis.org/doclist/cbspeeches.rss | 50 | ? | non | en | `dc:date` seulement |
| BEA (États-Unis, PIB, revenus) | https://apps.bea.gov/rss/rss.xml | 51 | 0 | non | en | publications officielles |
| OMC (WTO) | https://www.wto.org/library/rss/latest_news_e.xml | 10 | 0 | non | en | |
| EIA – Today in Energy | https://www.eia.gov/rss/todayinenergy.xml | 18 | 0 | non | en | énergie US, analyses |
| The Block | https://www.theblock.co/rss.xml | 20 | 14 | oui | en-US | |
| Decrypt | https://decrypt.co/feed | 38 | 12 | oui | en | |
| Cointelegraph | https://cointelegraph.com/rss | 30 | 16 | oui | en | |

### Ne fonctionnent pas ou à éviter

| Source | URL testée | Résultat |
|---|---|---|
| Wall Street Journal | https://feeds.a.dj.com/rss/RSSMarketsMain.xml (et WSJcomUSBusiness, RSSWorldNews) | 200 mais **figés depuis janvier 2025** : flux morts |
| MarketWatch Market Pulse | https://feeds.content.dowjones.io/public/rss/mw_marketpulse | figé depuis février 2025 |
| Reuters | https://www.reutersagency.com/feed/ (404), feeds.reuters.com (le nom de domaine ne répond plus) | **pas de RSS public** (confirmé) |
| AP | https://apnews.com/hub/business.rss | 403 : **pas de RSS officiel** (feedx.net est un tiers non officiel, figé, à écarter) |
| Bloomberg | – | contrairement à l'idée reçue, **feeds.bloomberg.com fonctionne** (voir plus haut) |
| Les Echos | services.lesechos.fr/rss/* (403), syndication.lesechos.fr (503), www.lesechos.fr/rss (403) | bloqué pour les robots |
| Yahoo Finance | finance.yahoo.com/news/rssindex, /rss/topstories, /news/rss | 404 |
| Business Insider | https://feeds.businessinsider.com/custom/all | 200 mais **Atom** (20 entrées avec image) : illisible par l'analyseur actuel, et généraliste |
| Al Jazeera Economy | /economy/rss.xml, /xml/rss/economy.xml | 404 |
| Nikkei Asia rubriques | /rss/feed/business, /economy, /markets | 404 |
| FMI (IMF) | imf.org/en/News/rss, /Publications/RSS, external/rss/feeds.aspx | 403 (protection anti-robots) |
| OCDE | oecd.org/newsroom/index.xml, /en/about/news.rss | 403 |
| Banque mondiale | worldbank.org/en/news/all?format=rss (renvoie du HTML), feeds.worldbank.org (pas de réponse) | pas de RSS exploitable → utiliser son API (section 3) |
| BLS | https://www.bls.gov/feed/bls_latest.rss | 403 |
| OPEP | opec.org …/rss.xml | 403 |
| Banque de France | banque-france.fr/fr/rss.xml | 403 |
| CoinDesk | https://www.coindesk.com/arc/outboundfeeds/rss/ | 429 répété (protection Vercel) : ne pas contourner |
| Cointelegraph FR | https://fr.cointelegraph.com/rss | 410 (fermé) |
| La Tribune économie | latribune.fr/rss/rubriques/economie.html | 404 (la rubrique bourse déjà utilisée reste OK) |
| UNCTAD, Kitco | unctad.org/rss.xml, kitco.com/rss/news.xml | 404 |

### Entrées prêtes à coller dans FEEDS

Avec le filtre français actuel, ne mettre `'eco'` que sur les flux français. Les flux anglais ci-dessous sont déjà centrés sur la finance, d'où `''`.
Si un filtre `'en'` est ajouté (voir plus haut), l'utiliser pour BBC, Guardian, NYT, CNBC World, SCMP, El País, Spiegel.

```js
  // Marchés (anglais, finance pure)
  ['marches', 'Bourse et marchés', 'https://feeds.bloomberg.com/markets/news.rss', 'Bloomberg', '', 4],
  ['marches', 'Bourse et marchés', 'https://www.ft.com/markets?format=rss', 'Financial Times', '', 4],
  ['marches', 'Bourse et marchés', 'https://feeds.content.dowjones.io/public/rss/mw_topstories', 'MarketWatch', '', 3],
  ['marches', 'Bourse et marchés', 'https://www.cnbc.com/id/100727362/device/rss/rss.html', 'CNBC', '', 3],
  ['marches', 'Bourse et marchés', 'https://www.cnbc.com/id/15839069/device/rss/rss.html', 'CNBC', '', 2],
  ['marches', 'Bourse et marchés', 'https://www.handelsblatt.com/contentexport/feed/finanzen', 'Handelsblatt', '', 2],
  // Cryptos
  ['crypto', 'Cryptos', 'https://www.theblock.co/rss.xml', 'The Block', '', 3],
  ['crypto', 'Cryptos', 'https://decrypt.co/feed', 'Decrypt', '', 3],
  ['crypto', 'Cryptos', 'https://cointelegraph.com/rss', 'Cointelegraph', '', 3],
  // Matières premières
  ['matieres', 'Pétrole, or, matières', 'https://www.ft.com/commodities?format=rss', 'Financial Times', '', 3],
  ['matieres', 'Pétrole, or, matières', 'https://www.cnbc.com/id/19836768/device/rss/rss.html', 'CNBC', '', 3],
  ['matieres', 'Pétrole, or, matières', 'https://www.eia.gov/rss/todayinenergy.xml', 'EIA', '', 2],
  // Économie mondiale : presse
  ['monde', 'Économie mondiale', 'https://feeds.bloomberg.com/economics/news.rss', 'Bloomberg', '', 4],
  ['monde', 'Économie mondiale', 'https://www.ft.com/global-economy?format=rss', 'Financial Times', '', 3],
  ['monde', 'Économie mondiale', 'https://feeds.bbci.co.uk/news/business/rss.xml', 'BBC', '', 3],
  ['monde', 'Économie mondiale', 'https://www.theguardian.com/business/economics/rss', 'The Guardian', '', 3],
  ['monde', 'Économie mondiale', 'https://rss.nytimes.com/services/xml/rss/nyt/Business.xml', 'New York Times', '', 3],
  ['monde', 'Économie mondiale', 'https://www.economist.com/finance-and-economics/rss.xml', 'The Economist', '', 2],
  ['monde', 'Économie mondiale', 'https://www.cnbc.com/id/20910258/device/rss/rss.html', 'CNBC', '', 2],
  ['monde', 'Économie mondiale', 'https://www.scmp.com/rss/318421/feed', 'South China Morning Post', '', 2],
  ['monde', 'Économie mondiale', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada', 'El País', '', 2],
  ['monde', 'Économie mondiale', 'https://www.spiegel.de/wirtschaft/index.rss', 'Der Spiegel', '', 2],
  ['monde', 'Économie mondiale', 'https://www.lemonde.fr/economie-mondiale/rss_full.xml', 'Le Monde', 'eco', 3],
  ['monde', 'Économie mondiale', 'https://www.lefigaro.fr/rss/figaro_conjoncture.xml', 'Le Figaro', 'eco', 3],
  // Économie mondiale : banques centrales et institutions (rares mais de première main)
  ['monde', 'Économie mondiale', 'https://www.federalreserve.gov/feeds/press_monetary.xml', 'Réserve fédérale', '', 2],
  ['monde', 'Économie mondiale', 'https://www.ecb.europa.eu/rss/press.html', 'BCE', '', 2],
  ['monde', 'Économie mondiale', 'https://www.bankofengland.co.uk/rss/news', 'Banque d\'Angleterre', '', 1],
  ['monde', 'Économie mondiale', 'https://www.wto.org/library/rss/latest_news_e.xml', 'OMC', '', 1],
```

Flux surtout politiques ou hors sujet (à éviter ou à filtrer fortement) : Al Jazeera `all.xml`, FT une internationale, CNBC Top News, Nikkei Asia `nar` (sans dates), DW Business, Le Monde in English Economy, Guardian Business (beaucoup de social et de consommation), OilPrice (ton militant).
Flux très régionaux : Economic Times (Inde), SCMP Business (Hong Kong et Chine).

## 2. Réseau social « type Twitter »

**X / Twitter** : pas d'API gratuite sans clé. `https://api.x.com/2/tweets/search/recent?query=fed` répond `401 Unauthorized`. Le site public exige une connexion : pas de solution propre.

**Bluesky, AppView publique** (`https://public.api.bsky.app/xrpc/...`), sans clé :
- `access-control-allow-origin: *` vérifié, `cache-control: public, max-age=30` → utilisable directement depuis la page.
- Appel : `app.bsky.feed.getAuthorFeed?actor=<handle>&limit=10&filter=posts_no_replies`.
  Le texte est dans `feed[].post.record.text`, la date dans `.record.createdAt`. Le lien et l'image sont dans `.post.embed` (`app.bsky.embed.external#view` avec `external.uri`, `title`, `thumb` sur cdn.bsky.app ; Reuters en publie pour chaque post).
- Profil : `app.bsky.actor.getProfile?actor=<handle>` ; `verification.verifiedStatus: "valid"` = compte vérifié par Bluesky.
- Limite : environ 3 000 requêtes par 5 minutes et par adresse IP (limite de Bluesky). Avec un appel par compte et par visite, c'est largement suffisant ; mieux vaut quand même appeler depuis le build (toutes les 5 min).

Comptes officiels vérifiés (pseudo = nom de domaine du média ou vérification Bluesky), qui ont tous publié le 14/12/2026 sauf indication contraire :

| Pseudo | Nom | Abonnés | Vérifié | Dernier post |
|---|---|---|---|---|
| reuters.com | Reuters | 361 k | oui | 14/12 |
| apnews.com | The Associated Press | 370 k | oui | 14/12 |
| afp.com | Agence France-Presse | 116 k | oui | 14/12 |
| bloomberg.com | Bloomberg News | 508 k | oui | 14/12 |
| opinion.bloomberg.com | Bloomberg Opinion | 27 k | oui | 14/12 (opinion, pas information) |
| financialtimes.com | Financial Times | 481 k | oui | 14/12 (`ft.com` n'existe pas) |
| alphaville.ft.com | FT Alphaville | 16 k | oui | 14/12 (marchés) |
| economist.com | The Economist | 174 k | oui | 14/12 |
| wsj.com | The Wall Street Journal | 268 k | oui | 14/12 |
| nytimes.com | The New York Times | 1,36 M | oui | 14/12 (généraliste) |
| theguardian.com | The Guardian | 805 k | oui | 14/12 (généraliste) |
| cnbc.com | CNBC | 65 k | oui | 14/12 |
| marketwatch.com | MarketWatch | 1,9 k | oui | 14/12 |
| fortune.com | Fortune | 25 k | oui | 14/12 |
| businessinsider.com | Business Insider | 104 k | oui | 14/12 |
| axios.com | Axios | 134 k | oui | 14/12 (généraliste) |
| lemonde.fr | Le Monde | 173 k | oui | 14/12 (généraliste) |
| lefigaro.fr | Le Figaro | 21 k | oui | 14/12 (généraliste) |
| lesechosfr.bsky.social | Les Echos | 9,3 k | oui | 14/12 (économie, en français) |
| bfmbusiness.bsky.social | BFM Business | 2,5 k | **non** | 14/12 (paraît officiel, à confirmer) |
| france24.com / rfi.fr | France 24 / RFI | 48 k / 14 k | oui | 14/12 (généralistes) |
| spiegel.de / elpais.com | Der Spiegel / El País | 76 k / 168 k | oui | 14/12 |
| nikkei.com | 日経電子版 (en japonais) | 21 k | oui | 14/12 |
| aljazeera.com | Al Jazeera English | 231 k | oui | 14/12 (surtout politique) |
| federalreserve.gov | Federal Reserve | 8,5 k | oui | 14/12 |
| ecb.europa.eu | European Central Bank | 8 k | oui | 14/12 |
| president.ecb.europa.eu | Christine Lagarde | 4,4 k | oui | 09/12 |
| bundesbank.de | Deutsche Bundesbank | 1,8 k | oui | 14/12 |
| bankofcanada.ca | Bank of Canada | 2,8 k | oui | 14/12 |
| insee.fr | Insee | 12,9 k | oui | 14/12 |
| wto.org | World Trade Organization | 1,6 k | oui | 14/12 |
| decrypt.co | Decrypt | 2,8 k | non (pseudo = domaine) | 14/12 |

À écarter : bankofengland.bsky.social (vérifié mais aucun post récent), oecd-ocde.bsky.social (non vérifié, aucun post récent), banquedefrance-off.bsky.social (dernier post en mars 2025), coindesk.com (26 posts, dernier en janvier 2026), scmp.com (0 post), imf.bsky.social (non vérifié, 353 abonnés : pas officiel), les miroirs « Unofficial », `*.brid.gy` et `handle.invalid`.
Introuvables : ft.com, imf.org, worldbank.org, oecd.org, bis.org, bbc.com / bbc.co.uk, dw.com, theblock.co, cointelegraph.com, Eurostat.
Comptes suspendus : yahoofinance.bsky.social, ftalphaville.bsky.social.

Sélection conseillée pour un fil « marchés » : reuters.com, bloomberg.com, financialtimes.com, wsj.com, economist.com, cnbc.com, apnews.com, afp.com, lesechosfr.bsky.social, federalreserve.gov, ecb.europa.eu. Les comptes généralistes publient beaucoup de politique : il faut leur appliquer le filtre économie.

## 3. API de données sans clé

| API | URL d'exemple | Champs utiles (valeur au test) | Mise à jour | CORS | Limites |
|---|---|---|---|---|---|
| Crypto Fear & Greed (alternative.me) | https://api.alternative.me/fng/?limit=2 | `data[].value` "6", `value_classification` "Extreme Fear", `timestamp`, `time_until_update` | 1 fois par jour | `*` | non annoncée (60/min selon leur doc) |
| CoinGecko global | https://api.coingecko.com/api/v3/global | `total_market_cap.usd` 1,742e12, `market_cap_percentage.btc` 54,0, `.eth` 10,2, `market_cap_change_percentage_24h_usd` −2,97, `updated_at` | quelques minutes | `*` | environ 5 à 30 appels/min sans clé, 429 au-delà ; mieux vaut appeler depuis le build |
| CoinGecko prix simple | https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=eur | `{"bitcoin":{"eur":43569}}` | cache 30 à 60 s | `*` | idem |
| mempool.space (Bitcoin) | https://mempool.space/api/v1/fees/recommended | `fastestFee` 5, `halfHourFee` 4, `hourFee` 3, `economyFee` 2 (sat/vB) | chaque bloc | `*` | limite raisonnable, non chiffrée |
| | https://mempool.space/api/blocks/tip/height | 980176 | chaque bloc | `*` | |
| | https://mempool.space/api/v1/difficulty-adjustment | `progressPercent`, `difficultyChange` +4,8 %, `remainingBlocks` | chaque bloc | `*` | |
| BCE, cours de référence | https://data-api.ecb.europa.eu/service/data/EXR/D.USD+GBP+JPY+CHF+CNY.EUR.SP00.A?lastNObservations=1&format=csvdata&detail=dataonly | CSV : `CURRENCY`, `TIME_PERIOD` 2026-12-14, `OBS_VALUE` (CHF 0,9306, CNY 7,1966…) ; `format=jsondata` existe aussi | jours ouvrés vers 16 h CET | `*` | pas de limite publiée ; réponse en 1 à 2 s |
| BCE, taux directeurs | https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?lastNObservations=1&format=csvdata&detail=dataonly | taux de dépôt 2,5 % (au 14/12/2026) ; taux de refinancement : `FM/B.U2.EUR.4F.KR.MRR_FR.LEV` → 2,65 (depuis le 16/09/2026) | à chaque décision | `*` | |
| BCE, inflation (ancienne série) | `ICP/M.U2.N.000000.4.ANR` | dernière valeur 2025-12 = 1,9 : **série arrêtée** après le changement de méthode HICP de février 2026 | – | `*` | ne plus l'utiliser |
| Eurostat, inflation zone euro (nouvelle base) | https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=1 | JSON-stat : `value["0"]` = 3,7, période 2026-11 (estimation flash) | mensuelle | `*` | pas de clé |
| Trésor US, dette | https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=1 | `tot_pub_debt_out_amt` 40 806 765 587 446 $, `debt_held_public_amt`, `record_date` 2026-12-10 | jours ouvrés | `*` | pas de clé, pas de limite publiée ; avec curl, ajouter `-g` à cause des `[ ]` |
| Trésor US, taux moyens | https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/avg_interest_rates?sort=-record_date&page[size]=20&fields=record_date,security_desc,avg_interest_rate_amt | Bills 4,101 %, Notes 3,451 %… (2026-11-30) | mensuelle | `*` | |
| Trésor US, courbe des taux (CSV) | https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026 | `Date`, `1 Mo` … `10 Yr` 4,88 … `30 Yr` 5,26 (11/12/2026) | quotidienne | **non** → à appeler depuis le build | |
| FRED, export CSV | https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10&cosd=2026-12-01 | `observation_date`, `DGS10` 4,93 (10/12) ; toute série FRED par `id=` | selon la série | **non** → build | pas de clé pour ce CSV (l'API JSON officielle, elle, demande une clé) |
| Banque mondiale | https://api.worldbank.org/v2/country/FRA;USA;CHN;DZA/indicator/NY.GDP.MKTP.KD.ZG?format=json&mrnev=1 | `[meta, [ {country.value, countryiso3code, date "2025", value} ]]` : Chine 4,96, Algérie 3,82… Inflation : `FP.CPI.TOTL.ZG` | annuelle (`lastupdated` 2026-11-11) | `*` | cache 24 h ; une réponse a mis plus de 15 s une fois, prévoir un délai d'attente large |
| Frankfurter (cours de la BCE) | https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,JPY | `{"date":"2026-12-14","rates":{"USD":1.0754,…}}` | jours ouvrés (BCE) | `*` | pas de limite annoncée ; **api.frankfurter.app répond 301 vers api.frankfurter.dev** : utiliser la nouvelle adresse. Pas de DZD (la BCE ne le publie pas) |
| open.er-api.com (ExchangeRate-API, offre gratuite) | https://open.er-api.com/v6/latest/EUR | `rates` pour environ 160 devises (DZD compris), `time_last_update_utc` | 1 fois par jour | `*` | citer la source (conditions d'utilisation) ; limite de débit en cas d'abus |
| DBnomics (agrégateur Eurostat, FMI, OCDE…) | https://api.db.nomics.world/v22/series/Eurostat/prc_hicp_manr/M.RCH_A.CP00.EA20?observations=1&format=json | séries de nombreux organismes, dont le FMI et l'OCDE (dont les sites bloquent les robots) | selon la source | renvoie l'Origin | pas de clé |

**Calendrier économique** : il n'existe pas de calendrier officiel ouvert. `https://nfs.faireconomy.media/ff_calendar_thisweek.json` (export de Forex Factory : `title`, `country`, `date`, `impact`, `forecast`, `previous`) a répondu 200, puis **429 dès le second appel**, et il n'a pas d'en-tête CORS. Il demande donc au plus un appel par heure depuis le build, et c'est une source non officielle. Alternative fiable mais partielle : les flux Fed, BCE et BEA ci-dessus, plus les dates de réunion publiées par la Fed et la BCE.

**GitHub API** (`api.github.com`, sans clé : 60 requêtes/heure, CORS `*`) : rien d'utile pour un site d'économie. À ignorer.
