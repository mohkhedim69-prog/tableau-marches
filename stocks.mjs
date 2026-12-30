// Fiches des sociétés et des fonds : x/stocks.json (secteur, capitalisation, plus haut / plus bas sur 1 an, volume moyen, PER,
// rendement du dividende), secteurs, calendrier des résultats, dividendes, divisions de titres, introductions en bourse, ampleur du marché.
// Sources, toutes sans clé ni compte :
//   - Yahoo Finance (points « spark », 20 titres par appel) : fourchettes du jour et de 52 semaines ;
//   - Nasdaq (calendriers publics et liste des sociétés cotées aux États-Unis) : capitalisations, résultats, dividendes, introductions ;
//   - SEC EDGAR (XBRL, domaine public) : bénéfice par action des 12 derniers mois ;
//   - hist/index.json (hist.mjs) : volume moyen, dividendes détachés sur 12 mois, divisions de titres.
// Chaque bloc est récupéré à part et garde sa date (at) ; en cas d'échec, celui du fichier précédent est conservé.
// Aucun chiffre inventé : ce qui n'est pas publié vaut null (ou est absent).
// Usage : node stocks.mjs [dossier=x] [data.json]   (HIST_DIR : dossier de l'historique ; STOCKS_FORCE=1 : tout refaire)
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || join(here, 'x');
const DATA = process.argv[3] || join(process.env.OUT_DIR || here, 'data.json');
const HIST = join(process.env.HIST_DIR || join(here, 'hist'), 'index.json');
const FORCE = !!process.env.STOCKS_FORCE;
const DAY = 86400, now = Math.floor(Date.now() / 1000);

