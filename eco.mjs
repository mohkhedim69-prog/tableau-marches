// Économie mondiale : indicateurs par pays, taux directeurs, courbes des taux, chiffres clés États-Unis / zone euro.
// Sources publiques gratuites et sans clé (FMI, Banque mondiale, BRI, OCDE, Eurostat, banques centrales, BLS, Trésors).
// Usage : node eco.mjs [dossier=x]   →   écrit <dossier>/eco.json et <dossier>/eco/<ISO3>.json
//         node eco.mjs --carte       →   refabrique static/world.json (à relancer seulement si la carte change)
// SANS_FMI=1 : n'utilise aucune donnée du FMI (licence : voir CREDITS), la Banque mondiale prend le relais.
// Chaque source est lue à part ; si elle échoue, on garde les valeurs du fichier précédent avec leur date.
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DAY = 86400e3, NOW = Date.now(), at = Math.floor(NOW / 1000);
const jour = (t = NOW) => new Date(t).toISOString().slice(0, 10);
const AUJ = jour(), AN = +AUJ.slice(0, 4);
const SANS_FMI = !!process.env.SANS_FMI;
// Année de référence : l'estimation de l'année en cours ; de janvier à mars, l'année qui vient de finir
const REF = AN - (+AUJ.slice(5, 7) < 4 ? 1 : 0), DEBUT = REF - 25;

// ---------- Outils ----------
// Agent par défaut de Node : le FMI et la Fed de Saint-Louis refusent un faux navigateur
async function lire(url, { headers, body, ms = 15000, brut } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'Accept-Language': 'en', ...headers }, // l'OCDE répond 500 à la langue « * » envoyée par défaut
        body, method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(r.status + ' ' + url.slice(0, 110));
      return brut ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { if (i >= 1) throw e; await new Promise(s => setTimeout(s, 2000)); }
  }
}
const json = async (u, o) => JSON.parse(await lire(u, o));
const r5 = v => v == null || !isFinite(v) ? null : +(+v).toPrecision(5);
// L'OCDE limite les demandes simultanées : une à la fois
let fileOcde = Promise.resolve();
const ocde = (chemin, o) => { const p = fileOcde.then(() => lire('https://sdmx.oecd.org/public/rest/data/' + chemin, { ms: 15000, ...o })); fileOcde = p.catch(() => {}).then(() => new Promise(s => setTimeout(s, 1000))); return p; };
const nb = s => s == null || String(s).trim() === '' || !isFinite(+s) ? null : +s;
// CSV complet (guillemets, retours à la ligne dans les champs) → tableau de lignes
function csv(t, sep = ',') {
  const out = []; let r = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c !== '"') f += c; else if (t[i + 1] === '"') { f += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === sep) { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f); out.push(r); r = []; f = ''; }
    else if (c !== '\r' && c !== '\ufeff') f += c;
  }
  if (f || r.length) { r.push(f); out.push(r); }
  return out;
}
function csvObj(t, sep) { const [h, ...L] = csv(t, sep); return L.filter(l => l.length > 1).map(l => Object.fromEntries(h.map((k, i) => [k, l[i]]))); }
// Premier fichier d'une archive zip
function dezip(b) {
  let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
  const c = b.readUInt32LE(e + 16), meth = b.readUInt16LE(c + 10), n = b.readUInt32LE(c + 20), o = b.readUInt32LE(c + 42);
  const d = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), z = b.subarray(d, d + n);
  return (meth ? inflateRawSync(z) : z).toString('utf8');
}
const texte = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&#160;|&#xa0;/gi, ' ').replace(/&ndash;|&#8211;/g, '–').replace(/\s+/g, ' ');
const echecs = [];
// Lance une source ; null si elle échoue
async function src(nom, fn) {
  const t = Date.now();
  try { const v = await fn(); if (v == null) throw new Error('vide'); console.log(`  ok  ${nom} (${((Date.now() - t) / 1000).toFixed(1)} s)`); return v; }
  catch (e) { echecs.push(nom); console.log(`  ÉCHEC ${nom} : ${e.cause?.code || e.message}`); return null; }
}

// ---------- Pays ----------
// Par région, « ISO3 + ISO2 + monnaie » (Natural Earth et Unicode CLDR) ; noms affichés par Intl côté page
const PAYS = {
  na: 'BMUBMBMD CANCACAD GRLGLDKK SPMPMEUR USAUSUSD',
  latam: 'ABWAWAWG AIAAIXCD ARGARARS ATGAGXCD BHSBSBSD BLMBLEUR BLZBZBZD BOLBOBOB BRABRBRL BRBBBBBD CHLCLCLP COLCOCOP CRICRCRC CUBCUCUP CUWCWXCG CYMKYKYD DMADMXCD DOMDODOP' +
    ' ECUECUSD FLKFKFKP GRDGDXCD GTMGTGTQ GUYGYGYD HNDHNHNL HTIHTHTG JAMJMJMD KNAKNXCD LCALCXCD MAFMFEUR MEXMXMXN MSRMSXCD NICNINIO PANPAPAB PERPEPEN PRIPRUSD PRYPYPYG' +
    ' SLVSVUSD SURSRSRD SXMSXXCG TCATCUSD TTOTTTTD URYUYUYU VCTVCXCD VENVEVES VGBVGUSD VIRVIUSD',
  eu: 'ALAAXEUR ALBALALL ANDADEUR ARMAMAMD AUTATEUR AZEAZAZN BELBEEUR BGRBGEUR BIHBABAM BLRBYBYN CHECHCHF CYPCYEUR CZECZCZK DEUDEEUR DNKDKDKK ESPESEUR ESTEEEUR FINFIEUR' +
    ' FRAFREUR FROFODKK GBRGBGBP GEOGEGEL GGYGGGBP GRCGREUR HRVHREUR HUNHUHUF IMNIMGBP IRLIEEUR ISLISISK ITAITEUR JEYJEGBP LIELICHF LTULTEUR LUXLUEUR LVALVEUR MCOMCEUR' +
    ' MDAMDMDL MKDMKMKD MLTMTEUR MNEMEEUR NLDNLEUR NORNONOK POLPLPLN PRTPTEUR ROURORON RUSRURUB SMRSMEUR SRBRSRSD SVKSKEUR SVNSIEUR SWESESEK TURTRTRY UKRUAUAH VATVAEUR' +
    ' XKXXKEUR',
  mena: 'AREAEAED BHRBHBHD DZADZDZD EGYEGEGP ESHEHMAD IRNIRIRR IRQIQIQD ISRILILS JORJOJOD KWTKWKWD LBNLBLBP LBYLYLYD MARMAMAD OMNOMOMR PSEPSILS QATQAQAR SAUSASAR SYRSYSYP' +
    ' TUNTNTND YEMYEYER',
  ssa: 'AGOAOAOA BDIBIBIF BENBJXOF BFABFXOF BWABWBWP CAFCFXAF CIVCIXOF CMRCMXAF CODCDCDF COGCGXAF COMKMKMF CPVCVCVE DJIDJDJF ERIERERN ETHETETB GABGAXAF GHAGHGHS GINGNGNF' +
    ' GMBGMGMD GNBGWXOF GNQGQXAF KENKEKES LBRLRLRD LSOLSLSL MDGMGMGA MLIMLXOF MOZMZMZN MRTMRMRU MUSMUMUR MWIMWMWK NAMNANAD NERNEXOF NGANGNGN RWARWRWF SDNSDSDG SENSNXOF' +
    ' SHNSHSHP SLESLSLE SOMSOSOS SSDSSSSP STPSTSTN SWZSZSZL SYCSCSCR TCDTDXAF TGOTGXOF TZATZTZS UGAUGUGX ZAFZAZAR ZMBZMZMW ZWEZWZWG',
  asia: 'AFGAFAFN BGDBDBDT BRNBNBND BTNBTBTN CHNCNCNY HKGHKHKD IDNIDIDR INDININR JPNJPJPY KAZKZKZT KGZKGKGS KHMKHKHR KORKRKRW LAOLALAK LKALKLKR MACMOMOP MDVMVMVR MMRMMMMK' +
    ' MNGMNMNT MYSMYMYR NPLNPNPR PAKPKPKR PHLPHPHP PRKKPKPW SGPSGSGD THATHTHB TJKTJTJS TKMTMTMT TLSTLUSD TWNTWTWD UZBUZUZS VNMVNVND',
  oce: 'ASMASUSD AUSAUAUD COKCKNZD FJIFJFJD FSMFMUSD GUMGUUSD KIRKIAUD MHLMHUSD MNPMPUSD NCLNCXPF NFKNFAUD NIUNUNZD NRUNRAUD NZLNZNZD PCNPNNZD PLWPWUSD PNGPGPGK PYFPFXPF' +
    ' SLBSBSBD TONTOTOP TUVTVAUD VUTVUVUV WLFWFXPF WSMWSWST',
};
const pays = new Map();
for (const [reg, s] of Object.entries(PAYS)) for (const c of s.split(' ')) pays.set(c.slice(0, 3), { iso2: c.slice(3, 5), reg, cur: c.slice(5) });
const ISO3 = Object.fromEntries([...pays].map(([k, p]) => [p.iso2, k]));
// Membres de la zone euro et année d'entrée : ils partagent le taux de la BCE
const EURO = { AUT: 1999, BEL: 1999, DEU: 1999, ESP: 1999, FIN: 1999, FRA: 1999, IRL: 1999, ITA: 1999, LUX: 1999, NLD: 1999, PRT: 1999, GRC: 2001, SVN: 2007, CYP: 2008, MLT: 2008, SVK: 2009, EST: 2011, LVA: 2014, LTU: 2015, HRV: 2023, BGR: 2026 };

