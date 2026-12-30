// Tableau de bord des marchés : récupère les données publiques gratuites
// (Yahoo Finance, CoinGecko, flux RSS de médias, tout sans clé)
// et fabrique index.html.
// Usage : node build.mjs   →   écrit index.html à côté de ce fichier.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { translateAll, LANGS } from './translate.mjs';
import { writePage } from './page.mjs';
import { FEEDS_EXTRA, FEEDS_EXTRA_PLUS, parseFeed, feedText } from './feeds-extra.mjs';
import { groupStories, score, isUrgent } from './rank.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
const DAY = 86400;

// Univers des actifs : [catégorie, symbole Yahoo, nom affiché, code court, région]
// Région (reg) : us (Amérique du Nord), eu, uk, jp, cn (Chine et Hong Kong), asia (reste de l'Asie-Pacifique),
// in (Inde), latam, mea (Moyen-Orient et Afrique), global (cryptos, matières, devises, taux).
// Sans région donnée, elle est déduite du suffixe Yahoo (.PA → eu, .T → jp…). Symboles vérifiés un par un :
// introuvables chez Yahoo et donc absents : Merval (figé), IPSA Chili, COLCAP, TOPIX, Qatar, Maroc, Nigeria, Dubaï, Abu Dhabi, MOEX.
const I = (sym, name, code, reg) => ['indice', sym, name, code, reg];
const A = (sym, name, reg) => ['action', sym, name, sym.replace(/\.[A-Z]+$/, '').replace(/^(\d{4})\.HK$/, '$1'), reg];
const M = (sym, name, code) => ['matiere', sym, name, code, 'global'];
const D = (sym, name) => ['devise', sym, name, sym.replace(/=X$/, '').replace(/^([A-Z]{3})([A-Z]{3})$/, '$1/$2'), 'global'];
const E = (sym, name, reg) => ['etf', sym, name, sym.replace(/\.[A-Z]+$/, ''), reg];
const YAHOO = [
  // Indices
  I('^GSPC', 'S&P 500', 'SPX', 'us'), I('^IXIC', 'Nasdaq Composite', 'IXIC', 'us'), I('^NDX', 'Nasdaq 100', 'NDX', 'us'),
  I('^DJI', 'Dow Jones', 'DJI', 'us'), I('^RUT', 'Russell 2000', 'RUT', 'us'), I('^VIX', 'VIX (indice de la peur)', 'VIX', 'us'),
  I('^GSPTSE', 'S&P/TSX (Canada)', 'TSX', 'us'),
  I('^BVSP', 'Bovespa (Brésil)', 'BVSP', 'latam'), I('^MXX', 'IPC (Mexique)', 'IPC', 'latam'),
  I('^FCHI', 'CAC 40', 'CAC', 'eu'), I('^GDAXI', 'DAX', 'DAX', 'eu'), I('^STOXX50E', 'Euro Stoxx 50', 'SX5E', 'eu'),
  I('^STOXX', 'Stoxx Europe 600', 'SXXP', 'eu'), I('^AEX', 'AEX (Pays-Bas)', 'AEX', 'eu'), I('^IBEX', 'IBEX 35 (Espagne)', 'IBEX', 'eu'),
  I('FTSEMIB.MI', 'FTSE MIB (Italie)', 'FTSEMIB', 'eu'), I('^SSMI', 'SMI (Suisse)', 'SMI', 'eu'), I('^OMX', 'OMX Stockholm 30 (Suède)', 'OMXS30', 'eu'),
  I('^OMXC25', 'OMX Copenhague 25 (Danemark)', 'OMXC25', 'eu'), I('OBX.OL', 'OBX (Norvège)', 'OBX', 'eu'), I('^BFX', 'BEL 20 (Belgique)', 'BEL20', 'eu'),
  I('PSI20.LS', 'PSI (Portugal)', 'PSI', 'eu'), I('^ATX', 'ATX (Autriche)', 'ATX', 'eu'), I('^ISEQ', 'ISEQ (Irlande)', 'ISEQ', 'eu'),
  I('WIG20.WA', 'WIG20 (Pologne)', 'WIG20', 'eu'), I('GD.AT', 'Bourse d\'Athènes (Grèce)', 'ATHEX', 'eu'), I('XU100.IS', 'BIST 100 (Turquie)', 'XU100', 'eu'),
  I('^FTSE', 'FTSE 100', 'FTSE', 'uk'),
  I('^N225', 'Nikkei 225', 'N225', 'jp'),
  I('^HSI', 'Hang Seng', 'HSI', 'cn'), I('^HSCE', 'Hang Seng China Enterprises', 'HSCEI', 'cn'), I('000001.SS', 'Shanghai Composite', 'SSE', 'cn'),
  I('399001.SZ', 'Shenzhen Component', 'SZSE', 'cn'), I('000300.SS', 'CSI 300 (Chine)', 'CSI300', 'cn'),
  I('^KS11', 'KOSPI (Corée du Sud)', 'KOSPI', 'asia'), I('^TWII', 'Taiex (Taïwan)', 'TAIEX', 'asia'), I('^AXJO', 'S&P/ASX 200 (Australie)', 'ASX', 'asia'),
  I('^NZ50', 'NZX 50 (Nouvelle-Zélande)', 'NZ50', 'asia'), I('^STI', 'STI (Singapour)', 'STI', 'asia'), I('^JKSE', 'IDX Composite (Indonésie)', 'JKSE', 'asia'),
  I('^KLSE', 'FTSE Bursa Malaysia KLCI', 'KLCI', 'asia'), I('^SET.BK', 'SET (Thaïlande)', 'SET', 'asia'), I('PSEI.PS', 'PSEi (Philippines)', 'PSEI', 'asia'),
  I('^VNINDEX.VN', 'VN-Index (Viêt Nam)', 'VNI', 'asia'),
  I('^NSEI', 'Nifty 50 (Inde)', 'NIFTY', 'in'), I('^BSESN', 'Sensex (Inde)', 'SENSEX', 'in'),
  I('^TASI.SR', 'Tadawul TASI (Arabie saoudite)', 'TASI', 'mea'), I('TA35.TA', 'TA-35 (Israël)', 'TA35', 'mea'),
  I('^SOX', 'Semi-conducteurs (PHLX SOX)', 'SOX', 'us'), I('^DJT', 'Dow Jones Transports', 'DJT', 'us'), I('^NYA', 'NYSE Composite', 'NYA', 'us'), I('^SP400', 'S&P MidCap 400', 'SP400', 'us'), I('^SP600', 'S&P SmallCap 600', 'SP600', 'us'), I('^W5000', 'Wilshire 5000', 'W5000', 'us'), I('^N100', 'Euronext 100', 'N100', 'eu'), I('^MDAXI', 'MDAX (Allemagne)', 'MDAX', 'eu'), I('^TECDAX', 'TecDAX (Allemagne)', 'TECDAX', 'eu'), I('^OMXH25', 'OMX Helsinki 25 (Finlande)', 'OMXH25', 'eu'), I('^BUX.BD', 'BUX (Hongrie)', 'BUX', 'eu'), I('^FTMC', 'FTSE 250', 'FTMC', 'uk'), I('HSTECH.HK', 'Hang Seng Tech', 'HSTECH', 'cn'), I('^KQ11', 'Kosdaq (Corée du Sud)', 'KOSDAQ', 'asia'), I('^NSEBANK', 'Nifty Bank (Inde)', 'NIFTYBANK', 'in'), I('^CRSLDX', 'Nifty 500 (Inde)', 'NIFTY500', 'in'), I('DFMGI.AE', 'DFM (Dubaï)', 'DFM', 'mea'),
  I('^CASE30', 'EGX 30 (Égypte)', 'EGX30', 'mea'), I('^J200.JO', 'JSE Top 40 (Afrique du Sud)', 'J200', 'mea'),
  // Actions : États-Unis
  A('NVDA', 'Nvidia'), A('AAPL', 'Apple'), A('MSFT', 'Microsoft'), A('AMZN', 'Amazon'), A('GOOGL', 'Alphabet (Google)'), A('META', 'Meta'),
  A('AVGO', 'Broadcom'), A('TSLA', 'Tesla'), ['action', 'BRK-B', 'Berkshire Hathaway', 'BRK.B'], A('JPM', 'JPMorgan Chase'), A('LLY', 'Eli Lilly'),
  A('V', 'Visa'), A('MA', 'Mastercard'), A('WMT', 'Walmart'), A('ORCL', 'Oracle'), A('UNH', 'UnitedHealth'), A('COST', 'Costco'),
  A('HD', 'Home Depot'), A('PG', 'Procter & Gamble'), A('JNJ', 'Johnson & Johnson'), A('BAC', 'Bank of America'), A('ABBV', 'AbbVie'),
  A('KO', 'Coca-Cola'), A('PEP', 'PepsiCo'), A('XOM', 'ExxonMobil'), A('CVX', 'Chevron'), A('CRM', 'Salesforce'), A('MRK', 'Merck & Co.'),
  A('ADBE', 'Adobe'), A('CSCO', 'Cisco'), A('TMO', 'Thermo Fisher'), A('ACN', 'Accenture'), A('MCD', "McDonald's"), A('WFC', 'Wells Fargo'),
  A('IBM', 'IBM'), A('GE', 'GE Aerospace'), A('CAT', 'Caterpillar'), A('QCOM', 'Qualcomm'), A('INTC', 'Intel'), A('DIS', 'Disney'),
  A('AMGN', 'Amgen'), A('GS', 'Goldman Sachs'), A('MS', 'Morgan Stanley'), A('TXN', 'Texas Instruments'), A('UBER', 'Uber'),
  A('NOW', 'ServiceNow'), A('AMD', 'AMD'), A('NFLX', 'Netflix'), A('PLTR', 'Palantir'), A('COIN', 'Coinbase'), A('MU', 'Micron'),
  A('ISRG', 'Intuitive Surgical'), A('AXP', 'American Express'), A('PFE', 'Pfizer'), A('NKE', 'Nike'), A('BA', 'Boeing'),
  A('LMT', 'Lockheed Martin'), A('RTX', 'RTX (Raytheon)'), A('NOC', 'Northrop Grumman'), A('GD', 'General Dynamics'),
  A('TSM', 'TSMC', 'asia'), A('TEVA', 'Teva', 'mea'), A('NU', 'Nu Holdings (Nubank)', 'latam'), A('MELI', 'MercadoLibre', 'latam'),
  // Canada
  A('RY.TO', 'Banque Royale du Canada', 'us'), A('TD.TO', 'Banque TD', 'us'), A('SHOP.TO', 'Shopify', 'us'), A('ENB.TO', 'Enbridge', 'us'), A('CNQ.TO', 'Canadian Natural Resources', 'us'),
  // Europe : France
  A('MC.PA', 'LVMH'), A('RMS.PA', 'Hermès'), A('OR.PA', "L'Oréal"), A('TTE.PA', 'TotalEnergies'), A('AIR.PA', 'Airbus'),
  A('SU.PA', 'Schneider Electric'), A('SAN.PA', 'Sanofi'), A('BNP.PA', 'BNP Paribas'), A('HO.PA', 'Thales'), A('SAF.PA', 'Safran'),
  A('AI.PA', 'Air Liquide'), A('EL.PA', 'EssilorLuxottica'), A('CS.PA', 'AXA'), A('DG.PA', 'Vinci'), A('KER.PA', 'Kering'),
  A('GLE.PA', 'Société Générale'), A('AM.PA', 'Dassault Aviation'), A('ORA.PA', 'Orange'), A('RI.PA', 'Pernod Ricard'), A('BN.PA', 'Danone'),
  // Allemagne
  A('SAP.DE', 'SAP'), A('SIE.DE', 'Siemens'), A('ALV.DE', 'Allianz'), A('DTE.DE', 'Deutsche Telekom'), A('MBG.DE', 'Mercedes-Benz'),
  A('BMW.DE', 'BMW'), A('VOW3.DE', 'Volkswagen'), A('BAS.DE', 'BASF'), A('BAYN.DE', 'Bayer'), A('MUV2.DE', 'Munich Re'),
  A('IFX.DE', 'Infineon'), A('ADS.DE', 'Adidas'), A('DBK.DE', 'Deutsche Bank'), A('RHM.DE', 'Rheinmetall'),
  // Pays-Bas, Suisse, Italie, Espagne, Nordiques, Belgique, Turquie
  A('ASML.AS', 'ASML'), A('PRX.AS', 'Prosus'), A('INGA.AS', 'ING'), A('ADYEN.AS', 'Adyen'),
  A('NESN.SW', 'Nestlé'), A('NOVN.SW', 'Novartis'), A('RO.SW', 'Roche'), A('UBSG.SW', 'UBS'), A('ABBN.SW', 'ABB'), A('CFR.SW', 'Richemont'),
  A('ENI.MI', 'Eni'), A('ISP.MI', 'Intesa Sanpaolo'), A('UCG.MI', 'UniCredit'), A('RACE.MI', 'Ferrari'), A('ENEL.MI', 'Enel'), A('LDO.MI', 'Leonardo'),
  A('SAN.MC', 'Banco Santander'), A('ITX.MC', 'Inditex'), A('IBE.MC', 'Iberdrola'), A('BBVA.MC', 'BBVA'),
  A('NOVO-B.CO', 'Novo Nordisk'), A('MAERSK-B.CO', 'Maersk'), A('ATCO-A.ST', 'Atlas Copco'), A('VOLV-B.ST', 'Volvo'),
  A('SAAB-B.ST', 'Saab'), A('ERIC-B.ST', 'Ericsson'), A('EQNR.OL', 'Equinor'), A('ABI.BR', 'AB InBev'),
  A('THYAO.IS', 'Turkish Airlines'), A('BIMAS.IS', 'BİM'),
  // Royaume-Uni
  A('SHEL.L', 'Shell'), A('AZN.L', 'AstraZeneca'), A('HSBA.L', 'HSBC'), A('ULVR.L', 'Unilever'), A('BP.L', 'BP'), A('RIO.L', 'Rio Tinto'),
  A('GSK.L', 'GSK'), A('BA.L', 'BAE Systems'), A('LSEG.L', 'London Stock Exchange Group'), A('BARC.L', 'Barclays'), A('RR.L', 'Rolls-Royce'), A('DGE.L', 'Diageo'),
  // Japon
  A('7203.T', 'Toyota'), A('6758.T', 'Sony'), A('9984.T', 'SoftBank Group'), A('8306.T', 'Mitsubishi UFJ'), A('6861.T', 'Keyence'),
  A('8035.T', 'Tokyo Electron'), A('9983.T', 'Fast Retailing (Uniqlo)'), A('6501.T', 'Hitachi'), A('7974.T', 'Nintendo'), A('8058.T', 'Mitsubishi Corp.'),
  A('4063.T', 'Shin-Etsu Chemical'), A('6098.T', 'Recruit'), A('7011.T', 'Mitsubishi Heavy Industries'), A('9432.T', 'NTT'), A('7267.T', 'Honda'),
  A('8316.T', 'Sumitomo Mitsui'), A('4502.T', 'Takeda'),
  // Chine et Hong Kong
  A('0700.HK', 'Tencent'), A('9988.HK', 'Alibaba'), A('1211.HK', 'BYD'), A('3690.HK', 'Meituan'), A('1810.HK', 'Xiaomi'),
  A('0939.HK', 'China Construction Bank'), A('1398.HK', 'ICBC'), A('0941.HK', 'China Mobile'), A('2318.HK', 'Ping An'), A('0883.HK', 'CNOOC'),
  A('0857.HK', 'PetroChina'), A('9618.HK', 'JD.com'), A('9888.HK', 'Baidu'), A('1299.HK', 'AIA'), A('0388.HK', 'Hong Kong Exchanges'),
  A('600519.SS', 'Kweichow Moutai'), A('300750.SZ', 'CATL'),
  // Corée, Taïwan, Australie, Singapour
  A('005930.KS', 'Samsung Electronics'), A('000660.KS', 'SK Hynix'), A('005380.KS', 'Hyundai Motor'), A('012450.KS', 'Hanwha Aerospace'),
  A('2330.TW', 'TSMC (Taipei)'), A('2317.TW', 'Foxconn (Hon Hai)'), A('2454.TW', 'MediaTek'),
  A('BHP.AX', 'BHP'), A('CBA.AX', 'Commonwealth Bank'), A('CSL.AX', 'CSL'), A('D05.SI', 'DBS'),
  // Inde
  A('RELIANCE.NS', 'Reliance Industries'), A('TCS.NS', 'Tata Consultancy Services'), A('HDFCBANK.NS', 'HDFC Bank'), A('INFY.NS', 'Infosys'),
  A('ICICIBANK.NS', 'ICICI Bank'), A('BHARTIARTL.NS', 'Bharti Airtel'), A('SBIN.NS', 'State Bank of India'), A('ITC.NS', 'ITC'),
  A('LT.NS', 'Larsen & Toubro'), A('HINDUNILVR.NS', 'Hindustan Unilever'), A('ADANIENT.NS', 'Adani Enterprises'),
  // Amérique latine
  A('PETR4.SA', 'Petrobras'), A('VALE3.SA', 'Vale'), A('ITUB4.SA', 'Itaú Unibanco'), A('WALMEX.MX', 'Walmart de México'), A('AMXB.MX', 'América Móvil'),
  // Moyen-Orient et Afrique
  A('2222.SR', 'Saudi Aramco'), A('1120.SR', 'Al Rajhi Bank'), A('QNBK.QA', 'QNB'), A('EMAAR.AE', 'Emaar Properties'),
  A('NPN.JO', 'Naspers'), A('MTN.JO', 'MTN Group'), A('FSR.JO', 'FirstRand'),
  // Matières premières
  M('GC=F', 'Or (once)', 'OR'), M('SI=F', 'Argent (once)', 'ARG'), M('PL=F', 'Platine (once)', 'PLAT'), M('PA=F', 'Palladium (once)', 'PALL'),
  M('HG=F', 'Cuivre (livre)', 'CUIVRE'), M('ALI=F', 'Aluminium (tonne)', 'ALU'),
  M('BZ=F', 'Pétrole Brent (baril)', 'BRENT'), M('CL=F', 'Pétrole WTI (baril)', 'WTI'), M('NG=F', 'Gaz naturel (MMBtu)', 'GAZ'),
  M('TTF=F', 'Gaz européen TTF (MWh)', 'TTF'), M('HO=F', 'Fioul de chauffage (gallon)', 'FIOUL'), M('RB=F', 'Essence RBOB (gallon)', 'ESS'),
  M('ZW=F', 'Blé (boisseau, cents)', 'BLÉ'), M('ZC=F', 'Maïs (boisseau, cents)', 'MAÏS'), M('ZS=F', 'Soja (boisseau, cents)', 'SOJA'),
  M('KC=F', 'Café (livre, cents)', 'CAFÉ'), M('CC=F', 'Cacao (tonne)', 'CACAO'), M('SB=F', 'Sucre (livre, cents)', 'SUCRE'),
  M('CT=F', 'Coton (livre, cents)', 'COTON'), M('OJ=F', "Jus d'orange (livre, cents)", 'ORANGE'), M('LE=F', 'Bovins vivants (livre, cents)', 'BOVINS'),
  M('HE=F', 'Porcs (livre, cents)', 'PORCS'),
  // Taux (Yahoo) ; les taux de la zone euro viennent de la BCE (plus bas)
  ['taux', '^IRX', 'Taux US 3 mois (%)', 'US3M', 'global'], ['taux', '^FVX', 'Taux US 5 ans (%)', 'US5A', 'global'],
  ['taux', '^TNX', 'Taux US 10 ans (%)', 'US10A', 'global'], ['taux', '^TYX', 'Taux US 30 ans (%)', 'US30A', 'global'],
  // Devises
  D('EURUSD=X', 'Euro / Dollar'), D('GBPUSD=X', 'Livre / Dollar'), D('USDJPY=X', 'Dollar / Yen'), D('USDCHF=X', 'Dollar / Franc suisse'),
  D('AUDUSD=X', 'Dollar australien / Dollar'), D('USDCAD=X', 'Dollar / Dollar canadien'), D('NZDUSD=X', 'Dollar néo-zélandais / Dollar'),
  D('EURGBP=X', 'Euro / Livre'), D('EURJPY=X', 'Euro / Yen'), D('EURCHF=X', 'Euro / Franc suisse'),
  ['devise', 'DX-Y.NYB', 'Indice du dollar (DXY)', 'DXY', 'global'],
  D('USDCNY=X', 'Dollar / Yuan'), D('USDHKD=X', 'Dollar / Dollar de Hong Kong'), D('USDKRW=X', 'Dollar / Won'), D('USDTWD=X', 'Dollar / Dollar de Taïwan'),
  D('USDINR=X', 'Dollar / Roupie indienne'), D('USDSGD=X', 'Dollar / Dollar de Singapour'), D('USDIDR=X', 'Dollar / Roupie indonésienne'),
  D('USDTRY=X', 'Dollar / Livre turque'), D('USDRUB=X', 'Dollar / Rouble'), D('USDPLN=X', 'Dollar / Zloty'),
  D('USDSEK=X', 'Dollar / Couronne suédoise'), D('USDNOK=X', 'Dollar / Couronne norvégienne'), D('USDDKK=X', 'Dollar / Couronne danoise'),
  D('USDBRL=X', 'Dollar / Réal brésilien'), D('USDMXN=X', 'Dollar / Peso mexicain'), D('USDARS=X', 'Dollar / Peso argentin'),
  D('USDZAR=X', 'Dollar / Rand'), D('USDNGN=X', 'Dollar / Naira'), D('USDEGP=X', 'Dollar / Livre égyptienne'), D('USDKES=X', 'Dollar / Shilling kényan'),
  D('USDXOF=X', 'Dollar / Franc CFA'), D('USDMAD=X', 'Dollar / Dirham marocain'), D('EURMAD=X', 'Euro / Dirham marocain'),
  D('USDDZD=X', 'Dollar / Dinar algérien'), D('EURDZD=X', 'Euro / Dinar algérien'), D('USDTND=X', 'Dollar / Dinar tunisien'),
  D('USDSAR=X', 'Dollar / Riyal saoudien'), D('USDAED=X', 'Dollar / Dirham émirati'), D('USDQAR=X', 'Dollar / Riyal qatari'),
  D('USDILS=X', 'Dollar / Shekel'),
];
// Suite de l'univers (mini-graphique de 20 points au lieu de 30, pour garder data.json léger). Secteurs : stocks.mjs.
const EXTRA = [
  // États-Unis (suite)
  A('C', 'Citigroup'), A('SCHW', 'Charles Schwab'), A('BLK', 'BlackRock'), A('BX', 'Blackstone'), A('KKR', 'KKR'), A('COF', 'Capital One'),
  A('BNY', 'BNY (Bank of New York)'), A('SPGI', 'S&P Global'), A('MCO', "Moody's"), A('ICE', 'Intercontinental Exchange (NYSE)'), A('CME', 'CME Group'), A('CB', 'Chubb'),
  A('PGR', 'Progressive'), A('PYPL', 'PayPal'), A('HOOD', 'Robinhood'), A('ADP', 'ADP'), A('INTU', 'Intuit'), A('PANW', 'Palo Alto Networks'), A('CRWD', 'CrowdStrike'),
  A('FTNT', 'Fortinet'), A('SNPS', 'Synopsys'), A('CDNS', 'Cadence'), A('ANET', 'Arista Networks'), A('APH', 'Amphenol'), A('LRCX', 'Lam Research'),
  A('AMAT', 'Applied Materials'), A('KLAC', 'KLA'), A('ADI', 'Analog Devices'), A('MRVL', 'Marvell'), A('ARM', 'Arm Holdings', 'uk'), A('DELL', 'Dell'),
  A('WDC', 'Western Digital'), A('STX', 'Seagate'), A('APP', 'AppLovin'), A('SNOW', 'Snowflake'), A('NET', 'Cloudflare'), A('MSTR', 'Strategy (MicroStrategy)'),
  A('ABNB', 'Airbnb'), A('BKNG', 'Booking Holdings'), A('DASH', 'DoorDash'), A('SPOT', 'Spotify', 'eu'), A('CMCSA', 'Comcast'), A('TMUS', 'T-Mobile US'), A('T', 'AT&T'),
  A('VZ', 'Verizon'), A('LOW', "Lowe's"), A('TJX', 'TJX'), A('SBUX', 'Starbucks'), A('CMG', 'Chipotle'), A('TGT', 'Target'), A('MAR', 'Marriott'), A('F', 'Ford'),
  A('GM', 'General Motors'), A('MDLZ', 'Mondelez'), A('PM', 'Philip Morris International'), A('CL', 'Colgate-Palmolive'), A('DHR', 'Danaher'), A('ABT', 'Abbott'),
  A('BMY', 'Bristol Myers Squibb'), A('GILD', 'Gilead'), A('VRTX', 'Vertex'), A('REGN', 'Regeneron'), A('MRNA', 'Moderna'), A('SYK', 'Stryker'),
  A('BSX', 'Boston Scientific'), A('MDT', 'Medtronic'), A('CVS', 'CVS Health'), A('HCA', 'HCA Healthcare'), A('MCK', 'McKesson'), A('UNP', 'Union Pacific'),
  A('UPS', 'UPS'), A('FDX', 'FedEx'), A('DAL', 'Delta Air Lines'), A('DE', 'Deere'), A('HON', 'Honeywell'), A('HONA', 'Honeywell Aerospace'), A('SPCX', 'SpaceX'), A('ANT', 'Anthropic'), A('MMM', '3M'),
  A('ETN', 'Eaton'), A('PH', 'Parker-Hannifin'), A('GEV', 'GE Vernova'), A('VRT', 'Vertiv'), A('COP', 'ConocoPhillips'), A('SLB', 'SLB (Schlumberger)'),
  A('EOG', 'EOG Resources'), A('LIN', 'Linde'), A('SHW', 'Sherwin-Williams'), A('FCX', 'Freeport-McMoRan'), A('NEM', 'Newmont'), A('NEE', 'NextEra Energy'),
  A('DUK', 'Duke Energy'), A('CEG', 'Constellation Energy'), A('PLD', 'Prologis'), A('AMT', 'American Tower'), A('EQIX', 'Equinix'),
  // Canada (suite)
  A('BMO.TO', 'Banque de Montréal'), A('BNS.TO', 'Banque Scotia'), A('BN.TO', 'Brookfield'), A('CNR.TO', 'Canadien National (CN)'),
  A('CP.TO', 'Canadien Pacifique (CPKC)'), A('SU.TO', 'Suncor'), A('AEM.TO', 'Agnico Eagle'), A('CSU.TO', 'Constellation Software'),
  // Europe (suite)
  A('DSY.PA', 'Dassault Systèmes'), A('CAP.PA', 'Capgemini'), A('ENGI.PA', 'Engie'), A('SGO.PA', 'Saint-Gobain'), A('ML.PA', 'Michelin'), A('RNO.PA', 'Renault'),
  A('STMPA.PA', 'STMicroelectronics'), A('PUB.PA', 'Publicis'),
  A('ENR.DE', 'Siemens Energy'), A('DHL.DE', 'DHL Group'), A('EOAN.DE', 'E.ON'), A('MRK.DE', 'Merck KGaA'), A('DB1.DE', 'Deutsche Börse'), A('CBK.DE', 'Commerzbank'),
  A('SHL.DE', 'Siemens Healthineers'), A('P911.DE', 'Porsche AG'), A('LHA.DE', 'Lufthansa'), A('ZAL.DE', 'Zalando'),
  A('PHIA.AS', 'Philips'), A('HEIA.AS', 'Heineken'), A('AD.AS', 'Ahold Delhaize'), A('ARGX.BR', 'argenx'),
  A('ZURN.SW', 'Zurich Insurance'), A('HOLN.SW', 'Holcim'), A('LONN.SW', 'Lonza'),
  A('G.MI', 'Generali'), A('PRY.MI', 'Prysmian'), A('STLAM.MI', 'Stellantis'),
  A('TEF.MC', 'Telefónica'), A('CABK.MC', 'CaixaBank'), A('REP.MC', 'Repsol'), A('AMS.MC', 'Amadeus IT'),
  A('EDP.LS', 'EDP'), A('JMT.LS', 'Jerónimo Martins'), A('RYA.IR', 'Ryanair'), A('OMV.VI', 'OMV'),
  A('DSV.CO', 'DSV'), A('ORSTED.CO', 'Ørsted'), A('VWS.CO', 'Vestas'), A('INVE-B.ST', 'Investor AB'), A('HM-B.ST', 'H&M'), A('DNB.OL', 'DNB'),
  A('KOG.OL', 'Kongsberg Gruppen'), A('MOWI.OL', 'Mowi'), A('NOKIA.HE', 'Nokia'), A('NDA-FI.HE', 'Nordea'),
  A('PKN.WA', 'Orlen'), A('CDR.WA', 'CD Projekt'), A('ETE.AT', 'National Bank of Greece'), A('ASELS.IS', 'Aselsan'), A('OTP.BD', 'OTP Bank'), A('CEZ.PR', 'ČEZ'),
  // Royaume-Uni (suite)
  A('BATS.L', 'British American Tobacco'), A('NG.L', 'National Grid'), A('REL.L', 'RELX'), A('GLEN.L', 'Glencore'), A('AAL.L', 'Anglo American'),
  A('LLOY.L', 'Lloyds Banking'), A('VOD.L', 'Vodafone'), A('TSCO.L', 'Tesco'), A('IAG.L', 'IAG (British Airways, Iberia)'),
  // Japon (suite)
  A('8411.T', 'Mizuho Financial'), A('8001.T', 'Itochu'), A('8031.T', 'Mitsui & Co.'), A('8766.T', 'Tokio Marine'), A('6857.T', 'Advantest'), A('6723.T', 'Renesas'),
  A('6981.T', 'Murata Manufacturing'), A('6594.T', 'Nidec'), A('6301.T', 'Komatsu'), A('4568.T', 'Daiichi Sankyo'), A('9433.T', 'KDDI'), A('7741.T', 'Hoya'),
  A('4661.T', 'Oriental Land (Tokyo Disney)'), A('2914.T', 'Japan Tobacco'), A('6702.T', 'Fujitsu'), A('7201.T', 'Nissan'), A('7751.T', 'Canon'),
  A('5401.T', 'Nippon Steel'),
  // Chine et Hong Kong (suite)
  A('3988.HK', 'Bank of China'), A('1288.HK', 'Agricultural Bank of China'), A('0386.HK', 'Sinopec'), A('9999.HK', 'NetEase'), A('0981.HK', 'SMIC'),
  A('0992.HK', 'Lenovo'), A('0175.HK', 'Geely'), A('2015.HK', 'Li Auto'), A('9992.HK', 'Pop Mart'), A('2628.HK', 'China Life'), A('2899.HK', 'Zijin Mining'),
  A('PDD', 'PDD Holdings (Temu)', 'cn'), A('000858.SZ', 'Wuliangye'), A('000333.SZ', 'Midea'), A('600900.SS', 'China Yangtze Power'), A('688256.SS', 'Cambricon'),
  // Asie-Pacifique (suite)
  A('373220.KS', 'LG Energy Solution'), A('207940.KS', 'Samsung Biologics'), A('000270.KS', 'Kia'), A('035420.KS', 'Naver'), A('068270.KS', 'Celltrion'),
  A('329180.KS', 'HD Hyundai Heavy Industries'),
  A('2308.TW', 'Delta Electronics'), A('2382.TW', 'Quanta Computer'), A('2412.TW', 'Chunghwa Telecom'),
  A('NAB.AX', 'National Australia Bank'), A('WBC.AX', 'Westpac'), A('MQG.AX', 'Macquarie'), A('WES.AX', 'Wesfarmers'), A('WDS.AX', 'Woodside Energy'),
  A('O39.SI', 'OCBC'), A('U11.SI', 'UOB'), A('SE', 'Sea Limited (Shopee)', 'asia'), A('GRAB', 'Grab', 'asia'),
  A('BBCA.JK', 'Bank Central Asia'), A('BBRI.JK', 'Bank Rakyat Indonesia'), A('TLKM.JK', 'Telkom Indonesia'), A('1155.KL', 'Maybank'), A('PTT.BK', 'PTT'),
  A('VIC.VN', 'Vingroup'), A('FPH.NZ', 'Fisher & Paykel Healthcare'),
  // Inde (suite)
  A('AXISBANK.NS', 'Axis Bank'), A('KOTAKBANK.NS', 'Kotak Mahindra Bank'), A('BAJFINANCE.NS', 'Bajaj Finance'), A('MARUTI.NS', 'Maruti Suzuki'),
  A('M&M.NS', 'Mahindra & Mahindra'), A('TMPV.NS', 'Tata Motors Passenger Vehicles'), A('SUNPHARMA.NS', 'Sun Pharma'), A('HCLTECH.NS', 'HCL Technologies'),
  A('ONGC.NS', 'ONGC'), A('TATASTEEL.NS', 'Tata Steel'), A('TITAN.NS', 'Titan'), A('BEL.NS', 'Bharat Electronics'), A('ADANIPORTS.NS', 'Adani Ports'),
  A('ETERNAL.NS', 'Eternal (Zomato)'),
  // Amérique latine (suite)
  A('BBDC4.SA', 'Bradesco'), A('BBAS3.SA', 'Banco do Brasil'), A('ABEV3.SA', 'Ambev'), A('WEGE3.SA', 'WEG'), A('B3SA3.SA', 'B3'), A('JBS', 'JBS', 'latam'),
  A('GFNORTEO.MX', 'Banorte'), A('FEMSAUBD.MX', 'FEMSA'), A('GMEXICOB.MX', 'Grupo México'), A('CEMEXCPO.MX', 'Cemex'), A('YPF', 'YPF', 'latam'),
  A('SQM', 'SQM', 'latam'), A('BAP', 'Credicorp', 'latam'), A('CHILE.SN', 'Banco de Chile'),
  // Moyen-Orient et Afrique (suite)
  A('1180.SR', 'Saudi National Bank'), A('7010.SR', 'stc (Saudi Telecom)'), A('2010.SR', 'SABIC'), A('1211.SR', 'Maaden'), A('2082.SR', 'ACWA Power'),
  A('IQCD.QA', 'Industries Qatar'), A('EMIRATESNBD.AE', 'Emirates NBD'), A('DEWA.AE', 'DEWA'), A('CHKP', 'Check Point', 'mea'), A('LUMI.TA', 'Bank Leumi'),
  A('ESLT.TA', 'Elbit Systems'), A('NICE.TA', 'NICE'), A('SBK.JO', 'Standard Bank'), A('SOL.JO', 'Sasol'), A('GFI.JO', 'Gold Fields'), A('ANG.JO', 'AngloGold Ashanti'),
  A('VAL.JO', 'Valterra Platinum'),
  // ETF (fonds cotés) : le type de fonds est dans stocks.mjs
  E('VT', 'Vanguard Total World Stock', 'global'), E('ACWI', 'iShares MSCI ACWI', 'global'), E('IWDA.AS', 'iShares Core MSCI World (UCITS)', 'global'),
  E('VWCE.DE', 'Vanguard FTSE All-World (UCITS)', 'global'), E('SPY', 'SPDR S&P 500', 'us'), E('VOO', 'Vanguard S&P 500', 'us'),
  E('QQQ', 'Invesco QQQ (Nasdaq 100)', 'us'), E('DIA', 'SPDR Dow Jones', 'us'), E('IWM', 'iShares Russell 2000', 'us'), E('CSPX.L', 'iShares Core S&P 500 (UCITS)', 'us'),
  E('VGK', 'Vanguard FTSE Europe', 'eu'), E('EZU', 'iShares MSCI Eurozone', 'eu'), E('EWJ', 'iShares MSCI Japan', 'jp'),
  E('EEM', 'iShares MSCI Emerging Markets', 'global'), E('VWO', 'Vanguard FTSE Emerging Markets', 'global'), E('FXI', 'iShares China Large-Cap', 'cn'),
  E('KWEB', 'KraneShares CSI China Internet', 'cn'), E('INDA', 'iShares MSCI India', 'in'), E('EWZ', 'iShares MSCI Brazil', 'latam'),
  E('EWY', 'iShares MSCI South Korea', 'asia'), E('EWT', 'iShares MSCI Taiwan', 'asia'), E('KSA', 'iShares MSCI Saudi Arabia', 'mea'),
  E('XLK', 'SPDR Technology Select Sector', 'us'), E('XLF', 'SPDR Financial Select Sector', 'us'), E('XLE', 'SPDR Energy Select Sector', 'us'),
  E('XLV', 'SPDR Health Care Select Sector', 'us'), E('SMH', 'VanEck Semiconductor', 'us'), E('ITA', 'iShares US Aerospace & Defense', 'us'),
  E('VNQ', 'Vanguard Real Estate', 'us'), E('ARKK', 'ARK Innovation', 'us'), E('SCHD', 'Schwab US Dividend Equity', 'us'),
  E('TLT', 'iShares 20+ Year Treasury Bond', 'us'), E('IEF', 'iShares 7-10 Year Treasury Bond', 'us'), E('AGG', 'iShares Core US Aggregate Bond', 'us'),
  E('HYG', 'iShares High Yield Corporate Bond', 'us'), E('BNDX', 'Vanguard Total International Bond', 'global'), E('GLD', 'SPDR Gold Shares', 'global'),
  E('SLV', 'iShares Silver Trust', 'global'), E('GDX', 'VanEck Gold Miners', 'global'), E('USO', 'United States Oil Fund', 'global'),
  E('IBIT', 'iShares Bitcoin Trust', 'global'), E('FBTC', 'Fidelity Wise Origin Bitcoin', 'global'), E('ETHA', 'iShares Ethereum Trust', 'global'),
  // Matières premières (suite)
  M('KE=F', 'Blé HRW Kansas (boisseau, cents)', 'BLÉHRW'), M('ZL=F', 'Huile de soja (livre, cents)', 'HSOJA'), M('ZM=F', 'Tourteau de soja (tonne courte)', 'TSOJA'), M('ZO=F', 'Avoine (boisseau, cents)', 'AVOINE'),
  M('ZR=F', 'Riz paddy (quintal US)', 'RIZ'), M('GF=F', "Bovins à l'engrais (livre, cents)", 'BOVENG'), M('DC=F', 'Lait, classe III (quintal US)', 'LAIT'), M('LBR=F', "Bois d'œuvre (1 000 pieds-planche)", 'BOIS'), M('HRC=F', 'Acier laminé à chaud, US (tonne courte)', 'ACIER'),
  // Devises (suite)
  D('EURCAD=X', 'Euro / Dollar canadien'), D('EURAUD=X', 'Euro / Dollar australien'), D('EURSEK=X', 'Euro / Couronne suédoise'),
  D('EURNOK=X', 'Euro / Couronne norvégienne'), D('EURPLN=X', 'Euro / Zloty'), D('EURTRY=X', 'Euro / Livre turque'), D('EURCNY=X', 'Euro / Yuan'),
  D('GBPJPY=X', 'Livre / Yen'), D('AUDJPY=X', 'Dollar australien / Yen'), D('USDTHB=X', 'Dollar / Baht thaïlandais'), D('USDMYR=X', 'Dollar / Ringgit malaisien'),
  D('USDPHP=X', 'Dollar / Peso philippin'), D('USDVND=X', 'Dollar / Dong vietnamien'), D('USDCZK=X', 'Dollar / Couronne tchèque'),
  D('USDHUF=X', 'Dollar / Forint hongrois'), D('USDCLP=X', 'Dollar / Peso chilien'), D('USDCOP=X', 'Dollar / Peso colombien'), D('USDPEN=X', 'Dollar / Sol péruvien'),
  D('USDPKR=X', 'Dollar / Roupie pakistanaise'), D('USDGHS=X', 'Dollar / Cedi ghanéen'), D('USDKWD=X', 'Dollar / Dinar koweïtien'),
  D('USDUAH=X', 'Dollar / Hryvnia ukrainienne'), D('USDKZT=X', 'Dollar / Tenge kazakh'), D('USDBDT=X', 'Dollar / Taka bangladais'),
  D('USDXAF=X', 'Dollar / Franc CFA (Afrique centrale)'), D('EURTND=X', 'Euro / Dinar tunisien'),
];
const COURT = new Set(EXTRA.map(x => x[1]));
YAHOO.push(...EXTRA);
// Taux souverains de la zone euro (courbe AAA de la BCE, publiée chaque jour ouvré, sans clé)
const ECB_RATES = [['2Y', 'Taux zone euro 2 ans (%)'], ['5Y', 'Taux zone euro 5 ans (%)'], ['10Y', 'Taux zone euro 10 ans (%)'], ['30Y', 'Taux zone euro 30 ans (%)']];
const ecbKey = tenor => 'YC/B.U2.EUR.4F.G_N_A.SV_C_YM.SR_' + tenor;