// Secteurs (proches du classement GICS) et métiers ; libellés dans i18n/sectors.json
const SECTORS = {
  tech: 'semi soft hard itserv elcomp',
  comm: 'inet media games telecom',
  disc: 'ecom auto retail lux apparel leisure celec mobility',
  stap: 'grocer food bev hpc tob',
  health: 'pharma biotech medtech hserv',
  fin: 'bank broker assetm insur exch pay cfin holdco',
  indu: 'aero mach congl constr ship airline transp bserv eleceq battery',
  ener: 'oil midstream oilsv',
  mat: 'chem mining gold steel cement',
  util: 'util',
  real: 'realest reit',
};
const IND = {
  semi: `NVDA AVGO QCOM INTC TXN AMD MU TSM ASML.AS IFX.DE 8035.T 000660.KS 2330.TW 2454.TW LRCX AMAT KLAC ADI MRVL ARM STMPA.PA 6857.T 6723.T
    0981.HK 688256.SS`,
  soft: `ANT MSFT ORCL CRM ADBE NOW PLTR SAP.DE SHOP.TO INTU PANW CRWD FTNT SNPS CDNS APP SNOW NET MSTR CSU.TO DSY.PA CHKP NICE.TA`,
  hard: `AAPL CSCO ERIC-B.ST 1810.HK 005930.KS 2317.TW ANET DELL WDC STX NOKIA.HE 7751.T 0992.HK 2382.TW`,
  itserv: `ACN IBM TCS.NS INFY.NS CAP.PA AMS.MC 6702.T HCLTECH.NS`,
  elcomp: `APH 6981.T 2308.TW`,
  inet: `GOOGL META PRX.AS 0700.HK 9888.HK NPN.JO 035420.KS`,
  media: `DIS NFLX SPOT CMCSA PUB.PA`,
  games: `7974.T CDR.WA 9999.HK`,
  telecom: `DTE.DE ORA.PA 9432.T 9984.T 0941.HK BHARTIARTL.NS AMXB.MX MTN.JO TMUS T VZ TEF.MC VOD.L 9433.T 2412.TW TLKM.JK 7010.SR`,
  ecom: `AMZN MELI 9988.HK 9618.HK 3690.HK ZAL.DE PDD SE`,
  auto: `TSLA MBG.DE BMW.DE VOW3.DE RACE.MI 7203.T 7267.T 1211.HK 005380.KS F GM ML.PA RNO.PA P911.DE STLAM.MI 7201.T 0175.HK 2015.HK 000270.KS
    MARUTI.NS M&M.NS TMPV.NS`,
  retail: `HD ITX.MC 9983.T LOW TJX HM-B.ST 9992.HK WES.AX`,
  lux: `MC.PA RMS.PA KER.PA CFR.SW TITAN.NS`,
  apparel: `NKE ADS.DE`,
  leisure: `MCD ABNB BKNG SBUX CMG MAR 4661.T`,
  celec: `6758.T 000333.SZ`,
  mobility: `UBER DASH GRAB ETERNAL.NS`,
  grocer: `WMT COST BIMAS.IS WALMEX.MX TGT AD.AS JMT.LS TSCO.L`,
  food: `BN.PA NESN.SW MDLZ MOWI.OL JBS`,
  bev: `KO PEP RI.PA ABI.BR DGE.L 600519.SS HEIA.AS 000858.SZ ABEV3.SA FEMSAUBD.MX`,
  hpc: `PG OR.PA ULVR.L HINDUNILVR.NS CL`,
  tob: `ITC.NS PM BATS.L 2914.T`,
  pharma: `LLY JNJ ABBV MRK PFE TEVA SAN.PA BAYN.DE NOVN.SW RO.SW NOVO-B.CO AZN.L GSK.L 4502.T BMY MRK.DE LONN.SW 4568.T 207940.KS SUNPHARMA.NS`,
  biotech: `AMGN CSL.AX GILD VRTX REGN MRNA ARGX.BR 068270.KS`,
  medtech: `TMO ISRG EL.PA DHR ABT SYK BSX MDT SHL.DE PHIA.AS 7741.T FPH.NZ`,
  hserv: `UNH CVS HCA MCK`,
  bank: `JPM BAC WFC NU RY.TO TD.TO BNP.PA GLE.PA DBK.DE INGA.AS UBSG.SW ISP.MI UCG.MI SAN.MC BBVA.MC HSBA.L BARC.L 8306.T 8316.T 0939.HK 1398.HK
    CBA.AX D05.SI HDFCBANK.NS ICICIBANK.NS SBIN.NS ITUB4.SA 1120.SR QNBK.QA FSR.JO C COF BNY BMO.TO BNS.TO CBK.DE CABK.MC DNB.OL NDA-FI.HE
    ETE.AT OTP.BD LLOY.L 8411.T 3988.HK 1288.HK NAB.AX WBC.AX O39.SI U11.SI BBCA.JK BBRI.JK 1155.KL AXISBANK.NS KOTAKBANK.NS BBDC4.SA BBAS3.SA
    GFNORTEO.MX BAP CHILE.SN 1180.SR EMIRATESNBD.AE LUMI.TA SBK.JO`,
  broker: `GS MS COIN SCHW HOOD MQG.AX`,
  assetm: `BLK BX KKR BN.TO`,
  insur: `CS.PA ALV.DE MUV2.DE 2318.HK 1299.HK CB PGR ZURN.SW G.MI 8766.T 2628.HK`,
  exch: `LSEG.L 0388.HK SPGI MCO ICE CME DB1.DE REL.L B3SA3.SA`,
  pay: `V MA AXP ADYEN.AS PYPL`,
  cfin: `BAJFINANCE.NS`,
  holdco: `BRK-B INVE-B.ST`,
  aero: `SPCX GE BA LMT RTX NOC GD AIR.PA HO.PA SAF.PA AM.PA RHM.DE LDO.MI SAAB-B.ST BA.L RR.L 012450.KS HONA KOG.OL ASELS.IS BEL.NS ESLT.TA`,
  mach: `CAT ATCO-A.ST VOLV-B.ST 7011.T DE PH 6301.T`,
  congl: `SIE.DE 6501.T 8058.T ADANIENT.NS HON MMM 8001.T 8031.T VIC.VN`,
  constr: `DG.PA LT.NS SGO.PA`,
  ship: `MAERSK-B.CO 329180.KS`,
  airline: `THYAO.IS DAL LHA.DE RYA.IR IAG.L`,
  transp: `UNP UPS FDX CNR.TO CP.TO DHL.DE DSV.CO ADANIPORTS.NS`,
  bserv: `6098.T ADP`,
  eleceq: `ABBN.SW SU.PA 6861.T ETN GEV VRT ENR.DE PRY.MI VWS.CO 6594.T WEGE3.SA`,
  battery: `300750.SZ 373220.KS`,
  oil: `XOM CVX TTE.PA ENI.MI EQNR.OL SHEL.L BP.L 0883.HK 0857.HK RELIANCE.NS PETR4.SA 2222.SR CNQ.TO COP EOG SU.TO REP.MC OMV.VI PKN.WA 0386.HK
    WDS.AX PTT.BK ONGC.NS YPF`,
  midstream: `ENB.TO`,
  oilsv: `SLB`,
  chem: `AI.PA BAS.DE 4063.T LIN SHW SQM 2010.SR IQCD.QA SOL.JO`,
  mining: `RIO.L BHP.AX VALE3.SA FCX GLEN.L AAL.L GMEXICOB.MX 1211.SR`,
  gold: `NEM AEM.TO 2899.HK GFI.JO ANG.JO VAL.JO`,
  steel: `5401.T TATASTEEL.NS`,
  cement: `HOLN.SW CEMEXCPO.MX`,
  util: `ENEL.MI IBE.MC NEE DUK CEG ENGI.PA EOAN.DE EDP.LS ORSTED.CO CEZ.PR NG.L 600900.SS 2082.SR DEWA.AE`,
  realest: `EMAAR.AE`,
  reit: `PLD AMT EQIX`,
};
// Type de fonds (ETF)
const ETF = {
  world: `VT ACWI IWDA.AS VWCE.DE`,
  region: `SPY VOO QQQ DIA IWM CSPX.L VGK EZU EWJ EEM VWO FXI KWEB INDA EWZ EWY EWT KSA`,
  sector: `XLK XLF XLE XLV SMH ITA VNQ ARKK SCHD GDX`,
  bond: `TLT IEF AGG HYG BNDX`,
  commo: `GLD SLV USO`,
  crypto: `IBIT FBTC ETHA`,
};
// Numéros d'enregistrement SEC (CIK) des sociétés américaines : bénéfice par action officiel (deux numéros quand la société en a changé)
const CIK = Object.fromEntries(`NVDA:1045810 AAPL:320193 MSFT:789019 AMZN:1018724 GOOGL:1652044 META:1326801 AVGO:1730168 TSLA:1318605 BRK-B:1067983 LLY:59478 V:1403161
    MA:1141391 WMT:104169 ORCL:1341439 UNH:731766 COST:909832 HD:354950 PG:80424 JNJ:200406 ABBV:1551152 KO:21344 PEP:77476 CVX:93410
    CRM:1108524 MRK:310158 ADBE:796343 CSCO:858877 TMO:97745 WFC:72971 IBM:51143 CAT:18230 QCOM:804328 INTC:50863 DIS:1744489 AMGN:318154
    GS:886982 MS:895421 TXN:97476 UBER:1543151 NOW:1373715 AMD:2488 NFLX:1065280 PLTR:1321655 COIN:1679788 MU:723125 ISRG:1035267 AXP:4962
    PFE:78003 NKE:320187 BA:12927 LMT:936468 RTX:101829 NOC:1133421 GD:40533 TEVA:818686 MELI:1099590 C:831001 BLK:2012383 BX:1393818
    KKR:1404912 COF:927628 BNY:1390777 SPGI:64040 ICE:1571949 CME:1156375 CB:896159 PGR:80661 PYPL:1633917 HOOD:1783879 ADP:8670 INTU:896878
    PANW:1327567 CRWD:1535527 FTNT:1262039 SNPS:883241 CDNS:813672 ANET:1596532 APH:820313 LRCX:707549 AMAT:6951 KLAC:319201 ADI:6281
    MRVL:1835632 DELL:1571996 WDC:106040 APP:1751008 SNOW:1640147 NET:1477333 MSTR:1050446 ABNB:1559720 BKNG:1075531 DASH:1792789 CMCSA:1166691
    TMUS:1283699 T:732717 VZ:732712 TJX:109198 SBUX:829224 CMG:1058090 MAR:1048286 F:37996 GM:1467858 MDLZ:1103982 PM:1413329 CL:21665
    DHR:313616 ABT:1800 BMY:14272 GILD:882095 REGN:872589 MRNA:1682852 SYK:310764 BSX:885725 MDT:1613103 CVS:64803 HCA:860730 MCK:927653
    UNP:100885 UPS:1090727 FDX:1048911 DAL:27904 DE:315189 HON:773840 HONA:2089271 MMM:66740 ETN:1551182 PH:76334 GEV:1996810 COP:1163165
    EOG:821189 LIN:1707925 SHW:89800 FCX:831259 NEM:1164727 JPM:19617 XOM:34088+2115436 ACN:1467373 MCD:63908 GE:40545 SCHW:316709 MCO:1059556
    STX:1137789 LOW:60667 TGT:27419 VRTX:875320 VRT:1674101 SLB:87347 NEE:753308 DUK:1326160 CEG:1868275 PLD:1045609 AMT:1053507 EQIX:1101239
    BAC:70858`.split(/\s+/).map(x => x.split(':')));