// ---------- FMI ----------
const FMI = 'https://api.imf.org/external/sdmx/2.1/data/', FMI_H = { Accept: 'application/vnd.sdmx.data+csv;version=1.0.0' };
const fmiIso = c => ({ KOS: 'XKX', WBG: 'PSE' })[c] || c;
const WEO = { growth: 'NGDP_RPCH', infl: 'PCPIPCH', unemp: 'LUR', debt: 'GGXWDG_NGDP', ca: 'BCA_NGDPD', gdp: 'NGDPD', gdppc: 'NGDPDPC', pop: 'LP' };
const parCle = Object.fromEntries(Object.entries(WEO).map(([k, v]) => [v, k]));
// → { ISO3: { growth: { s: [[année, v]…], reel: dernière année constatée } } }
async function weo() {
  const cle = `IMF.RES,WEO/.${Object.values(WEO).join('+')}.A`;
  const [d, attr] = await Promise.all([
    lire(`${FMI}${cle}?startPeriod=${DEBUT}&endPeriod=${REF + 1}&detail=dataonly`, { headers: FMI_H, ms: 60000 }),
    lire(`${FMI}${cle}?startPeriod=${REF}&endPeriod=${REF}`, { headers: FMI_H, ms: 60000 })]);
  const out = {};
  for (const r of csvObj(d)) {
    const v = nb(r.OBS_VALUE), k = parCle[r.INDICATOR], c = fmiIso(r.COUNTRY);
    if (v != null && k && pays.has(c)) ((out[c] ??= {})[k] ??= { s: [] }).s.push([+r.TIME_PERIOD, v]);
  }
  for (const r of csvObj(attr)) { const e = out[fmiIso(r.COUNTRY)]?.[parCle[r.INDICATOR]], a = /\d{4}/.exec(r.LATEST_ACTUAL_ANNUAL_DATA || ''); if (e && a) e.reel = +a[0]; }
  for (const c in out) for (const k in out[c]) out[c][k].s.sort((a, b) => a[0] - b[0]);
  if (Object.keys(out).length < 150) throw new Error('incomplet');
  return out;
}
const mois = s => s.replace('-M', '-');
// Inflation mensuelle sur un an (indice national), 10 ans
async function fmiCpi() {
  const t = await lire(`${FMI}IMF.STA,CPI/.CPI._T.YOY_PCH_PA_PT.M?startPeriod=${AN - 10}-01&detail=dataonly`, { headers: FMI_H, ms: 60000 });
  const out = {};
  for (const r of csvObj(t)) { const v = nb(r.OBS_VALUE), c = fmiIso(r.COUNTRY); if (v != null && pays.has(c)) (out[c] ??= []).push([mois(r.TIME_PERIOD), v]); }
  for (const c in out) out[c].sort((a, b) => a[0] < b[0] ? -1 : 1);
  if (Object.keys(out).length < 100) throw new Error('incomplet');
  return out;
}
// Taux directeurs mensuels du FMI : seulement là où la série correspond bien au taux annoncé par la banque centrale
// (écartés après contrôle : Turquie = taux emprunteur, Bangladesh = taux d'escompte, Mongolie = taux de marché)
const FMI_TAUX = ['AZE', 'ARM', 'GEO', 'JOR', 'MDA', 'AGO', 'GTM', 'CRI', 'MUS', 'QAT', 'HND', 'TTO'];
async function fmiTaux() {
  const t = await lire(`${FMI}IMF.STA,MFS_IR/${FMI_TAUX.join('+')}.MFS166_RT_PT_A_PT.M?startPeriod=${DEBUT}-01&detail=dataonly`, { headers: FMI_H, ms: 40000 });
  const out = {};
  for (const r of csvObj(t)) { const v = nb(r.OBS_VALUE); if (v != null) (out[r.COUNTRY] ??= []).push([mois(r.TIME_PERIOD), v]); }
  for (const c in out) out[c] = paliers(out[c].sort((a, b) => a[0] < b[0] ? -1 : 1));
  return out;
}
// Suite de points → { ch: changements seulement, asof: date du dernier point }
function paliers(pts) { return { ch: pts.filter((p, i) => !i || p[1] !== pts[i - 1][1]), asof: pts.at(-1)?.[0] }; }

// ---------- Banque mondiale (CC BY 4.0) ----------
const BM = { growth: 'NY.GDP.MKTP.KD.ZG', infl: 'FP.CPI.TOTL.ZG', unemp: 'SL.UEM.TOTL.ZS', debt: 'GC.DOD.TOTL.GD.ZS', ca: 'BN.CAB.XOKA.GD.ZS', gdp: 'NY.GDP.MKTP.CD', gdppc: 'NY.GDP.PCAP.CD', pop: 'SP.POP.TOTL' };
async function banqueMondiale(k) {
  const j = await json(`https://api.worldbank.org/v2/country/all/indicator/${BM[k]}?format=json&per_page=20000&date=${DEBUT}:${REF}`, { ms: 40000 });
  const out = {};
  for (const r of j[1]) if (r.value != null && pays.has(r.countryiso3code) && !(k === 'debt' && r.value > 500)) // Somalie : dette aberrante dans la source
    (out[r.countryiso3code] ??= []).push([+r.date, r.value]);
  for (const c in out) out[c].sort((a, b) => a[0] - b[0]);
  return out;
}

// ---------- Banque des règlements internationaux ----------
// Archives complètes au format « une colonne par date » (l'API REST de la BRI est souvent en panne)
const bri = async nom => csv(dezip(await lire(`https://data.bis.org/static/bulk/${nom}_csv_col.zip`, { brut: true, ms: 40000 })));
async function briTaux() {
  const [h, ...L] = await bri('WS_CBPOL'), a = h.indexOf('REF_AREA'), out = {};
  for (const l of L) {
    if (l[0] !== 'D') continue;
    const pts = []; for (let i = 0; i < h.length; i++) if (/^\d{4}-\d\d-\d\d$/.test(h[i]) && h[i] >= DEBUT + '') { const v = nb(l[i]); if (v != null) pts.push([h[i], v]); }
    if (pts.length) out[l[a]] = paliers(pts);
  }
  if (Object.keys(out).length < 30) throw new Error('incomplet');
  return out;
}
async function briCpi() {
  const [h, ...L] = await bri('WS_LONG_CPI'), a = h.indexOf('REF_AREA'), u = h.indexOf('UNIT_MEASURE'), out = {};
  for (const l of L) {
    if (l[0] !== 'M' || l[u] !== '771' || !ISO3[l[a]]) continue;
    const pts = []; for (let i = 0; i < h.length; i++) if (/^\d{4}-\d\d$/.test(h[i]) && +h[i].slice(0, 4) >= AN - 10) { const v = nb(l[i]); if (v != null) pts.push([h[i], v]); }
    if (pts.length) out[ISO3[l[a]]] = pts;
  }
  return out;
}

