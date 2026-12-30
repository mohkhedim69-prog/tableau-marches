// Editorial ranking of the news. Pure functions, no import, no global state: runs in Node and in a page
// (to inline it: wrap in a function and drop the leading "export " of each line).
// Times are unix seconds. An item is a row of data.json: { title, src, t, lang, cat, desc?, tr?, buzz?, buzz3h? }.

// ---------- text helpers ----------
// lower case, no Latin accents, straight apostrophes: every pattern below is written in that form
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase()
  .replace(/[\u2018\u2019\u02bc`\u00b4]/g, "'").replace(/[\u201c\u201d\u00ab\u00bb\u201e]/g, '"').replace(/ß/g, 'ss').replace(/œ/g, 'oe').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const secs = n => { const v = n == null ? Date.now() / 1000 : +n; return v > 1e11 ? v / 1000 : v; };
const langOf = i => String(i.lang || 'fr').slice(0, 2);
const english = i => langOf(i) === 'en' ? i.title : (i.tr && i.tr.en) || '';
// original title, then its English version when there is one
const textOf = i => fold(i.title) + (langOf(i) !== 'en' && i.tr && i.tr.en ? ' || ' + fold(i.tr.en) : '');

// ---------- outlets ----------
const TIER1 = /^(reuters|bloomberg|financial times|wall street journal|the wall street journal|new york times|the new york times|the economist|associated press|ap|afp|bbc|nikkei asia|cnbc|les echos|handelsblatt|federal reserve|reserve federale|ecb|bce|bank of england|banque d'angleterre|bank of japan|banque du japon|imf|bls|bea|eurostat)\b/;
const TIER2 = /^(marketwatch|le monde|le figaro|la tribune|the guardian|the washington post|washington post|el pais|expansion|il sole 24 ore|der spiegel|faz|suddeutsche|nzz|le temps|south china morning post|the japan times|al jazeera|france 24|rfi|dw|npr|abc news|cbc|the globe and mail|the national|valor|folha|infomoney|bloomberg linea|el economista|tagesschau|ansa|la repubblica|kommersant|vedomosti|the moscow times|coindesk|the block|yonhap|the straits times|the business times|channel newsasia|cna|the register|ars technica|sky news|rte|swissinfo|eia|axios|semafor|sec|banque|bank|jeune afrique|financial post|东洋|東洋|ft中文网)/;
const outletWeight = src => { const s = fold(src); return TIER1.test(s) ? 10 : TIER2.test(s) ? 7 : 4; };

// ---------- weak formats: [name, factor, pattern on the folded title] ----------
const WEAK = [
  ['sponsored', 0.05, /\b(sponsored|advertorial|partner content|paid post|contenu sponsorise|publi-?(redactionnel|reportage)|contenido patrocinado|conteudo patrocinado|anzeige|contenuto sponsorizzato|promo code|code promo|presale|prevente crypto)\b/],
  ['tips', 0.15, /\b(stocks?|shares?|etfs?|coins?|cryptos?|altcoins?) (to (buy|watch|own|sell|avoid|consider)|picks?)\b|\b(buy,? sell or hold|should (you|investors) (buy|sell|own)|buy the dip\?|top picks|price (target|prediction|forecast)|stock (picks|recommendations)|multibagger|technical (analysis|outlook)|options? trad(e|ing) idea|hidden gem|best (stocks|funds|etfs|coins|savings)|trading ideas?|quality stock|target price|(raises|cuts|lifts|lowers|upgrade[sd]?|downgrade[sd]?) .{0,30}(price target|to (buy|sell|hold|neutral|overweight|underweight|outperform))|daily outlook|puts and .{0,20}calls|opportunities in .{0,20}(puts|calls))\b|\b(actions? a (suivre|acheter|surveiller)|valeurs? a (suivre|surveiller)|faut-il (acheter|vendre|investir)|objectif de cours|acciones (para|que) (comprar|vigilar)|valores a vigilar|precio objetivo|acoes (para|que) (comprar|ficar)|preco-alvo|aktien(tipps?| kaufen|empfehlung)|kursziel|aktie im fokus|titoli da (comprare|tenere)|azioni da comprare|prezzo obiettivo|chart-?check)\b/],
  ['advice', 0.12, /\b(how to (save|invest|retire|pay|protect|make|get|avoid|negotiate|spot|buy|reset|prepare|cut)|how (you|i) can|what (you|investors) (need|should|can|ought)( to)? (know|do|watch|consider)|your (money|portfolio|finances|savings|retirement|taxes?|mortgage|pension|401\(?k\)?|wallet|budget|bills?)|personal finance|tax moves|simple ways|money tips|(my|i'm|i am|i was|we're) .{0,60}(retire|husband|wife|savings|mortgage|inherit)|side hustle|cd rates|don't (worry|panic)|savings rates today|mortgage rates today|best (credit cards?|high-yield)|social security (check|payment)|cost-of-living adjustment 20\d\d dates)\b|\b(comment (economiser|investir|epargner|payer|profiter|reduire|choisir|eviter|bien)|votre (epargne|argent|portefeuille|budget|retraite|impot)|vos (economies|impots|finances)|livret a : (faut|que)|ce qui change (pour|au|en|le)|como (ahorrar|invertir|pagar|saber|economizar|investir|declarar)|tu (dinero|bolsillo|hipoteca)|seu (dinheiro|bolso)|veja (como|quanto|se|quem|ate)|loteria|mega[- ]?(da|sena)|cuanto cuesta|so (sparen|schutzt|schutzen|legen)|ihr geld|geldanlage|spartipps?|come (risparmiare|investire|pagare|scegliere)|i tuoi (soldi|risparmi)|cosa cambia)\b/],
  ['opinion', 0.25, /^(opinion|analysis|commentary|column|editorial|op-?ed|letter|book review|podcast|video|interview|quiz|explainer|the big read|big read|lex|lunch with|year in a word|deep read|kommentar|meinung|gastbeitrag|analyse|tribune|edito|chronique|decryptage|entretien|opinion|analisis|entrevista|columna|analise|artigo|opiniao|analisi|intervista|commento|l'editoriale)\b ?[:|\-–—]|\b(op-?ed|breakingviews|dealbook|moneyist|heard on the street|kommentar|gastkommentar|editoriale)\b|^("|')?(in praise of|the case (for|against)|why (i|we|you)\b)/],
  ['analyst', 0.25, /\b(analysts?|strategists?|experts?|economists?|gurus?|fund managers?|technicians?) (says?|shares?|sees?|warns?|predicts?|believes?|expects?|explains?|thinks?|reveals?|weighs?|outlines?|flags?|split|views?|picks?)\b|\b(says|according to|warns) (an? )?(\w+ )?(analyst|strategist|expert|guru|fund manager)s?\b|\b(this|one|top|veteran|star) (strategist|analyst|economist|investor|fund manager|trader)\b|\b(selon|d'apres) (un|des|les|cet) (analyste|expert|stratege|economiste)s?|\b(un|les|cet) (analyste|stratege|expert)s? (partage|voit|previen|estime|predi|alerte)|(un|los) (analistas?|expertos?|estratega) (comparte|ve|ven|advierte|cree|avisa)|\banalistas? (compartilha|ve|veem|alerta|preve)|\b(analyst|experte|stratege)n? (warnt|warnen|sieht|erwartet)|\b(un analista|gli analisti|gli esperti|un esperto)\b|\b(jpmorgan|goldman|goldman sachs|morgan stanley|ubs|bofa|citi|citigroup|barclays|hsbc|deutsche bank|bernstein|jefferies|susquehanna|nomura|wells fargo|evercore|wedbush|cathie wood|tom lee|jim cramer|cramer|kiyosaki)('s?)? (sees?|says?|predicts?|expects?|forecasts?|prevoit|prevoient|preve|preven|erwartet|prevede|predit|.{0,12}playbook|raises?|cuts?|lifts?|lowers?|upgrades?|downgrades?|highlights?|picks?|reiterates?|initiates?|sieht|voit|destaca|segnala|eleve)\b/],
  ['preview', 0.35, /\b(week ahead|what to (watch|expect|know)|things to (watch|know)|to watch (for )?(in|this|next)|ahead of (the )?(fed|ecb|boj|bank|jobs|cpi|earnings|data|minutes|new year)|before the bell|ahead of the bell|outlook (for )?20\d\d|20\d\d (outlook|preview|predictions?|forecasts?|trends)|predictions? for 20\d\d|(what|who|where|which).{0,60}\bin 20\d\d\b|in focus|will (it|they|he|she|this) |eyes on|set to (report|open)|market preview|earnings on deck)\b|\b(perspectives? 20\d\d|previsions? (pour )?20\d\d|agenda (de la semaine|du jour)|la semaine (a venir|en bourse)|ce qui attend|a quoi s'attendre|que esperar|perspectivas|claves (del|de la|para)|agenda (del|de) |o que esperar|agenda de empresas|ausblick|borsenausblick|wochenausblick|das bringt|cosa aspettarsi|agenda della|previsioni 20\d\d)\b/],
  ['yearender', 0.3, /\b(year in review|best and worst|biggest (stories|winners|losers|moments|trends)|year-?ender|the year (in|that|of|ai|when)|(in|of) 20\d\d(:| in )\s?.{0,40}(charts?|review|winners|numbers)|defined 20\d\d|top (\w+ )?(stories|posts|trends|moments)( of)?|looking back|retrospective|bilan 20\d\d|l'annee 20\d\d|annee (en|record) |les \d+ (moments|chiffres|evenements|tendances)|resumen (del ano|20\d\d)|lo mejor|retrospectiva|jahresruckblick|ruckblick|das war 20\d\d|bilancio 20\d\d|l'anno )\b|\b\d+ (charts|graphiques|graficos|grafici)\b/],
  ['listicle', 0.3, /^\d+ .{0,60}\b20\d\d\b|^(the |les |los |las |die |i |le |os |as )?(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten|deux|trois|quatre|cinq|dix|tres|cuatro|cinco|diez|tre|quattro|cinque|dieci|drei|vier|funf|zehn) (\w+ )?(\w+ )?(things|ways|reasons|stocks|charts|tips|lessons|questions|takeaways|trends|key|facts|predictions|steps|mistakes|risks|issues|signs|choses|raisons|facons|conseils|questions|erreurs|tendances|points|cles|claves|razones|formas|consejos|motivos|maneiras|dicas|razoes|grunde|dinge|tipps|fragen|motivi|cose|consigli|modi|global|indicators)\b|: (\d{1,2}|three|four|five|six|seven) (\w+ )?(things|ways|reasons|charts|takeaways|questions|issues|points|claves|cles)\b/],
  ['explainer', 0.4, /^(why|how|what|who|where|when|inside|meet|is|are|can|could|will|would|should|does|do|did|has|have|pourquoi|comment|qu'est-ce|que|quel(le)?s?|qui|combien|ou en est|por que|como|que|quien|cuando|cuanto|quanto|quem|qual|warum|wie|was|wer|wo|perche|come|cosa|chi|quando) |\. (why|how|here's|what) |\b(explained|here's (why|what|how)|here is (why|what|how)|heres? (why|what)|what('s| is) (next|behind|driving|at stake|going on|weighing)|what it means|voici (pourquoi|comment|ce)|explique|voila pourquoi|por esto|esto es lo|entenda|saiba|darum|das steckt|ecco (perche|come|cosa))\b/],
  ['question', 0.45, /\?["')\s]*($|\|)|\? .{0,60}$|\uff1f/],
  ['wrapper', 0.35, /\b(live( updates?| blog|:)|as it happened|minute by minute|en direct|minuto a minuto|en vivo|ao vivo|liveblog|live-?ticker|newsblog|in diretta|morning (bid|brief|briefing|call|note)|firstft|newsletter|news of the day|stock movers|news quiz|the brief|daily briefing|daybreak|le point (sur|du)|l'essentiel|roundup|round-up|transcript|premercado|todays? news|top news|dolar hoy|dolar blue)\b/],
  ['gossip', 0.3, /\b(crazy|crazies|slur|celebrit\w+|royal|divorce|girlfriend|boyfriend|nightclub|mansion|yacht|super-?yacht|wine|chef|restaurants?|recipe|football|soccer|nfl|nba|basketball|warriors|lakers|wizards|quarterback|grand slam|cricket|olympic|movie|film|album|singer|actor|actress|influencer|tiktoker|dating|sex\w*|retards?|retarde\w*|attarde\w*|humans are so stupid|humains sont tellement stupides|cinglees?|fous|foule de fous|milk(ed)? (them )?like|vaches a lait|des dingues|locos|loucos|verruckte?|pazzi|people celebres|famosos?|futbol|futebol|fussball|calcio|sexdrama|sexiest|sweet potatoes|fireworks?|new year's resolutions?|memoir|obituary|deaths? in 20\d\d|museum)\b/],
  ['magazine', 0.6, /^\b$/], // set from the outlet: a weekly that comments more than it reports
  ['ceremonial', 0.35, /\b(appoints?|names?|nomme|nombra|nomeia|ernennt|nomina) .{0,50}\b(cfo|cmo|coo|chair|director|directeur|director[a]?|board member|vice[- ]president)\b|\b(video message|sunshine act|anniversary|award(s|ed)?|working paper|call for papers|speech by|bulletin|newsletter)\b/],
];
// name of the weak formats found in a headline (empty = hard news format)
export function weakness(item) {
  const t = fold(item.title), e = langOf(item) !== 'en' && item.tr && item.tr.en ? fold(item.tr.en) : '';
  const out = WEAK.filter(w => w[2].test(t) || (e && w[0] !== 'question' && w[0] !== 'explainer' && w[2].test(e))).map(w => w[0]);
  if (/\/(opinion|opinions|commentary|podcasts?|videos?|personal-finance|lifestyle|slideshow|photostory|sponsored|partner-content|advice|real-estate-advice)\//.test(item.link || '')) out.push(out.includes('opinion') ? 'wrapper' : 'opinion');
  if (/^the economist\b/.test(fold(item.src))) out.push('magazine');
  return [...new Set(out)];
}
const weakFactor = list => { const f = list.map(n => WEAK.find(w => w[0] === n)[1]).sort((a, b) => a - b); return f.length ? f[0] * Math.pow(0.7, Math.min(2, f.length - 1)) : 1; };

// ---------- subjects: what the headline is about, and how much it moves the economy ----------
const BANK = "(the )?(fed|federal reserve|fomc|ecb|bank of (england|japan|canada|russia|korea|israel|mexico|thailand|indonesia)|boe|boj|rba|rbi|rbnz|pboc|snb|riksbank|norges bank|central banks?|bce|reserve federale|banque (centrale|d'angleterre|du japon|de russie|nationale suisse|du canada)|banques centrales|banxico|bancos? centra(l|is|les)|copom|bcra|banrep|ezb|notenbank(en)?|zentralbank|bundesbank|bank of|banca centrale|bank al-maghrib|cbn|cbe|warsh|lagarde)";
const RATEW = '(interest rates?|policy rates?|key rates?|rates?|taux( directeurs?)?|tipos( de interes)?|tasas?( de interes)?|taxas?( de juros)?|juros|selic|leitzins(en)?|zins(en)?|tass[oi]|basis points|points de base|puntos basicos|pontos-base|basispunkte|punti base|bps?)';
const MOVEV = "(rais\\w*|hik(e|es|ed|ing)|cut(s|ting)?|lower(s|ed|ing)?|hold(s|ing)?|held|keep(s)?|kept|leaves?|left|unchanged|pauses?|slash\\w*|lift(s|ed)|surpris\\w*|statement|decision|releve\\w*|abaiss\\w*|baiss\\w*|augment\\w*|maintien\\w*|inchang\\w*|sube\\w*|sub(e|io|iu)|eleva\\w*|recort\\w*|baj(a|o)|mantiene\\w*|mantem|corta|reduz\\w*|erhoh\\w*|senk\\w*|belass\\w*|unverandert|alza|taglia\\w*|lascia|aument\\w*)";
const near = (a, b, n) => `(${a})\\b.{0,${n}}\\b(${b})|(${b})\\b.{0,${n}}\\b(${a})`;
const DOWN = '(plunge[sd]?|plunging|crash(es|ed|ing)?|tumbl(e|es|ed|ing)|slump(s|ed)?|sink(s|ing)?|sank|rout|sell-?off|collaps(e|es|ed)|nosedive\\w*|wipe[sd]? out|circuit breaker|bear market|panic|chut\\w*|plong\\w*|effondr\\w*|krach|degringol\\w*|devisse\\w*|desplom\\w*|hunde\\w*|derrumb\\w*|se hunde|desab\\w*|despenc\\w*|tomb\\w*|sturz\\w*|absturz\\w*|einbruch|bricht ein|crollo|crolla\\w*|tonfo|affond\\w*)';
const INDEX = '(wall street|nasdaq|dow( jones)?|s&p( 500)?|nikkei|kospi|hang seng|ftse|dax|cac( 40)?|stoxx|ibex|ibovespa|sensex|nifty|csi 300|shanghai|stock markets?|global (stocks|markets)|world stocks|asian? (stocks|shares|markets)|european (stocks|shares)|stocks|futures|bourses?|bolsas?|borsen?|borse|marches|bitcoin|crypto|gold|silver|oil|dollar|yen|rupee|lira|euro|yuan|peso|ruble|treasur(y|ies)|bonds?|l\'or|petrole|petroleo|oro|ol)';
const BILL = "(\\$|us\\$|€|£|¥|eur |usd )\\s?\\d[\\d.,]*\\s?(-| )?(billion|bn|b|trillion|tn|trn|t)\\b|\\d[\\d.,]*\\s?(-| )?(billion|bn|trillion|tn|milliards?|mds?|billones|mil millones|bilhoes|bilhao|bi|trilhoes|milliarden|mrd|miliardi|billionen)\\b";
const FIG = "(\\d[\\d.,]*\\s?(%|per ?cent|percent|pct|por ciento|prozent|pour cent)|rise\\w*|rose|fell|falls?|slow\\w*|accelerat\\w*|cool\\w*|eas(es|ed)|jump\\w*|climb\\w*|drop\\w*|hits?|unexpected\\w*|hotter|high|low|shr[ai]nk\\w*|contract\\w*|grew|grows?|expand\\w*|surg\\w*|recul\\w*|ralent\\w*|accelere\\w*|progress\\w*|bondi\\w*|chut\\w*|baja|sube|cae|modera|cai|desacelera|acelera|sobe|steigt|sinkt|fallt|klettert|sale|scende|rallenta|accelera|frena|plus haut|plus bas)";
const re = s => new RegExp(s);
// [key, weight 0-10, pattern (folded text), other-script pattern]. The heaviest subject counts, plus a little of the next one.
const SUBJECTS = [
  ['cbdecision', 10, re(`\\b(${BANK})\\b.{0,60}\\b${MOVEV}\\b.{0,40}\\b${RATEW}\\b|\\b${RATEW}\\b.{0,30}\\b(unchanged|on hold|inchange\\w*|unverandert|invariat\\w*|sin cambios)\\b|\\b(${BANK})\\b.{0,30}\\b(surprise (cut|hike)|emergency)\\b|\\brate (hike|cut)\\b.{0,30}\\b(${BANK})`), /(央行|美联储|日銀|日本央行).{0,12}(加息|降息|利上げ|利下げ|据え置き)|(ЦБ|цб).{0,30}(повыс|сниз|сохран).{0,20}ставк|(المركزي|الفيدرالي).{0,30}(يرفع|يخفض|يثبت).{0,20}الفائدة/],
  ['shock', 9, re("\\b(market crash|stock market crash|circuit breaker|black monday|bank run|bank (failure|collapse)|financial crisis|sovereign default|defaults? on|debt default|defaut de paiement|suspension de paiements|impago|calote|zahlungsausfall|insolvenza sovrana|bailout|sauvetage bancaire|debt crisis|currency crisis|emergency (rate|loan)|capital controls?|crise financiere|krach)\\b"), /股灾|熔断|金融危机|金融危機|дефолт|أزمة مالية/],
  ['war', 9, re("\\b(invasion|invades?|declares? war|(air ?|military |precision |missile |drone )?strikes?['\"]? (on|against|in|hit)|(air|precision|military) ?strikes?|(u\\.?s\\.?|american|israeli|russian|cuba|iran|military|missile|drone|mideast|houthi) (air ?)?strikes?|missile attacks?|attack(s|ed)? (on )?.{0,25}(tankers?|refiner\\w+|pipelines?|ships?|energy|saudi|oil|ports?)|tankers? (explode\\w*|hit|attacked|seized|struck)|blockade|blocus|strait of hormuz|straits? of|hormuz|ormuz|red sea|houthis?|ceasefire|cease-fire|cessez-le-feu|alto el fuego|cessar-fogo|waffenruhe|cessate il fuoco|frappes? (americaines?|israeliennes?|sur|contre|a |militaires?)|bombarde\\w*|ataques? (de ee|dos eua|de estados|a cuba|contra|militar|aereo)|attacco (usa|a |militare|contro)|angriffe? auf|guerre|guerra|krieg|war (in|on|with)|iran war|martial law|coup d'etat|military coup|nuclear (strike|test|weapon)|troops)\\b"), /战争|戰爭|空袭|空襲|戦争|攻撃|停火|停戦|霍尔木兹|ホルムズ|войн|удар[ыа]? по|ракет|حرب|غارات|هرمز|الحوثي/],
  ['trade', 8, re("\\b(tariffs?|sanctions?|sanctioned|embargo\\w*|trade (war|truce|deal|pact|agreement|talks|tensions|curbs)|export (controls?|curbs?|ban|restrictions?)|import (ban|duties|duty)|droits? de douane|surtaxes?|guerre commerciale|treve commerciale|accord commercial|accord de libre-echange|aranceles?|arancelari\\w+|guerra comercial|tregua comercial|tarifas? (de importa|dos eua|de trump)|tarifaco|zolle?n?|handelskrieg|handelsabkommen|dazi|guerra commerciale|usmca|t-mec|chip (bill|curbs?|ban)|anti-?dumping|price cap)\\b"), /关税|關稅|关稅|制裁|贸易战|出口管制|関税|輸出規制|貿易|санкци|пошлин|رسوم جمركية|عقوبات|التجارية/],
  ['inflation', 8, re(`\\b(${near('inflation|cpi|ppi|pce|consumer prices|producer prices|inflacion|ipc|inflacao|ipca|igp-m|verbraucherpreise|inflationsrate|inflazione|prix a la consommation', FIG, 60)})`), /通胀.{0,12}\d|通脹|CPI|物価|消費者物価|инфляци|التضخم/],
  ['jobs', 8, re(`\\b(nonfarm payrolls?|payrolls|jobs report|jobless (claims|rate)|(${near('unemployment|employment|jobs|chomage|desempleo|desemprego|arbeitslos\\w*|disoccupazione|emploi', FIG, 45)}))`), /失业率|失業率|雇用統計|非农|безработиц|البطالة/],
  ['growth', 8, re(`\\b(recession|(${near('gdp|pib|bip|pil|economic growth|economy|croissance|wirtschaft|wirtschaftsleistung|industrial (output|production|profits)|retail sales|pmi|consumer confidence|business confidence|trade (surplus|deficit)|current account|house prices', FIG, 55)}))`), /GDP|经济增长|經濟增長|景気後退|鉱工業生産|ВВП|рецесси|الناتج المحلي/],
  ['crash', 8, re(`\\b(${near(INDEX, DOWN, 45)})\\b|\\b${INDEX}\\b.{0,50}\\b(worst (day|week|month|quarter)|record (fall|drop))\\b`), /暴跌|大跌|急落|暴落|обвал|رهيب|انهيار/],
  ['energy', 7, re("\\b(opec\\+?|opep\\+?|oil (prices?|supply|output|embargo|shock|falls?|rises?|jumps?|drops?|slips?|slides?|gains?|edges?|rall\\w+|tankers?|exports?|field)|crude|brent|wti|natural gas|gas prices?|lng|gnl|gasoline|fuel (prices?|shortage|crunch)|petrole|cours du (brut|petrole)|gaz (naturel|russe)|petroleo|precio del gas|gas natural|olpreis\\w*|erdgas|gaspreis\\w*|sprit|petrolio|prezzo del gas|power (grid|outage|cuts)|blackout|refiner(y|ies)|pipelines?|strategic petroleum)\\b"), /原油|石油|油价|天然气|原油価格|нефт|газпром|النفط|أوبك|الغاز/],
  ['bankrupt', 7, re("\\b(bankruptcy|bankrupt|chapter 11|insolven\\w+|files for (bankruptcy|protection|creditor)|receivership|liquidation|faillite|redressement judiciaire|depot de bilan|quiebra|concurso de acreedores|falencia|recuperacao judicial|pleite|fallimento|winding down business)\\b"), /破产|破產|倒産|банкрот|إفلاس/],
  ['megacap', 6, re("\\b(nvidia|tsmc|openai|anthropic|broadcom|samsung|sk hynix|micron|microsoft|apple|alphabet|google|amazon|meta|tesla|spacex|oracle|intel|amd|asml|huawei|byd|alibaba|tencent|toyota|volkswagen|berkshire|jpmorgan|goldman sachs|aramco|exxon\\w*|chevron|shell|bp|totalenergies|lvmh|novo nordisk|eli lilly|nestle|softbank|boeing|airbus|stellantis)\\b.{0,80}\\b(ban|probe|investigat\\w+|antitrust|fine[sd]?|recalls?|lay-?offs?|cuts? .{0,15}jobs|record|chips?|billion|bn|code|hack\\w*|stolen|sues?|lawsuit|settle\\w*|halts?|deal|invest\\w*|export|plant|stake|milliards?|usine|licenci\\w+)\\b"), null],
  ['ma', 7, re(`\\b((${near("acqui\\w+|takeover|take over|buys?|to buy|merger|merges?|merge with|buyout|bid for|stake in|rach\\w+|fusion|opa|compra\\w*|adquier\\w*|adquir\\w*|ubernahme|ubernimmt|kauft|fusione|acquista|acquisizione|sells?|sale of", BILL, 70)}))`), null],
  ['deal', 4.5, re("\\b(acquires?|acquisition|takeover|to buy|merger|buyout|full ownership|raises? stake|up stake|sells? (its )?stake|buys? .{0,20}stake|rachat de|rachete|rachat|cede (a|sa)|vend a|sa participation|opa|adquisicion|compra de|aquisicao|ubernahme|ubernimmt|verkauft anteil|acquisizione|cede a|ipo|initial public offering|introduction en bourse|salida a bolsa|borsengang|listing debut)\\b"), /收购|并购|買収|上市|上場|слияни|استحواذ/],
  ['bigmoney', 5, re(`${BILL}`), /\d+(亿|億|兆|万亿)|трлн|млрд|مليار/],
  ['regulation', 5.5, re("\\b(antitrust|regulators?|regulation|watchdog|probe|fined?|lawsuit|sues?|settle(s|ment|d)?|supreme court|court (rules|blocks|strikes)|judge|bans?|banned|crackdown|new (law|rules?)|becomes? law|sign(s|ed)? .{0,30}(bill|law|order)|bill to become law|legislation|congress|senate|parliament approves|budget (deal|bill|vote)|shutdown|debt ceiling|debt limit|fiscal|autorite de la concurrence|amende|sanctionne|interdi\\w+|projet de loi|loi de finances|multa|regulador|ley de|sancion\\w*|lei |tribunal|cade |verbot|gesetz|kartellamt|bussgeld|strafe|antitrust|multa|legge|manovra|bilancio dello stato)\\b"), /监管|反垄断|罚款|規制|罰金|法案|антимонопольн|штраф|закон|غرامة|قانون/],
  ['hack', 6.5, re(`\\b((hack\\w*|cyber-?attacks?|exploit|breach|stolen|theft|ransomware|piratage|pirat\\w+|cyberattaque|vol(s)? de|ciberataque|hackeo|robo de|ataque hacker|cyberangriff|gehackt|attacco hacker|rubati)\\b.{0,80}(${BILL}|\\$\\s?\\d+\\s?(m|million)\\b|\\d+ ?(million|millions|millones|milhoes|millionen|milioni)|code|encryption|bank)|(google|microsoft|coinbase|binance|bank\\w*|exchange|blockchain|gemini|treasury|pentagon)\\b.{0,60}\\b(hack\\w*|cyber-?attacks?|exploit|breach|stolen))`), /黑客|网络攻击|サイバー攻撃|ハッキング|хакер|اختراق/],
  ['market', 5, re(`\\b(${near(INDEX, 'rise\\w*|rose|gain\\w*|rall\\w+|climb\\w*|jump\\w*|surg\\w*|soar\\w*|record|fall\\w*|fell|drop\\w*|slip\\w*|slid\\w*|dip\\w*|rebound\\w*|mixed|higher|lower|flat|edges?|weaken\\w*|strengthen\\w*|hits?|eas(e|es|ed)|steady|hausse|baisse|recul\\w*|progress\\w*|rebond\\w*|repli\\w*|monte\\w*|grimp\\w*|sube\\w*|baja\\w*|cae\\w*|gana\\w*|pierde\\w*|cierra\\w*|cai|sobe|fecha|avanca|recua|steigt|fallt|klettert|gewinnt|verliert|legt zu|sale|scende|chiude\\w*|rialzo|ribasso|piatta', 45)})`), /股市|A股|日経平均|株価|道指|纳指|индекс|биржа|الأسهم|البورصة/],
  ['earnings', 5, re("\\b(earnings|quarterly (profit|results|revenue|sales)|(net|operating|annual) (profit|income|loss)|profit (warning|rises?|falls?|jumps?|drops?|slumps?|surges?)|revenue (rises?|falls?|jumps?|miss\\w*|beats?)|q[1-4] (results|profit|sales|revenue)|guidance|results beat|resultats (trimestriels|annuels|semestriels)|benefice net|chiffre d'affaires|avertissement sur (les )?resultats|resultados|beneficio neto|gana .{0,20}(mas|menos)|lucro (liquido|de)|receita|umsatz|gewinnwarnung|quartalszahlen|utile netto|ricavi|conti trimestrali)\\b"), /净利润|业绩|營收|营收|決算|業績|純利益|прибыл|أرباح/],
  ['layoffs', 5, re("\\b(lay-?offs?|lays? off|job cuts|cuts? [\\d,.]+ jobs|jobs at risk|plant closure|to close .{0,20}(plant|factory|stores)|plan social|licenciements?|suppressions? (de|d') ?(postes|emplois)|despidos|ere\\b|demissoes|stellenabbau|werksschliessung|licenziamenti|(workers?|union|crew|pilots?|staff|teachers?|dockworkers?) .{0,20}strike|greve|huelga|streik|sciopero)\\b"), /裁员|人員削減|увольнен/],
  ['cb', 5, re(`\\b(${BANK})\\b`), /央行|美联储|日銀|центробанк|цб |المركزي|الفيدرالي/],
  ['macro', 4.5, re("\\b(inflation|unemployment|gdp|pib|economy|economic|economie|economia|wirtschaft|budget|deficit|public debt|national debt|dette|deuda publica|divida publica|schulden|debito|bond (yields?|market|sale)|yields?|treasur(y|ies)|gilts?|bunds?|exports?|imports?|exportations?|mortgage rates?|housing market|home prices|consumer (confidence|sentiment|spending)|wages?|salaires?|minimum wage|smic|supply chains?|imf|world bank|fmi|wto|omc)\\b"), /经济|經濟|景気|経済|экономик|бюджет|اقتصاد/],
  ['company', 3, re("\\b(shares?|stock|company|firm|ceo|group|maker|factory|plant|contract|launch\\w*|action|titre|entreprise|groupe|usine|empresa|acciones|acoes|aktie|unternehmen|konzern|azienda|titolo|azioni|bank|banque|banco|banca|startup|funding)\\b"), /公司|企业|企業|компани|شركة/],
];
// big economies weigh more than a local story, everything else equal
const SCALE = /\b(u\.?s\.?|us|usa|united states|america\w*|etats-unis|ee\.? ?uu\.?|estados unidos|eua|vereinigte staaten|stati uniti|washington|trump|china|chinese|chine|chinois\w*|beijing|pekin|cina|japan\w*|japon|giappone|germany|german|allemagne|alemania|alemanha|deutschland|germania|eu|european union|ue|euro ?zone|euro area|zone euro|eurozona|europe\w*|uk|britain|royaume-uni|india|inde|global|world|mondial\w*|mundial|global\w*|opec\+?|russia\w*|russie|rusia|iran|hormuz|saudi)\b|美国|中国|美國|中國|米国|日本|欧洲|США|Китай|Росси|أمريكا|الصين|السعودية/i;
const MID = /\b(france|french|francais\w*|francia|spain|spanish|espagne|espana|spanien|spagna|italy|italian\w*|italie|italia|italien|canad\w+|kanada|brazil\w*|brasil\w*|bresil\w*|mexic\w+|mexique|messico|korea\w*|coree\w*|corea|australia\w*|australie|turk\w+|turquie|turquia|switzerland|swiss|suisse|suiza|schweiz\w*|taiwan\w*|indonesia\w*)\b/;
const LOCAL = /\b(rs\.? ?\d|₹|crore|lakh|nse|bse|sensex|nifty|lower circuit|upper circuit|mainboard|smallcap|small-cap|county|city council|suburbs?|mayor|municipal|private placement|mineral claims|inks mou|partnership with|units?|unitholders|notice of|naira|kes|shilling)\b/;

// { w: 0-10, keys: [...] }: economic weight of the subject
export function subject(item) {
  // « en Bourse », « in Borsa »… only says that a company is listed: not a market move
  const t = textOf(item).replace(/\b(en (la )?(bourse|bolsa)|in borsa|na bolsa|an der borse)\b/g, ' '), d = fold((item.desc || '').slice(0, 160)), hits = [];
  // a machine translation easily turns « desplome en Bolsa » into « stock market crash »: these two are read in the original only
  const own = t.split(' || ')[0];
  for (const [k, w, r, o] of SUBJECTS) if (r.test(k === 'shock' || k === 'crash' ? own : t) || (o && o.test(item.title))) hits.push([k, w]);
  if (!hits.some(h => h[1] >= 5)) for (const [k, w, r] of SUBJECTS) if (w >= 5 && r.test(d)) { hits.push([k, w * 0.6]); break; }
  // someone asking for, betting on or guessing a rate move is not a decision
  if (hits[0] && hits[0][0] === 'cbdecision' && /\b(calls? (for|on)|calling for|demands?|urges?|wants?|enemy|ennemi|enemigo|reclame|exige\w*|pide|fordert|chiede|could|may|might|likely|expect\w*|bets?|odds|forecasts?|predict\w*|attend\w*|pourrait|podria|erwart\w*|ожида\S*|прогноз\S*)\b/.test(t)) hits.shift();
  hits.sort((a, b) => b[1] - a[1]);
  if (!hits.length) return { w: 0.5, keys: [] };
  let w = hits[0][1] + (hits[1] ? hits[1][1] * 0.12 : 0);
  if (/\b(trillion|tn|billions? de dollars|billones|trilhoes|billionen)\b/.test(t)) w += 0.7;
  // the figures and rates of a small economy interest that country first
  if (SCALE.test(t)) w += 0.6; else w -= !/^(cbdecision|inflation|jobs|growth|cb|macro)$/.test(hits[0][0]) ? 0.8 : MID.test(t) ? 1.2 : /\b(fed|fomc|federal reserve|ecb|bce|ezb|boj|bank of (england|japan)|opec)\b/.test(t) ? -0.6 : 2.8;
  if (LOCAL.test(t)) w -= 2;
  return { w: Math.max(0, Math.min(10, w)), keys: hits.map(h => h[0]) };
}

// ---------- score ----------
// opts.halfLife: hours after which a story has lost half its weight (12 by default); Infinity to rank a finished day.
export function score(item, now, opts = {}) {
  const n = secs(now), hl = opts.halfLife || 12;
  let age = item.t ? (n - item.t) / 3600 : 12;
  if (age < -1) age = 6; // clock or time-zone error at the publisher: no bonus for the future
  age = Math.max(0, age);
  const buzz = Math.min(12, Math.max(1, item.buzz || 1));
  const base = subject(item).w * 5 + 13 * Math.log2(buzz) + outletWeight(item.src);
  const weak = weakness(item);
  // a much covered story keeps some weight even behind a poor headline, never enough to lead
  const s = base * weakFactor(weak) * (hl === Infinity ? 1 : Math.pow(0.5, age / hl));
  return Math.round(s * 10) / 10;
}

// Hard news only: heavy subject, at least three outlets within three hours, published less than three hours ago.
const SOFT = /\b(could|may|might|would|likely|expected to|hopes?|fears?|mulls?|considers?|weighs?|vows?|urges?|pourrait|pourraient|envisage\w*|podria\w*|poderia\w*|pode|konnte\w*|potrebbe\w*|years? since|year in|this year|in 20\d\d|en 20\d\d|cette annee|este ano|dieses jahr|quest'anno|on track for|heads? for|poised|set for)\b/;
const HARDKEYS = new Set(['cbdecision', 'shock', 'war', 'trade', 'inflation', 'jobs', 'growth', 'crash', 'energy', 'bankrupt', 'ma', 'hack']);
export function isUrgent(item, now) {
  const n = secs(now);
  if (!item.t || n - item.t > 3 * 3600 || item.t - n > 900) return false;
  const outlets = item.buzz3h != null ? item.buzz3h : item.buzz || 1;
  if (outlets < 3 || weakness(item).length || SOFT.test(textOf(item))) return false;
  const s = subject(item);
  if (item.buzz3h != null && item.buzz3h < (item.buzz || 1) * 0.4) return false; // most of the coverage is older: the story is known already
  if (s.keys.includes('market') && !s.keys.includes('crash')) return false; // how markets react is not the event
  return s.w >= 7 && s.keys.some(k => HARDKEYS.has(k));
}

// ---------- topics (filters) ----------
const TOPIC_RE = [
  ['rates', re(`\\b(${BANK})\\b|\\b(interest rates?|rate (cut|hike)s?|monetary policy|taux (directeurs?|d'interet)|politique monetaire|tipos de interes|tasas de interes|politica monetaria|juros|selic|leitzins\\w*|zinsen|geldpolitik|tassi)\\b`), /央行|美联储|利率|加息|降息|日銀|金利|利上げ|利下げ|ставк|центробанк|ЦБ|الفائدة|المركزي|الفيدرالي/],
  ['inflation', /\b(inflation\w*|cpi|ppi|pce|consumer prices|cost of living|inflacion|ipc|inflacao|ipca|inflazione|teuerung|verbraucherpreise|prix a la consommation|carovita|cout de la vie)\b/, /通胀|通脹|物价|物価|インフレ|инфляц|التضخم/],
  ['jobs', /\b(jobs?|jobless|unemployment|employment|payrolls?|lay-?offs?|hiring|wages?|labou?r market|workers|emplois?|chomage|salaires?|licenciements?|empleo|desempleo|despidos|salarios?|emprego|desemprego|demissoes|arbeitslos\w*|arbeitsmarkt|stellenabbau|lohne|lavoro|disoccupazione|occupazione|licenziamenti|smic)\b/, /就业|失业|裁员|雇用|失業|賃金|безработиц|зарплат|الوظائف|البطالة/],
  ['growth', /\b(gdp|recession|economic growth|economy (grows?|grew|shr\w+|contract\w*|slow\w*)|industrial profits|pib|croissance|bip|konjunktur|pil|recesion|recessao|rezession|recessione|industrial (output|production)|pmi|retail sales|consumer confidence|crecimiento economico|crescita)\b/, /GDP|经济增长|景気|ВВП|рецесси|рост\S* экономик|النمو|الناتج/],
  ['trade', /\b(tariffs?|sanctions?|embargo|trade (war|truce|deal|pact|talks|deficit|surplus|agreement)|export (controls?|curbs?|ban)|exports?|imports?|droits de douane|commerce exterieur|commercial[es]*|aranceles?|comercio exterior|tarifas?|exportac\w+|zolle?n?|aussenhandel|handelskrieg|dazi|wto|usmca|t-mec|mercosur)\b/, /关税|贸易|貿易|出口|制裁|関税|輸出|санкци|пошлин|экспорт|التجارة|رسوم|عقوبات/],
  ['energy', /\b(oil|crude|brent|wti|opec\+?|opep\+?|lng|gnl|natural gas|gas prices?|gasoline|fuel|petrol\w*|carburants?|gaz|olpreis\w*|erdgas|sprit|petroleo|gasolina|petrolio|electricity|power (plant|grid|station)|nuclear (power|plant|reactor)|electricite|energ\w+|solar|wind farm|renewables?|refiner\w+|pipeline|tankers?|coal|charbon|carbon|hormuz)\b/, /石油|原油|天然气|能源|電力|エネルギー|нефт|газ|энерг|النفط|الغاز|الطاقة|أوبك/],
  ['metals', /\b(gold|silver|copper|platinum|palladium|lithium|nickel|aluminium|aluminum|steel|iron ore|rare earths?|uranium|cobalt|zinc|mining|miners?|l'or|once d'or|argent metal|cuivre|acier|terres rares|mines?|oro|plata|cobre|litio|acero|mineri?a|ouro|prata|mineracao|goldpreis|silberpreis|kupfer|stahl|seltene erden|rame|acciaio)\b/, /黄金|金价|白银|铜|稀土|金価格|銅|золот|серебр|металл|الذهب|الفضة/],
  ['agri', /\b(wheat|corn|soy\w*|grains?|coffee|cocoa|sugar|rice|farm\w*|agricultur\w*|agricol\w*|crop|harvest|fertili[sz]ers?|cattle|palm oil|ble|cacao|cafe|trigo|soja|maiz|milho|weizen|kaffee|kakao|landwirt\w*|grano)\b/, /小麦|大豆|农业|農業|コメ|пшениц|зерн|القمح|الزراعة/],
  ['war', /\b(ataques? (dos?|de los|de ee)|attacks? on|frappe\w*|wars?|warfare|invasion|airstrikes?|(american|us|israeli|houthi|russian) strikes?|strikes?['"]? (on|cuba|iran|against)|(cuba|iran|military|missile|drone) strikes?|missiles?|drones?|ceasefire|troops|military|houthis?|hezbollah|ukraine|ukrainian|gaza|hormuz|guerre|frappes?|missiles?|armee|guerra|ataques? (a|contra|militar)|krieg|angriff\w*|raid|defen[cs]e (spending|budget|stocks?|contractor)|rearm\w*|geopoliti\w+)\b/, /战争|戰爭|空袭|军事|戦争|攻撃|防衛|войн|удар|ракет|حرب|غارات|عسكري/],
  ['ai', /\b(ai|a\.i\.|ia|ki|artificial intelligence|intelligence artificielle|inteligencia artificial|kunstliche intelligenz|intelligenza artificiale|openai|chatgpt|anthropic|claude|gemini|deepseek|llms?|data ?cent(er|re)s?|chatbots?)\b/, /人工智能|人工知能|生成AI|\bAI\b|нейросет|искусственн|الذكاء الاصطناعي/],
  ['chips', /\b(chips?|chipmakers?|semiconductors?|semi-?conducteurs?|puces?|semiconductores?|halbleiter\w*|chipindustrie|semiconduttori|nvidia|tsmc|asml|broadcom|micron|sk hynix|intel|amd|qualcomm|gpus?|dram|memory chips?)\b/, /芯片|半导体|半導體|英伟达|晶片|半導体|エヌビディア|полупроводник|чип|رقائق|إنفيديا/],
  ['tech', /\b(tech|technology|big tech|software|apple|google|alphabet|microsoft|amazon|meta|netflix|oracle|huawei|xiaomi|samsung|tiktok|bytedance|startups?|cloud|smartphones?|robots?|robotics|quantum|cyber\w*|encryption|hack\w*|telecoms?|5g|internet|technologie|tecnolog\w+|numerique|logiciels?)\b/, /科技|技术|华为|苹果|テクノロジー|ソフトバンク|技術|технолог|تكنولوجيا|التقنية/],
  ['cyber', /\b(hack(s|ed|er|ers|ing)?|cyber-?(attacks?|security)|ransomware|data breach|exploit|encryption|piratage|cyberattaques?|ciberataques?|hackeo|cyberangriff\w*|quantum(-resistant| threat)|post-quantum)\b/, /黑客|网络安全|网络攻击|サイバー|ハッカー|хакер|кибер|اختراق|سيبراني/],
  ['banks', /\b(banks?|banking|lenders?|jpmorgan|goldman|morgan stanley|citi(group)?|hsbc|ubs|barclays|bnp paribas|societe generale|santander|bbva|deutsche bank|commerzbank|unicredit|intesa|banques?|bancos?|banken|banche|banca|fintech|insurers?|insurance|assurance|assureurs?|aseguradora|versicher\w+)\b/, /银行|銀行|保险|保険|банк|بنك|البنوك|مصرف/],
  ['crypto', /\b(crypto\w*|bitcoin|btc|ethereum|ether|eth|stablecoins?|blockchain|solana|xrp|ripple|dogecoin|defi|nfts?|binance|coinbase|kraken|tether|usdt|usdc|tokeni[sz]\w+|altcoins?|kryptowahrung\w*|criptomoneda\w*|criptomoeda\w*|criptovalut\w+)\b/, /比特币|加密货币|稳定币|以太坊|ビットコイン|仮想通貨|暗号資産|биткоин|крипт|بيتكوين|العملات المشفرة/],
  ['regulation', /\b(regulat\w+|antitrust|watchdog|sec|lawsuits?|sues?|court|judge|fined?|probe|ban(s|ned)?|legislation|congress|senate|bill|law|loi|amende|justice|tribunal|concurrence|regulador\w*|ley|multa|lei|gesetz\w*|kartellamt|gericht|strafe|legge|garante|esma|fca|amf|cftc)\b/, /监管|法案|罚款|反垄断|規制|法律|裁判|закон|суд|штраф|قانون|محكمة|غرامة/],
  ['ma', /\b(acqui(re|res|red|sition|sitions)|takeovers?|mergers?|buyouts?|to buy|stake|rachat|rachete|fusion|opa|participation|adquisicion|adquiere|compra de|fusao|aquisicao|ubernahme|ubernimmt|beteiligung|fusione|acquisizione|m&a|ipos?|listings?|introduction en bourse|salida a bolsa|borsengang)\b/, /收购|并购|上市|買収|合併|上場|слияни|поглощени|استحواذ|اندماج|اكتتاب/],
  ['earnings', /\b(earnings|profits?|revenues?|quarterly|guidance|results|resultats|benefices?|chiffre d'affaires|resultados|beneficios?|ingresos|ventas|lucros?|receitas?|umsatz\w*|gewinn\w*|quartal\w*|bilanz|utili|utile|ricavi|fatturato|dividends?|dividendes?|dividendos?)\b/, /业绩|净利润|营收|財報|決算|業績|利益|прибыл|выручк|أرباح|إيرادات/],
  ['housing', /\b(housing|home (prices|sales|builders?)|house prices|homebuyers?|mortgages?|real estate|property|rents?|landlords?|immobili\w+|logements?|loyers?|vivienda|hipotecas?|alquiler\w*|imoveis|imobiliari\w+|aluguel|wohnung\w*|mieten?|hypothek\w*|case|mutui|affitt\w+)\b/, /房地产|楼市|房价|住房|不動産|住宅|マンション|недвижимост|ипотек|жиль|العقارات|عقار|الإسكان/],
  ['autos', /\b(cars?|automakers?|carmakers?|autos?|electric vehicles?|evs?|tesla|byd|toyota|volkswagen|vw|bmw|mercedes|stellantis|renault|ford|general motors|gm|hyundai|kia|nissan|honda|automobile|constructeurs?|voitures?|coches?|automovil\w*|carros?|montadoras?|autobauer|automobil\w*|elektroautos?|auto elettric\w+)\b/, /汽车|电动车|比亚迪|特斯拉|自動車|トヨタ|日産|ホンダ|автомоб|автоваз|سيارات/],
  ['pharma', /\b(pharma\w*|drugs?|drugmakers?|biotech|fda|vaccines?|obesity|ozempic|wegovy|glp-1s?|pfizer|novo nordisk|eli lilly|sanofi|novartis|roche|astrazeneca|bayer|merck|johnson & johnson|j&j|medicaments?|laboratoires?|sante|farmaceutic\w*|medicamentos?|arznei\w*|farmac\w+|healthcare|health care)\b/, /医药|药物|疫苗|製薬|医薬|фармацевт|лекарств|أدوية|لقاح/],
  ['china', /\b(china|chinas|chinese|chine|chinois\w*|chino?s?|cina|cinese|cinesi|chinesisch\w*|beijing|pekin|peking|pechino|hong kong|yuan|xi jinping|shanghai|shenzhen|pboc|huawei|byd|alibaba|tencent)\b/, /中国|中國|人民币|香港|北京|A股|Кита|юан|الصين|صيني/],
  ['fx', /\b(dollar|euro|yen|yuan|sterling|pound|franc|rupees?|lira|peso|real|ruble|forex|currenc(y|ies)|exchange rate|devises?|divisas?|cambio|dolar|wechselkurs|devisen|valute|won|baht|rupiah|naira)\b/, /美元|汇率|人民币|円安|円高|為替|ドル|рубл|доллар|валют|الدولار|الليرة|الجنيه|الريال/],
  ['bonds', /\b(bonds?|treasur(y|ies)|yields?|gilts?|bunds?|sovereign debt|public debt|national debt|debt (crisis|ceiling|limit)|deficit|obligations?|obligataire\w*|dette|oat|bonos?|deuda|titulos do tesouro|divida|anleihen?|renditen?|staatsverschuldung|schulden\w*|btp|spread|debito|credit rating)\b/, /国债|债券|國債|国債|債券|облигац|долг|السندات|الدين/],
  ['stocks', /\b(stocks?|shares?|equit(y|ies)|wall street|nasdaq|s&p|dow jones|nikkei|kospi|ftse|dax|cac|stoxx|ibex|ibovespa|sensex|nifty|hang seng|bourses?|actions|bolsas?|acciones|acoes|borsen?|aktien?|borse|azioni|piazza affari|etfs?)\b/, /股市|股票|A股|港股|美股|日経平均|株価|株式|日本株|акци|бирж|индекс|الأسهم|البورصة/],
  ['transport', /\b(shipping|airlines?|aviation|airports?|flights?|freight|ports?|railways?|logistics|boeing|airbus|containers?|maersk|suez|panama canal|compagnies? aeriennes?|transports?|maritime|aerolineas?|aeropuerto|companhias? aereas?|fluggesellschaft|lufthansa|bahn|compagnia aerea|supply chains?)\b/, /航运|航空|物流|海運|авиа|перевоз|логист|الشحن|الطيران/],
  ['consumer', /\b(retail(ers?)?|consumers?|luxury|luxe|lvmh|kering|gucci|hermes|nike|walmart|supermarkets?|e-commerce|shoppers?|shopping|distribution|consommat\w+|lujo|consum[oi]\w*|minorista|varejo|einzelhandel|handelskette|lusso|consumi|tourism|tourisme|turismo|hotels?|food|starbucks|mcdonald's)\b/, /消费|零售|奢侈|消費|小売|百貨店|потребит|ритейл|المستهلك|التجزئة|السياحة/],
  ['climate', /\b(climate|emissions?|carbon|net zero|cop\d\d|climat\w*|wildfires?|hurricane|floods?|drought|renewables?|solar|deforestation|emisiones|clima|emissoes|klima\w*|emissioni)\b/, /气候|碳|気候|脱炭素|климат|المناخ|الكربون/],
];
export const TOPIC_KEYS = TOPIC_RE.map(x => x[0]);
// up to `max` topics, the ones named in the title first
export function topic(item, max = 3) {
  const t = textOf(item), d = fold(item.desc || ''), out = [];
  const at = (r, s) => { const p = s.search(r); return p < 0 ? 1e9 : p; };
  const inTitle = TOPIC_RE.map(([k, r, o]) => [k, Math.min(at(r, t), o ? at(o, item.title) : 1e9)]).filter(x => x[1] < 1e9);
  // the general topics (stocks, banks, tech…) come after the precise ones
  const wide = new Set(['stocks', 'tech', 'regulation', 'banks', 'china', 'fx', 'jobs', 'consumer', 'climate', 'transport']);
  inTitle.sort((a, b) => wide.has(a[0]) - wide.has(b[0]) || a[1] - b[1]).forEach(x => out.push(x[0]));
  if (!out.length) for (const [k, r, o] of TOPIC_RE) if (r.test(d) || (o && o.test(item.desc || ''))) { out.push(k); break; }
  if (!out.length && item.cat === 'crypto') out.push('crypto');
  return out.slice(0, max);
}
const L9 = (en, fr, es, pt, de, it, ar, zh, ja) => ({ en, fr, es, pt, de, it, ar, zh, ja });
export const TOPIC_LABELS = {
  rates: L9('Interest rates', 'Taux et banques centrales', 'Tipos de interés', 'Juros', 'Zinsen', 'Tassi', 'أسعار الفائدة', '利率', '金利'),
  inflation: L9('Inflation', 'Inflation', 'Inflación', 'Inflação', 'Inflation', 'Inflazione', 'التضخم', '通胀', 'インフレ'),
  jobs: L9('Jobs', 'Emploi', 'Empleo', 'Emprego', 'Arbeitsmarkt', 'Lavoro', 'الوظائف', '就业', '雇用'),
  growth: L9('Growth', 'Croissance', 'Crecimiento', 'Crescimento', 'Konjunktur', 'Crescita', 'النمو', '经济增长', '景気'),
  trade: L9('Trade', 'Commerce', 'Comercio', 'Comércio', 'Handel', 'Commercio', 'التجارة', '贸易', '貿易'),
  energy: L9('Energy', 'Énergie', 'Energía', 'Energia', 'Energie', 'Energia', 'الطاقة', '能源', 'エネルギー'),
  metals: L9('Metals', 'Métaux', 'Metales', 'Metais', 'Metalle', 'Metalli', 'المعادن', '金属', '金属'),
  agri: L9('Agriculture', 'Agriculture', 'Agricultura', 'Agricultura', 'Agrar', 'Agricoltura', 'الزراعة', '农业', '農業'),
  war: L9('War and geopolitics', 'Guerre et géopolitique', 'Guerra y geopolítica', 'Guerra e geopolítica', 'Krieg und Geopolitik', 'Guerra e geopolitica', 'الحرب والجغرافيا السياسية', '战争与地缘政治', '戦争・地政学'),
  ai: L9('Artificial intelligence', 'Intelligence artificielle', 'Inteligencia artificial', 'Inteligência artificial', 'Künstliche Intelligenz', 'Intelligenza artificiale', 'الذكاء الاصطناعي', '人工智能', 'AI'),
  chips: L9('Chips', 'Semi-conducteurs', 'Semiconductores', 'Semicondutores', 'Halbleiter', 'Semiconduttori', 'الرقائق', '芯片', '半導体'),
  tech: L9('Tech', 'Tech', 'Tecnología', 'Tecnologia', 'Tech', 'Tecnologia', 'التكنولوجيا', '科技', 'テクノロジー'),
  cyber: L9('Cybersecurity', 'Cybersécurité', 'Ciberseguridad', 'Cibersegurança', 'Cybersicherheit', 'Cybersicurezza', 'الأمن السيبراني', '网络安全', 'サイバーセキュリティ'),
  banks: L9('Banks and insurance', 'Banques et assurances', 'Bancos y seguros', 'Bancos e seguros', 'Banken und Versicherungen', 'Banche e assicurazioni', 'البنوك والتأمين', '银行与保险', '銀行・保険'),
  crypto: L9('Crypto', 'Cryptos', 'Criptomonedas', 'Criptomoedas', 'Krypto', 'Criptovalute', 'العملات المشفرة', '加密货币', '暗号資産'),
  regulation: L9('Regulation and courts', 'Régulation et justice', 'Regulación y justicia', 'Regulação e justiça', 'Regulierung und Justiz', 'Regole e giustizia', 'التنظيم والقضاء', '监管与司法', '規制・司法'),
  ma: L9('Mergers and IPOs', 'Fusions et introductions', 'Fusiones y salidas a bolsa', 'Fusões e IPOs', 'Übernahmen und Börsengänge', 'Fusioni e IPO', 'الاندماجات والاكتتابات', '并购与上市', 'M&A・上場'),
  earnings: L9('Earnings', 'Résultats', 'Resultados', 'Resultados', 'Geschäftszahlen', 'Conti aziendali', 'نتائج الشركات', '业绩', '決算'),
  housing: L9('Real estate', 'Immobilier', 'Vivienda', 'Imóveis', 'Immobilien', 'Immobiliare', 'العقارات', '房地产', '不動産'),
  autos: L9('Autos', 'Automobile', 'Automóvil', 'Automóveis', 'Auto', 'Auto', 'السيارات', '汽车', '自動車'),
  pharma: L9('Health and pharma', 'Santé et pharmacie', 'Salud y farmacia', 'Saúde e farmacêutica', 'Gesundheit und Pharma', 'Salute e farmaceutica', 'الصحة والأدوية', '医药健康', '医薬・健康'),
  china: L9('China', 'Chine', 'China', 'China', 'China', 'Cina', 'الصين', '中国', '中国'),
  fx: L9('Currencies', 'Devises', 'Divisas', 'Câmbio', 'Währungen', 'Valute', 'العملات', '外汇', '為替'),
  bonds: L9('Bonds and debt', 'Obligations et dette', 'Bonos y deuda', 'Títulos e dívida', 'Anleihen und Schulden', 'Obbligazioni e debito', 'السندات والديون', '债券与债务', '債券・債務'),
  stocks: L9('Stock markets', 'Bourses', 'Bolsas', 'Bolsas', 'Börsen', 'Borse', 'أسواق الأسهم', '股市', '株式市場'),
  transport: L9('Transport', 'Transport', 'Transporte', 'Transportes', 'Verkehr', 'Trasporti', 'النقل', '交通运输', '運輸'),
  consumer: L9('Consumers and retail', 'Consommation', 'Consumo', 'Consumo', 'Konsum', 'Consumi', 'الاستهلاك والتجزئة', '消费与零售', '消費・小売'),
  climate: L9('Climate', 'Climat', 'Clima', 'Clima', 'Klima', 'Clima', 'المناخ', '气候', '気候'),
};

// ---------- same story ----------
// Names and themes written differently from one language to the next, brought to one token.
// '@' = a name shared by many stories (country, institution): weak evidence alone. '=' = company or place: strong evidence. '#' = event.
const CONCEPTS = [
  ['@us', "u\\.s\\.a?\\.?|\\bus(?='s| |-|$|,|:)|\\busa\\b|united states|etats-unis|\\bee\\.? ?uu\\b\\.?|estados unidos|\\beua\\b|stati uniti|vereinigten? staaten|\\bamerica(n|ns|in|ins|ine|ines)?\\b|estadounidense\\w*|americano?s?\\b|us-"],
  ['@china', '\\bchin(a|as|ese|e|ois|oise|oises|o|os|esa|esas|es|esisch\\w*)\\b|\\bcin(a|ese|esi)\\b|\\bbeijing\\b|\\bpekin\\b|\\bpeking\\b|\\bpechino\\b'],
  ['@japan', '\\bjap(an|anese|on|onais\\w*|ones\\w*|anisch\\w*|ao)\\b|\\bgiappon\\w*'], ['@eu', '\\b(eu|ue|european union|union europeenne|union europea|uniao europeia|europaische union|brussels|bruxelles|bruselas)\\b'],
  ['@europe', '\\beuro(pe|pean|peans|peen|peenne|peens|pa|peo|pea|peos|paisch\\w*)\\b'], ['@russia', '\\bruss(ia|ian|ians|ie|e|es|ischer?|ische|ischen|land|lands|o|i)\\b|\\brusia\\b|\\bruso\\w*|\\bkremlin\\b|\\bmoscow\\b|\\bmoscou\\b'],
  ['@ukraine', '\\bu[ck]rain\\w*|\\bucrani\\w*|\\bucraina\\b'], ['@iran', '\\biran\\w*|\\btehran\\b|\\bteheran\\b'], ['=cuba', '\\bcub(a|an|ans|ain|aine|ains|ano|ana|anos)\\b|\\bkub(a|anisch\\w*)\\b|\\bhavana\\b|\\bla havane\\b|\\bla habana\\b'],
  ['@india', '\\bindia\\w*\\b|\\binde\\b|\\bindien(ne|s)?\\b'], ['@germany', '\\bgerman(y|s)?\\b|\\ballemagne\\b|\\ballemand\\w*|\\baleman\\w*|\\bdeutsch\\w*|\\bgermania\\b|\\btedesc\\w+'],
  ['@france', '\\bfrance\\b|\\bfrench\\b|\\bfrancais\\w*|\\bfrancia\\b|\\bfrances\\w*|\\bfrankreich\\b|\\bfranca\\b'], ['@uk', '\\b(uk|u\\.k\\.|britain|british|royaume-uni|britannique\\w*|reino unido|britanic\\w+|grossbritannien|regno unito)\\b'],
  ['@korea', '\\b(south )?korea\\w*|\\bcoree( du sud)?\\b|\\bcoreen\\w*|\\bcorea\\b'], ['@spain', '\\b(spain|spanish|espagne|espagnol\\w*|espana|espanol\\w*|spanien|spagna)\\b'], ['@italy', '\\b(italy|italian\\w*|italie|italien\\w*|italia)\\b'],
  ['@brazil', '\\bbra[sz]il\\w*|\\bbresil\\w*'], ['@argentina', '\\bargentin\\w*'], ['@venezuela', '\\bvene[zç]uel\\w*'], ['@israel', '\\bisrael\\w*'], ['@saudi', '\\bsaud\\w+|\\barabie saoudite\\b|\\barabia saudita\\b|\\briyadh\\b'], ['@turkey', '\\b(turkey|turkiye|turquie|turquia|turkei|turchia|turkish)\\b'],
  ['=houthi', '\\bhou?thi\\w*'], ['=hormuz', '\\b(h?ormuz)\\b'], ['@trump', '\\btrump\\w*'], ['=lnggas', '\\b(lng|gnl|liquefied natural gas|flussiggas)\\b'],
  ['@fed', "\\b(fed|fomc|federal reserve|reserve federale|reserva federal|us-notenbank)\\b"], ['@ecb', '\\b(ecb|bce|ezb|european central bank|banque centrale europeenne)\\b'], ['@boj', '\\b(boj|bank of japan|banque du japon|banco de japon)\\b'], ['@boe', "\\b(boe|bank of england|banque d'angleterre|banco de inglaterra)\\b"],
  ['=opec', '\\bop[ea][cp]\\b\\+?'], ['=jnj', "\\b(j&j|johnson & johnson|johnson and johnson)\\b"], ['=kering', '\\b(kering|gucci)\\b'], ['=google', '\\b(google|alphabet)\\b'], ['=vw', '\\b(volkswagen|vw)\\b'], ['=metaco', "\\bmeta('s)?\\b"],
  ['#trucetrade', '\\btrade truce\\b|\\btreve commerciale\\b|\\btregua (comercial|commerciale)\\b|\\btregua comercial\\b|\\bhandelswaffenruhe\\b|\\btruce\\b'],
  ['#tariff', '\\btariff\\w*|\\bdroits? de douane\\b|\\bsurtaxe\\w*|\\barancel\\w*|\\btarifa(s|co)?\\b|\\bzoll\\w*|\\bzolle\\w*|\\bdazi\\b'], ['#sanction', '\\bsan[ck]\\w*tion\\w*|\\bsancion\\w*|\\bsancoes\\b|\\bsanzion\\w*'],
  ['#strike', '\\b(air ?)?strikes?\\b|\\bfrappes?\\b|\\bataques?\\b|\\battacks?\\b|\\battaques?\\b|\\bangriff\\w*|\\battacc\\w+'], ['#hack', '\\bhack\\w*|\\bcyber-?attack\\w*|\\bcyberattaque\\w*|\\bpirat\\w*|\\bciberataque\\w*|\\bstolen\\b|\\bstole\\b|\\bexploit\\w*|\\bvole\\w*\\b'],
  ['#encrypt', '\\bencrypt\\w*|\\bcryptograph\\w*|\\bchiffrement\\b|\\bcifrado\\b|\\bverschlussel\\w*|\\bcrittograf\\w*'],
  ['#fall', '\\b(falls?|fell|falling|drops?|dropp\\w+|tumbl\\w*|slump\\w*|plung\\w*|sinks?|sank|slides?|slid|crash\\w*|shares hit|chut\\w*|baiss\\w*|recul\\w*|plong\\w*|devisse\\w*|desplom\\w*|caen?|cai|caem|cay\\w*|caida|baja\\w*|hunde\\w*|queda|fallt|fallen|sturz\\w*|sinkt|crolla\\w*|scende|cala|cools?|slows?)\\b'],
  ['#gain', '\\b(gains?|jump\\w*|surg\\w*|soar\\w*|rall(y|ies)|climb\\w*|rises?|rose|rebound\\w*|bond(it|issent)|grimp\\w*|progress\\w*|s\'envol\\w*|hausse|suben?|subio|dispar\\w*|sobem?|alta|steigt|steigen|springt|klettert|sale|balza)\\b'],
  ['~oil', '\\b(oil|crude|brent|wti|petrole|petrolier\\w*|petroleo|petrolio|ol|olpreis\\w*|rohol)\\b'], ['~gold', "\\b(gold|goldpreis\\w*|ouro|oro)\\b|\\bl'or\\b"], ['~silver', '\\b(silver|silberpreis|plata|prata)\\b'], ['~dollar', '\\bdollars?\\b|\\bdolar\\w*'], ['~btc', '\\b(bitcoins?|btc)\\b'], ['~crypto', '\\b[ck]r[iy]pto\\w*'],
  ['~stocks', "\\b(stocks?|shares?|equities|wall street|bourses?|bolsas?|borsen?|borse|aktien?|actions?|acciones|acoes|azioni|markets?|marches?|mercados?|markte?|mercati)\\b"], ['~chips', '\\b(chips?|chipmakers?|semi-?conduct\\w*|semi-?conducteurs?|semicondutt\\w*|halbleiter\\w*|puces?)\\b'],
  ['~rates', '\\b(rates?|taux|tipos|tasas?|juros|zins\\w*|leitzins\\w*|tassi)\\b'], ['~minutes', '\\b(minutes|protokoll\\w*|verbali|actas|atas?)\\b'], ['~inflation', '\\b(infla\\w*|cpi|ipc|consumer prices)\\b'], ['~jobless', '\\b(unemployment|jobless\\w*|chomage|desempleo|desemprego|arbeitslos\\w*|disoccupazione)\\b'],
  ['~housing', '\\b(house prices|home prices|housing|immobilie\\w*|vivienda|logement\\w*)\\b'], ['~ai', '\\b(ai|a\\.i\\.|ia|ki|artificial intelligence|intelligence artificielle|inteligencia artificial)\\b'],
].map(([k, s]) => [k, new RegExp(s, 'g')]);
const STOPW = new Set(('the and for with from that this will have has had after ahead over into onto says said say amid what their there they them more than about first could would should may might can year years week weeks month months day days today tomorrow yesterday its are was were been being but not all new now out off how why who when where which while before since until under between against among via per you your our his her him she he it is on in of to by at as an or if so no up down one two three four five six seven eight nine ten '
  + 'avec dans pour plus moins apres avant depuis entre leur leurs cette ces ses son sur sous selon mais comme sont fait faire font tout tous toute toutes encore deja quand alors aussi chez notre votre elle elles nous vous ils dont etre avoir ete premier premiere nouveau nouvelle nouvelles nouveaux contre pourquoi comment quels quelle quelles quel jour jours mois annee annees semaine fois face vers lors les des une aux est par que qui pas ses car ont vont peut deux trois quatre cinq '
  + 'el los las del una unos unas para por con que como pero mas sus este esta estos estas entre desde hasta sobre segun tras ante sin ser son fue han hay muy tambien donde cuando ano anos mes meses semana dia dias hoy nuevo nueva nuevos nuevas primer primera dos tres al lo se ya '
  + 'os as do da dos das um uma em no na nos nas pelo pela com mais seu sua seus suas ate apos sao foi ha nao isso essa esse este esta entre sobre segundo depois hoje novo nova dois tres ao aos '
  + 'der die das den dem des ein eine einen einem einer und oder mit fur auf ist von zum zur nach uber wird werden nicht sind bei aus wie was wer auch noch mehr als vor seit gegen durch um im am an so hat haben kann jahr jahre jahren woche monat tag heute neue neuer neues neuen erste ersten ihre ihr sich es zwei drei '
  + 'il lo gli della delle degli del dello dei nel nella nelle sul sulla per con che come piu meno dopo prima tra fra sono stato stata anche suo sua loro questo questa anno anni mese giorno oggi nuovo nuova due tre alla alle agli al dal dalla non si ha hanno e ').split(' '));
// ordinary words of economic headlines: they count, but little
const COMMON = new Set(('price prices rise rises rising rose fall falls falling fell drop drops gain gains jump jumps surge surges climb climbs slip slips slide slides dip dips edge edges high higher low lower record best worst big biggest top million billion trillion millions milliards millones milhoes bilhoes milliarden millionen miliardi milioni percent cent '
  + 'market global world economy economic growth report reports news live update updates deal deals plan plans company companies firm firms group business investor investors trader traders bank banks banking government president minister ceo chief boss head set sets hit hits back end start still show shows see sees seen warns warn expects expected face faces make makes made take takes keep keeps cut cuts raise raises buy sell sale sales sells investment invest fund funds money cash debt cost costs trade trading tax law bill data outlook analysis analyst analysts forecast forecasts risk risks crisis concerns fears hopes tensions rally rebound rebounds loss losses profit profits revenue '
  + 'next last early late latest near long short term time times amid week-end annual quarter quarterly december january november october wall street santa stock share futures session sessions key major further look looks move moves moving stay stays push pushes lead leads return returns turn turns open opens close closes post posts win wins test tests call calls ready future power energy tech industry sector national international public private state states city people workers work jobs job service services product products '
  + 'hausse baisse cours prix progresse recule chute grimpe rebond plan accord projet groupe entreprise entreprises societe banque banques gouvernement ministre president patron marche economie economique croissance investisseurs investissement ventes achat vente fin debut forte fort grand grande annonce lance veut va demande risque dette impot loi budget decembre janvier novembre record '
  + 'sube suben baja bajan cae caen precio precios alza empresa empresas gobierno presidente ministro economia inversion inversores ventas millones acuerdo mercado crecimiento plan banco bancos deuda ley enero diciembre noviembre cierre cierra '
  + 'sobe sobem cai caem preco precos alta queda empresa empresas governo ministro investimento investidores vendas acordo crescimento lucro receita bilhoes janeiro dezembro novembro fecha '
  + 'steigt steigen fallt fallen preis preise unternehmen konzern regierung prasident minister wirtschaft wachstum investoren anleger umsatz gewinn milliarden januar dezember november ende start kurs kurse '
  + 'sale scende prezzo prezzi rialzo ribasso aziende azienda governo ministro economia crescita investimenti investitori vendite ricavi accordo gennaio dicembre novembre').split(' '));
const COMPANY = /^(nvidia|tsmc|openai|anthropi|broadcom|samsung|hynix|micron|microsof|apple|amazon|tesla|spacex|oracle|intel|amd|asml|huawei|byd|alibaba|tencent|toyota|nissan|honda|hyundai|stellant|renault|ford|boeing|airbus|berkshir|jpmorgan|goldman|citigrou|hsbc|ubs|barclays|santande|bbva|unicredi|lvmh|nestle|pfizer|novo|sanofi|novartis|bayer|coinbase|binance|kraken|tether|ripple|solana|softbank|walmart|starbuck|nike|disney|netflix|palantir|qualcomm|xerox|reckitt|ferrovia|saipem|bittenso|deepseek|bytedanc|tiktok|easyjet|ryanair|lufthans|=.+)$/;
const stem = w => { let s = w; if (s.length > 5) s = s.replace(/(ingly|ings?|edly|ies|es|ed|s)$/, m => m === 'ies' ? 'y' : ''); return s.slice(0, 8); };
const num = x => { let v = x; if (/^\d{1,3}(,\d{3})+$/.test(v)) v = v.replace(/,/g, ''); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); else v = v.replace(',', '.'); return String(+v); };
// Map token → base weight
function tokens(title) {
  let s = ' ' + fold(title).replace(/ \| .{0,40}$/, ' ').replace(/\b(live updates?|as it happened|stock movers|exclusive|exclusif|breaking|watch|video)\b/g, ' ') + ' ';
  const M = new Map(), put = (k, w) => { if (!M.has(k) || M.get(k) < w) M.set(k, w); };
  for (const [k, r] of CONCEPTS) { r.lastIndex = 0; if (r.test(s)) { put(k, k[0] === '=' ? 1.3 : k === '#fall' || k === '#gain' ? 0.45 : k[0] === '#' ? 0.8 : k[0] === '@' ? 0.45 : 0.3); r.lastIndex = 0; s = s.replace(r, ' '); } }
  for (const m of s.matchAll(/(\d+(?:[.,]\d+)*)(?: ?(millones|milhoes|millions?|mln)\b)?/g)) {
    let v = num(m[1]); if (m[2] && +v >= 1000) v = String(+v / 1000); // « 1,300 millones » = 1.3 billion
    if (/^(19|20)\d\d$/.test(v) || v === 'NaN') continue; put('n' + v, /[.]/.test(v) || +v > 100 ? 0.9 : +v >= 11 ? 0.55 : 0.15); }
  for (const w of s.split(/[^a-z\u0400-\u04ff\u0600-\u06ff&]+/)) {
    if (w.length < 3 || STOPW.has(w)) continue;
    const k = stem(w); put(k, COMMON.has(w) || COMMON.has(k) ? 0.2 : COMPANY.test(k) ? 1.3 : 1);
  }
  for (const m of s.matchAll(/[\u3040-\u30ff\u4e00-\u9fff]{2,}/g)) for (let i = 0; i < m[0].length - 1; i++) { const g = m[0].slice(i, i + 2); if (!/^[\u3040-\u309f]{2}$/.test(g)) put(g, 0.5); }
  return M;
}
const profile = i => { const o = tokens(i.title), e = english(i); return { o, e: e && langOf(i) !== 'en' ? tokens(e) : o, lang: langOf(i), hasEn: !!e }; };
const ONE = () => 1;
function compare(A, B, idf) {
  let dot = 0, na = 0, nb = 0, strong = 0, rare = 0, names = 0;
  for (const [k, w] of A) { const x = w * idf(k); na += x * x; const v = B.get(k); if (v) { dot += x * v * idf(k); if (Math.min(w, v) >= 0.8) { strong++; if (idf(k) >= 0.6 || k[0] === '=' || k[0] === '#') rare++; } if (COMPANY.test(k)) names++; } }
  for (const [k, w] of B) { const x = w * idf(k); nb += x * x; }
  // two stories that each name companies, none in common: not the same story
  if (!names) { const ca = [...A.keys()].some(k => COMPANY.test(k)), cb = [...B.keys()].some(k => COMPANY.test(k)); if (ca && cb) return 0; }
  const cos = na && nb ? dot / Math.sqrt(na * nb) : 0;
  let shared = 0; for (const k of A.keys()) if (B.has(k)) shared++;
  if (strong >= 2 && rare >= 1) return cos;
  if (strong === 1 && names && shared >= 2) return cos * 0.95;
  if (strong === 1 && shared >= 3) return cos * 0.85;
  return cos * 0.45; // only common words or a country in common
}
const similar = (p, q, idf) => {
  let s = p.lang === q.lang ? compare(p.o, q.o, idf) : 0;
  if (p.lang !== q.lang) s = compare(p.hasEn ? p.e : p.o, q.hasEn ? q.e : q.o, idf);
  return s;
};
const LINK = 0.38, MEAN = 0.29, WINDOW = 36 * 3600;
export function sameStory(a, b) {
  if (a.link && a.link === b.link) return true;
  if (a.t && b.t && Math.abs(a.t - b.t) > WINDOW) return false;
  return similar(profile(a), profile(b), ONE) >= LINK;
}

const outlet = s => String(s || '').replace(/ (Bourse|Argent|Crypto|Éco)$/, '');
// Groups the articles by story. Returns [{ lead, items, srcs, buzz, buzz3h, first, last }], the most covered first.
// lead = the article that best represents the story (hard format, good outlet); buzz = distinct outlets.
export function groupStories(items, opts = {}) {
  const window = opts.window || WINDOW, P = items.map(profile), df = new Map(), N = Math.max(60, items.length);
  for (const p of P) for (const k of new Set([...p.o.keys(), ...p.e.keys()])) df.set(k, (df.get(k) || 0) + 1);
  const top = Math.log(1 + N), idf = k => Math.max(k[0] === '=' ? 0.7 : k[0] === '#' && k !== '#fall' && k !== '#gain' ? 0.6 : 0.25, Math.log(1 + N / Math.max(1, (df.get(k) || 1) / 2)) / top);
  // candidates: articles sharing a token that is not everywhere
  const index = new Map();
  P.forEach((p, i) => { for (const k of new Set([...p.o.keys(), ...p.e.keys()])) if (df.get(k) > 1 && df.get(k) < Math.max(12, N * 0.12)) (index.get(k) || index.set(k, []).get(k)).push(i); });
  const sims = new Map(), key = (i, j) => i < j ? i * 1e5 + j : j * 1e5 + i;
  const sim = (i, j) => { const k = key(i, j); if (!sims.has(k)) { const a = items[i], b = items[j]; sims.set(k, a.t && b.t && Math.abs(a.t - b.t) > window ? 0 : similar(P[i], P[j], idf)); } return sims.get(k); };
  const pairs = [], done = new Set();
  for (const L of index.values()) for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const k = key(L[a], L[b]); if (done.has(k)) continue; done.add(k); const s = sim(L[a], L[b]); if (s >= LINK) pairs.push([s, L[a], L[b]]); }
  pairs.sort((x, y) => y[0] - x[0]);
  // closest first; two groups merge only if their articles resemble each other on average (no chains)
  const of = items.map((_, i) => i), G = items.map((_, i) => [i]);
  for (const [, i, j] of pairs) {
    const a = of[i], b = of[j]; if (a === b) continue;
    let s = 0; for (const x of G[a]) for (const y of G[b]) s += sim(x, y);
    if (s / (G[a].length * G[b].length) < MEAN) continue;
    for (const y of G[b]) { of[y] = a; G[a].push(y); } G[b] = null;
  }
  return G.filter(Boolean).map(g => {
    const its = g.map(i => items[i]).sort((a, b) => (b.t || 0) - (a.t || 0)), ts = its.map(i => i.t).filter(Boolean), last = ts.length ? Math.max(...ts) : null;
    const srcs = [...new Set(its.map(i => outlet(i.src)))];
    const recent = last ? new Set(its.filter(i => i.t && last - i.t <= 3 * 3600).map(i => outlet(i.src))).size : 0;
    const rank = i => score(Object.assign({}, i, { buzz: 1 }), last || 0, { halfLife: 36 }) * (langOf(i) === 'en' ? 1.25 : 1) * (String(i.title).length < 34 && !/[\u3040-\u9fff]/.test(i.title) ? 0.7 : 1);
    // the lead is the headline that says what the others also say (no side angle), in a hard format, from a good outlet
    const cnt = new Map(); for (const i of g) for (const k of P[i].e.keys()) cnt.set(k, (cnt.get(k) || 0) + 1);
    const core = i => { let a = 0, b = 0; for (const [k, w] of P[i].e) { b += w; if (cnt.get(k) > 1 && cnt.get(k) >= g.length * 0.2) a += w; } return b ? a / b : 0; };
    // « stocks fall after the strikes » is the echo of the story, not the story, unless most of the headlines say it
    const echo = i => [...P[i].e.keys()].some(k => /^~(stocks|dollar|btc|crypto|oil|gold|silver)$/.test(k) && cnt.get(k) < g.length * 0.5) ? 0.7 : 1;
    const lead = g.map(i => [rank(items[i]) * (g.length < 3 ? 1 : (0.15 + core(i)) * echo(i)), items[i]]).sort((a, b) => b[0] - a[0])[0][1];
    return { lead, items: its, srcs, buzz: srcs.length, buzz3h: recent, first: ts.length ? Math.min(...ts) : null, last };
  }).sort((a, b) => b.buzz - a.buzz || (b.last || 0) - (a.last || 0));
}

// Ready for the front page: one entry per story, best score first.
// Each entry = copy of the lead article + { buzz, buzz3h, first, buzzSrc, alt:[{s,l,g}], score, urgent, topics }.
// opts.n: how many; opts.perTopic: at most that many with the same first topic (3); opts.halfLife: see score().
export function topStories(items, now, opts = {}) {
  const out = groupStories(items, opts).map(g => {
    const seen = new Set([outlet(g.lead.src)]), alt = [];
    for (const i of g.items) { const s = outlet(i.src); if (seen.has(s) || !/^https:\/\//.test(i.link || '')) continue; seen.add(s); alt.push({ s: i.src, l: i.link, g: i.lang || 'fr' }); }
    const e = Object.assign({}, g.lead, { buzz: g.buzz, buzz3h: g.buzz3h, first: g.first, buzzSrc: g.srcs.slice(0, 8), alt: alt.slice(0, 8) });
    e.score = score(e, now, opts); e.urgent = isUrgent(e, now); e.topics = topic(e);
    return e;
  }).sort((a, b) => b.score - a.score || (b.t || 0) - (a.t || 0));
  const max = opts.perTopic || 3, used = {}, keep = [], rest = [];
  // the same event seen from another angle (« US strikes Cuba », « airlines avoid Cuba after strikes ») goes after the other stories
  const toks = e => { const p = profile(e); return new Set([...(p.hasEn ? p.e : p.o)].filter(x => x[1] >= 0.8 || x[0] === '#trucetrade').map(x => x[0])); }, seenT = [];
  for (const e of out) {
    const k = e.topics[0] || '-', T = toks(e), twin = seenT.some(S => { let c = 0; for (const x of T) if (S.has(x)) c++; return c >= 2; });
    if (!twin && (used[k] = (used[k] || 0) + 1) <= max) { keep.push(e); seenT.push(T); } else rest.push(e);
  }
  return keep.concat(rest).slice(0, opts.n || out.length);
}