const table = o => new Map(Object.entries(o).flatMap(([k, s]) => s.split(/\s+/).map(id => [id, k])));
const indOf = table(IND), secOf = table(SECTORS), etfOf = table(ETF);

// Pays (siège) : déduit de la place de cotation, sauf exceptions
const SUFFIX_CTY = { TO: 'CA', PA: 'FR', DE: 'DE', AS: 'NL', SW: 'CH', MI: 'IT', MC: 'ES', CO: 'DK', ST: 'SE', OL: 'NO', BR: 'BE', LS: 'PT', WA: 'PL', AT: 'GR', IS: 'TR',
  IR: 'IE', VI: 'AT', HE: 'FI', BD: 'HU', PR: 'CZ', L: 'GB', T: 'JP', HK: 'CN', SS: 'CN', SZ: 'CN', KS: 'KR', TW: 'TW', AX: 'AU', SI: 'SG', JK: 'ID', KL: 'MY', BK: 'TH',
  VN: 'VN', NZ: 'NZ', NS: 'IN', SA: 'BR', MX: 'MX', SN: 'CL', SR: 'SA', QA: 'QA', AE: 'AE', TA: 'IL', JO: 'ZA' };
const CTY = { TSM: 'TW', TEVA: 'IL', NU: 'BR', MELI: 'UY', ACN: 'IE', MDT: 'IE', ETN: 'IE', STX: 'IE', LIN: 'GB', CB: 'CH', ARM: 'GB', SPOT: 'SE', PDD: 'CN', SE: 'SG', GRAB: 'SG',
  JBS: 'BR', YPF: 'AR', SQM: 'CL', BAP: 'PE', CHKP: 'IL', 'STLAM.MI': 'NL', 'STMPA.PA': 'CH', 'ARGX.BR': 'NL', 'GLEN.L': 'CH', '1299.HK': 'HK', '0388.HK': 'HK' };
const ctyOf = id => { const m = id.match(/\.([A-Z]+)$/); return CTY[id] || (m ? SUFFIX_CTY[m[1]] || null : 'US'); };