// ---------- Banques centrales : la BRI est hebdomadaire, on complète avec le site officiel ----------
// Chaque lecteur rend une suite de points [[date, taux]…] ; une page d'accueil ne donne que le taux du jour
const page = re => async u => { const m = re.exec(texte(await lire(u))); if (!m) throw new Error('motif absent'); return m; };
const depuis = jour(NOW - 120 * DAY);
const OFFICIEL = {
  XM: async () => (csvObj(await lire('https://data-api.ecb.europa.eu/service/data/FM/B.U2.EUR.4F.KR.DFR.LEV?lastNObservations=6&format=csvdata&detail=dataonly'))).map(r => [r.TIME_PERIOD, +r.OBS_VALUE]).concat([[AUJ, null]]),
  GB: async () => csv(await lire(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${dBoE(depuis)}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`)).slice(1).filter(l => nb(l[1]) != null).map(l => [jour(Date.parse(l[0] + ' UTC')), +l[1]]),
  CA: async () => (await json(`https://www.bankofcanada.ca/valet/observations/V39079/json?start_date=${depuis}`)).observations.filter(o => nb(o.V39079?.v) != null).map(o => [o.d, +o.V39079.v]),
  NO: async () => csvObj(await lire(`https://data.norges-bank.no/api/data/IR/B.KPRA.SD.R?startPeriod=${depuis}&format=csv`), ';').map(r => [r.TIME_PERIOD, +r.OBS_VALUE]),
  SE: async () => (await json(`https://api.riksbank.se/swea/v1/Observations/SECBREPOEFF/${depuis}`)).map(o => [o.date, +o.value]),
  BR: async () => (await json(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json&dataInicial=${depuis.split('-').reverse().join('/')}&dataFinal=${AUJ.split('-').reverse().join('/')}`)).map(o => [o.data.split('/').reverse().join('-'), +o.valor]),
  US: async () => { const r = (await json('https://markets.newyorkfed.org/api/rates/unsecured/effr/last/90.json')).refRates; return r.filter(x => x.targetRateFrom != null).map(x => [x.effectiveDate, (x.targetRateFrom + x.targetRateTo) / 2, x.targetRateFrom, x.targetRateTo]).reverse(); },
  IN: async () => [[AUJ, +(await page(/Policy Repo Rate\s*:\s*([\d.]+)\s*%/i)('https://www.rbi.org.in/'))[1]]],
  UA: async () => [[AUJ, +(await page(/Current key policy rate \(Per Annum, %\)\s*(\d+)\s*(\.\d+)?/i)('https://bank.gov.ua/en/')).slice(1, 3).join('')]],
  TN: async () => [[AUJ, +(await page(/Taux d.int[^ ]*r[^ ]*t directeur au [\d/]+\s*:\s*([\d,]+)\s*%/i)('https://www.bct.gov.tn/'))[1].replace(',', '.')]],
  GH: async () => [[AUJ, +(await page(/([\d.]+)\s*Current Monetary Policy Rate/i)('https://www.bog.gov.gh/'))[1]]],
  TW: async () => { const m = await page(/Discount Rate (\d{4}-\d\d-\d\d) ([\d.]+)%/)('https://www.cbc.gov.tw/en/mp-2.html'); return [[AUJ, +m[2]]]; },
};
const MOIS3 = 'JanFebMarAprMayJunJulAugSepOctNovDec', dBoE = d => `${d.slice(8)}/${MOIS3.substr((+d.slice(5, 7) - 1) * 3, 3)}/${d.slice(0, 4)}`;

// Prochaine réunion : lue sur le calendrier officiel de chaque banque ; absente si la page n'est pas lisible.
// Date retenue = jour de la décision (dernier jour de la réunion).
const iso = (a, m, j) => { const k = typeof m === 'number' ? m : MOIS3.toLowerCase().indexOf(m.slice(0, 3).toLowerCase()) / 3 + 1; return k >= 1 ? `${a}-${String(k).padStart(2, '0')}-${String(j).padStart(2, '0')}` : ''; };
const MOIS_EN = '(January|February|March|April|May|June|July|August|September|October|November|December)';
const tous = (t, re, f) => [...t.matchAll(re)].map(f);
const bloc = (t, a, b, n = 6000) => { const i = t.search(a); if (i < 0) return ''; const s = t.slice(i, i + n), j = s.slice(5).search(b); return j < 0 ? s : s.slice(0, j + 5); };
const ANS = [AN, AN + 1];
const CALENDRIER = {
  US: ['https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm', t => ANS.flatMap(a => tous(bloc(t, RegExp(a + ' FOMC Meetings'), /\d{4} FOMC Meetings|Note:|\* The/), RegExp(MOIS_EN + '(?:/' + MOIS_EN + ')? (\\d+)(?:-(\\d+))?(?!\\d)(?!\\*? (?:Monetary Policy Strategy|\\(notation|\\(unsched))', 'g'), m => iso(a, m[2] || m[1], m[4] || m[3])))],
  XM: ['https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html', t => tous(t, /(\d\d)\/(\d\d)\/(\d{4}) Governing Council of the ECB: monetary policy meeting[^/]{0,80}?\(Day 2\)/g, m => `${m[3]}-${m[2]}-${m[1]}`)],
  GB: ['https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates', t => ANS.flatMap(a => tous(bloc(t, RegExp(a + ' confirmed dates'), /\d{4} (confirmed|provisional) dates|voting history/), RegExp('day (\\d+) ' + MOIS_EN, 'g'), m => iso(a, m[2], m[1])))],
  JP: ['https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm', t => ANS.flatMap(a => tous(bloc(t, RegExp(a + ' Table'), /\d{4} Table|Note:/), /([A-Z][a-z]{2,4})\.? (\d+) \([A-Z][a-z]+\.\), (?:([A-Z][a-z]{2,4})\.? )?(\d+) \(/g, m => iso(a, m[3] || m[1], m[4])))],
  CA: ['https://www.bankofcanada.ca/press/upcoming-events/', t => tous(t, RegExp(MOIS_EN + ' (\\d+), (\\d{4}) Interest Rate Announcement', 'g'), m => iso(m[3], m[1], m[2]))],
  CH: ['https://www.snb.ch/en/services-events/digital-services/event-schedule', t => tous(t, /(\d\d)\.(\d\d)\.(\d{4}) \d\d:\d\d Monetary policy assessment/g, m => `${m[3]}-${m[2]}-${m[1]}`)],
  AU: ['https://www.rba.gov.au/schedules-events/board-meeting-schedules.html', t => ANS.flatMap(a => tous(bloc(t, RegExp('schedule ' + a), /schedule \d{4}|Daylight/), RegExp('\\d+[–-](\\d+) ' + MOIS_EN, 'g'), m => iso(a, m[2], m[1])))],
  NO: ['https://www.norges-bank.no/en/news-events/calendar/', t => tous(t, /Policy rate decision(?: and Monetary Policy Report)? Policy rate decisions (\d+) ([A-Z][a-z]{2}) (\d{4})/g, m => iso(m[3], m[2], m[1]))],
  RU: ['https://www.cbr.ru/eng/dkp/cal_mp/', t => tous(t, RegExp('(\\d+) ' + MOIS_EN + ' (\\d{4}) Bank of Russia Board of Directors. key rate meeting', 'g'), m => iso(m[3], m[2], m[1]))],
  ZA: ['https://www.resbank.co.za/en/home/what-we-do/monetary-policy', t => tous(bloc(t, /UPCOMING ANNOUNCEMENTS/i, /RELATED PAGES/), RegExp('(\\d+) ' + MOIS_EN + ' (\\d{4})', 'g'), m => iso(m[3], m[2], m[1]))],
  HU: ['https://www.mnb.hu/en/monetary-policy/the-monetary-council', t => ANS.flatMap(a => tous(bloc(t, RegExp(a + ' H1 '), /\(NP\) = /), RegExp('(\\d+) ' + MOIS_EN + ' \\(P\\)', 'g'), m => iso(a, m[2], m[1])))],
  TR: ['https://www.tcmb.gov.tr/wps/wcm/connect/EN/TCMB+EN/Main+Menu/Announcements/Calendar', (t, h) => tous(h, RegExp('<tr[^>]*>\\s*<td[^>]*>\\s*' + MOIS_EN + ' (\\d+), (\\d{4})', 'g'), m => iso(m[3], m[1], m[2]))],
};
async function prochaine([u, f]) {
  const h = await lire(u), L = f(texte(h).replace(/&rsquo;/g, "'"), h).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
  if (!L.length) throw new Error('aucune date');
  return L.find(d => d >= AUJ) || '';
}
// Banques suivies : code BRI → [nom officiel en anglais]
const BANQUES = {
  US: 'Federal Reserve', XM: 'European Central Bank', JP: 'Bank of Japan', GB: 'Bank of England', CN: "People's Bank of China", CH: 'Swiss National Bank', CA: 'Bank of Canada', AU: 'Reserve Bank of Australia', NZ: 'Reserve Bank of New Zealand',
  SE: 'Sveriges Riksbank', NO: 'Norges Bank', DK: 'Danmarks Nationalbank', IS: 'Central Bank of Iceland', PL: 'Narodowy Bank Polski', CZ: 'Czech National Bank', HU: 'Magyar Nemzeti Bank', RO: 'National Bank of Romania', RS: 'National Bank of Serbia', MK: 'National Bank of the Republic of North Macedonia', UA: 'National Bank of Ukraine', RU: 'Bank of Russia', TR: 'Central Bank of the Republic of Türkiye',
  IN: 'Reserve Bank of India', KR: 'Bank of Korea', TW: 'Central Bank of the Republic of China (Taiwan)', HK: 'Hong Kong Monetary Authority', ID: 'Bank Indonesia', MY: 'Bank Negara Malaysia', PH: 'Bangko Sentral ng Pilipinas', TH: 'Bank of Thailand',
  BR: 'Banco Central do Brasil', MX: 'Banco de México', CL: 'Banco Central de Chile', CO: 'Banco de la República', PE: 'Banco Central de Reserva del Perú', AR: 'Banco Central de la República Argentina',
  ZA: 'South African Reserve Bank', MA: 'Bank Al-Maghrib', TN: 'Banque Centrale de Tunisie', GH: 'Bank of Ghana', SA: 'Saudi Central Bank', KW: 'Central Bank of Kuwait', IL: 'Bank of Israel',
};

// ---------- Courbes des taux d'État ----------
// Chaque lecteur rend [[date, { mois: taux }]…] sur ~13 mois ; pts = dernier jour, prev = 1 mois avant, y1 = 1 an avant
const D400 = jour(NOW - 400 * DAY), DATE_BOE = d => jour(Date.parse(d + ' UTC'));
const large = (L, d, cols) => L.map(l => [d(l), Object.fromEntries(cols(l).filter(c => c[1] != null))]).filter(x => x[0] >= D400 && Object.keys(x[1]).length > 1);
const long = L => { const m = {}; for (const [d, k, v] of L) if (v != null && d >= D400) (m[d] ??= {})[k] = v; return Object.entries(m); };
const COURBES = {
  US: async () => {
    const L = []; for (const a of [AN - 1, AN]) {
      const t = await lire(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${a}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${a}&page&_format=csv`).catch(e => { if (a === AN) return ''; throw e; });
      const [h, ...R] = csv(t); if (!h) continue;
      const m = h.map(c => { const x = /([\d.]+) (Mo|Yr)/i.exec(c); return x && x[1] * (/yr/i.test(x[2]) ? 12 : 1); });
      L.push(...large(R.filter(l => l[0]), l => l[0].replace(/(\d+)\/(\d+)\/(\d+)/, '$3-$1-$2'), l => l.slice(1).map((v, i) => [m[i + 1], nb(v)])));
    } return L;
  },
  EU: async () => long(csvObj(await lire(`https://data-api.ecb.europa.eu/service/data/YC/B.U2.EUR.4F.G_N_A.SV_C_YM.${[3, 6].map(m => `SR_${m}M`).concat([1, 2, 3, 5, 7, 10, 15, 20, 30].map(a => `SR_${a}Y`)).join('+')}?startPeriod=${D400}&format=csvdata&detail=dataonly`, { ms: 30000 }))
    .map(r => { const x = /SR_(\d+)([MY])/.exec(r.DATA_TYPE_FM); return [r.TIME_PERIOD, x[1] * (x[2] === 'Y' ? 12 : 1), nb(r.OBS_VALUE)]; })),
  DE: async () => {
    const L = []; for (const a of [1, 2, 3, 5, 7, 10, 15, 20, 30]) {
      const t = await lire(`https://api.statistiken.bundesbank.de/rest/data/BBSIS/D.I.ZST.ZI.EUR.S1311.B.A604.R${String(a).padStart(2, '0')}XX.R.A.A._Z._Z.A?startPeriod=${D400}&format=csv&lang=en`);
      for (const l of csv(t, t.includes(';') ? ';' : ',')) if (/^\d{4}-\d\d-\d\d$/.test(l[0])) L.push([l[0], a * 12, nb(l[1].replace(',', '.'))]);
    } return long(L);
  },
  UK: async () => large(csv(await lire(`https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom=${dBoE(D400)}&Dateto=now&SeriesCodes=IUDSNPY,IUDMNPY,IUDLNPY&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N`)).slice(1).filter(l => l[1]), l => DATE_BOE(l[0]), l => [[60, nb(l[1])], [120, nb(l[2])], [240, nb(l[3])]]),
  JP: async () => {
    const b = 'https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/', L = [];
    for (const u of ['historical/jgbcme_all.csv', 'jgbcme.csv']) {
      const R = csv(await lire(b + u, { ms: 40000 })), h = R.find(l => l[0] === 'Date');
      L.push(...large(R.filter(l => /^\d{4}\/\d/.test(l[0])), l => l[0].split('/').map((x, i) => i ? x.padStart(2, '0') : x).join('-'), l => l.slice(1).map((v, i) => [parseInt(h[i + 1]) * 12, nb(v)])));
    } return L;
  },
  CA: async () => { const S = { 'BD.CDN.2YR.DQ.YLD': 24, 'BD.CDN.3YR.DQ.YLD': 36, 'BD.CDN.5YR.DQ.YLD': 60, 'BD.CDN.7YR.DQ.YLD': 84, 'BD.CDN.10YR.DQ.YLD': 120, 'BD.CDN.LONG.DQ.YLD': 360 }; return (await json(`https://www.bankofcanada.ca/valet/observations/${Object.keys(S).join(',')}/json?start_date=${D400}`)).observations.map(o => [o.d, Object.fromEntries(Object.entries(S).filter(([k]) => nb(o[k]?.v) != null).map(([k, m]) => [m, +o[k].v]))]).filter(x => Object.keys(x[1]).length > 1); },
  CH: async () => long(csv((await lire(`https://data.snb.ch/api/cube/rendeiduebd/data/csv/en?fromDate=${D400}`)).replace(/^\ufeff/, ''), ';').filter(l => l[1] === 'CHF').map(l => [l[0], parseInt(l[2]) * 12, nb(l[3])])),
  AU: async () => large(csv(await lire('https://www.rba.gov.au/statistics/tables/csv/f2-data.csv')).filter(l => /^\d\d-[A-Z][a-z]{2}-\d{4}$/.test(l[0])), l => DATE_BOE(l[0].replace(/-/g, ' ')), l => [24, 36, 60, 120].map((m, i) => [m, nb(l[i + 1])])),
  NO: async () => long(csvObj(await lire(`https://data.norges-bank.no/api/data/GOVT_GENERIC_RATES/B...?startPeriod=${D400}&format=csv`, { ms: 30000 }), ';').map(r => [r.TIME_PERIOD, parseInt(r.TENOR) * (/Y/.test(r.TENOR) ? 12 : 1), nb(r.OBS_VALUE)])),
  // API de la Riksbank limitée à quelques appels par minute sans clé : une échéance après l'autre
  SE: async () => { const L = []; for (const [k, m] of [['2YC', 24], ['5YC', 60], ['7YC', 84], ['10YC', 120]]) for (const o of await json(`https://api.riksbank.se/swea/v1/Observations/SEGVB${k}/${D400}`)) L.push([o.date, m, nb(o.value)]); return long(L); },
};
const ISO_COURBE = { US: 'USA', DE: 'DEU', UK: 'GBR', JP: 'JPN', CA: 'CAN', CH: 'CHE', AU: 'AUS', NO: 'NOR', SE: 'SWE' };
const avant = (L, t) => { const d = jour(t); return L.filter(x => x[0] <= d).at(-1); };
function courbe(L) {
  L.sort((a, b) => a[0] < b[0] ? -1 : 1);
  // dernier jour vraiment complet : une échéance publiée en retard ne doit pas trouer la courbe
  const max = Math.max(...L.slice(-10).map(x => Object.keys(x[1]).length)), fin = L.filter(x => Object.keys(x[1]).length === max).at(-1);
  const t = Date.parse(fin[0]), pts = x => x && Object.entries(x[1]).map(([m, v]) => [+m, r5(v)]).sort((a, b) => a[0] - b[0]);
  const m1 = avant(L, t - 30 * DAY), a1 = avant(L, t - 365 * DAY);
  return { at, date: fin[0], pts: pts(fin), ...(m1 && { prev: pts(m1), prevd: m1[0] }), ...(a1 && { y1: pts(a1), y1d: a1[0] }) };
}

// ---------- Eurostat / OCDE ----------
// Réponse JSON-stat à deux dimensions utiles (geo, time) → { geo: [[date, v]…] }
async function eurostat(jeu, q) {
  const j = await json(`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${jeu}?format=JSON&${q}`, { ms: 25000 });
  const G = Object.entries(j.dimension.geo.category.index), T = Object.entries(j.dimension.time.category.index), n = T.length, out = {};
  for (const [g, i] of G) { const s = T.map(([d, k]) => [d, j.value[i * n + k]]).filter(p => p[1] != null).sort((a, b) => a[0] < b[0] ? -1 : 1); if (s.length) out[g] = s; }
  return out;
}
// Taux longs mensuels (10 ans) : OCDE puis Eurostat (le plus récent des deux)
async function ocde10() {
  const t = await ocde(`OECD.SDD.STES,DSD_STES@DF_FINMARK,4.0/.M.IRLT.PA.....?startPeriod=${AN - 1}-06&dimensionAtObservation=AllDimensions&format=csvfile`), out = {};
  for (const r of csvObj(t)) { const v = nb(r.OBS_VALUE); if (v != null && pays.has(r.REF_AREA)) (out[r.REF_AREA] ??= []).push([r.TIME_PERIOD, v]); }
  for (const c in out) out[c].sort((a, b) => a[0] < b[0] ? -1 : 1);
  return out;
}

// ---------- Chiffres clés États-Unis et zone euro ----------
const L9 = (en, fr, es, pt, de, it, ar, zh, ja) => ({ en, fr, es, pt, de, it, ar, zh, ja });
const LIB = {
  cpi: L9('Inflation (year on year)', 'Inflation (sur un an)', 'Inflación (interanual)', 'Inflação (em 12 meses)', 'Inflation (gegenüber Vorjahr)', 'Inflazione (annua)', 'التضخم (على أساس سنوي)', '通胀率（同比）', 'インフレ率（前年比）'),
  core: L9('Core inflation (excl. food and energy)', 'Inflation sous-jacente (hors alimentation et énergie)', 'Inflación subyacente (sin alimentos ni energía)', 'Inflação subjacente (sem alimentos e energia)', 'Kerninflation (ohne Lebensmittel und Energie)', 'Inflazione di fondo (esclusi alimentari ed energia)', 'التضخم الأساسي (دون الغذاء والطاقة)', '核心通胀率（不含食品和能源）', 'コアインフレ率（食品・エネルギー除く）'),
  unemp: L9('Unemployment rate', 'Taux de chômage', 'Tasa de desempleo', 'Taxa de desemprego', 'Arbeitslosenquote', 'Tasso di disoccupazione', 'معدل البطالة', '失业率', '失業率'),
  payrolls: L9('Jobs created (non-farm, monthly)', "Créations d'emplois (hors agriculture, par mois)", 'Empleos creados (no agrícolas, al mes)', 'Empregos criados (não agrícolas, por mês)', 'Neue Stellen (ohne Landwirtschaft, pro Monat)', 'Posti di lavoro creati (non agricoli, al mese)', 'الوظائف الجديدة (غير الزراعية، شهرياً)', '新增非农就业（每月）', '非農業部門雇用者数（前月差）'),
  wages: L9('Hourly wages (year on year)', 'Salaire horaire (sur un an)', 'Salario por hora (interanual)', 'Salário por hora (em 12 meses)', 'Stundenlöhne (gegenüber Vorjahr)', 'Salari orari (annua)', 'الأجر بالساعة (على أساس سنوي)', '平均时薪（同比）', '時間当たり賃金（前年比）'),
  jolts: L9('Job openings', "Offres d'emploi non pourvues", 'Vacantes de empleo', 'Vagas de emprego abertas', 'Offene Stellen', 'Posti vacanti', 'الوظائف الشاغرة', '职位空缺', '求人件数'),
  ppi: L9('Producer prices (year on year)', 'Prix à la production (sur un an)', 'Precios de producción (interanual)', 'Preços no produtor (em 12 meses)', 'Erzeugerpreise (gegenüber Vorjahr)', 'Prezzi alla produzione (annua)', 'أسعار المنتجين (على أساس سنوي)', '生产者价格（同比）', '生産者物価（前年比）'),
  effr: L9('Fed funds rate (effective)', 'Taux des fonds fédéraux (effectif)', 'Tipo de los fondos federales (efectivo)', 'Taxa dos fundos federais (efetiva)', 'Fed-Funds-Satz (effektiv)', 'Tasso sui fed funds (effettivo)', 'سعر الأموال الفيدرالية (الفعلي)', '联邦基金利率（有效）', 'FF金利（実効）'),
  mortgage: L9('30-year mortgage rate', 'Taux immobilier à 30 ans', 'Tipo hipotecario a 30 años', 'Taxa hipotecária a 30 anos', 'Hypothekenzins, 30 Jahre', 'Mutuo a 30 anni', 'سعر الرهن العقاري لـ30 عاماً', '30年期房贷利率', '30年住宅ローン金利'),
  indpro: L9('Industrial production (year on year)', 'Production industrielle (sur un an)', 'Producción industrial (interanual)', 'Produção industrial (em 12 meses)', 'Industrieproduktion (gegenüber Vorjahr)', 'Produzione industriale (annua)', 'الإنتاج الصناعي (على أساس سنوي)', '工业产出（同比）', '鉱工業生産（前年比）'),
  gdp: L9('GDP growth (quarter on quarter)', 'Croissance du PIB (sur un trimestre)', 'Crecimiento del PIB (trimestral)', 'Crescimento do PIB (trimestral)', 'BIP-Wachstum (gegenüber Vorquartal)', 'Crescita del PIL (trimestrale)', 'نمو الناتج المحلي (على أساس فصلي)', 'GDP增长（环比）', 'GDP成長率（前期比）'),
  retail: L9('Retail sales volume (year on year)', 'Ventes au détail en volume (sur un an)', 'Ventas minoristas en volumen (interanual)', 'Vendas a retalho em volume (em 12 meses)', 'Einzelhandelsumsatz, real (gegenüber Vorjahr)', 'Vendite al dettaglio in volume (annua)', 'حجم مبيعات التجزئة (على أساس سنوي)', '零售销售量（同比）', '小売売上数量（前年比）'),
  conf: L9('Consumer confidence', 'Confiance des consommateurs', 'Confianza del consumidor', 'Confiança dos consumidores', 'Verbrauchervertrauen', 'Fiducia dei consumatori', 'ثقة المستهلكين', '消费者信心', '消費者信頼感'),
  m3: L9('Money supply M3 (year on year)', 'Masse monétaire M3 (sur un an)', 'Masa monetaria M3 (interanual)', 'Massa monetária M3 (em 12 meses)', 'Geldmenge M3 (gegenüber Vorjahr)', 'Massa monetaria M3 (annua)', 'المعروض النقدي M3 (على أساس سنوي)', '货币供应量M3（同比）', 'マネーサプライM3（前年比）'),
  dfr: L9('ECB deposit rate', 'Taux de dépôt de la BCE', 'Tipo de depósito del BCE', 'Taxa de depósito do BCE', 'EZB-Einlagensatz', 'Tasso sui depositi BCE', 'سعر الإيداع لدى البنك المركزي الأوروبي', '欧洲央行存款利率', 'ECB預金金利'),
};
// Glissement annuel, par date exacte (un mois manquant ne décale rien)
const surUnAn = S => { const m = new Map(S); return S.map(([d, v]) => { const a = m.get(`${d.slice(0, 4) - 1}${d.slice(4)}`); return [d, a ? (v / a - 1) * 100 : null]; }).filter(p => p[1] != null).map(([d, v]) => [d, Math.round(v * 10) / 10]); };
// Écart avec le mois précédent, seulement si les deux mois existent
const ecart = S => { const m = new Map(S); return S.map(([d, v]) => { const t = new Date(d + '-01T00:00Z'); t.setUTCMonth(t.getUTCMonth() - 1); const a = m.get(t.toISOString().slice(0, 7)); return [d, a == null ? null : v - a]; }).filter(p => p[1] != null); };
const fiche = (id, unit, S) => { const s = S.slice(-60).map(([d, v]) => [d, r5(v)]); return s.length < 2 ? null : { id, label: LIB[id], unit, v: s.at(-1)[1], d: s.at(-1)[0], p: s.at(-2)[1], at, s }; };
async function bls() {
  const ids = ['CUUR0000SA0', 'CUUR0000SA0L1E', 'LNS14000000', 'CES0000000001', 'CES0500000003', 'JTS000000000000000JOL', 'WPUFD4'];
  const j = JSON.parse(await lire('https://api.bls.gov/publicAPI/v1/timeseries/data/', { ms: 30000, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seriesid: ids, startyear: '' + (AN - 6), endyear: '' + AN }) }));
  if (j.status !== 'REQUEST_SUCCEEDED') throw new Error(j.message?.[0] || j.status);
  const S = Object.fromEntries(j.Results.series.map(s => [s.seriesID, s.data.filter(x => /^M(0\d|1[0-2])$/.test(x.period) && nb(x.value) != null).map(x => [`${x.year}-${x.period.slice(1)}`, +x.value]).sort((a, b) => a[0] < b[0] ? -1 : 1)]));
  const L = [fiche('cpi', '%', surUnAn(S[ids[0]])), fiche('core', '%', surUnAn(S[ids[1]])), fiche('unemp', '%', S[ids[2]]), fiche('payrolls', 'k', ecart(S[ids[3]])), fiche('wages', '%', surUnAn(S[ids[4]])), fiche('jolts', 'k', S[ids[5]]), fiche('ppi', '%', surUnAn(S[ids[6]]))].filter(Boolean);
  if (!L.length) throw new Error('vide'); return L;
}
const USA = [
  ['BLS', bls],
  ['NY Fed', async () => { const L = (await json(`https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=${AN - 5}-01-01&endDate=${AUJ}`)).refRates, m = {}; for (const x of L.reverse()) m[x.effectiveDate.slice(0, 7)] = x.percentRate; return [fiche('effr', '%', Object.entries(m).sort((a, b) => a[0] < b[0] ? -1 : 1))]; }],
  ['Freddie Mac', async () => [fiche('mortgage', '%', csv(await lire('https://www.freddiemac.com/pmms/docs/PMMS_history.csv')).slice(1).filter(l => nb(l[1]) != null).map(l => { const [m, j, a] = l[0].split('/'); return [iso(a, +m, j), +l[1]]; }))]],
  ['Fed G.17', async () => { const S = []; for (const l of (await lire('https://www.federalreserve.gov/releases/g17/ipdisk/ip_sa.txt', { ms: 30000 })).split('\n')) { const m = /^"B50001"\s+(\d{4})\s+(.*)/.exec(l); if (m && +m[1] >= AN - 7) m[2].trim().split(/\s+/).forEach((v, i) => S.push([`${m[1]}-${String(i + 1).padStart(2, '0')}`, +v])); } return [fiche('indpro', '%', surUnAn(S))]; }],
  ['OCDE PIB', async () => [fiche('gdp', '%', csvObj(await ocde(`OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q.Y.USA.S1..B1GQ......G1.?startPeriod=${AN - 15}-Q1&format=csvfile`)).map(r => [r.TIME_PERIOD, Math.round(r.OBS_VALUE * 10) / 10]).sort((a, b) => a[0] < b[0] ? -1 : 1))]],
];
const bce = async k => csvObj(await lire(`https://data-api.ecb.europa.eu/service/data/${k}?startPeriod=${AN - 6}&format=csvdata&detail=dataonly`, { ms: 25000 })).map(r => [r.TIME_PERIOD, +(+r.OBS_VALUE).toFixed(2)]);
const ez = async (id, unit, jeu, q) => { const r = await eurostat(jeu, `geo=EA21&geo=EA20&sinceTimePeriod=${AN - (id === 'gdp' ? 15 : 6)}&${q}`); return [fiche(id, unit, r.EA21 || r.EA20)]; };
const EA = [
  ['BCE HICP', async () => [fiche('cpi', '%', await bce('HICP/M.U2.N.000000.4D0.ANR'))]],
  ['BCE HICP sous-jacent', async () => [fiche('core', '%', await bce('HICP/M.U2.N.XEF000.4D0.ANR'))]],
  ['Eurostat chômage', () => ez('unemp', '%', 'une_rt_m', 's_adj=SA&age=TOTAL&sex=T&unit=PC_ACT')],
  ['Eurostat PIB', () => ez('gdp', '%', 'namq_10_gdp', 'unit=CLV_PCH_PRE&s_adj=SCA&na_item=B1GQ')],
  ['Eurostat industrie', () => ez('indpro', '%', 'sts_inpr_m', 'unit=PCH_SM&s_adj=CA&nace_r2=B-D')],
  ['Eurostat ventes', () => ez('retail', '%', 'sts_trtu_m', 'unit=PCH_SM&s_adj=CA&indic_bt=VOL_SLS&nace_r2=G47')],
  ['Eurostat confiance', () => ez('conf', 'pts', 'ei_bsco_m', 'indic=BS-CSMCI&s_adj=SA&unit=BAL')],
  ['BCE M3', async () => [fiche('m3', '%', await bce('BSI/M.U2.Y.V.M30.X.I.U2.2300.Z01.A'))]],
  ['BCE taux de dépôt', async () => [fiche('dfr', '%', (await bce('FM/B.U2.EUR.4F.KR.DFR.LEV')).filter(p => p[0] <= AUJ))]],
];