// Région déduite du suffixe Yahoo, place de cotation déduite du code de marché Yahoo
const SUFFIX_REG = { PA: 'eu', DE: 'eu', AS: 'eu', SW: 'eu', MI: 'eu', MC: 'eu', CO: 'eu', ST: 'eu', OL: 'eu', BR: 'eu', LS: 'eu', WA: 'eu', AT: 'eu', IS: 'eu',
  L: 'uk', T: 'jp', HK: 'cn', SS: 'cn', SZ: 'cn', KS: 'asia', TW: 'asia', AX: 'asia', SI: 'asia', NS: 'in', BO: 'in', SA: 'latam', MX: 'latam',
  SR: 'mea', QA: 'mea', AE: 'mea', CA: 'mea', TA: 'mea', JO: 'mea', TO: 'us',
  IR: 'eu', VI: 'eu', HE: 'eu', BD: 'eu', PR: 'eu', JK: 'asia', KL: 'asia', BK: 'asia', VN: 'asia', NZ: 'asia', SN: 'latam' };
const regOf = sym => { const m = sym.match(/\.([A-Z]+)$/); return (m && SUFFIX_REG[m[1]]) || 'us'; };
const EXCH = { NMS: 'Nasdaq', NGM: 'Nasdaq', NCM: 'Nasdaq', NIM: 'Nasdaq', NYQ: 'NYSE', PCX: 'NYSE Arca', ASE: 'NYSE American', SNP: 'S&P', DJI: 'Dow Jones',
  WCB: 'Cboe', CXI: 'Cboe', CGI: 'Cboe', TSI: 'TSX', TOR: 'TSX', SAO: 'B3', MEX: 'BMV', PAR: 'Euronext Paris', GER: 'Xetra', FGI: 'LSE', LSE: 'LSE',
  ZRH: 'Stoxx', AMS: 'Euronext Amsterdam', MCE: 'BME', MIL: 'Borsa Italiana', EBS: 'SIX', STO: 'Nasdaq Stockholm', BRU: 'Euronext Brussels',
  LIS: 'Euronext Lisbon', VIE: 'Wiener Börse', WSE: 'GPW', CPH: 'Nasdaq Copenhagen', OSL: 'Oslo Børs', ISE: 'Euronext Dublin', IST: 'Borsa Istanbul',
  ATH: 'Athens', OSA: 'Osaka', JPX: 'Tokyo', HKG: 'HKEX', SHH: 'Shanghai', SHZ: 'Shenzhen', KSC: 'KRX', TAI: 'TWSE', NSI: 'NSE', BSE: 'BSE',
  ASX: 'ASX', NZE: 'NZX', SES: 'SGX', JKT: 'IDX', KLS: 'Bursa Malaysia', SET: 'SET', PHS: 'PSE', VSE: 'HOSE', SAU: 'Tadawul', TLV: 'TASE',
  CAI: 'EGX', JNB: 'JSE', DOH: 'QSE', DFM: 'DFM', CMX: 'COMEX', NYM: 'NYMEX', CBT: 'CBOT', CME: 'CME', NYB: 'ICE US', CCY: 'Forex',
  NYS: 'NYSE', KOE: 'Kosdaq', BTS: 'Cboe', HEL: 'Nasdaq Helsinki', BUD: 'BÉT', PRA: 'PSE Prague', SGO: 'Santiago' };