// Sociétés d'ailleurs aussi cotées à New York : Nasdaq publie leur capitalisation entière. Laissées à null après vérification :
// Rio Tinto (deux sociétés jumelles, une seule comptée), Ferrari (titres propres comptés), Brookfield (nombre de titres incomplet).
const ADR = Object.fromEntries(`RY.TO:RY TD.TO:TD SHOP.TO:SHOP ENB.TO:ENB CNQ.TO:CNQ BMO.TO:BMO BNS.TO:BNS CNR.TO:CNI CP.TO:CP SU.TO:SU AEM.TO:AEM
  TTE.PA:TTE SAN.PA:SNY STMPA.PA:STM SAP.DE:SAP DBK.DE:DB ASML.AS:ASML INGA.AS:ING PHIA.AS:PHG ARGX.BR:ARGX ABI.BR:BUD NOVN.SW:NVS UBSG.SW:UBS STLAM.MI:STLA ENI.MI:E
  SAN.MC:SAN BBVA.MC:BBVA EQNR.OL:EQNR NOVO-B.CO:NVO ERIC-B.ST:ERIC NOKIA.HE:NOK RYA.IR:RYAAY
  SHEL.L:SHEL AZN.L:AZN HSBA.L:HSBC ULVR.L:UL BP.L:BP GSK.L:GSK BARC.L:BCS DGE.L:DEO BATS.L:BTI NG.L:NGG REL.L:RELX LLOY.L:LYG VOD.L:VOD
  7203.T:TM 6758.T:SONY 8306.T:MUFG 7267.T:HMC 8316.T:SMFG 4502.T:TAK 8411.T:MFG 9988.HK:BABA 9618.HK:JD 9888.HK:BIDU 9999.HK:NTES 2015.HK:LI 2330.TW:TSM 2412.TW:CHT
  BHP.AX:BHP WDS.AX:WDS INFY.NS:INFY HDFCBANK.NS:HDB ICICIBANK.NS:IBN TLKM.JK:TLK PETR4.SA:PBR VALE3.SA:VALE ITUB4.SA:ITUB BBDC4.SA:BBD ABEV3.SA:ABEV
  AMXB.MX:AMX CEMEXCPO.MX:CX FEMSAUBD.MX:FMX CHILE.SN:BCH GFI.JO:GFI ANG.JO:AU SOL.JO:SSL ESLT.TA:ESLT NICE.TA:NICE`.split(/\s+/).map(x => x.split(':')));
// même société comptée une seule fois dans les secteurs et l'ampleur du marché
const DOUBLE = new Set(['TSM']);

const YUA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, GUA = { 'User-Agent': 'market-dashboard/1.0', Accept: 'application/json' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const r5 = v => (v == null || !isFinite(v) ? null : +(+v).toPrecision(5));
const r2 = v => (v == null || !isFinite(v) ? null : +(+v).toFixed(2));
const iso = t => new Date(t * 1000).toISOString().slice(0, 10);
async function getJSON(url, headers = GUA, tries = 2) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return await r.json();
    } catch (e) { if (i >= tries) throw e; await sleep(1500); }
  }
}
async function pool(list, n, fn) {
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length) { const i = k++; await fn(list[i], i); } }));
}
const nasdaq = async path => { const j = await getJSON('https://api.nasdaq.com/api/' + path); if (!j?.data) throw new Error('Nasdaq vide : ' + path); return j.data; };
// « $1,234.5 », « ($0.62) », « N/A » → nombre ou null
const num = s => { if (s == null) return null; const t = String(s).replace(/[$,%\s]/g, ''); if (!/\d/.test(t)) return null; const v = parseFloat(t.replace(/[()]/g, '')); return isFinite(v) ? (/^\(/.test(t) ? -Math.abs(v) : v) : null; };
const usDate = s => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };
const weekdays = (from, to) => { const o = []; for (let i = from; i <= to; i++) { const d = iso(now + i * DAY), w = new Date(d).getUTCDay(); if (w && w < 6) o.push(d); } return o; };
const cleanName = s => (s || '').replace(/&amp;/g, '&').replace(/®|™/g, '').replace(/\s+(Class [A-Z]\b.*|Common (Stock|Shares?).*|Ordinary Shares?.*|American Depositary.*|ADS\b.*|Sponsored ADR.*|Depositary Shares?.*)$/i, '').trim();
const COUNTRY = { 'United States': 'US', Canada: 'CA', China: 'CN', 'Hong Kong': 'HK', Taiwan: 'TW', Japan: 'JP', 'South Korea': 'KR', India: 'IN', Singapore: 'SG', Israel: 'IL', 'United Kingdom': 'GB',
  Ireland: 'IE', France: 'FR', Germany: 'DE', Netherlands: 'NL', Belgium: 'BE', Luxembourg: 'LU', Switzerland: 'CH', Italy: 'IT', Spain: 'ES', Sweden: 'SE', Norway: 'NO', Denmark: 'DK', Finland: 'FI',
  Greece: 'GR', Turkey: 'TR', Brazil: 'BR', Mexico: 'MX', Argentina: 'AR', Chile: 'CL', Colombia: 'CO', Peru: 'PE', Uruguay: 'UY', 'South Africa': 'ZA', Australia: 'AU', Bermuda: 'BM', 'Cayman Islands': 'KY' };