const CREDITS = [
  ...(SANS_FMI ? [] : [{ name: 'International Monetary Fund, World Economic Outlook, Consumer Price Index and Monetary and Financial Statistics databases', url: 'https://data.imf.org', licence: 'IMF Data terms: free reuse with attribution; commercial reuse needs written permission (copyright@imf.org)', required: true }]),
  { name: 'World Bank, World Development Indicators', url: 'https://data.worldbank.org', licence: 'CC BY 4.0', required: true },
  { name: 'Bank for International Settlements, central bank policy rates and consumer prices', url: 'https://data.bis.org', licence: 'BIS terms of permitted use of statistics (attribution, no endorsement)', required: true },
  { name: 'OECD, Main Economic Indicators and Quarterly National Accounts', url: 'https://data-explorer.oecd.org', licence: 'CC BY 4.0', required: true },
  { name: 'Eurostat', url: 'https://ec.europa.eu/eurostat', licence: 'Free reuse with acknowledgement (Decision 2011/833/EU)', required: true },
  { name: 'European Central Bank', url: 'https://data.ecb.europa.eu', licence: 'Free reuse with source', required: true },
  { name: 'Reserve Bank of Australia', url: 'https://www.rba.gov.au/statistics/', licence: 'CC BY 4.0', required: true },
  { name: 'Freddie Mac, Primary Mortgage Market Survey', url: 'https://www.freddiemac.com/pmms', licence: 'Use permitted with attribution', required: true },
  { name: 'Bank of England', url: 'https://www.bankofengland.co.uk/boeapps/database/', licence: 'Reuse with acknowledgement', required: true },
  { name: 'Bank of Canada', url: 'https://www.bankofcanada.ca/valet/docs', licence: 'Bank of Canada terms (attribution)', required: true },
  { name: 'Deutsche Bundesbank', url: 'https://www.bundesbank.de/en/statistics', licence: 'Free reuse with source', required: true },
  { name: 'Ministry of Finance, Japan', url: 'https://www.mof.go.jp/english/policy/jgbs/reference/interest_rate/', licence: 'Reuse with source', required: true },
  { name: 'Swiss National Bank', url: 'https://data.snb.ch', licence: 'Reuse with source', required: true },
  { name: 'Norges Bank', url: 'https://data.norges-bank.no', licence: 'Reuse with source', required: true },
  { name: 'Sveriges Riksbank', url: 'https://www.riksbank.se', licence: 'Reuse with source', required: true },
  { name: 'U.S. Department of the Treasury, Bureau of Labor Statistics, Federal Reserve', url: 'https://home.treasury.gov', licence: 'Public domain', required: false },
  { name: 'Natural Earth', url: 'https://www.naturalearthdata.com', licence: 'Public domain', required: false },
];

