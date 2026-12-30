// Cryptos en détail : capitalisations, plateformes d'échange, même jeton comparé partout, DeFi, stablecoins,
// dérivés, réseau Bitcoin. Tout sans clé. Écrit crypto.json.
// Usage : node crypto.mjs [dossier=x]      (ALL=1 : refait tous les blocs sans attendre leur échéance)
// Chaque bloc est relevé à part : s'il échoue, celui du fichier précédent reste, avec son propre `at`.
// Test des pannes : FAIL_HOSTS=api.llama.fi,mempool.space node crypto.mjs
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.argv[2] || join(here, 'x'));
const FILE = join(OUT, 'crypto.json');
const NOW = Math.floor(Date.now() / 1000), DAY = 86400, MIN = 60;
const FAIL = (process.env.FAIL_HOSTS || '').split(',').filter(Boolean);
const T0 = Date.now();

// ---------- Outils ----------
const wait = ms => new Promise(r => setTimeout(r, ms));
const num = v => { if (v == null || v === '') return null; const x = +v; return Number.isFinite(x) ? x : null; };
const pos = v => { const x = num(v); return x > 0 ? x : null; };
const rd = (v, n = 5) => (num(v) == null ? null : +(+v).toPrecision(n));
const p1 = v => (num(v) == null ? null : +(+v).toFixed(1));
const pc = v => (num(v) == null ? null : +(+v).toFixed(2));
const pct = (a, b) => (num(a) != null && num(b) > 0 ? (a / b - 1) * 100 : null);
const sum = l => l.reduce((s, x) => s + (num(x) || 0), 0);
const median = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
// horodatage en s, ms, µs ou ns, ou date ISO
const sec = v => { let x = typeof v === 'string' && /[T-]/.test(v) ? Date.parse(v) : num(v); if (!x) return null; while (x > 1e11) x /= 1000; return Math.round(x); };
async function pool(l, n, f) { const q = [...l]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await f(q.shift()); })); }