const readJSON = async f => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return null; } };
const data = await readJSON(DATA);
if (!data?.assets?.length) { console.error('stocks.mjs : ' + DATA + ' illisible, fichier précédent gardé.'); process.exit(1); }
const FILE = join(OUT, 'stocks.json');
const prev = (await readJSON(FILE)) || {}, hx = (await readJSON(HIST))?.assets || {};
const titles = data.assets.filter(a => a.cat === 'action' || a.cat === 'etf'), stocks = titles.filter(a => a.cat === 'action');
const sansSecteur = stocks.filter(a => !indOf.has(a.id)).map(a => a.id).concat(titles.filter(a => a.cat === 'etf' && !etfOf.has(a.id)).map(a => a.id));
if (sansSecteur.length) console.error('Sans secteur dans stocks.mjs : ' + sansSecteur.join(' '));
// symbole américain (Nasdaq) → actif du site
const usSym = id => ADR[id] || (id.includes('.') ? null : id.replace('-', '.'));
const bySym = new Map(titles.filter(a => usSym(a.id)).map(a => [usSym(a.id), a.id]));
if (bySym.get('TSM')) bySym.set('TSM', 'TSM');
// cours de change → dollars, à partir des devises du relevé
const px = new Map(data.assets.map(a => [a.id, a.price]));
function fx(c) {
  const sub = { GBp: 'GBP', ZAc: 'ZAR', ILA: 'ILS', USX: 'USD' }[c];
  if (sub) { const k = fx(sub); return k && k / 100; }
  if (c === 'USD') return 1;
  return px.get(c + 'USD=X') || (px.get('USD' + c + '=X') ? 1 / px.get('USD' + c + '=X') : null);
}

const logs = [];
// Un bloc : refait s'il a plus de `max` secondes, sinon (ou en cas d'échec) celui du fichier précédent
async function block(name, max, fn) {
  const old = prev[name];
  if (!FORCE && old?.at && now - old.at < max) return old;
  try { return { at: now, ...(await fn()) }; } catch (e) { logs.push(`${name} : ${e.message}${old ? ' (ancien gardé)' : ''}`); return old; }
}