// ---------- Assemblage ----------
async function principal(dossier) {
  const t0 = Date.now(), sortie = resolve(dossier), lireOld = f => readFile(join(sortie, f), 'utf8').then(JSON.parse).catch(() => null);
  const old = await lireOld('eco.json') || {};
  const fmi = (n, f) => SANS_FMI ? null : src(n, f);
  const [W1, C1, T1, P1, P2, OFF, NEXT, CRB, O10, E10, U, Z] = await Promise.all([
    fmi('FMI WEO', weo), fmi('FMI prix', fmiCpi), fmi('FMI taux', fmiTaux),
    src('BRI taux directeurs', briTaux), src('BRI prix', briCpi),
    Promise.all(Object.entries(OFFICIEL).map(async ([k, f]) => [k, await src('banque centrale ' + k, f)])).then(Object.fromEntries),
    Promise.all(Object.entries(CALENDRIER).map(async ([k, c]) => [k, await src('réunions ' + k, () => prochaine(c).then(d => d || ' '))])).then(Object.fromEntries),
    Promise.all(Object.entries(COURBES).map(async ([k, f]) => [k, await src('courbe ' + k, async () => courbe(await f()))])).then(Object.fromEntries),
    src('OCDE 10 ans', ocde10), src('Eurostat 10 ans', () => eurostat('irt_lt_mcby_m', `sinceTimePeriod=${AN - 1}-06`)),
    Promise.all(USA.map(async ([n, f]) => await src(n, f))), Promise.all(EA.map(async ([n, f]) => await src(n, f))),
  ]);
  const wb = {}; await Promise.all(Object.keys(BM).map(async k => { wb[k] = await src('Banque mondiale ' + k, () => banqueMondiale(k)); }));

  // Taux directeurs : base BRI, prolongée par le site officiel quand il est plus récent
  const taux = {};
  for (const id of Object.keys(BANQUES)) {
    const b = P1?.[id], o = OFF[id], anc = (old.cb || []).find(c => c.id === id);
    // BRI en panne : on repart de notre relevé précédent
    let ch = b ? b.ch.map(p => [...p]) : [], asof = b?.asof || '', lo, hi;
    if (!P1 && anc) { if (anc.prev != null) ch.push([anc.prevd, anc.prev]); ch.push([anc.date, anc.rate]); asof = anc.asof; }
    if (anc?.lo != null && anc.rate === ch.at(-1)?.[1]) { lo = anc.lo; hi = anc.hi; }
    if (o) for (const [d, v, l, h] of o) {
      if (l != null) { lo = l; hi = h; }
      if (!d || d > AUJ || (asof && d <= asof && v !== null)) continue;
      if (v !== null && v !== ch.at(-1)?.[1]) {
        // page du jour : date exacte de la décision inconnue, sauf si notre relevé précédent date de moins de 3 jours
        const vu = o.length === 1 && anc && anc.rate === v ? anc.date : o.length > 1 || (anc?.asof && anc.rate !== v && Date.parse(AUJ) - Date.parse(anc.asof) < 3 * DAY) ? d : null;
        if (!ch.length && anc && anc.prev != null) ch.push([anc.prevd, anc.prev]);
        else if (!ch.length && anc && anc.rate !== v) ch.push([anc.date, anc.rate]);
        ch.push([vu, v]);
      }
      asof = d;
    }
    if (ch.length && Date.parse(AUJ) - Date.parse(asof) < 200 * DAY && !(anc && anc.asof > asof)) taux[id] = { ch, asof, ...(lo != null && { lo, hi }) };
    else if (anc && (!P1 || (OFFICIEL[id] && !o))) taux[id] = { anc }; // notre relevé précédent est plus frais que la BRI
  }
  const cb = Object.entries(taux).map(([id, t]) => {
    const anc = (old.cb || []).find(c => c.id === id), n = NEXT[id] === ' ' ? undefined : NEXT[id] || (anc?.next >= AUJ ? anc.next : undefined);
    if (t.anc) { const { next, ...r } = t.anc; return { ...r, ...(n && { next: n }) }; }
    const [d, v] = t.ch.at(-1), a = t.ch.at(-2);
    return { id, iso2: id === 'XM' ? 'EU' : id, bank: BANQUES[id], rate: v, ...(t.lo != null && { lo: t.lo, hi: t.hi }), date: d, prev: a ? a[1] : null, prevd: a ? a[0] : null, asof: t.asof, ...(n && { next: n }) };
  });
  const parId = Object.fromEntries(cb.map(c => [c.id, c]));
  const taux1 = c => { // fiche courte pour le tableau des pays
    const id = EURO[c] ? 'XM' : pays.get(c).iso2, b = parId[id];
    if (b) return { v: b.rate, d: b.date, prev: b.prev, prevd: b.prevd, asof: b.asof };
    const f = T1?.[c]; if (f && Date.parse(AUJ) - Date.parse(f.asof + '-28') < 130 * DAY) { const p = f.ch.at(-1), a = f.ch.at(-2); return { v: r5(p[1]), d: p[0], prev: a ? r5(a[1]) : null, prevd: a ? a[0] : null, asof: f.asof }; }
    return T1 || SANS_FMI ? null : old.countries?.[c]?.rate || null;
  };

  // Pays
  const countries = {}, series = {};
  let nOld = 0;
  for (const [c, p] of pays) {
    const w = W1?.[c], a = old.countries?.[c], sa = await lireOld(`eco/${c}.json`), e = { iso2: p.iso2, reg: p.reg, cur: p.cur }, s = { iso3: c };
    let n = 0;
    for (const k of ['pop', 'gdp', 'gdppc', 'growth', 'infl', 'unemp', 'debt', 'ca']) {
      let S = w?.[k]?.s, x = null;
      // mauvaise année de base ou pays suspendu au FMI : la dernière valeur doit rester récente
      if (S) {
        const L = S.filter(q => q[0] <= REF), q = L.at(-1);
        if (q && q[0] >= REF - 3) { const nx = S.find(z => z[0] === REF + 1), z = L.find(y => y[0] === q[0] - 1); x = { v: r5(q[1]), y: q[0], p: z ? r5(z[1]) : null, ...(q[0] > (w[k].reel ?? q[0] - 1) && { f: 1 }), ...(nx && (k === 'growth' || k === 'infl') && { n: r5(nx[1]) }) }; S = L; }
      }
      if (!x && !W1 && !SANS_FMI && a?.[k]) { x = a[k]; S = sa?.[k]; nOld++; } // FMI en panne : on garde l'ancien
      if (!x) {
        const B = wb[k]?.[c], q = B?.at(-1);
        if (q && q[0] >= REF - 6) { const z = B.at(-2); x = { v: r5(q[1]), y: q[0], p: z && z[0] === q[0] - 1 ? r5(z[1]) : null }; S = B; }
        else if (!wb[k] && a?.[k]) { x = a[k]; S = sa?.[k]; }
      }
      e[k] = x; if (x) n++;
      if (x && S && ['growth', 'infl', 'unemp', 'debt', 'gdp'].includes(k)) s[k] = S.map(q => [q[0], r5(q[1])]);
    }
    // inflation mensuelle : une seule source par pays, la plus à jour
    const m = [P2?.[c], C1?.[c]].filter(Boolean).sort((x, y) => y.at(-1)[0].localeCompare(x.at(-1)[0]))[0], d = m?.at(-1);
    if (d && !((!P2 || !C1) && a?.infl_m?.d >= d[0])) {
      e.infl_m = +d[0].slice(0, 4) >= AN - 1 ? { v: r5(d[1]), d: d[0] } : null;
      s.infl_m = m.map(q => [q[0], r5(q[1])]);
    } else { e.infl_m = !P2 || !C1 ? a?.infl_m || null : null; if (sa?.infl_m) s.infl_m = sa.infl_m; }
    e.rate = taux1(c);
    const id = EURO[c] ? 'XM' : p.iso2, T = taux[id]?.ch || T1?.[c]?.ch;
    if (e.rate && T) { s.rate = T.filter(q => q[0] && (!EURO[c] || +q[0].slice(0, 4) >= EURO[c])).map(q => [q[0], r5(q[1])]).slice(-150); if (T.at(-1)[0] == null) s.rate.push([null, T.at(-1)[1]]); }
    if (e.rate && sa?.rate && (!T || (!P1 && taux[id]))) { const q = s.rate?.at(-1); s.rate = q && q[1] !== sa.rate.at(-1)[1] ? [...sa.rate, q] : sa.rate; }
    if (n < 2) continue; // territoire sans statistiques
    countries[c] = e; series[c] = s;
  }

  // Courbes et taux à 10 ans
  const curves = {}; for (const k in COURBES) { const v = CRB[k] || old.curves?.[k]; if (v) curves[k] = v; }
  const y10 = {};
  const eu10 = Object.fromEntries(Object.entries(E10 || {}).map(([g, s]) => [ISO3[{ EL: 'GR', UK: 'GB' }[g] || g], s]).filter(x => x[0]));
  for (const c of pays.keys()) {
    const s = [O10?.[c], eu10[c]].filter(Boolean).sort((x, y) => y.at(-1)[0].localeCompare(x.at(-1)[0]))[0];
    if (s && Date.parse(AUJ) - Date.parse(s.at(-1)[0] + '-28') < 150 * DAY) { const [d, v] = s.at(-1); y10[c] = { v: r5(v), d, p: s.length > 1 ? r5(s.at(-2)[1]) : null, y1: r5(s.find(q => q[0] === `${d.slice(0, 4) - 1}${d.slice(4)}`)?.[1]) }; }
    else if ((!O10 || !E10) && old.y10?.[c]) y10[c] = old.y10[c];
  }
  for (const [k, c] of Object.entries(ISO_COURBE)) { const x = curves[k], v = L => L?.find(q => q[0] === 120)?.[1] ?? null; if (x && v(x.pts) != null) y10[c] = { v: v(x.pts), d: x.date, p: v(x.prev), y1: v(x.y1) }; }

  const fusion = (R, anc, ordre) => { const m = new Map((anc || []).map(x => [x.id, x])); for (const x of R.flat()) if (x) m.set(x.id, x); return ordre.map(i => m.get(i)).filter(Boolean); };
  const bloc2 = (R, k, ordre) => fusion(R, old[k], ordre);
  const eco = {
    at, credits: CREDITS, ref: REF,
    countriesAt: W1 || SANS_FMI ? at : old.countriesAt || at, countries,
    cbAt: P1 ? at : old.cbAt || at, cb, curves, y10,
    usa: bloc2(U, 'usa', ['cpi', 'core', 'unemp', 'payrolls', 'wages', 'jolts', 'gdp', 'effr', 'mortgage', 'indpro', 'ppi']),
    ea: bloc2(Z, 'ea', ['cpi', 'core', 'unemp', 'gdp', 'dfr', 'indpro', 'retail', 'conf', 'm3']),
  };
  if (Object.keys(countries).length < 150 || !cb.length) throw new Error('données insuffisantes, rien n\'est écrit');
  await mkdir(join(sortie, 'eco'), { recursive: true });
  for (const c in series) await writeFile(join(sortie, 'eco', c + '.json'), JSON.stringify(series[c]));
  const txt = JSON.stringify(eco); await writeFile(join(sortie, 'eco.json.tmp'), txt); await rename(join(sortie, 'eco.json.tmp'), join(sortie, 'eco.json')); // jamais de fichier à moitié écrit
  console.log(`${Object.keys(countries).length} pays, ${cb.length} banques centrales, ${Object.keys(curves).length} courbes, ${Object.keys(y10).length} taux à 10 ans, ${eco.usa.length}+${eco.ea.length} chiffres clés ; ${(txt.length / 1024).toFixed(0)} Ko ; ${((Date.now() - t0) / 1000).toFixed(1)} s${echecs.length ? ' ; échecs : ' + echecs.join(', ') : ''}${nOld ? ` ; ${nOld} valeurs gardées` : ''}`);
}