// Lecture JSON : 15 s au plus (corps compris), un seul nouvel essai ; un refus net (4xx) n'est pas retenté
async function J(url, opt = {}, tries = 2) {
  const host = new URL(url).hostname;
  for (let i = 1; ; i++) {
    try {
      if (FAIL.includes(host)) throw new Error('panne simulée');
      const r = await fetch(url, { ...opt, headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json', ...opt.headers }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; e.fatal = r.status < 500; throw e; }
      return await r.json();
    } catch (e) {
      if (e.fatal || i >= tries) { e.message = host + ' : ' + e.message; throw e; }
      await wait(1000);
    }
  }
}
const must = (l, n, what) => { if (!Array.isArray(l) || l.length < n) throw new Error(what + ' : réponse incomplète (' + (l?.length ?? 'rien') + ')'); return l; };

// CoinGecko sans clé : quelques appels par minute, partagés avec build.mjs. Appels espacés, trois au plus par passage
// (un premier fichier se complète donc en trois passages), et plus aucun dès le premier refus 429.
let cgCalls = 0, cgOff = false, cgQ = Promise.resolve();
function CG(path) {
  const p = cgQ.then(async () => {
    if (cgOff) throw new Error('CoinGecko : limite atteinte, appel suivant abandonné');
    if (cgCalls) await wait(8000);
    cgCalls++;
    try { return await J('https://api.coingecko.com/api/v3/' + path, {}, 1); } catch (e) { if (e.status === 429) cgOff = true; throw e; }
  });
  cgQ = p.catch(() => {});
  return p;
}

let prev = {};
try { prev = JSON.parse(await readFile(FILE, 'utf8')); } catch { /* premier passage */ }
const age = k => (prev[k]?.at ? NOW - prev[k].at : Infinity);

// ---------- Même jeton, toutes les plateformes ----------
const COINS = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'TRX', 'LINK', 'LTC', 'AVAX', 'DOT', 'XLM', 'BCH', 'SUI'];
const isCoin = new Set(COINS);
const ALIAS = { XBT: 'BTC', XDG: 'DOGE', TL: 'TRY' };
const nom = s => { s = String(s).toUpperCase(); return ALIAS[s] || s; };
// Cotations acceptées. Pas de ARS, NGN, EGP… : cours officiel trop loin du cours réel.
const QUOTES = ['USDT', 'USDC', 'USD', 'EUR', 'GBP', 'JPY', 'KRW', 'BRL', 'MXN', 'TRY', 'INR', 'IDR', 'ZAR', 'AUD', 'THB', 'TWD'];
const isQuote = new Set(QUOTES);
const DOLLAR = new Set(['USD', 'USDT', 'USDC']);
// « BTC-USDT », « btc_usdt », « BTCUSDT » → [BTC, USDT] (null si ce n'est pas une paire suivie)
function split(s) {
  s = String(s).toUpperCase();
  let m = s.split(/[-_/]/);
  if (m.length === 1) { const q = [...QUOTES, 'TL'].find(q => s.endsWith(q)); m = q ? [s.slice(0, -q.length), q] : m; }
  if (m.length !== 2) return null;
  const b = nom(m[0]), q = nom(m[1]);
  return isCoin.has(b) && isQuote.has(q) ? [b, q] : null;
}
// Une ligne : paire, dernier prix, achat, vente, volume 24 h (en jetons), heure donnée par la plateforme (ou null)
const R = (pair, p, bid, ask, vol, t) => { const s = split(pair); return s && pos(p) ? { b: s[0], q: s[1], p: +p, bid: pos(bid), ask: pos(ask), vol: num(vol), t: sec(t) } : null; };
const each = (l, f) => must(l, 1, 'cours').map(f).filter(Boolean);
const enc = l => encodeURIComponent(JSON.stringify(l));
async function perCoin(l, f) { // une requête par jeton, quatre à la fois ; un jeton non coté est ignoré
  const out = []; let err;
  await pool(l, 4, async c => { try { const r = await f(c); if (r) out.push(r); } catch (e) { err = e; } });
  if (!out.length) throw err || new Error('aucun cours');
  return out;
}
const bin24 = x => R(x.symbol, x.lastPrice, x.bidPrice, x.askPrice, x.volume);

let extraFx = {}; // USDT/USD et USDC/USD relevés au passage
const noteFx = (who, q, v) => { if (pos(v)) (extraFx[q] ||= []).push(+v); };
const VENUES = {
  'Binance': async () => each(await J('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + enc(COINS.map(c => c + 'USDT'))), bin24),
  'Binance.US': async () => each(await J('https://api.binance.us/api/v3/ticker/24hr'), bin24),
  'Coinbase': async () => {
    const st = await J('https://api.exchange.coinbase.com/products/stats');
    noteFx('Coinbase', 'USDT', st['USDT-USD']?.stats_24hour?.last);
    return perCoin(COINS.filter(c => st[c + '-USD']), async c => { const x = await J(`https://api.exchange.coinbase.com/products/${c}-USD/ticker`); return R(c + '-USD', x.price, x.bid, x.ask, x.volume, x.time); });
  },
  'Kraken': async () => {
    const r = (await J('https://api.kraken.com/0/public/Ticker')).result, out = [];
    noteFx('Kraken', 'USDT', r.USDTZUSD?.c[0]); noteFx('Kraken', 'USDC', r.USDCUSD?.c[0]);
    const code = c => ({ BTC: 'XBT', DOGE: 'XDG' })[c] || c;
    for (const c of COINS) for (const q of ['USD', 'EUR', 'USDT']) {
      const x = r[code(c) + q] || r['X' + code(c) + 'Z' + q];
      if (x) out.push(R(c + '-' + q, x.c[0], x.b[0], x.a[0], x.v[1]));
    }
    return each(out, x => x);
  },
  'Bitstamp': async () => { const l = await J('https://www.bitstamp.net/api/v2/ticker/'); noteFx('Bitstamp', 'USDT', l.find(x => x.pair === 'USDT/USD')?.last); noteFx('Bitstamp', 'USDC', l.find(x => x.pair === 'USDC/USD')?.last); return each(l.filter(x => x.market_type === 'SPOT'), x => R(x.pair, x.last, x.bid, x.ask, x.volume, x.timestamp)); },
  'Gemini': async () => perCoin(['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'LINK', 'LTC', 'AVAX', 'BCH'], async c => { const x = await J('https://api.gemini.com/v1/pubticker/' + c.toLowerCase() + 'usd'); return R(c + '-USD', x.last, x.bid, x.ask, x.volume?.[c], x.volume?.timestamp); }),
  'Bitfinex': async () => each(await J('https://api-pub.bitfinex.com/v2/tickers?symbols=' + COINS.map(c => 't' + (c.length > 3 ? c + ':' : c) + 'USD').join(',') + ',tBCHN:USD'), x => R(x[0].slice(1).replace('BCHN:', 'BCH-').replace(':', '-'), x[7], x[1], x[3], x[8])),
  'OKX': async () => each((await J('https://www.okx.com/api/v5/market/tickers?instType=SPOT')).data, x => R(x.instId, x.last, x.bidPx, x.askPx, x.vol24h, x.ts)),
  'KuCoin': async () => { const d = (await J('https://api.kucoin.com/api/v1/market/allTickers')).data; return each(d.ticker, x => R(x.symbol, x.last, x.buy, x.sell, x.vol, d.time)); },
  'Gate': async () => each(await J('https://api.gateio.ws/api/v4/spot/tickers'), x => R(x.currency_pair, x.last, x.highest_bid, x.lowest_ask, x.base_volume)),
  'HTX': async () => { const d = await J('https://api.huobi.pro/market/tickers'); return each(d.data, x => R(x.symbol, x.close, x.bid, x.ask, x.amount, d.ts)); },
  'MEXC': async () => each(await J('https://api.mexc.com/api/v3/ticker/24hr'), bin24),
  'Crypto.com': async () => each((await J('https://api.crypto.com/exchange/v1/public/get-tickers')).result.data, x => (x.i.includes('_') ? R(x.i, x.a, x.b, x.k, x.v, x.t) : null)),
  'Bitget': async () => each((await J('https://api.bitget.com/api/v2/spot/market/tickers')).data, x => R(x.symbol, x.lastPr, x.bidPr, x.askPr, x.baseVolume, x.ts)),
  'Bybit': async () => each((await J('https://api.bybit.com/v5/market/tickers?category=spot')).result?.list, x => R(x.symbol, x.lastPrice, x.bid1Price, x.ask1Price, x.volume24h)),
  'Bullish': async () => perCoin(['BTC', 'ETH', 'SOL', 'XRP'], async c => { const x = await J(`https://api.exchange.bullish.com/trading-api/v1/markets/${c}USDC/tick`); return R(c + '-USDC', x.last, x.bestBid, x.bestAsk, x.baseVolume, x.lastTradeDatetime); }),
  'BingX': async () => each((await J('https://open-api.bingx.com/openApi/spot/v1/ticker/24hr?timestamp=' + Date.now())).data, x => R(x.symbol, x.lastPrice, x.bidPrice, x.askPrice, x.volume)),
  'XT.COM': async () => each((await J('https://sapi.xt.com/v4/public/ticker?symbols=' + COINS.map(c => c.toLowerCase() + '_usdt').join(','))).result, x => R(x.s, x.c, x.bp, x.ap, x.q, x.t)),
  'Toobit': async () => each(await J('https://api.toobit.com/quote/v1/ticker/24hr'), x => R(x.s, x.c, x.b, x.a, x.v, x.t)),
  'WhiteBIT': async () => each(Object.entries(await J('https://whitebit.com/api/v4/public/ticker')), ([k, x]) => (x.isFrozen ? null : R(k, x.last_price, null, null, x.base_volume))),
  'Poloniex': async () => each(await J('https://api.poloniex.com/markets/ticker24h'), x => R(x.symbol, x.close, x.bid, x.ask, x.quantity, x.closeTime)),
  'Phemex': async () => each((await J('https://api.phemex.com/md/spot/ticker/24hr/all')).result.filter(x => /^s[A-Z]+USDT$/.test(x.symbol)), x => R(x.symbol.slice(1), x.lastEp / 1e8, x.bidEp / 1e8, x.askEp / 1e8, x.turnoverEv / x.lastEp, x.timestamp)),
  'Backpack': async () => each(await J('https://api.backpack.exchange/api/v1/tickers'), x => R(x.symbol, x.lastPrice, null, null, x.volume)),
  'CEX.IO': async () => each(Object.entries((await J('https://trade.cex.io/api/spot/rest-public/get_ticker')).data), ([k, x]) => R(k, x.last, x.bestBid, x.bestAsk, x.volume)),
  'CoinEx': async () => each((await J('https://api.coinex.com/v2/spot/ticker?market=' + COINS.slice(0, 10).map(c => c + 'USDT').join(','))).data, x => R(x.market, x.last, null, null, x.volume)),
  'BitMart': async () => perCoin(COINS, async c => { const x = (await J(`https://api-cloud.bitmart.com/spot/quotation/v3/ticker?symbol=${c}_USDT`)).data; return R(x.symbol, x.last, x.bid_px, x.ask_px, x.v_24h, x.ts); }),
  // Europe
  'Bitvavo': async () => each(await J('https://api.bitvavo.com/v2/ticker/24h'), x => R(x.market, x.last, x.bid, x.ask, x.volume, x.closeTimestamp)),
  'One Trading': async () => each((await J('https://api.onetrading.com/fast/v1/market-ticker')).filter(x => x.type === 'SPOT'), x => R(x.instrument_code, x.last_price, x.highest_bid, x.lowest_ask, x.base_volume)),
  'BtcTurk': async () => each((await J('https://api.btcturk.com/api/v2/ticker')).data, x => R(x.pairNormalized, x.last, x.bid, x.ask, x.volume, x.timestamp)),
  'Paribu': async () => each(Object.entries(await J('https://www.paribu.com/ticker')), ([k, x]) => R(k, x.last, x.highestBid, x.lowestAsk, x.volume)),
  // Asie-Pacifique
  'Upbit': async () => each(await J('https://api.upbit.com/v1/ticker/all?quote_currencies=KRW'), x => R(x.market.slice(4) + '-KRW', x.trade_price, null, null, x.acc_trade_volume_24h, x.trade_timestamp)),
  'Bithumb': async () => { const d = (await J('https://api.bithumb.com/public/ticker/ALL_KRW')).data; return each(COINS.filter(c => d[c]), c => R(c + '-KRW', d[c].closing_price, null, null, d[c].units_traded_24H, d.date)); },
  'Coinone': async () => each((await J('https://api.coinone.co.kr/public/v2/ticker_new/KRW')).tickers, x => R(x.target_currency + '-KRW', x.last, x.best_bids?.[0]?.price, x.best_asks?.[0]?.price, x.target_volume, x.timestamp)),
  'bitFlyer': async () => perCoin(['BTC', 'ETH', 'XRP', 'XLM'], async c => { const x = await J(`https://api.bitflyer.com/v1/ticker?product_code=${c}_JPY`); return x.state === 'RUNNING' ? R(c + '-JPY', x.ltp, x.best_bid, x.best_ask, x.volume_by_product, x.timestamp + 'Z') : null; }),
  'Coincheck': async () => perCoin(['BTC', 'ETH', 'XRP'], async c => { const x = await J(`https://coincheck.com/api/ticker?pair=${c.toLowerCase()}_jpy`); return R(c + '-JPY', x.last, x.bid, x.ask, x.volume, x.timestamp); }),
  'GMO Coin': async () => each((await J('https://api.coin.z.com/public/v1/ticker')).data, x => R(x.symbol + '-JPY', x.last, x.bid, x.ask, x.volume, x.timestamp)), // les « BTC_JPY » (levier) ne passent pas le découpage
  'bitbank': async () => each((await J('https://public.bitbank.cc/tickers_jpy')).data, x => R(x.pair, x.last, x.buy, x.sell, x.vol, x.timestamp)),
  'BTC Markets': async () => each(await J('https://api.btcmarkets.net/v3/markets/tickers?' + COINS.filter(c => !/BNB|TRX/.test(c)).map(c => `marketId=${c}-AUD`).join('&')), x => R(x.marketId, x.lastPrice, x.bestBid, x.bestAsk, x.volume24h, x.timestamp)),
  'Independent Reserve': async () => perCoin(['BTC', 'ETH', 'XRP', 'SOL'], async c => { const x = await J(`https://api.independentreserve.com/Public/GetMarketSummary?primaryCurrencyCode=${c === 'BTC' ? 'xbt' : c.toLowerCase()}&secondaryCurrencyCode=aud`); return R(c + '-AUD', x.LastPrice, x.CurrentHighestBidPrice, x.CurrentLowestOfferPrice, x.DayVolumeXbt, x.CreatedTimestampUtc); }),
  'Indodax': async () => each(Object.entries((await J('https://indodax.com/api/summaries')).tickers), ([k, x]) => R(k, x.last, x.buy, x.sell, x['vol_' + k.split('_')[0]], x.server_time)),
  'Bitkub': async () => each(Object.entries(await J('https://api.bitkub.com/api/market/ticker')), ([k, x]) => (x.isFrozen ? null : R(k.replace(/^THB_(.+)$/, '$1-THB'), x.last, x.highestBid, x.lowestAsk, x.baseVolume))),
  'MAX': async () => each(await J('https://max-api.maicoin.com/api/v3/tickers?' + ['btc', 'eth', 'sol', 'xrp', 'doge'].map(c => `markets[]=${c}twd`).join('&')), x => R(x.market, x.last, x.buy, x.sell, x.vol, x.at)),
  'WazirX': async () => each(await J('https://api.wazirx.com/sapi/v1/tickers/24hr'), x => R(x.symbol, x.lastPrice, x.bidPrice, x.askPrice, x.volume, x.at)),
  // CoinDCX : seulement les paires en roupies (ses paires en USDT recopient le carnet et le volume de Binance) ; volume donné en roupies
  'CoinDCX': async () => each((await J('https://api.coindcx.com/exchange/ticker')).filter(x => x.market.endsWith('INR')), x => R(x.market, x.last_price, x.bid, x.ask, x.volume / x.last_price, x.timestamp)),
  // Amérique latine, Afrique
  'Bitso': async () => each((await J('https://api.bitso.com/v3/ticker/')).payload, x => R(x.book, x.last, x.bid, x.ask, x.volume)),
  'Mercado Bitcoin': async () => each(await J('https://api.mercadobitcoin.net/api/v4/tickers?symbols=' + COINS.map(c => c + '-BRL').join(',')), x => R(x.pair, x.last, x.buy, x.sell, x.vol, x.date)),
  'Luno': async () => each((await J('https://api.luno.com/api/1/tickers')).tickers.filter(x => x.status === 'ACTIVE'), x => R(x.pair, x.last_trade, x.bid, x.ask, x.rolling_24_hour_volume, x.timestamp)),
  'VALR': async () => each(await J('https://api.valr.com/v1/public/marketsummary'), x => R(x.currencyPair, x.lastTradedPrice, x.bidPrice, x.askPrice, x.baseVolume, x.created)),
};

// Valeur en dollars d'une unité de chaque devise. D'abord data.json (relevé juste avant, 4 jours au plus : week-end),
// puis les taux publics de Coinbase pour ce qui manque.
async function fxRates() {
  const fx = { USD: 1 };
  for (const f of [process.env.DATA_FILE, join(OUT, '..', 'data.json'), join(here, 'site', 'data.json'), join(here, 'data.json'), join(here, 'prev.json')].filter(Boolean)) {
    try {
      for (const a of JSON.parse(await readFile(f, 'utf8')).assets) {
        if (a.cat !== 'devise' || !(a.price > 0) || a.stale || NOW - a.t > 4 * DAY) continue;
        let m;
        if ((m = /^USD([A-Z]{3})=X$/.exec(a.id))) fx[m[1]] ??= 1 / a.price;
        else if ((m = /^([A-Z]{3})USD=X$/.exec(a.id))) fx[m[1]] ??= a.price;
      }
    } catch { /* fichier absent */ }
  }
  if (QUOTES.some(q => !DOLLAR.has(q) && !fx[q])) {
    try { const r = (await J('https://api.coinbase.com/v2/exchange-rates?currency=USD')).data.rates; for (const q of QUOTES) if (!DOLLAR.has(q) && pos(r[q])) fx[q] ??= 1 / r[q]; } catch (e) { console.error('Taux de change :', e.message); }
  }
  return fx;
}

async function cross() {
  extraFx = {};
  const got = {}, ko = [];
  const [fx] = await Promise.all([fxRates(), ...Object.entries(VENUES).map(async ([v, f]) => { try { got[v] = await f(); } catch (e) { ko.push(v + ' (' + e.message + ')'); } })]);
  // USDT et USDC valent rarement 1 $ pile : médiane de leurs cours en dollars ; sans cours relevé, on reprend le précédent
  for (const q of ['USDT', 'USDC']) { const v = median(extraFx[q] || []) ?? prev.cross?.fx?.[q]; if (v > 0.9 && v < 1.1) fx[q] = v; }
  if (Object.keys(got).length < 8) throw new Error('trop peu de plateformes : ' + ko.join(', '));
  const out = { at: NOW, n: 0, fx: {}, seen: {} }, spread = {}, prem = {};
  for (const v of Object.keys(got)) out.seen[v] = NOW;
  for (const c of COINS) {
    const rows = [];
    for (const [v, l] of Object.entries(got)) {
      // la paire la plus échangée de la plateforme, volume ramené en dollars
      const best = l.filter(x => x.b === c && fx[x.q]).map(x => ({ ...x, k: fx[x.q], usd: (x.vol || 0) * x.p * fx[x.q] })).sort((a, b) => b.usd - a.usd)[0];
      if (!best) continue;
      const { k } = best, okBook = best.bid && best.ask && best.ask >= best.bid;
      rows.push({ v, q: best.q, p: best.p * k, raw: best.p, bid: okBook ? best.bid * k : null, ask: okBook ? best.ask * k : null, vol: best.vol == null ? null : best.usd, t: best.t });
    }
    // médiane des marchés fournis en dollars : sert de repère
    const mid = r => (r.bid ? (r.bid + r.ask) / 2 : r.p);
    const ref = median(rows.filter(r => DOLLAR.has(r.q) && r.vol > 1e6).map(mid)) ?? median(rows.map(mid));
    if (!ref) continue;
    for (const r of rows) {
      const d = Math.abs(mid(r) / ref - 1);
      r.x = d > 0.15 ? 'drop'                                        // autre jeton du même nom, ou cours mort
        : r.t && NOW - r.t > 15 * MIN ? 'old'                        // cours figé
        : !(r.vol >= 250000) ? 'thin'                                // marché trop mince (moins de 250 000 $ par jour)
        : r.bid && r.ask / r.bid - 1 > 0.005 ? 'wide'                // carnet trop large
        : DOLLAR.has(r.q) && d > 0.01 ? 'off' : null;                // écart de plus de 1 % en dollars : erreur probable
    }
    // sous 100 000 $ par jour, le cours ne veut plus rien dire : ligne retirée
    const keep = rows.filter(r => r.x !== 'drop' && r.vol >= 100000 && !(r.t && NOW - r.t > DAY));
    // plateforme muette cette fois : ses lignes d'il y a moins de 30 min restent, marquées « old » (hors écart)
    for (const r of prev.cross?.[c] || []) {
      const seen = prev.cross.seen?.[r.v];
      if (got[r.v] || !VENUES[r.v] || !(NOW - seen < 30 * MIN)) continue;
      out.seen[r.v] = seen; keep.push({ q: r.pair.split('-')[1], ...r, x: 'old', old: 1 });
    }
    const good = keep.filter(r => !r.x && DOLLAR.has(r.q)).sort((a, b) => mid(a) - mid(b));
    if (good.length >= 3) {
      const lo = good[0], hi = good[good.length - 1];
      spread[c] = { pct: +((mid(hi) / mid(lo) - 1) * 100).toFixed(3), lo: lo.v, hi: hi.v, min: rd(mid(lo), 7), max: rd(mid(hi), 7), med: rd(median(good.map(mid)), 7), n: good.length };
    }
    // écart local : prix dans la devise du pays, converti, face au cours en dollars (ex. prime coréenne)
    const loc = {};
    for (const r of keep) if (!r.x && !DOLLAR.has(r.q)) (loc[r.q] ||= []).push(mid(r));
    for (const [q, l] of Object.entries(loc)) if (l.length && ref) (prem[c] ||= {})[q] = +((median(l) / ref - 1) * 100).toFixed(2);
    out[c] = keep.sort((a, b) => (b.vol || 0) - (a.vol || 0)).map(r => {
      if (r.old) { const { q, old, ...o } = r; return o; }
      const o = { v: r.v, pair: c + '-' + r.q, p: rd(r.p, 6), ...(r.bid ? { bid: rd(r.bid, 6), ask: rd(r.ask, 6) } : {}), vol: rd(r.vol, 3) };
      if (r.t) o.t = r.t; // t, bid, ask absents : la plateforme ne les donne pas
      if (!DOLLAR.has(r.q)) o.raw = rd(r.raw, 7);
      if (r.x) o.x = r.x;
      return o;
    });
  }
  if (!spread.BTC) throw new Error('pas assez de cours fiables');
  out.n = Object.keys(out.seen).length;
  for (const q of QUOTES) if (fx[q]) out.fx[q] = rd(fx[q], 8);
  if (ko.length) console.error('Plateformes muettes : ' + ko.join(' ; '));
  return { ...out, spread, prem };
}

// ---------- Capitalisations ----------
const WRAP = /wrapped|staked|bridged|restaked|liquid staking|\bpeg(ged)?\b|binance-peg|weth|wbtc|cbbtc|steth|eeth|ezeth|reth\b|jitosol|jupsol|msol\b|bnsol|lbtc|solvbtc|syrup|fbtc|tbtc|cleth|meth\b|rseth|khype/i;
const FIAT = /heloc|treasury|\bfund\b|buidl|usyc|\busty\b|tokenized|xstock|\bgold\b|paxg|xaut|yield|janus/i;
const IMG = 'https://coin-images.coingecko.com/coins/images/';
// k : 'stable' (stablecoin), 'wrap' (jeton enveloppé ou mis en jeu : compté deux fois dans un total), 'rwa' (fonds, or, titres)
function kind(c, stables) {
  const s = c.id + ' ' + c.name, p = c.current_price;
  if (WRAP.test(s)) return 'wrap';
  if (stables.has(c.id) || (/usd|eur|dai\b/i.test(c.id + c.symbol) && p > 0.85 && p < 1.25 && Math.abs(c.price_change_percentage_30d_in_currency ?? 0) < 4)) return 'stable';
  return FIAT.test(s) ? 'rwa' : null;
}
let stableIds = new Set((prev.coins?.list || []).filter(c => c.k === 'stable').map(c => c.id));
async function coins() {
  try {
    const l = must(await CG('coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=1h,24h,7d,30d,1y'), 200, 'CoinGecko');
    await stablesP.catch(() => {}); // la liste des stablecoins sert à les marquer
    const list = l.filter(c => pos(c.current_price)).map(c => {
      const o = {
        id: c.id, sym: c.symbol.toUpperCase(), name: c.name, rank: c.market_cap_rank, img: c.image?.startsWith(IMG) ? c.image.slice(IMG.length).replace('/large/', '/small/').replace(/\?.*$/, '') : null,
        p: rd(c.current_price, 6), c1: pc(c.price_change_percentage_1h_in_currency), c24: pc(c.price_change_percentage_24h_in_currency), c7: p1(c.price_change_percentage_7d_in_currency),
        c30: p1(c.price_change_percentage_30d_in_currency), c1y: p1(c.price_change_percentage_1y_in_currency), mcap: rd(c.market_cap), vol: rd(c.total_volume),
        sup: rd(c.circulating_supply, 4), max: rd(c.max_supply, 4), ath: rd(c.ath), athd: c.ath_date?.slice(0, 10) ?? null, athp: p1(c.ath_change_percentage),
      };
      const k = kind(c, stableIds); if (k) o.k = k;
      for (const z of ['img', 'max', 'c1y']) if (o[z] == null) delete o[z]; // absents plutôt que null : fichier plus léger
      return o;
    });
    return { at: NOW, imgBase: IMG, list };
  } catch (e) {
    // secours : CoinLore rafraîchit les prix des jetons déjà connus (même code, prix proche), si le bloc a plus de 30 min
    if (!prev.coins?.list || age('coins') < 30 * MIN) throw e;
    console.error('CoinGecko :', e.message, '→ secours CoinLore');
    const m = new Map();
    for (const s of [0, 100, 200]) for (const x of must((await J('https://api.coinlore.net/api/tickers/?start=' + s + '&limit=100')).data, 50, 'CoinLore')) if (!m.has(x.symbol)) m.set(x.symbol, x);
    let n = 0;
    const list = prev.coins.list.map(c => {
      const x = m.get(c.sym), p = pos(x?.price_usd);
      if (!p || Math.abs(p / c.p - 1) > 0.2) return c;
      n++;
      return { ...c, p: rd(p, 6), c1: pc(x.percent_change_1h), c24: pc(x.percent_change_24h), c7: pc(x.percent_change_7d), mcap: rd(x.market_cap_usd), vol: rd(x.volume24), athp: pc(pct(p, c.ath)) };
    });
    if (n < 60) throw e;
    return { ...prev.coins, list, fb: 1, at: NOW };
  }
}
async function global() {
  const o = { at: NOW, mcap: null, mcap24: null, vol: null, btcd: null, ethd: null, stable: null, active: null, defi: null };
  try {
    const g = (await CG('global')).data;
    Object.assign(o, { mcap: rd(g.total_market_cap.usd), vol: rd(g.total_volume.usd), btcd: pc(g.market_cap_percentage.btc), ethd: pc(g.market_cap_percentage.eth), active: g.active_cryptocurrencies });
  } catch (e) {
    if (age('global') < 30 * MIN) throw e;
    const g = (await J('https://api.coinlore.net/api/global/'))[0];
    Object.assign(o, { mcap: rd(g.total_mcap), vol: rd(g.total_volume), btcd: pc(g.btc_d), ethd: pc(g.eth_d), active: prev.global?.active ?? null, fb: 1 });
  }
  if (!(o.mcap > 1e11 && o.btcd > 20 && o.btcd < 90)) throw new Error('chiffres globaux hors de tout ordre de grandeur');
  // Variation 24 h du total : calculée sur les 250 premières (hors jetons enveloppés). Celle que publie CoinGecko saute
  // quand un jeton entre dans le total ou en sort (vu : -1,8 % un jour où toutes les grandes montaient).
  const cs = await coinsP.catch(() => prev.coins), l = (cs?.list || []).filter(c => c.mcap && c.c24 != null && c.k !== 'wrap' && c.c24 > -99);
  if (l.length > 100) o.mcap24 = pc(pct(sum(l.map(c => c.mcap)), sum(l.map(c => c.mcap / (1 + c.c24 / 100)))));
  o.stable = (await stablesP.catch(() => prev.stables))?.total ?? null;
  o.defi = (await defiP.catch(() => prev.defi))?.tvl ?? null;
  return o;
}

// Pays donné en anglais → code à deux lettres (le nom affiché vient d'Intl dans la page)
const ISO2 = (() => {
  const dn = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' }), m = new Map();
  for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) { const c = String.fromCharCode(a, b); let n; try { n = dn.of(c); } catch { /* code non attribué */ } if (n && !m.has(n.toLowerCase())) m.set(n.toLowerCase(), c); }
  for (const [n, c] of Object.entries({ 'hong kong': 'HK', 'turkey': 'TR', 'czech republic': 'CZ', 'british virgin islands': 'VG', 'saint vincent and the grenadines': 'VC', 'saint kitts and nevis': 'KN', 'bahamas, the': 'BS', 'macau': 'MO', 'uk': 'GB', 'usa': 'US', 'virgin islands (british)': 'VG', 'swiss': 'CH', 'türkiye': 'TR' })) m.set(n, c);
  return n => m.get(String(n || '').trim().toLowerCase()) ?? null;
})();
async function venues() {
  const l = must(await CG('exchanges?per_page=100&page=1'), 40, 'CoinGecko');
  const cs = await coinsP.catch(() => prev.coins), btc = cs?.list?.find(c => c.id === 'bitcoin')?.p;
  if (!btc) throw new Error('prix du bitcoin absent');
  const list = l.filter(x => pos(x.trade_volume_24h_btc)).slice(0, 60).map(x => ({
    id: x.id, name: x.name, country: ISO2(x.country), year: x.year_established || null, vol24: rd(x.trade_volume_24h_btc * btc), trust: x.trust_score ?? null, url: /^https:\/\/[^\s"'<>]+$/.test(x.url || '') ? x.url : null,
  })).sort((a, b) => b.vol24 - a.vol24);
  return { at: NOW, list };
}
async function trend() {
  const l = must((await CG('search/trending')).coins, 5, 'CoinGecko');
  return { at: NOW, list: l.map(({ item: x }) => ({ id: x.id, sym: x.symbol.toUpperCase(), name: x.name, rank: x.market_cap_rank ?? null, p: rd(x.data?.price, 6), c24: pc(x.data?.price_change_percentage_24h?.usd) })) };
}
// Familles suivies (un jeton peut être dans plusieurs : ne pas additionner). Noms : en fr es pt de it ar zh ja
const LG = ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja'];
const CATS = {
  'layer-1': 'Layer 1|Couche 1|Capa 1|Camada 1|Layer 1|Layer 1|الطبقة الأولى|第一层网络|レイヤー1',
  'layer-2': 'Layer 2|Couche 2|Capa 2|Camada 2|Layer 2|Layer 2|الطبقة الثانية|第二层网络|レイヤー2',
  'proof-of-work-pow': 'Proof of work|Preuve de travail|Prueba de trabajo|Prova de trabalho|Proof of Work|Proof of work|إثبات العمل|工作量证明|プルーフ・オブ・ワーク',
  'proof-of-stake-pos': 'Proof of stake|Preuve d’enjeu|Prueba de participación|Prova de participação|Proof of Stake|Proof of stake|إثبات الحصة|权益证明|プルーフ・オブ・ステーク',
  'stablecoins': 'Stablecoins|Stablecoins|Stablecoins|Stablecoins|Stablecoins|Stablecoin|العملات المستقرة|稳定币|ステーブルコイン',
  'decentralized-finance-defi': 'DeFi|DeFi|DeFi|DeFi|DeFi|DeFi|التمويل اللامركزي|去中心化金融|DeFi',
  'decentralized-exchange': 'Decentralised exchanges|Plateformes décentralisées|Exchanges descentralizados|Corretoras descentralizadas|Dezentrale Börsen|Exchange decentralizzati|منصات لامركزية|去中心化交易所|分散型取引所',
  'decentralized-perpetuals': 'Decentralised perpetuals|Perpétuels décentralisés|Perpetuos descentralizados|Perpétuos descentralizados|Dezentrale Perpetuals|Perpetual decentralizzati|عقود دائمة لامركزية|去中心化永续合约|分散型無期限先物',
  'centralized-exchange-token-cex': 'Exchange tokens|Jetons de plateformes|Tokens de exchanges|Tokens de corretoras|Börsen-Token|Token degli exchange|رموز المنصات|交易所代币|取引所トークン',
  'lending-borrowing': 'Lending|Prêt et emprunt|Préstamos|Empréstimos|Kreditvergabe|Prestiti|الإقراض والاقتراض|借贷|レンディング',
  'liquid-staking-tokens': 'Liquid staking tokens|Jetons de staking liquide|Tokens de staking líquido|Tokens de staking líquido|Liquid-Staking-Token|Token di liquid staking|رموز التخزين السائل|流动性质押代币|リキッドステーキングトークン',
  'meme-token': 'Memecoins|Memecoins|Memecoins|Memecoins|Memecoins|Memecoin|عملات الميم|迷因币|ミームコイン',
  'artificial-intelligence': 'Artificial intelligence|Intelligence artificielle|Inteligencia artificial|Inteligência artificial|Künstliche Intelligenz|Intelligenza artificiale|الذكاء الاصطناعي|人工智能|人工知能',
  'ai-agents': 'AI agents|Agents IA|Agentes de IA|Agentes de IA|KI-Agenten|Agenti IA|وكلاء الذكاء الاصطناعي|AI代理|AIエージェント',
  'real-world-assets-rwa': 'Real-world assets|Actifs réels tokenisés|Activos del mundo real|Ativos do mundo real|Reale Vermögenswerte|Asset del mondo reale|الأصول الحقيقية|现实世界资产|現実資産（RWA）',
  'tokenized-gold': 'Tokenised gold|Or tokenisé|Oro tokenizado|Ouro tokenizado|Tokenisiertes Gold|Oro tokenizzato|الذهب المرمّز|代币化黄金|トークン化ゴールド',
  'tokenized-stock': 'Tokenised stocks|Actions tokenisées|Acciones tokenizadas|Ações tokenizadas|Tokenisierte Aktien|Azioni tokenizzate|الأسهم المرمّزة|代币化股票|トークン化株式',
  'privacy-coins': 'Privacy coins|Cryptos de confidentialité|Monedas de privacidad|Moedas de privacidade|Privacy Coins|Privacy coin|عملات الخصوصية|隐私币|プライバシーコイン',
  'zero-knowledge-zk': 'Zero-knowledge|Preuves à divulgation nulle|Conocimiento cero|Conhecimento zero|Zero-Knowledge|Zero-knowledge|المعرفة الصفرية|零知识证明|ゼロ知識証明',
  'infrastructure': 'Infrastructure|Infrastructure|Infraestructura|Infraestrutura|Infrastruktur|Infrastrutture|البنية التحتية|基础设施|インフラ',
  'oracle': 'Oracles|Oracles|Oráculos|Oráculos|Orakel|Oracoli|الأوراكل|预言机|オラクル',
  'depin': 'Physical infrastructure (DePIN)|Infrastructures physiques (DePIN)|Infraestructura física (DePIN)|Infraestrutura física (DePIN)|Physische Infrastruktur (DePIN)|Infrastrutture fisiche (DePIN)|البنية المادية (DePIN)|去中心化物理基础设施|物理インフラ（DePIN）',
  'storage': 'Storage|Stockage|Almacenamiento|Armazenamento|Datenspeicher|Archiviazione|التخزين|存储|ストレージ',
  'gaming': 'Gaming|Jeux|Videojuegos|Jogos|Gaming|Videogiochi|الألعاب|游戏|ゲーム',
  'metaverse': 'Metaverse|Métavers|Metaverso|Metaverso|Metaverse|Metaverso|الميتافيرس|元宇宙|メタバース',
  'non-fungible-tokens-nft': 'NFT|NFT|NFT|NFT|NFT|NFT|الرموز غير القابلة للاستبدال|非同质化代币|NFT',
};
async function cats() {
  const l = must(await CG('coins/categories'), 100, 'CoinGecko');
  const list = l.filter(x => CATS[x.id] && x.market_cap > 2e8).map(x => ({ id: x.id, mcap: rd(x.market_cap), c24: pc(x.market_cap_change_24h), vol: rd(x.volume_24h), top: (x.top_3_coins_id || []).slice(0, 3) })).sort((a, b) => b.mcap - a.mcap);
  return { at: NOW, list: must(list, 10, 'catégories') };
}

// ---------- DeFi (DefiLlama) ----------
const LL = 'https://api.llama.fi/';
// Noms des maisons dont les sous-protocoles n'ont pas de début commun
const PARENT = { sun: 'SUN', 'rocketswap-anubis': 'RocketSwap', pancakeswap: 'PancakeSwap', maker: 'Sky', 'maple-finance': 'Maple', 'ether-fi': 'ether.fi', astherus: 'Aster', pump: 'Pump', justlend: 'JustLend', 'jupiter': 'Jupiter', 'quickswap': 'QuickSwap', 'dydx': 'dYdX', 'gmx': 'GMX', 'dodo': 'DODO', 'sushi': 'Sushi', 'trader-joe': 'LFJ', 'aerodrome': 'Aero' };
const clean = n => n.replace(/\s+(V\d+(\.\d+)?|AMM|DEX|CLMM|CPMM|DLMM|DAMM)\b.*$/i, '').trim() || n;
// Regroupe Aave V3, Aave V4… sous une seule maison
function group(l) {
  const m = new Map();
  for (const x of l) { const k = x.parentProtocol || x.name; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m].map(([k, g]) => {
    const slug = k.startsWith('parent#') ? k.slice(7) : null;
    let name = slug && PARENT[slug];
    if (!name && g.length > 1) { const w = g.map(x => clean(x.name).split(' ')), p = []; for (let i = 0; w[0][i] && w.every(a => a[i] === w[0][i]); i++) p.push(w[0][i]); name = p.join(' '); }
    if (!name) name = slug && g.length > 1 ? slug.split('-').filter(s => !/^(finance|foundation|dao|protocol)$/.test(s)).map(s => s[0].toUpperCase() + s.slice(1)).join(' ') : slug ? clean(g[0].name) : g[0].name;
    return { name, g };
  });
}
// Catégories écartées du classement : dépôts chez les plateformes centralisées (CEX), ponts et réserves de chaînes,
// et gérants qui placent dans d'autres protocoles (mêmes fonds comptés deux fois).
const NOTVL = new Set(['CEX', 'Chain', 'Bridge', 'Canonical Bridge', 'Bridge Aggregator', 'Cross Chain Bridge', 'Risk Curators', 'Onchain Capital Allocator', 'Staking Pool', 'CDP Manager', 'Managed Token Pools', 'Treasury Manager', 'Bridge Aggregators', 'Yield Aggregator Manager']);
const DCATS = {
  'Liquid Staking': 'Liquid staking|Staking liquide|Staking líquido|Staking líquido|Liquid Staking|Liquid staking|التخزين السائل|流动性质押|リキッドステーキング',
  'Lending': CATS['lending-borrowing'], 'Dexs': CATS['decentralized-exchange'],
  'Restaking': 'Restaking|Restaking|Restaking|Restaking|Restaking|Restaking|إعادة التخزين|再质押|リステーキング',
  'Liquid Restaking': 'Liquid restaking|Restaking liquide|Restaking líquido|Restaking líquido|Liquid Restaking|Liquid restaking|إعادة التخزين السائل|流动性再质押|リキッドリステーキング',
  'CDP': 'Collateralised stablecoins|Stablecoins adossés à des dépôts|Stablecoins con garantía|Stablecoins com garantia|Besicherte Stablecoins|Stablecoin garantite|عملات مستقرة مضمونة|抵押稳定币|担保型ステーブルコイン',
  'Basis Trading': 'Basis trading|Arbitrage de base|Arbitraje de base|Arbitragem de base|Basis-Handel|Basis trading|تداول الأساس|基差交易|ベーシス取引',
  'Yield': 'Yield|Rendement|Rendimiento|Rendimento|Rendite|Rendimento|العائد|收益|利回り',
  'Yield Aggregator': 'Yield aggregators|Agrégateurs de rendement|Agregadores de rendimiento|Agregadores de rendimento|Rendite-Aggregatoren|Aggregatori di rendimento|مجمّعات العائد|收益聚合器|利回りアグリゲーター',
  'RWA': CATS['real-world-assets-rwa'],
  'Derivatives': 'Derivatives|Produits dérivés|Derivados|Derivativos|Derivate|Derivati|المشتقات|衍生品|デリバティブ',
  'Stablecoin Issuer': 'Stablecoin issuers|Émetteurs de stablecoins|Emisores de stablecoins|Emissores de stablecoins|Stablecoin-Emittenten|Emittenti di stablecoin|مُصدرو العملات المستقرة|稳定币发行方|ステーブルコイン発行体',
  'Prediction Market': 'Prediction markets|Marchés de prédiction|Mercados de predicción|Mercados de previsão|Prognosemärkte|Mercati predittivi|أسواق التوقعات|预测市场|予測市場',
  'Launchpad': 'Token launchpads|Lancement de jetons|Lanzamiento de tokens|Lançamento de tokens|Token-Launchpads|Lancio di token|إطلاق الرموز|代币发行平台|ローンチパッド',
  'NFT Marketplace': 'NFT marketplaces|Places de marché NFT|Mercados de NFT|Mercados de NFT|NFT-Marktplätze|Marketplace NFT|أسواق NFT|NFT市场|NFTマーケット',
  'Chain': 'Blockchains|Blockchains|Blockchains|Blockchains|Blockchains|Blockchain|سلاسل الكتل|区块链|ブロックチェーン',
  'Staking Pool': 'Staking pools|Pools de staking|Pools de staking|Pools de staking|Staking-Pools|Pool di staking|مجمّعات التخزين|质押池|ステーキングプール',
  'Bridge': 'Bridges|Ponts entre chaînes|Puentes entre cadenas|Pontes entre redes|Bridges|Bridge|جسور بين السلاسل|跨链桥|ブリッジ',
  'Privacy': 'Privacy|Confidentialité|Privacidad|Privacidade|Privatsphäre|Privacy|الخصوصية|隐私|プライバシー',
  'OTC Marketplace': 'Over-the-counter markets|Marchés de gré à gré|Mercados extrabursátiles|Mercados de balcão|Außerbörslicher Handel|Mercati over-the-counter|أسواق خارج المنصات|场外市场|店頭市場',
  'Block Builders': 'Block builders|Constructeurs de blocs|Constructores de bloques|Construtores de blocos|Block-Builder|Costruttori di blocchi|بناة الكتل|区块构建者|ブロックビルダー',
};
async function defi() {
  const [ch, pr, hi] = await Promise.all([J(LL + 'v2/chains'), J(LL + 'protocols'), J(LL + 'v2/historicalChainTvl')]);
  must(ch, 100, 'chaînes'); must(pr, 1000, 'protocoles'); must(hi, 400, 'historique');
  // Total = somme des chaînes (déjà hors staking liquide et doubles comptes), comme l'historique
  const tvl = sum(ch.map(c => c.tvl)), day = t => hi.findLast(x => x.date <= t)?.tvl;
  if (!(tvl > 1e9) || Math.abs(tvl / hi.at(-1).tvl - 1) > 0.3) throw new Error('total DeFi incohérent');
  const top = ch.filter(c => pos(c.tvl)).sort((a, b) => b.tvl - a.tvl).slice(0, 25), chains = [];
  await pool(top, 5, async c => {
    let c1 = null, c7 = null;
    try { const h = await J(LL + 'v2/historicalChainTvl/' + encodeURIComponent(c.name)), v = t => { const x = h.findLast(x => x.date <= t); return x && t - x.date < 2 * DAY ? x.tvl : null; }; c1 = pct(c.tvl, v(NOW - DAY)); c7 = pct(c.tvl, v(NOW - 7 * DAY)); } catch { /* variation absente */ }
    chains.push({ name: c.name, sym: c.tokenSymbol || null, tvl: rd(c.tvl), c1: pc(c1), c7: pc(c7) });
  });
  chains.sort((a, b) => b.tvl - a.tvl);
  const was = (x, k) => (num(x[k]) != null && x[k] > -100 ? x.tvl / (1 + x[k] / 100) : null);
  const chg = (g, k) => { const w = g.map(x => was(x, k)); return w.some(v => v == null) && sum(g.filter((x, i) => w[i] == null).map(x => x.tvl)) > 0.05 * sum(g.map(x => x.tvl)) ? null : pct(sum(g.filter((x, i) => w[i] != null).map(x => x.tvl)), sum(w)); };
  const protocols = group(pr.filter(x => pos(x.tvl) && !NOTVL.has(x.category))).map(({ name, g }) => {
    g.sort((a, b) => b.tvl - a.tvl);
    const cs = new Set(g.flatMap(x => x.chains || []));
    return { name, cat: g[0].category, chain: cs.size === 1 ? [...cs][0] : null, nch: cs.size, tvl: rd(sum(g.map(x => x.tvl))), c1: pc(chg(g, 'change_1d')), c7: pc(chg(g, 'change_7d')), mcap: rd(Math.max(...g.map(x => num(x.mcap) || 0)) || null) };
  }).sort((a, b) => b.tvl - a.tvl).slice(0, 50);
  const hist = hi.slice(-365).filter((x, i, l) => (l.length - 1 - i) % 4 === 0).map(x => [x.date, rd(x.tvl, 4)]);
  return { at: NOW, tvl: rd(tvl), tvl24: pc(pct(tvl, day(NOW - DAY))), chains, protocols, hist };
}
async function stables() {
  const [d, h] = await Promise.all([J('https://stablecoins.llama.fi/stablecoins?includePrices=true'), J('https://stablecoins.llama.fi/stablecoincharts/all')]);
  const l = must(d.peggedAssets, 50, 'stablecoins');
  stableIds = new Set(l.map(x => x.gecko_id).filter(Boolean));
  const cur = h.slice(-400).map(x => [+x.date, sum(Object.values(x.totalCirculatingUSD))]);
  const rows = l.map(x => {
    const v = o => num(o?.[x.pegType]), c = v(x.circulating), p = pos(x.price);
    // pas de prix = pas de valeur en dollars (jamais supposée) : ligne absente de la liste et du total
    const val = p ? c * p : null, was = o => (p && v(o) != null ? v(o) * p : val);
    return { name: x.name, sym: x.symbol, mcap: rd(val), w7: was(x.circulatingPrevWeek), w30: was(x.circulatingPrevMonth), c7: pc(pct(c, v(x.circulatingPrevWeek))), c30: pc(pct(c, v(x.circulatingPrevMonth))), p: rd(p), peg: x.pegType.replace('pegged', '')};
  }).filter(x => x.mcap > 0).sort((a, b) => b.mcap - a.mcap);
  const total = sum(rows.map(x => x.mcap));
  if (Math.abs(total / cur.at(-1)[1] - 1) > 0.1) throw new Error('total des stablecoins incohérent');
  return { at: NOW, total: rd(total), c7: pc(pct(total, sum(rows.map(x => x.w7)))), c30: pc(pct(total, sum(rows.map(x => x.w30)))), list: rows.slice(0, 25).map(({ w7, w30, ...x }) => x), hist: cur.slice(-365).filter((x, i, a) => (a.length - 1 - i) % 4 === 0).map(x => [x[0], rd(x[1], 4)]) };
}
// Volumes des plateformes décentralisées et frais payés par les utilisateurs, par maison
async function llOverview(kind, n) {
  const d = await J(LL + `overview/${kind}?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true`);
  const l = must(d.protocols, 50, kind).filter(x => pos(x.total24h) && x.category !== 'CEX');
  const list = group(l).map(({ name, g }) => {
    g.sort((a, b) => b.total24h - a.total24h);
    const s = k => sum(g.map(x => x[k])), full = g.every(x => num(x.total48hto24h) != null);
    return { name, cat: g[0].category, v24: rd(s('total24h')), v7: rd(s('total7d') || null), v30: rd(s('total30d') || null), c1: full ? pc(pct(s('total24h'), s('total48hto24h'))) : null };
  }).sort((a, b) => b.v24 - a.v24).slice(0, n);
  return { at: NOW, total24: rd(d.total24h), total7: rd(d.total7d), c1: pc(d.change_1d), c7: pc(d.change_7dover7d), list };
}

// ---------- Contrats perpétuels ----------
// Financement ramené à 8 h (en %), pondéré par l'encours ; encours (oi) = somme des plateformes jointes, en dollars
const MULT = /^(1000000|100000|10000|1000|100|k(?=[A-Z]))/; // 1000PEPE, kPEPE… : même jeton
const base = s => nom(String(s).replace(MULT, '').toUpperCase());
const mult = s => { const m = MULT.exec(s)?.[1]; return !m ? 1 : m === 'k' ? 1000 : +m; };
const PERPS = {
  'OKX': async () => {
    const [f, o] = await Promise.all([J('https://www.okx.com/api/v5/public/funding-rate?instId=ANY'), J('https://www.okx.com/api/v5/public/open-interest?instType=SWAP')]);
    const m = new Map(o.data.map(x => [x.instId, x]));
    return f.data.map(x => ({ s: x.instId.split('-')[0], f: +x.fundingRate / ((x.nextFundingTime - x.fundingTime) / 288e5), oi: +m.get(x.instId)?.oiUsd, px: m.get(x.instId)?.oiUsd / m.get(x.instId)?.oiCcy }));
  },
  'Bitget': async () => {
    const [t, f] = await Promise.all([J('https://api.bitget.com/api/v2/mix/market/tickers?productType=USDT-FUTURES'), J('https://api.bitget.com/api/v2/mix/market/current-fund-rate?productType=USDT-FUTURES')]);
    const h = new Map(f.data.map(x => [x.symbol, x]));
    return t.data.filter(x => x.symbol.endsWith('USDT') && h.has(x.symbol)).map(x => ({ s: x.symbol.slice(0, -4), f: +h.get(x.symbol).fundingRate * 8 / +h.get(x.symbol).fundingRateInterval, oi: x.holdingAmount * x.markPrice, px: +x.markPrice, b: pct(+x.markPrice, +x.indexPrice) }));
  },
  'Gate': async () => (await J('https://api.gateio.ws/api/v4/futures/usdt/contracts')).filter(x => !x.in_delisting && x.type === 'direct').map(x => ({ s: x.name.split('_')[0], f: x.funding_rate * 28800 / x.funding_interval, oi: x.position_size * x.quanto_multiplier * x.mark_price, px: +x.mark_price, b: pct(+x.mark_price, +x.index_price) })),
  'KuCoin': async () => (await J('https://api-futures.kucoin.com/api/v1/contracts/active')).data.filter(x => x.type === 'FFWCSX' && !x.isInverse && num(x.fundingFeeRate) != null && x.fundingRateGranularity).map(x => ({ s: x.baseCurrency, f: x.fundingFeeRate * 288e5 / x.fundingRateGranularity, oi: x.openInterest * x.multiplier * x.markPrice, px: x.markPrice, b: pct(x.markPrice, x.indexPrice) })),
  'Hyperliquid': async () => { const [u, c] = await J('https://api.hyperliquid.xyz/info', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"type":"metaAndAssetCtxs"}' }); return u.universe.map((x, i) => (x.isDelisted ? null : { s: x.name, f: c[i].funding * 8, oi: c[i].openInterest * c[i].markPx, px: +c[i].markPx, b: pct(+c[i].markPx, +c[i].oraclePx) })).filter(Boolean); },
  'Kraken': async () => (await J('https://futures.kraken.com/derivatives/api/v3/tickers')).tickers.filter(x => x.tag === 'perpetual' && x.symbol.startsWith('PF_') && !x.suspended && x.markPrice).map(x => ({ s: x.pair.split(':')[0], f: x.fundingRate / x.markPrice * 8, oi: x.openInterest * x.markPrice, px: x.markPrice, b: pct(x.markPrice, x.indexPrice) })),
  'Deribit': async () => (await Promise.all(['BTC', 'ETH'].map(c => J(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${c}&kind=future`)))).flatMap(d => d.result.filter(x => /^(BTC|ETH)-PERPETUAL$/.test(x.instrument_name)).map(x => ({ s: x.base_currency, f: x.funding_8h, oi: x.open_interest, px: x.mark_price }))),
};
async function deriv() {
  // seulement les jetons du top 250, et au même prix : les plateformes cotent aussi des actions et des matières,
  // dont le code peut être celui d'une crypto
  const known = new Map(), m = new Map(), ko = [], ok = [];
  for (const c of (await coinsP.catch(() => prev.coins))?.list || []) if (!c.k) { if (!known.has(c.sym)) known.set(c.sym, []); known.get(c.sym).push(c.p); }
  if (!known.size) throw new Error('liste des jetons absente');
  await Promise.all(Object.entries(PERPS).map(async ([v, f]) => {
    try {
      const l = must(await f(), 1, v); ok.push(v);
      for (const x of l) {
        if (!(x.oi > 0) || !Number.isFinite(x.f)) continue;
        const s = base(x.s), px = x.px / mult(x.s);
        if (!known.get(s)?.some(p => Math.abs(px / p - 1) < 0.1)) continue;
        if (!m.has(s)) m.set(s, new Map());
        const g = m.get(s), o = g.get(v) || { oi: 0, fw: 0, bw: 0, bo: 0 };
        o.oi += x.oi; o.fw += x.f * x.oi; if (num(x.b) != null && Math.abs(x.b) < 5) { o.bw += x.b * x.oi; o.bo += x.oi; }
        g.set(v, o);
      }
    } catch (e) { ko.push(v + ' (' + e.message + ')'); }
  }));
  if (ko.length) console.error('Dérivés muets : ' + ko.join(' ; '));
  // une grande plateforme de moins ferait croire à une chute de l'encours : on garde le bloc d'il y a moins d'une heure
  if (ko.length && ok.length < prev.deriv?.venues?.length && age('deriv') < 60 * MIN) throw new Error('plateforme manquante');
  if (ok.length < 3) throw new Error('trop peu de plateformes de dérivés');
  const w = (g, a, b) => { const l = [...g.values()], d = sum(l.map(x => x[b])); return d ? sum(l.map(x => x[a])) / d : null; };
  const list = [...m].map(([s, g]) => ({
    sym: s, fund8h: +(w(g, 'fw', 'oi') * 100).toFixed(4), oi: rd(sum([...g.values()].map(x => x.oi))), basis: w(g, 'bw', 'bo') == null ? null : +w(g, 'bw', 'bo').toFixed(3), n: g.size, by: [...g].sort((a, b) => b[1].oi - a[1].oi).map(([v, x]) => [v, +(x.fw / x.oi * 100).toFixed(4), rd(x.oi, 4)]),
  })).sort((a, b) => b.oi - a.oi).slice(0, 40);
  list.forEach((x, i) => { if (i >= 10) delete x.by; });
  return { at: NOW, venues: ok.sort(), list };
}

// ---------- Réseau Bitcoin (mempool.space) ----------
async function chain() {
  const M = 'https://mempool.space/api/';
  const [fee, dif, hr, mem, blk] = await Promise.all([J(M + 'v1/fees/recommended'), J(M + 'v1/difficulty-adjustment'), J(M + 'v1/mining/hashrate/3m'), J(M + 'mempool'), J(M + 'v1/blocks')]);
  const tip = must(blk, 1, 'blocs')[0], h = tip.height, next = (Math.floor(h / 210000) + 1) * 210000;
  if (!(h > 900000) || !(hr.currentHashrate > 0)) throw new Error('réseau Bitcoin : réponse incohérente');
  return {
    at: NOW, height: h, tipt: tip.timestamp, hash: rd(hr.currentHashrate / 1e18, 4), diff: rd(hr.currentDifficulty, 6), // hash : EH/s
    adj: { pct: pc(dif.difficultyChange), prev: pc(dif.previousRetarget), blocks: dif.remainingBlocks, date: sec(dif.estimatedRetargetDate), prog: pc(dif.progressPercent) },
    avgBlock: num(dif.timeAvg) ? Math.round(dif.timeAvg / 1000) : null,
    fees: { fast: fee.fastestFee, half: fee.halfHourFee, hour: fee.hourFee, eco: fee.economyFee, min: fee.minimumFee },
    mem: { n: mem.count, vmb: rd(mem.vsize / 1e6, 4), fee: rd(mem.total_fee / 1e8, 4) },
    // date estimée : blocs restants × 10 min (rythme visé par le protocole), partant de l'heure du dernier bloc
    halving: { block: next, left: next - h, date: tip.timestamp + (next - h) * 600, reward: 50 / 2 ** (next / 210000), now: 50 / 2 ** (next / 210000 - 1) },
    hist: hr.hashrates.map(x => [x.timestamp, rd(x.avgHashrate / 1e18, 4)]),
  };
}
async function fng() {
  const l = must((await J('https://api.alternative.me/fng/?limit=90')).data, 30, 'peur et avidité');
  return { at: NOW, list: l.map(x => [+x.timestamp, +x.value]).filter(x => x[1] >= 0 && x[1] <= 100).sort((a, b) => a[0] - b[0]) };
}

// ---------- Passage ----------
// Échéance de chaque bloc : les gros fichiers et les données lentes ne sont pas repris à chaque fois
const TTL = { coins: 8, global: 8, cross: 0, deriv: 8, chain: 8, trend: 30, venues: 60, cats: 60, defi: 60, stables: 60, dex: 60, fees: 60, fng: 180 };
const due = k => !!process.env.ALL || age(k) > TTL[k] * MIN - 30;
// CoinGecko : coins et global d'abord, puis au plus un bloc lent par passage : trois appels au plus
// (à tour de rôle, pour qu'un bloc refusé ne bloque pas les autres)
const slow = ['trend', 'venues', 'cats'].filter(due).filter((k, i, l) => i === Math.floor(NOW / 300) % l.length || process.env.ALL);
const isDue = k => (['trend', 'venues', 'cats'].includes(k) ? slow.includes(k) : due(k));
const out = {}, state = [];
const run = (k, f) => {
  if (!isDue(k)) return prev[k] ? Promise.resolve(prev[k]) : Promise.reject(new Error('attend un prochain passage'));
  return f();
};
const stablesP = run('stables', stables), coinsP = run('coins', coins), defiP = run('defi', defi);
const jobs = {
  global: run('global', global), coins: coinsP, venues: run('venues', venues), cross: run('cross', cross), defi: defiP, stables: stablesP,
  dex: run('dex', () => llOverview('dexs', 25)), fees: run('fees', () => llOverview('fees', 20)), deriv: run('deriv', deriv), chain: run('chain', chain), trend: run('trend', trend), cats: run('cats', cats), fng: run('fng', fng),
};
await Promise.all(Object.entries(jobs).map(async ([k, p]) => {
  try { out[k] = await p; state.push(k + (out[k] === prev[k] ? '=' : '')); } catch (e) { console.error(`Bloc ${k} raté : ${e.message}` + (prev[k] ? ' → bloc précédent gardé' : ' → absent')); if (prev[k]) { out[k] = prev[k]; } }
}));
if (!state.some(k => !k.endsWith('='))) { console.error('Aucun bloc : fichier inchangé'); process.exit(1); }

const credits = [
  { name: 'CoinGecko', url: 'https://www.coingecko.com', licence: 'API terms : « Powered by CoinGecko »', required: true },
  { name: 'Alternative.me', url: 'https://alternative.me/crypto/fear-and-greed-index/', licence: 'Attribution next to the data', required: true },
  { name: 'DefiLlama', url: 'https://defillama.com', licence: 'Public API, terms of use', required: true },
  { name: 'mempool.space', url: 'https://mempool.space', licence: 'Public API', required: false },
  { name: 'CoinLore', url: 'https://www.coinlore.com', licence: 'Public API (fallback)', required: false },
];
const defiCats = {}, catNames = {}; // tableaux dans l'ordre de labels.lang
for (const x of out.cats?.list || []) if (CATS[x.id]) catNames[x.id] = CATS[x.id].split('|');
for (const c of new Set([...(out.defi?.protocols || []), ...(out.fees?.list || []), ...(out.dex?.list || [])].map(x => x.cat))) if (DCATS[c]) defiCats[c] = DCATS[c].split('|');
const res = { at: NOW, credits };
for (const k of Object.keys(jobs)) if (out[k]) res[k] = out[k]; // ordre stable
res.labels = { lang: LG, cats: catNames, defi: defiCats };
await mkdir(OUT, { recursive: true });
// 978530000000 → 97853e7 : même nombre en JSON, fichier plus léger
const dump = () => JSON.stringify(res).replace(/(?<!\\)":(\d+?)(0{4,})(?=[,}])/g, (_, a, z) => '":' + a + 'e' + z.length);
// 150 Ko au plus : si besoin, les marchés les plus minces quittent la comparaison (jamais les plateformes retenues pour l'écart)
let txt = dump();
for (let min = 150000; Buffer.byteLength(txt) > 148 * 1024 && min < 250000; min += 25000) {
  for (const c of COINS) if (res.cross?.[c]) res.cross[c] = res.cross[c].filter(r => r.x !== 'thin' || r.vol >= min);
  txt = dump();
}
await writeFile(FILE + '.tmp', txt); await rename(FILE + '.tmp', FILE);
console.log(`crypto.json : ${(Buffer.byteLength(txt) / 1024).toFixed(0)} Ko en ${((Date.now() - T0) / 1000).toFixed(1)} s, ${cgCalls} appels CoinGecko, ${out.cross?.n ?? 0} plateformes ; blocs : ${state.join(' ')}`);