// 1) Fourchettes du jour et de 52 semaines (Yahoo)
async function ranges() {
  const m = new Map(), ids = titles.map(a => a.id), b = []; let ko = 0;
  for (let i = 0; i < ids.length; i += 20) b.push(ids.slice(i, i + 20));
  await pool(b, 4, async g => {
    try {
      const j = await getJSON('https://query1.finance.yahoo.com/v7/finance/spark?symbols=' + g.map(encodeURIComponent).join(',') + '&range=1d&interval=1d', YUA);
      for (const x of j?.spark?.result || []) { const q = x.response?.[0]?.meta; if (q?.regularMarketPrice) m.set(x.symbol, q); }
    } catch { ko++; }
  });
  if (ko) logs.push(`Yahoo : ${ko} paquets ratés sur ${b.length}`);
  return m;
}
// 2) Capitalisations : liste des sociétés cotées aux États-Unis (Nasdaq), au plus toutes les 3 h
async function listed() {
  const rows = (await nasdaq('screener/stocks?tableonly=true&limit=25&download=true')).rows || [];
  if (rows.length < 3000) throw new Error('liste Nasdaq incomplète');
  return new Map(rows.map(x => [x.symbol.trim().replace('/', '.'), { p: num(x.lastsale), mc: num(x.marketCap) || null, cty: COUNTRY[x.country] || null, name: cleanName(x.name) }]));
}
// 3) Bénéfice par action dilué des 12 derniers mois (SEC) = dernier exercice + exercice en cours − même période un an avant
const jours = f => (Date.parse(f.end) - Date.parse(f.start)) / 864e5;
const proche = (a, b, n) => Math.abs((Date.parse(a) - Date.parse(b)) / 864e5) <= n;
function eps12(facts, splits) {
  // un fait publié avant une division du titre est ramené au nombre de titres actuel (rapports entiers ou demi-entiers seulement :
  // les autres « divisions » de Yahoo sont des scissions, qui ne changent pas le nombre de titres)
  const vrai = r => (r >= 1.5 && Math.abs(r * 2 - Math.round(r * 2)) < 1e-3) || (r < 0.7 && Math.abs(1 / r - Math.round(1 / r)) < 1e-3);
  const adj = f => splits.reduce((v, [t, r]) => (vrai(r) && iso(t) > f.filed ? v / r : v), f.val);
  const best = new Map(); // dernière publication de chaque période
  for (const f of facts) { if (!f.start || !f.end) continue; const k = f.start + f.end, o = best.get(k); if (!o || f.filed >= o.filed) best.set(k, f); }
  const all = [...best.values()].sort((a, b) => (a.end < b.end ? 1 : -1)); if (!all.length) return null;
  const an = all.find(f => jours(f) > 340 && jours(f) < 385), fin = all[0].end;
  if (!an || Date.parse(fin) < Date.now() - 200 * 864e5) return null; // publication trop ancienne
  if (an.end === fin) return { v: r2(adj(an)), e: fin };
  const y1 = all.find(f => f.end === fin && proche(f.start, an.end, 8)); if (!y1) return null;
  const y0 = all.find(f => proche(f.start, an.start, 8) && Math.abs(jours(f) - jours(y1)) <= 10); if (!y0) return null;
  return { v: r2(adj(an) + adj(y1) - adj(y0)), e: fin };
}
async function eps() {
  const old = prev.eps?.m || {}, m = {}; let ko = 0, ok = 0;
  await pool(stocks.filter(a => CIK[a.id]), 3, async a => {
    const h = hx[a.id];
    if (!h?.dt || ko >= 8) { if (old[a.id]) m[a.id] = old[a.id]; return; } // divisions du titre inconnues : pas de calcul
    try {
      const facts = [];
      for (const c of CIK[a.id].split('+')) {
        const j = await getJSON(`https://data.sec.gov/api/xbrl/companyconcept/CIK${c.padStart(10, '0')}/us-gaap/EarningsPerShareDiluted.json`);
        facts.push(...(j?.units?.['USD/shares'] || [])); await sleep(200);
      }
      const e = eps12(facts, h.spl || []);
      if (e) m[a.id] = [e.v, e.e]; ok++;
    } catch { ko++; if (old[a.id]) m[a.id] = old[a.id]; }
    await sleep(200);
  });
  if (!ok) throw new Error(ko ? 'SEC injoignable' : 'pas encore de fiches titres (hist.mjs)');
  return { m };
}
// 4) Calendrier des résultats : 14 derniers jours et 21 prochains, sociétés suivies ou de plus de 2 milliards de dollars
async function earnings(us) {
  const out = []; let ko = 0; const days = weekdays(-14, 21), old = prev.earn?.ev || [];
  await pool(days, 3, async d => {
    let rows;
    try { rows = (await nasdaq('calendar/earnings?date=' + d)).rows || []; } catch { ko++; out.push(...old.filter(e => e.d === d)); return; }
    for (const x of rows) {
      const id = bySym.get(x.symbol), mc = num(x.marketCap);
      if (!id && !(mc >= 2e9)) continue;
      const u = us?.get(x.symbol);
      out.push({ d, when: x.time === 'time-pre-market' ? 'bmo' : x.time === 'time-after-hours' ? 'amc' : '', sym: x.symbol, name: cleanName(x.name), cty: id ? ctyOf(id) : u?.cty ?? old.find(e => e.sym === x.symbol)?.cty ?? null,
        q: x.fiscalQuarterEnding || null, eps: num(x.eps), epsF: num(x.epsForecast), n: num(x.noOfEsts), mcap: r5(mc), ...(id ? { id } : {}) });
    }
  });
  if (ko > days.length / 2) throw new Error('calendrier Nasdaq injoignable');
  // une société annoncée à deux dates futures : la plus proche ; au plus 220 lignes, les plus grosses d'abord
  const seen = new Set(), today = iso(now);
  const ev = out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).filter(e => { const k = e.sym + (e.d < today ? '-' : '+'); return !seen.has(k) && seen.add(k); })
    .sort((a, b) => (b.id ? 1 : 0) - (a.id ? 1 : 0) || (b.mcap || 0) - (a.mcap || 0)).slice(0, 220).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (b.mcap || 0) - (a.mcap || 0)));
  return { ev };
}
// 5) Dates de détachement des dividendes des titres suivis, 21 prochains jours
async function dividends() {
  const ev = []; let ko = 0; const days = weekdays(0, 21);
  await pool(days, 3, async d => {
    try {
      for (const x of (await nasdaq('calendar/dividends?date=' + d)).calendar?.rows || []) {
        const id = bySym.get(x.symbol); if (!id) continue;
        ev.push({ d: usDate(x.dividend_Ex_Date) || d, id, sym: x.symbol, amt: num(x.dividend_Rate), cur: 'USD', pay: usDate(x.payment_Date) });
      }
    } catch { ko++; ev.push(...(prev.divs?.ev || []).filter(e => e.d === d)); }
  });
  if (ko > days.length / 2) throw new Error('calendrier Nasdaq injoignable');
  return { ev: ev.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)) };
}
// 6) Divisions de titres : sociétés suivies ou de plus de 1 milliard de dollars
async function splits(us) {
  if (!us && !prev.splits) throw new Error('attend la liste Nasdaq');
  const seen = new Map();
  for (const d of [iso(now), iso(now + 7 * DAY)]) for (const x of (await nasdaq('calendar/splits?date=' + d)).rows || []) {
    const m = /^\s*([\d.]+)\s*:\s*([\d.]+)\s*$/.exec(x.ratio || ''), id = bySym.get(x.symbol), mc = us?.get(x.symbol)?.mc;
    if (!m || !(id || mc >= 1e9)) continue;
    seen.set(x.symbol, { d: usDate(x.executionDate), sym: x.symbol, name: cleanName(x.name), new: +m[1], old: +m[2], ...(id ? { id } : {}) });
  }
  return { ev: [...seen.values()].filter(e => e.d).sort((a, b) => (a.d < b.d ? -1 : 1)) };
}
// 7) Introductions en bourse aux États-Unis : attendues, cotées depuis 45 jours, dossiers déposés depuis 30 jours
async function ipos() {
  const ym = t => iso(t).slice(0, 7), months = [...new Set([ym(now - 45 * DAY), ym(now - 15 * DAY), ym(now), ym(now + 28 * DAY)])];
  const up = new Map(), pr = new Map(), fi = new Map();
  for (const m of months) {
    const d = await nasdaq('ipo/calendar?date=' + m);
    const row = x => ({ sym: x.proposedTickerSymbol || null, name: cleanName(x.companyName), ex: x.proposedExchange || undefined, p: x.proposedSharePrice || undefined, sh: num(x.sharesOffered) ?? undefined,
      usd: num(x.dollarValueOfSharesOffered), ...(/acquisition|\bSPAC\b|blank check/i.test(x.companyName) || num(x.proposedSharePrice) === 10 && /U$/.test(x.proposedTickerSymbol || '') ? { spac: 1 } : {}) });
    for (const x of d.upcoming?.upcomingTable?.rows || []) { const t = usDate(x.expectedPriceDate); if (t && t >= iso(now - DAY)) up.set(x.dealID, { d: t, ...row(x) }); }
    for (const x of d.priced?.rows || []) { const t = usDate(x.pricedDate); if (t && t >= iso(now - 45 * DAY)) pr.set(x.dealID, { d: t, ...row(x) }); }
    for (const x of d.filed?.rows || []) { const t = usDate(x.filedDate); if (t && t >= iso(now - 30 * DAY)) fi.set(x.dealID, { d: t, ...row(x) }); }
  }
  const asc = m => [...m.values()].sort((a, b) => (a.d < b.d ? -1 : 1)), desc = m => asc(m).reverse();
  return { up: asc(up), priced: desc(pr).slice(0, 40), filed: desc(fi).slice(0, 40) };
}