// ---------- Carte du monde (Natural Earth, domaine public) ----------
async function carte() {
  const { project, W, H, LAT_MIN } = await import('./static/proj.mjs');
  const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/';
  const g = JSON.parse(await lire(NE + 'ne_50m_admin_0_countries.geojson', { ms: 60000 }));
  const TOL = 0.28, AIRE = 0.55, cle = p => p[0].toFixed(5) + ',' + p[1].toFixed(5);
  const anneaux = [], c = {};
  for (const f of g.features) {
    const p = f.properties; if (p.ADM0_A3 === 'ATA') continue;
    // sans code ISO (deux territoires et un glacier) : tracé gardé sous le code Natural Earth pour ne pas trouer la carte
    const id = p.ADM0_A3 === 'KOS' ? 'XKX' : p.ISO_A3_EH !== '-99' ? p.ISO_A3_EH : p.ADM0_A3;
    if (id !== p.ADM0_A3 && c[id]) { /* dépendance rattachée au même code : le centre du pays principal reste */ }
    else if (pays.has(id)) c[id] = project(p.LABEL_X, p.LABEL_Y).map(v => Math.round(v * 10) / 10);
    for (const poly of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) for (const r of poly) {
      const L = r.slice(0, -1).filter((q, i, a) => !i || cle(q) !== cle(a[i - 1])).map(q => ({ k: cle(q), q: project(q[0], Math.max(q[1], LAT_MIN)) }));
      if (L.length > 2) anneaux.push({ id, L });
    }
  }
  // Frontières communes simplifiées une seule fois : on coupe aux points où la liste des voisins change
  const vois = new Map(); for (const { L } of anneaux) L.forEach((p, i) => { const s = vois.get(p.k) || vois.set(p.k, new Set()).get(p.k); s.add(L[(i + 1) % L.length].k); s.add(L[(i + L.length - 1) % L.length].k); });
  const dp = P => { // Douglas-Peucker
    const garde = new Uint8Array(P.length); garde[0] = garde[P.length - 1] = 1; const pile = [[0, P.length - 1]];
    while (pile.length) { const [a, b] = pile.pop(), [x, y] = P[a].q, dx = P[b].q[0] - x, dy = P[b].q[1] - y, n = Math.hypot(dx, dy); let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const u = P[i].q[0] - x, v = P[i].q[1] - y, d = n ? Math.abs(u * dy - v * dx) / n : Math.hypot(u, v); if (d > m) { m = d; k = i; } } if (m > TOL) { garde[k] = 1; pile.push([a, k], [k, b]); } }
    return P.filter((_, i) => garde[i]);
  };
  const arc = P => P[0].k < P.at(-1).k || (P[0].k === P.at(-1).k && P[1].k < P.at(-2).k) ? dp(P) : dp([...P].reverse()).reverse();
  const aire = P => Math.abs(P.reduce((s, p, i) => { const n = P[(i + 1) % P.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
  const paths = {}; let gardes = 0;
  for (const { id, L } of anneaux) {
    if (aire(L.map(p => p.q)) < AIRE) continue;
    let k = L.findIndex(p => vois.get(p.k).size > 2); if (k < 0) k = L.reduce((m, p, i) => p.k < L[m].k ? i : m, 0);
    const R = [...L.slice(k), ...L.slice(0, k), L[k]], out = []; let a = 0;
    for (let i = 1; i < R.length; i++) if (i === R.length - 1 || vois.get(R[i].k).size > 2) { out.push(...arc(R.slice(a, i + 1)).slice(0, -1)); a = i; }
    const E = out.map(p => p.q.map(v => Math.round(v * 10))).filter((p, i, t) => !i || p[0] !== t[i - 1][0] || p[1] !== t[i - 1][1]);
    if (E.length < 3) continue;
    const n = v => (v / 10).toString().replace(/^(-?)0\./, '$1.'); let s = `M${n(E[0][0])} ${n(E[0][1])}l`;
    for (let i = 1; i < E.length; i++) { const x = n(E[i][0] - E[i - 1][0]), y = n(E[i][1] - E[i - 1][1]); s += (i > 1 && x[0] !== '-' ? ' ' : '') + x + (y[0] === '-' ? '' : ' ') + y; }
    paths[id] = (paths[id] || '') + s + 'z'; gardes++;
  }
  const t = JSON.stringify({ w: W, h: H, proj: 'Equal Earth, lon0=0 ; voir static/proj.mjs ; données Natural Earth 1:50m (domaine public)', paths, c });
  await writeFile(join(here, 'static', 'world.json'), t);
  console.log(`carte : ${Object.keys(paths).length} tracés (${gardes} contours), ${Object.keys(c).length} centres, ${W}×${H}, ${(t.length / 1024).toFixed(0)} Ko`);
}

if (process.argv.includes('--carte')) await carte();
else await principal(process.argv[2] || join(here, 'x'));