async function getJSON(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.status === 429 && i < tries) { await new Promise(s => setTimeout(s, 4000 * (i + 1))); continue; }
      if (!r.ok) throw new Error(r.status + ' ' + url);
      return await r.json();
    } catch (e) { if (i >= tries) throw e; await new Promise(s => setTimeout(s, 1500)); }
  }
}
// tâches en parallèle, au plus n à la fois
async function pool(list, n, fn) {
  const res = new Array(list.length); let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length) { const i = k++; res[i] = await fn(list[i], i); } }));
  return res;
}
const cleanPts = (ts = [], cl = []) => ts.map((t, i) => [t, cl[i]]).filter(p => p[1] != null && isFinite(p[1]) && p[1] > 0);
// Cours de clôture journaliers sur 3 mois, 20 symboles par appel (point d'accès « spark » de Yahoo)
async function yahooSpark(syms) {
  const j = await getJSON('https://query1.finance.yahoo.com/v7/finance/spark?symbols=' + syms.map(encodeURIComponent).join(',') + '&range=3mo&interval=1d');
  const out = new Map();
  for (const x of j.spark?.result || []) {
    const r = x.response?.[0]; if (!r?.meta) continue;
    out.set(x.symbol, { meta: r.meta, pts: cleanPts(r.timestamp, r.indicators?.quote?.[0]?.close) });
  }
  return out;
}
// Certaines places (Varsovie, Riyad, Le Caire, Bangkok…) n'ont pas d'historique journalier chez Yahoo, seulement horaire :
// on refait les clôtures journalières à partir des barres d'une heure (dernière barre de chaque jour, heure locale).
function dailyFromBars(pts, gmtoffset = 0) {
  const by = new Map();
  for (const p of pts) by.set(new Date((p[0] + gmtoffset) * 1000).toISOString().slice(0, 10), p);
  return [...by.values()];
}
async function yahooHourly(sym) {
  const j = await getJSON(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=3mo&interval=60m`, 2);
  const r = j.chart?.result?.[0]; if (!r) throw new Error('vide');
  return { meta: r.meta, pts: dailyFromBars(cleanPts(r.timestamp, r.indicators?.quote?.[0]?.close), r.meta.gmtoffset || 0) };
}
// Les quatre échéances en un seul appel (le service de la BCE est parfois lent : appel en parallèle de Yahoo, 3 h au plus entre deux appels)
async function ecbDaily() {
  const start = new Date(Date.now() - 120 * DAY * 1000).toISOString().slice(0, 10);
  const key = ecbKey(ECB_RATES.map(r => r[0]).join('+SR_'));
  const r = await fetchTimeout('https://data-api.ecb.europa.eu/service/data/' + key + '?startPeriod=' + start + '&format=csvdata&detail=dataonly', 100000);
  if (!r.ok) throw new Error(r.status);
  const l = (await r.text()).trim().split(/\r?\n/), h = l[0].split(','), iT = h.indexOf('TIME_PERIOD'), iV = h.indexOf('OBS_VALUE'), iK = h.indexOf('DATA_TYPE_FM');
  const out = new Map();
  for (const v of l.slice(1).map(x => x.split(','))) {
    const t = Math.floor(Date.parse(v[iT] + 'T16:00:00Z') / 1000), k = v[iK].replace('SR_', '');
    if (!t || !isFinite(+v[iV])) continue;
    if (!out.has(k)) out.set(k, []); out.get(k).push([t, +v[iV]]);
  }
  for (const p of out.values()) p.sort((a, b) => a[0] - b[0]);
  return out;
}

const pct = (a, b) => (a != null && b ? (a / b - 1) * 100 : null);
// Dernière clôture au plus tard à `t`
function closeAt(pts, t) { let v = null; for (const [x, c] of pts) { if (x <= t) v = c; else break; } return v; }
const sameDay = (a, b) => new Date(a * 1000).toISOString().slice(0, 10) === new Date(b * 1000).toISOString().slice(0, 10);
const r5 = v => +(+v).toPrecision(5);
// 30 dernières clôtures (mini-graphique) et volatilité journalière (écart type des 30 dernières variations, en %)
function sparkAndSd(pts) {
  const cl = pts.map(p => p[1]);
  const spark = cl.slice(-30).map(r5);
  const last = cl.slice(-31), ret = [];
  for (let i = 1; i < last.length; i++) ret.push((last[i] / last[i - 1] - 1) * 100);
  let sd = null;
  if (ret.length >= 10) { const m = ret.reduce((s, x) => s + x, 0) / ret.length; sd = +Math.sqrt(ret.reduce((s, x) => s + (x - m) ** 2, 0) / (ret.length - 1)).toFixed(3); }
  return { spark, sd };
}
// Une fiche d'actif à partir de son prix actuel et de ses clôtures journalières
function fromSeries(base, price, t, pts) {
  const last = pts[pts.length - 1];
  const prevIdx = last && sameDay(last[0], t) ? pts.length - 2 : pts.length - 1;
  const prev = pts[prevIdx]?.[1];
  const r3 = v => (v == null ? v : +v.toFixed(3));
  return { ...base, price, t, c24: r3(pct(price, prev)), c7: r3(pct(price, closeAt(pts, t - 7 * DAY))), c30: r3(pct(price, closeAt(pts, t - 30 * DAY))), ...sparkAndSd(pts) };
}

// Fiche du relevé précédent, reprise quand une source ne répond pas (sans l'ancien tableau hist, marquée stale)
const prevMap = prev => new Map((prev && prev.assets || []).map(a => [a.id, a]));
function keepPrev(prevA, id) { const p = prevA.get(id); if (!p) return null; const { hist, ...a } = p; if (!a.spark && hist) a.spark = hist.slice(-30).map(x => r5(x[1])); a.stale = 1; return a; }

// Taux de la zone euro (BCE). Le service est parfois très lent : lancé au début, attendu à la fin du relevé,
// et relu au plus toutes les 3 h (la courbe ne change qu'une fois par jour ouvré).
async function tauxBCE(prev) {
  const prevA = prevMap(prev), now = Math.floor(Date.now() / 1000), ecbPrev = ECB_RATES.map(([t]) => prevA.get('ECB-' + t));
  const fresh = ecbPrev.every(p => p && p.chk && now - p.chk < 3 * 3600);
  const ecb = fresh ? null : await ecbDaily().catch(e => { console.error('BCE indisponible :', e.message); return null; });
  const out = [];
  ECB_RATES.forEach(([tenor, name], i) => {
    const id = 'ECB-' + tenor, pts = ecb && ecb.get(tenor);
    if (!pts || pts.length < 2) { const k = ecbPrev[i] && keepPrev(prevA, id); if (k) { if (fresh) delete k.stale; out.push(k); } return; }
    const [t, price] = pts[pts.length - 1];
    out.push({ ...fromSeries({ id, cat: 'taux', name, code: 'EU' + tenor.replace('Y', 'A'), cur: 'EUR', reg: 'global', ex: 'BCE' }, +price.toFixed(4), t, pts), vol: null, src: 'BCE', chk: now });
  });
  return out;
}

// Tous les actifs. En cas d'échec d'une source, l'actif garde sa fiche du relevé précédent (le site ne se vide jamais).
async function actifs(prev) {
  const t0 = Date.now();
  const prevA = prevMap(prev), keep = id => keepPrev(prevA, id);
  const out = [], failed = [];
  // 1) Yahoo par paquets de 20, 4 paquets à la fois
  const syms = YAHOO.map(x => x[1]), got = new Map();
  const batches = []; for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
  await pool(batches, 4, async b => { try { for (const [k, v] of await yahooSpark(b)) got.set(k, v); } catch (e) { console.error('Paquet Yahoo raté', b[0], e.message); } });
  const tY = Date.now();
  // 2) symboles sans historique journalier : barres horaires
  const thin = syms.filter(s => !got.get(s) || got.get(s).pts.length < 20);
  await pool(thin, 4, async s => { try { const h = await yahooHourly(s); if (h.pts.length >= 2) got.set(s, h); } catch { /* gardé du relevé précédent */ } });
  const tH = Date.now();
  let eurusd = null;
  for (const [cat, sym, name, code, reg] of YAHOO) {
    const g = got.get(sym);
    if (!g || !g.meta.regularMarketPrice || g.pts.length < 2) { const k = keep(sym); if (k) out.push(k); failed.push(sym); continue; }
    const m = g.meta, price = m.regularMarketPrice, t = m.regularMarketTime;
    if (sym === 'EURUSD=X') eurusd = price;
    const f = fromSeries({ id: sym, cat, name, code, cur: m.currency, reg: reg || regOf(sym),
      ex: cat === 'devise' ? 'Forex' : EXCH[m.exchangeName] || m.exchangeName || undefined }, price, t, g.pts);
    // variation de la séance donnée par Yahoo : il manque parfois une clôture dans la série, qui donnerait une variation sur 2 jours
    // (pas pour les devises, dont la clôture de référence est prise à une autre heure)
    const d1 = m.regularMarketChangePercent; if (cat !== 'devise' && d1 != null && isFinite(d1)) f.c24 = +(+d1).toFixed(3);
    out.push({ ...f,
      vol: null, shares: cat === 'action' || cat === 'etf' ? m.regularMarketVolume || null : null });
  }
  if (eurusd == null) eurusd = prev && prev.eurusd || 1.08;
  // volume de la dernière séance en dollars (titres × prix × change) ; pence, cents sud-africains, agorot : ÷ 100
  const fxq = new Map(out.filter(a => a.cat === 'devise').map(a => [a.id, a.price]));
  const fx = c => {
    if (!c) return null;
    const sub = { GBp: ['GBP', 100], ZAc: ['ZAR', 100], ILA: ['ILS', 100], USX: ['USD', 100] }[c];
    if (sub) { const k = fx(sub[0]); return k && k / sub[1]; }
    if (c === 'USD') return 1; if (c === 'EUR') return eurusd;
    if (fxq.get('USD' + c + '=X')) return 1 / fxq.get('USD' + c + '=X');
    if (fxq.get(c + 'USD=X')) return fxq.get(c + 'USD=X');
    return null;
  };
  for (const a of out) {
    if (a.shares) { const k = fx(a.cur); a.vol = k ? Math.round(a.shares * a.price * k) : null; } delete a.shares;
    if (COURT.has(a.id) && a.spark) a.spark = a.spark.slice(-20);
  }

  // 3) Cryptos : top 100 par capitalisation (CoinGecko, un seul appel), sans stablecoins ni jetons « enveloppés »
  let coins = [];
  try {
    const cg = await getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1&sparkline=true&price_change_percentage=24h,7d,30d');
    const skip = /usd|eur|dai|wrapped|staked|bridged|restaked|liquid|weth|wbtc|steth|eeth|tether|gold|paxg|xaut|bsc-usd|buidl/i;
    coins = cg.filter(c => c.current_price > 0 && !skip.test(c.id) && !skip.test(c.symbol) && !skip.test(c.name)
      && !/heloc|usyc|yield|treasury/i.test(c.id + c.name)
      // un actif qui ne bouge presque pas sur 7 et 30 jours est en pratique indexé (stablecoin, jeton de rendement)
      && !(Math.abs(c.price_change_percentage_30d_in_currency ?? 0) < 4 && Math.abs(c.price_change_percentage_7d_in_currency ?? 0) < 1.5)).slice(0, 100);
  } catch (e) { console.error('CoinGecko indisponible :', e.message); }
  if (coins.length) {
    // clôtures journalières chez Yahoo (CODE-USD), gardées seulement si le prix colle (un même code peut être un autre jeton)
    const ysym = c => c.symbol.toUpperCase() + '-USD', cy = new Map();
    const cb = []; for (let i = 0; i < coins.length; i += 20) cb.push(coins.slice(i, i + 20).map(ysym));
    await pool(cb, 4, async b => { try { for (const [k, v] of await yahooSpark(b)) cy.set(k, v); } catch (e) { console.error('Paquet crypto Yahoo raté', e.message); } });
    const near = (pts, c) => { const p = pts && pts[pts.length - 1]?.[1]; return pts && pts.length > 30 && p && Math.abs(p / c.current_price - 1) < 0.15 ? pts : null; };
    const daily = new Map(coins.map(c => [c.id, near(cy.get(ysym(c))?.pts, c)]));
    // absentes de Yahoo : Binance (miroir public des données de marché, sans clé), paire USDT, 40 dernières clôtures
    await pool(coins.filter(c => !daily.get(c.id)), 6, async c => {
      try {
        const r = await fetchTimeout('https://data-api.binance.vision/api/v3/klines?symbol=' + encodeURIComponent(c.symbol.toUpperCase()) + 'USDT&interval=1d&limit=40', 10000);
        if (r.ok) daily.set(c.id, near((await r.json()).map(k => [Math.floor(k[0] / 1000), +k[4]]).filter(p => p[1] > 0), c));
      } catch { /* courbe CoinGecko */ }
    });
    for (const c of coins) {
      let pts = daily.get(c.id);
      if (!pts && c.sparkline_in_7d?.price?.length) { // à défaut : la courbe 7 jours de CoinGecko, une valeur par jour
        const sp = c.sparkline_in_7d.price, now = Math.floor(Date.now() / 1000), n = sp.length;
        pts = dailyFromBars(sp.map((v, i) => [now - (n - 1 - i) * 3600, v]).filter(p => p[1] > 0));
      }
      const { spark, sd } = sparkAndSd(pts || []);
      out.push({
        id: c.id, cat: 'crypto', name: c.name, code: c.symbol.toUpperCase(), cur: 'USD', price: c.current_price,
        t: Math.floor(Date.parse(c.last_updated) / 1000), rank: c.market_cap_rank, mcap: c.market_cap,
        c24: c.price_change_percentage_24h_in_currency, c7: c.price_change_percentage_7d_in_currency, c30: c.price_change_percentage_30d_in_currency,
        vol: c.total_volume, reg: 'global', ex: 'Crypto', spark, sd,
      });
    }
  } else for (const p of prevA.values()) if (p.cat === 'crypto') out.push(keep(p.id));
  console.log(`Actifs : ${out.length} en ${((Date.now() - t0) / 1000).toFixed(1)} s (Yahoo ${((tY - t0) / 1000).toFixed(1)} s, horaires ${((tH - tY) / 1000).toFixed(1)} s, ${thin.length} symboles)` + (failed.length ? ` ; repris du relevé précédent ou absents : ${failed.join(' ')}` : ''));
  return { out, eurusd, coins: out.filter(a => a.cat === 'crypto').length };
}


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
  ['monde', 'Économie mondiale', 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/economia/portada', 'El País', '', 2, 'es'],
  ['monde', 'Économie mondiale', 'https://www.spiegel.de/wirtschaft/index.rss', 'Der Spiegel', '', 2, 'de'],
  // Asie : presse de référence japonaise, chinoise, indienne (en anglais, et dans leur langue pour les visiteurs de ces pays)
  ['asie', 'Asie', 'https://asia.nikkei.com/rss/feed/nar', 'Nikkei Asia', 'en', 4, 'en'],
  ['asie', 'Asie', 'https://www.scmp.com/rss/318421/feed', 'South China Morning Post', '', 3, 'en'],
  ['asie', 'Asie', 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms', 'The Economic Times', '', 2, 'en'],
  ['asie', 'Asie', 'https://www.livemint.com/rss/markets', 'Mint', '', 2, 'en'],
  ['asie', 'Asie', 'https://www.japantimes.co.jp/feed/', 'The Japan Times', 'en', 2, 'en'],
  ['asie', 'Asie', 'https://toyokeizai.net/list/feed/rss', '東洋経済', 'tk', 3, 'ja'],
  ['asie', 'Asie', 'https://www.ftchinese.com/rss/feed', 'FT中文网', 'zh', 3, 'zh'],
  // Russie : presse économique indépendante (The Moscow Times) et quotidiens d'affaires (Kommersant, Vedomosti)
  ['monde', 'Économie mondiale', 'https://www.themoscowtimes.com/rss/business', 'The Moscow Times', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.kommersant.ru/RSS/section-economics.xml', 'Kommersant', '', 2, 'ru'],
  ['monde', 'Économie mondiale', 'https://www.vedomosti.ru/rss/rubric/economics', 'Vedomosti', '', 2, 'ru'],
  // Afrique, Moyen-Orient, Amérique latine, Italie, Océanie : presse économique de référence (pour l'onglet « Local »)
  ['monde', 'Économie mondiale', 'https://www.jeuneafrique.com/rubriques/economie-entreprises/feed/', 'Jeune Afrique', 'eco', 3],
  ['monde', 'Économie mondiale', 'https://www.theafricareport.com/feed/', 'The Africa Report', 'en', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.moneyweb.co.za/feed/', 'Moneyweb', '', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://businessday.ng/feed/', 'BusinessDay', 'en', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.thenationalnews.com/arc/outboundfeeds/rss/category/business/?outputType=xml', 'The National', '', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://www.aljazeera.com/xml/rss/all.xml', 'Al Jazeera', 'en', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.bloomberglinea.com/arc/outboundfeeds/rss/?outputType=xml', 'Bloomberg Línea', 'es', 3, 'es'],
  ['monde', 'Économie mondiale', 'https://www.infomoney.com.br/feed/', 'InfoMoney', 'pt', 2, 'pt'],
  ['monde', 'Économie mondiale', 'https://www.eleconomista.com.mx/rss/ultimas-noticias', 'El Economista', 'es', 2, 'es'],
  ['monde', 'Économie mondiale', 'https://www.ilsole24ore.com/rss/finanza.xml', 'Il Sole 24 Ore', '', 3, 'it'],
  ['marches', 'Bourse et marchés', 'https://services.lesechos.fr/rss/les-echos-finance-marches.xml', 'Les Echos', '', 4],
  ['monde', 'Économie mondiale', 'https://services.lesechos.fr/rss/les-echos-economie.xml', 'Les Echos', 'eco', 4],
  ['marches', 'Bourse et marchés', 'https://www.investing.com/rss/news_25.rss', 'Investing.com', '', 3, 'en'],
  ['marches', 'Bourse et marchés', 'https://financialpost.com/feed', 'Financial Post', 'en', 2, 'en'],
  ['marches', 'Bourse et marchés', 'https://e00-expansion.uecdn.es/rss/mercados.xml', 'Expansión', 'es', 3, 'es'],
  ['monde', 'Économie mondiale', 'https://rss.dw.com/rdf/rss-en-bus', 'DW', 'en', 3, 'en'],
  ['monde', 'Économie mondiale', 'https://www.forbes.com/business/feed/', 'Forbes', 'en', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://fortune.com/feed/', 'Fortune', 'en', 2, 'en'],
  ['monde', 'Économie mondiale', 'https://www.abc.net.au/news/feed/51892/rss.xml', 'ABC News', 'en', 2, 'en'],
  // Banques centrales et institutions (communiqués officiels)
  ['banques', 'Banques centrales', 'https://www.federalreserve.gov/feeds/press_monetary.xml', 'Réserve fédérale', '', 3, 'en'],
  ['banques', 'Banques centrales', 'https://www.ecb.europa.eu/rss/press.html', 'BCE', '', 3, 'en'],
  ['banques', 'Banques centrales', 'https://www.bankofengland.co.uk/rss/news', "Banque d'Angleterre", '', 2, 'en'],
  ['banques', 'Banques centrales', 'https://www.boj.or.jp/en/rss/whatsnew.xml', 'Banque du Japon', '', 2, 'en'],
  ['banques', 'Banques centrales', 'https://www.cbr.ru/rss/eventrss', 'Banque de Russie', '', 2, 'ru'],
  ['banques', 'Banques centrales', 'https://www.wto.org/library/rss/latest_news_e.xml', 'OMC', '', 2, 'en'],
];
// filtre « économie » pour les flux anglais généralistes
const ECO_EN = /stocks?|shares|markets?|bonds?|yields?|treasur|inflation|interest rates?|central bank|\bFed\b|\bECB\b|dollar|euro\b|currenc|oil|brent|crude|\bgas\b|gold|commodit|bitcoin|crypto|earnings|profit|revenue|billion|\bGDP\b|growth|recession|debt|tariff|trade|IPO|merger|acquisition|Wall Street|Nasdaq|S&P|Dow|economy|economic|jobs|unemployment|OPEC|IMF/i;
const DZ = /dinar|hydrocarbure|Sonatrach|p[ée]trol|\bgaz\b|\bFMI\b|r[ée]serves de change|investissements? (étrangers|directs)/i;
const ECO = /bourse|march[ée]s? (financiers?|boursiers?|actions|obligataires?|des changes|p[ée]trolier)|\bactions?\b|\bcours\b|\btaux\b|inflation|banque|\bBCE\b|\bFed\b|dollar|\beuro\b|devise|forex|p[ée]trol|brent|\bgaz\b|\bl[’']or\b|\bonce\b|mati[èe]res? premi|bitcoin|crypto|\bether|investi|placement|r[ée]sultats|b[ée]n[ée]fice|chiffre d[’']affaires|milliards?|croissance|r[ée]cession|\bPIB\b|\bdette|douane|tarifs? douaniers?|nvidia|apple|tesla|microsoft|\bIA\b|semi-conducteur|\bpuces?\b|valorisation|introduction en bourse|\bIPO\b|fusion|rachat|acquisition|\bOpep|banque centrale|wall street|\bCAC\b|nasdaq|\bOCDE\b|\bFMI\b|ch[ôo]mage|emploi am[ée]ricain/i;
const POLITIQUE = /pr[ée]sidentielle|[ée]lection|M[ée]lenchon|Le Pen|Bardella|Zemmour|Retailleau|Lisnard|[ÉE]douard Philippe|\bLFI\b|\bRN\b|sondage|municipales|l[ée]gislatives|faits divers|meurtre|proc[èe]s/i;
const HORS_SUJET = /march[ée]s? de No[ëe]l|climatoscept|gr[èe]ve|cheptel|\blait|laiti|recette|m[ée]t[ée]o|football|cin[ée]ma|tourisme/i;
const POL_EN = /election|campaign|deport|immigra|asylum|militia|disarm|Hamas|Hezbollah|ceasefire|airstrike|shooting|murder|abortion|Supreme Court|impeach|midterm|Democrats?\b|Republicans?\b|senator|governor|wildfire|hurricane|football|NFL|NBA|Epstein|Justice Department|Pentagon|plane crash|dead in|killed/i;
const ECO_JA = /株|円安|円高|為替|日銀|金利|景気|経済|市場|決算|物価|投資|銀行|GDP|インフレ|関税|賃金|企業|業績|半導体|原油|輸出|輸入/;
const ECO_ZH = /股|经济|經濟|市场|市場|央行|利率|美元|人民币|人民幣|贸易|貿易|关税|關稅|通胀|通脹|银行|銀行|投资|投資|GDP|芯片|晶片|英伟达|油价|债|債|美联储|企业|公司/;
// hors sujet, toutes langues : consommation courante, faits divers, militaire, loisirs, courrier des lecteurs
const OFF = new RegExp([
  'recett|\\bbi[èe]re\\b|\\bbeer\\b|\\bBier\\b|rappel(le|é)?s? (de |d’|d\'|du |des )?(produit|lot|bi[èe]re|fromage|viande|jambon|steak)|product recall|food recall|Rückruf',
  'dark web|drogue|\\bdrugs?\\b|trafiquant|agressions?|attaques? à domicile|cambriol|kidnapp|enl[èe]vement|homicide|\\bmeurtre|murder',
  'GSDF|Self-Defense Forces? officer|training (accident|exercise)|exercices? militaires?|défilé militaire|military parade|mort d.un (soldat|officier)|soldiers? (dies|died)|military academy|école militaire|uniformes?',
  'PlayStation|Xbox|Nintendo|console de jeux|jeux vidéo|video games?|jouets?\\b|\\btoys?\\b|Kidults',
  'cartes? SIM|SIM cards?|horoscope|célébrit|celebrity|mariage|wedding|dating|recipe',
  '\\bmy (best )?(friend|wife|husband|mother|father|sister|brother|daughter|son|parents|boyfriend|girlfriend)\\b|\\bshould I\\b|\\bI\\’?m \\d+|impulse buys?|what experts say she|what experts say he|Moneyist',
  'Heizen mit Holz|Koizumi',
].join('|'), 'i');
// rubriques générales (monde, Asie) : il faut un vrai sujet économique, quelle que soit la langue
const ECO_DE = /Börse|Aktie|Dax|Zins|Inflation|Wirtschaft|Konjunktur|Unternehmen|Bank|Euro|Dollar|Ölpreis|Zoll|Handel|Milliard|Umsatz|Gewinn|Insolvenz|Steuer|Haushalt/i;
const ECO_ES = /bolsa|acci[oó]n|mercado|inflaci[oó]n|tipos de inter[eé]s|banco|econom|empresa|d[oó]lar|euro|petr[oó]leo|aranc|comercio|millones|PIB|deuda|impuest|presupuest|OPA/i;
const ECO_RU = /рубл|ставк|ЦБ|банк|бирж|акци|инфляц|экономик|бюджет|налог|нефт|газ|доход|ВВП|торгов|санкци|компани|инвест|рынк|долг|кредит/i;
const ECO_PLUS = /econom|[ée]conom|globali|mondialisation|shipping|maritime|supply chain|cha[iî]ne d.approvisionnement|logisti|compan|entreprise|firms?\b|business|hiring|jobs?\b|emplois?|trade|commerce|real estate|immobili|propert|housing|logement|industr|fusion|acquisition|takeover|rachat|Santa rally|サプライチェーン|供給網|物流|企業|供应链|并购/i;
const ECO_PT = /a[çc][õo]es|bolsa|Ibovespa|d[óo]lar|juros|Selic|infla[çc][ãa]o|banco|economia|empresa|petr[óo]leo|tribut|imposto|PIB|d[íi]vida|Tesouro|mercado|lucro|receita|investiment/i;
const ecoAny = t => bigWar(t) || ECO_PT.test(t) || ECO_PLUS.test(t) || ECO.test(t) || ECO_EN.test(t) || ECO_DE.test(t) || ECO_ES.test(t) || ECO_RU.test(t) || ECO_JA.test(t) || ECO_ZH.test(t) || DZ.test(t);
// guerre et défense : gardées si c'est un grand événement ou si l'économie est touchée (pétrole, marchés, sanctions, entreprises de défense)
const WAR_MAJOR = /invasion|envahi|declares? war|déclar\w* la guerre|war (breaks out|erupts)|guerre (éclate|ouverte|totale)|nuclear|nucléaire militaire|blockade|blocus|Taiwan Strait|détroit de Taïwan|Strait of Hormuz|détroit d.Ormuz|mobilisation générale|martial law|loi martiale/i;
const WAR_ECO = /oil|pétrol|crude|\bbrut\b|\bgas\b|\bgaz\b|tanker|pétrolier|shipping|maritime|Red Sea|mer Rouge|Hormuz|Ormuz|sanction|embargo|markets?|marchés|stocks?|Bourse|defen[cs]e (stocks?|spending|budget|contracts?|industry|groups?|companies)|dépenses militaires|budget de la défense|industrie de (la )?défense|réarmement|rearm|Rheinmetall|Thales|Lockheed|Dassault|BAE Systems|Leonardo|Safran|KNDS|Raytheon|RTX|Northrop|General Dynamics|Hanwha|Saab|arms (deal|exports?|sales)|ventes? d.armes|Rüstung/i;
const bigWar = t => WAR_MAJOR.test(t) || WAR_ECO.test(t);
const PUB = /warrant|turbo|cashback|code promo|parrainage|bonus de bienvenue|meilleurs? (courtier|broker|plateforme)|offre exclusive|jeu concours/i;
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
  // tous les flux sont lus en même temps (10 à la fois), puis triés dans l'ordre de la liste
  const flux = [...FEEDS, ...FEEDS_EXTRA, ...FEEDS_EXTRA_PLUS], lus = []; let f = 0;
  await Promise.all(Array.from({ length: 10 }, async () => {
    while (f < flux.length) { const n = f++; try { const r = await fetchTimeout(flux[n][2], 15000); if (!r.ok) throw new Error('HTTP ' + r.status); lus[n] = parseFeed(await feedText(r)); } catch (e) { console.error('Flux', flux[n][3], e.message); } }
  }));
  for (const [n0, [cat, label, , src, filtre, max, lang = 'fr']] of flux.entries()) {
    try {
      let n = 0;
      for (const m of lus[n0] || []) {
        let { title, link, t, desc } = m;
        if (desc.length > 160) desc = desc.slice(0, 157).replace(/\s\S*$/, '') + '…'; // extrait très court (droits voisins)
        const key = title.toLowerCase().slice(0, 60);
        if (seen.has(key)) continue;
        if (t && Date.now() / 1000 - t > 10 * 86400) continue; // trop ancien
        if (PUB.test(title) || POLITIQUE.test(title) || HORS_SUJET.test(title) || OFF.test(title) || (lang !== 'fr' && POL_EN.test(title) && !bigWar(title + ' ' + desc))) continue;
        if ((cat === 'monde' || cat === 'asie' || cat === 'geo') && lang !== 'ar' && !ecoAny(title + ' ' + desc)) continue;
        if (filtre === 'eco' && !ECO.test(title + ' ' + desc)) continue;
        if (filtre === 'dz' && !DZ.test(title + ' ' + desc)) continue;
        if (filtre === 'en' && !ECO_EN.test(title + ' ' + desc)) continue;
        if (filtre === 'tk') { // Toyo Keizai : rubrique dans le titre (« … | 政治・経済・投資 | 東洋経済オンライン »)
          if (!/\| 政治・経済・投資 \|/.test(title)) continue;
          title = title.replace(/\s*\|[^|]*\|\s*東洋経済オンライン\s*$/, '');
        }
        if (filtre === 'es' && !ECO_ES.test(title + ' ' + desc)) continue;
        if (filtre === 'pt' && !ECO_PT.test(title + ' ' + desc)) continue;
        if (filtre === 'ja' && !ECO_JA.test(title)) continue;
        if (filtre === 'zh' && !ECO_ZH.test(title)) continue;
        seen.add(key); pool.push({ src, title, t, link, lang, desc, cat });
        if (n < (max || PER_FEED)) { n++; items.push({ cat, label, src, title, link, t, desc, lang, imgUrl: imageOf(m.raw) }); }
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

// « À chaud » : un sujet repris par plusieurs médias. Le regroupement par sujet et la note de chaque article viennent de rank.mjs.
function buzz(items, pool = items) {
  const now = Date.now() / 1000, chez = new Map(items.map(i => [i.link, i]));
  // les titres lus mais non gardés comptent aussi pour savoir combien de médias en parlent
  const all = items.concat(pool.filter(p => !chez.has(p.link) && p.t && now - p.t < 30 * 3600));
  for (const g of groupStories(all)) for (const i of g.items) {
    if (chez.get(i.link) !== i) continue;
    i.buzz = g.buzz; i.buzz3h = g.buzz3h; delete i.alt; delete i.buzzSrc;
    if (g.buzz > 1) {
      const nom = x => x.src.replace(/ (Bourse|Argent|Crypto|Éco)$/, ''), vu = new Set([nom(i)]);
      i.buzzSrc = g.srcs.slice(0, 8);
      // les autres articles sur le même sujet, pour choisir son média (et sa langue)
      i.alt = g.items.filter(j => /^https:\/\//.test(j.link || '') && !vu.has(nom(j)) && vu.add(nom(j))).slice(0, 8).map(j => ({ s: j.src, l: j.link, g: j.lang || 'fr' }));
    }
    i.sc = score(i, now); i.urg = isUrgent(i, now);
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
// Variation 24 h du total crypto : la même que sur la page Crypto (crypto.mjs explique pourquoi pas celle de CoinGecko)
async function capCrypto() { try { const g = JSON.parse(await readFile('x/crypto.json', 'utf8')).global; return Date.now() / 1000 - g.at < 7200 ? g.mcap24 ?? null : null; } catch { return null; } }
async function indicateurs() {
  const out = [], J = async u => { const r = await fetchTimeout(u, 20000); if (!r.ok) throw new Error(r.status); return r.json(); };
  const T = async u => { const r = await fetchTimeout(u, 20000); if (!r.ok) throw new Error(r.status); return r.text(); };
  const ecb = async (k) => { const l = (await T('https://data-api.ecb.europa.eu/service/data/' + k + '?lastNObservations=1&format=csvdata&detail=dataonly')).trim().split(/\r?\n/); const h = l[0].split(','), v = l[l.length - 1].split(','); return { v: +v[h.indexOf('OBS_VALUE')], d: v[h.indexOf('TIME_PERIOD')] }; };
  const tasks = [
    async () => { const d = (await J('https://api.alternative.me/fng/?limit=2')).data; out.push({ id: 'fng', label: 'Peur et avidité (crypto)', value: +d[0].value, prev: +d[1].value, unit: '/100', note: { 'Extreme Fear': 'Peur extrême', Fear: 'Peur', Neutral: 'Neutre', Greed: 'Avidité', 'Extreme Greed': 'Avidité extrême' }[d[0].value_classification] || d[0].value_classification, date: +d[0].timestamp, src: 'alternative.me', link: 'https://alternative.me/crypto/fear-and-greed-index/' }); },
    async () => { const g = (await J('https://api.coingecko.com/api/v3/global')).data; out.push({ id: 'mcap', label: 'Capitalisation crypto', value: g.total_market_cap.usd, unit: '$', chg: await capCrypto() ?? g.market_cap_change_percentage_24h_usd, date: g.updated_at, src: 'CoinGecko', link: 'https://www.coingecko.com/fr/global-charts' }); out.push({ id: 'btcd', label: 'Part du bitcoin', value: g.market_cap_percentage.btc, unit: '%', date: g.updated_at, src: 'CoinGecko', link: 'https://www.coingecko.com/fr/global-charts' }); },
    async () => { const d = await ecb('FM/D.U2.EUR.4F.KR.DFR.LEV'); out.push({ id: 'bce', label: 'Taux de dépôt BCE', value: d.v, unit: '%', date: Date.parse(d.d) / 1000, src: 'BCE', link: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.fr.html' }); },
    async () => { const j = await J('https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/prc_hicp_minr?geo=EA&coicop18=TOTAL&unit=RCH_A&lastTimePeriod=1'); const per = Object.keys(j.dimension.time.category.index)[0]; out.push({ id: 'hicp', label: 'Inflation zone euro', value: j.value[Object.keys(j.value)[0]], unit: '%', note: 'sur un an, ' + per, date: Date.parse(per + '-01') / 1000, src: 'Eurostat', link: 'https://ec.europa.eu/eurostat/web/hicp' }); },
    async () => { const d = (await J('https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v2/accounting/od/debt_to_penny?sort=-record_date&page[size]=1')).data[0]; out.push({ id: 'dette', label: 'Dette publique des États-Unis', value: +d.tot_pub_debt_out_amt, unit: '$', date: Date.parse(d.record_date) / 1000, src: 'Trésor américain', link: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/' }); },
    async () => { const f = await J('https://mempool.space/api/v1/fees/recommended'); out.push({ id: 'frais', label: 'Frais bitcoin (rapide)', value: f.fastestFee, unit: 'sat/vB', date: Math.floor(Date.now() / 1000), src: 'mempool.space', link: 'https://mempool.space/' }); },
  ];
  await Promise.all(tasks.map(f => f().catch(e => console.error('Indicateur', e.message))));
  const ordre = ['fng', 'mcap', 'btcd', 'bce', 'hicp', 'dette', 'frais'];
  return out.filter(x => Number.isFinite(x.value)).sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id));
}


async function main() {
  // relevé précédent : PREV_FILE = fichier local, sinon PREV_URL = data.json en ligne
  let prev = null;
  try {
    if (process.env.PREV_FILE) prev = JSON.parse(await readFile(process.env.PREV_FILE, 'utf8'));
    else if (process.env.PREV_URL) prev = await (await fetchTimeout(process.env.PREV_URL + '?t=' + Date.now(), 20000)).json();
  } catch { prev = null; /* premier relevé */ }
  const bce = tauxBCE(prev);
  const { out, eurusd, coins } = await actifs(prev);

  // Actualités : refaites au plus toutes les NEWS_MIN minutes (10 par défaut) ; les vignettes déjà faites
  // sont reprises du relevé précédent (PREV_FILE = fichier local, sinon PREV_URL = data.json en ligne).
  const NEWS_MIN = +(process.env.NEWS_MIN || 10);
  let actus = null, newsAt = Math.floor(Date.now() / 1000);
  if (prev && prev.news && prev.newsAt && Date.now() / 1000 - prev.newsAt < NEWS_MIN * 60) { actus = prev.news; newsAt = prev.newsAt; console.log('Actualités reprises du relevé précédent.'); }
  if (!actus) actus = await news(prev && prev.news || []);
  for (const g of actus) for (const i of g.items) { i.sc = score(i, Date.now() / 1000); i.w = score(i, Date.now() / 1000, { halfLife: Infinity }); i.urg = isUrgent(i, Date.now() / 1000); }
  const [posts, indic, cal] = await Promise.all([social(), indicateurs(), calendrier(prev)]);

  // Traductions des titres et des posts dans les 9 langues du site ; celles déjà faites sont reprises
  const oldTr = new Map();
  for (const i of (prev && prev.news || []).flatMap(g => g.items || [])) if (i.tr) oldTr.set(i.link, i.tr);
  for (const p of (prev && prev.social || [])) if (p.tr) oldTr.set(p.url, p.tr);
  const items = actus.flatMap(g => g.items);
  const entries = [...items.map(i => ({ key: i.link, ts: (i.t || 0) + (i.buzz > 1 ? 86400 : 0) /* les sujets de la une d'abord */, text: i.title, lang: i.lang || 'fr', cached: i.tr || oldTr.get(i.link) })),
    ...posts.map(p => ({ key: p.url, ts: p.t, text: p.text, lang: p.lang, cached: oldTr.get(p.url) })),
    ...cal.ev.map(e => ({ key: 'cal:' + e.title, text: e.title, lang: 'en', cached: e.tr || calTr(prev, e.title) }))].filter(e => e.key && e.text);
  const tr = await translateAll(entries, { budgetMs: 90000 });
  for (const i of items) { const x = tr.get(i.link); if (x && Object.keys(x).length) i.tr = x; }
  for (const p of posts) { const x = tr.get(p.url); if (x && Object.keys(x).length) p.tr = x; }
  for (const e of cal.ev) { const x = tr.get('cal:' + e.title); if (x && Object.keys(x).length) e.tr = x; }
  { const t = await bce; const i = out.findIndex(a => a.cat === 'devise'); out.splice(i < 0 ? out.length : i, 0, ...t); if (t.length < ECB_RATES.length) console.log('Taux BCE : ' + t.length + ' sur ' + ECB_RATES.length); }
  // variation sur 1 an, 5 ans et depuis le début (calculées par hist.mjs, 4 fois par jour)
  try {
    const hx = JSON.parse(await readFile(join(process.env.HIST_DIR || join(here, 'hist'), 'index.json'), 'utf8')).assets;
    for (const a of out) { const h = hx[a.id]; if (h) Object.assign(a, { c1y: h.c1y, c5y: h.c5y, cmax: h.cmax, since: h.since, lh: 1 }); }
  } catch { // pas d'historique ici (publication de la page) : on reprend les chiffres du relevé précédent
    const pv = new Map((prev && prev.assets || []).map(a => [a.id, a]));
    for (const a of out) { const h = pv.get(a.id); if (h && h.lh) Object.assign(a, { c1y: h.c1y, c5y: h.c5y, cmax: h.cmax, since: h.since, lh: 1 }); }
  }
  const data = { generated: Math.floor(Date.now() / 1000), newsAt, eurusd, assets: out, news: actus, social: posts, indic, cal };
  const outDir = process.env.OUT_DIR || here;
  await mkdir(outDir, { recursive: true });
  await writePage(outDir, data);
  await writeFile(join(outDir, 'data.json'), JSON.stringify(data)); // la page en ligne le relit toute seule
  console.log(`index.html écrit : ${out.length} actifs (${coins} cryptos), ${actus.reduce((n, x) => n + x.items.length, 0)} actualités (${actus.reduce((n, x) => n + x.items.filter(i => i.img).length, 0)} avec image), ${posts.length} posts officiels, ${indic.length} indicateurs.`);
}

main().catch(e => { console.error(e); process.exit(1); });