const t0 = Date.now();
const capsAt = prev.capsAt || 0, needCaps = FORCE || now - capsAt >= 3 * 3600 || !prev.meta;
const [rg, us] = await Promise.all([ranges(), needCaps ? listed().catch(e => { logs.push('capitalisations : ' + e.message + ' (anciennes gardées)'); return null; }) : null]);
const epsB = await block('eps', 24 * 3600, eps);
const earn = await block('earn', 3 * 3600, () => earnings(us)), divs = await block('divs', 12 * 3600, dividends);
const spl = await block('splits', 12 * 3600, () => splits(us)), ipo = await block('ipo', 6 * 3600, ipos);

// Fiche de chaque titre
const meta = {}, oldMeta = prev.meta || {};
for (const a of titles) {
  const q = rg.get(a.id), o = oldMeta[a.id] || {}, h = hx[a.id] || {}, etf = a.cat === 'etf', sym = usSym(a.id), k = fx(a.cur);
  const ind = etf ? etfOf.get(a.id) : indOf.get(a.id);
  const m = { sec: etf ? 'etf' : secOf.get(ind) || null, ind: ind || null, cty: etf ? null : ctyOf(a.id), mcap: null };
  if (!etf && sym) {
    const u = us?.get(sym), direct = !ADR[a.id];
    // société cotée aux États-Unis : nombre de titres (liste Nasdaq, contrôlé avec les dépôts SEC) × dernier cours ; ailleurs : chiffre publié
    if (direct) { const sh = u?.mc && u.p ? u.mc / u.p : o.shares; if (sh) { m.shares = r5(sh); m.mcap = r5(sh * a.price); } }
    else m.mcap = r5(u?.mc) ?? o.mcap ?? null;
  }
  // avant l'ouverture, Yahoo met parfois 0 dans la fourchette du jour ou la compte dans celle de 52 semaines : ignoré
  const g = q ? { hi52: Math.max(q.fiftyTwoWeekHigh || 0, q.regularMarketDayHigh || 0) || null, lo52: q.fiftyTwoWeekLow || q.regularMarketDayLow ? Math.min(q.fiftyTwoWeekLow || Infinity, q.regularMarketDayLow || Infinity) : o.lo52 ?? null, hi: q.regularMarketDayHigh || null, lo: q.regularMarketDayLow || null, prev: q.chartPreviousClose, vol: q.regularMarketVolume || null } : o;
  for (const f of ['hi52', 'lo52', 'hi', 'lo', 'prev', 'vol']) m[f] = r5(g[f]);
  m.avgvol = r5(h.av ?? o.avgvol);
  // montant échangé par séance en dollars (moyenne sur 3 mois) : poids de repli quand la capitalisation n'est pas publiée
  m.tv = m.avgvol && k ? r5(m.avgvol * a.price * k) : o.tv ?? null;
  const e = epsB?.m?.[a.id]; if (e) { m.eps = e[0]; if (e[0] > 0 && a.price / e[0] < 1000) m.pe = r2(a.price / e[0]); }
  if (h.dt) { const y = h.dv / a.price * 100; if (y >= 0 && y < 25) m.dy = r2(y); } else if (o.dy != null) m.dy = o.dy;
  meta[a.id] = m;
}

// Secteurs : moyenne des variations (en monnaie locale), pondérée ; by = poids utilisé : mcap (capitalisation) aux États-Unis et au total,
// tv (montant échangé) pour l'Europe et l'Asie où beaucoup de capitalisations manquent. n = titres, nw = titres pondérés, eq24 = moyenne simple.
const uniq = stocks.filter(a => !DOUBLE.has(a.id));
const GROUPS = { all: [() => true, 'mcap'], us: [a => ctyOf(a.id) === 'US' || (a.reg === 'us' && !a.id.includes('.')), 'mcap'], eu: [a => a.reg === 'eu' || a.reg === 'uk', 'tv'], asia: [a => ['jp', 'cn', 'asia', 'in'].includes(a.reg), 'tv'] };
const sectors = { at: now };
for (const [g, [test, by]] of Object.entries(GROUPS)) {
  sectors[g] = { by, s: {} };
  for (const key of Object.keys(SECTORS)) {
    const L = uniq.filter(a => test(a) && meta[a.id].sec === key); if (!L.length) continue;
    const mean = (f, w) => { let s = 0, t = 0; for (const a of L) if (a[f] != null && isFinite(a[f]) && w(a)) { s += a[f] * w(a); t += w(a); } return t ? r2(s / t) : null; };
    const w = a => meta[a.id][by] || 0, caps = L.filter(a => meta[a.id].mcap);
    sectors[g].s[key] = { c24: mean('c24', w), c7: mean('c7', w), c30: mean('c30', w), c1y: mean('c1y', w), eq24: mean('c24', () => 1), mcap: caps.length ? r5(caps.reduce((s, a) => s + meta[a.id].mcap, 0)) : null, n: L.length, nw: L.filter(w).length, up: L.filter(a => a.c24 > 0).length, down: L.filter(a => a.c24 < 0).length };
  }
}
// Ampleur du marché : hausses et baisses, nouveaux plus hauts et plus bas sur 52 semaines pendant la dernière séance
const breadth = { at: now, all: null, reg: {}, cty: {} };
const recent = a => a.t > now - 5 * DAY, vieux = a => (rg.get(a.id)?.firstTradeDate || 0) < now - 300 * DAY;
const isHi = a => { const q = rg.get(a.id); return q && recent(a) && vieux(a) && q.regularMarketDayHigh > 0 && q.regularMarketDayHigh >= q.fiftyTwoWeekHigh; };
const isLo = a => { const q = rg.get(a.id); return q && recent(a) && vieux(a) && q.regularMarketDayLow > 0 && q.regularMarketDayLow <= q.fiftyTwoWeekLow; };
const count = (L, ids) => { const hi = L.filter(isHi).map(a => a.id), lo = L.filter(isLo).map(a => a.id); return { n: L.length, up: L.filter(a => a.c24 > 0).length, down: L.filter(a => a.c24 < 0).length, flat: L.filter(a => a.c24 === 0).length, hi: ids ? hi : hi.length, lo: ids ? lo : lo.length }; };
breadth.all = count(uniq, true);
for (const r of new Set(uniq.map(a => a.reg))) breadth.reg[r] = count(uniq.filter(a => a.reg === r));
for (const c of new Set(uniq.map(a => ctyOf(a.id)))) { const L = uniq.filter(a => ctyOf(a.id) === c); if (L.length >= 5) breadth.cty[c] = count(L); }

const out = { at: now, credits: [
  { name: 'Yahoo Finance', url: 'https://finance.yahoo.com', licence: 'données publiques, sans clé', required: false },
  { name: 'Nasdaq', url: 'https://www.nasdaq.com/market-activity', licence: 'calendriers publics, sans clé', required: false },
  { name: 'U.S. SEC EDGAR', url: 'https://www.sec.gov/edgar', licence: 'domaine public', required: false },
], capsAt: us ? now : capsAt, meta, sectors, breadth: rg.size ? breadth : prev.breadth || breadth, earn, divs, splits: spl, ipo, eps: epsB };
for (const k of ['earn', 'divs', 'splits', 'ipo', 'eps']) if (!out[k]) delete out[k];
await mkdir(OUT, { recursive: true });
// grands nombres ronds écrits en puissance de 10 (4990300000000 → 49903e8, JSON valable) : fichier plus léger
const court = o => JSON.stringify(o).replace(/([:,[])(\d+?)(0{4,})(?=[,}\]])/g, (_, a, n, z) => a + n + 'e' + z.length);
const txt = JSON.stringify({ ...out, meta: 0, sectors: 0 }).replace('"meta":0', () => '"meta":' + court(meta)).replace('"sectors":0', () => '"sectors":' + court(sectors));
await writeFile(FILE + '.tmp', txt); await rename(FILE + '.tmp', FILE);
const M = Object.values(meta), c = f => M.filter(m => m[f] != null).length;
console.log(`Sociétés : ${titles.length} fiches en ${((Date.now() - t0) / 1000).toFixed(1)} s, ${(txt.length / 1024).toFixed(0)} Ko ; capitalisation ${c('mcap')}, 52 semaines ${c('hi52')}, PER ${c('pe')}, rendement ${c('dy')} ; résultats ${earn?.ev.length ?? 0}, dividendes ${divs?.ev.length ?? 0}, divisions ${spl?.ev.length ?? 0}, introductions ${ipo ? ipo.up.length + ipo.priced.length : 0}` + (logs.length ? ' ; ' + logs.join(' ; ') : ''));
