// node --test rank.test.mjs — titres réels relevés du 22 au 30 décembre 2026
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { score, isUrgent, topic, sameStory, groupStories, topStories, weakness, subject, TOPIC_KEYS, TOPIC_LABELS } from './rank.mjs';

const NOW = 1798632000; // 30/12/2026 12:00 UTC
const it = (title, src = 'Bloomberg', lang = 'en', h = 1, more = {}) => ({ title, src, lang, t: NOW - h * 3600, link: 'https://x.test/' + encodeURIComponent(title), ...more });

const ANALYST = it('What’s next for markets? Analyst shares his outlook for stocks, forex, gold', 'Investing.com', 'en', 1, { buzz: 7 });
const KERING = it('Kering shares hit as Gucci owner seeks to stem damage after CEO calls clients ’crazies’', 'Investing.com', 'en', 1, { buzz: 3 });

test('the weak lead of 30 December goes below ordinary hard news', () => {
  for (const hard of [
    it('Google says Gemini AI code stolen by hackers in potential world first', 'Financial Times', 'en', 5, { buzz: 3 }),
    it('Japan’s SMFG to Get Control of Yes Bank in $5.7 Billion Deal', 'Bloomberg', 'en', 4, { buzz: 2 }),
    it('Oil prices drop more than 1% as US inventories increase', 'The National'),
    it('US and China agree to extend trade truce by six months', 'Financial Times', 'en', 8, { buzz: 3 }),
  ]) { assert.ok(score(hard, NOW) > score(ANALYST, NOW), hard.title); assert.ok(score(hard, NOW) > score(KERING, NOW), hard.title); }
});

test('neither of the two is urgent', () => { assert.equal(isUrgent(ANALYST, NOW), false); assert.equal(isUrgent(KERING, NOW), false); });

test('weak formats are recognised in several languages', () => {
  const weak = [
    ['What’s next for markets? Analyst shares his outlook for stocks, forex, gold', 'en'], ['Three ways crypto could deepen its ties with Wall Street in 2027', 'en'],
    ['Top stocks to watch today: Yes Bank, RVNL, IREDA shares in focus on Monday, Dec 28 | Full list here', 'en'], ['Why is Xerox stock sliding today?', 'en'],
    ['China\'s stock market is headed for its worst year since 2022. Here’s what to expect in 2027', 'en'], ['FirstFT: Trump set for showdown with US Congress over Cuba strikes', 'en'],
    ['Five simple ways to reset your finances in 2027', 'en'], ['The Year in Crypto ETFs 2026: Wall Street Built More Doors as Investors Headed for the Exits', 'en'],
    ['Pourquoi l’action Xerox chute-t-elle aujourd’hui ?', 'fr'], ['Le rallye du Père Noël sera-t-il au rendez-vous pour Wall Street ?', 'fr'], ['Ce qui change pour votre portefeuille en 2027', 'fr'],
    ['¿Qué les espera a los mercados? Un analista comparte su perspectiva', 'es'], ['O que esperar dos mercados? Analista compartilha perspectivas', 'pt'],
    ['Märkte am Wendepunkt: Analyst warnt vor Fed-Fehlentscheidung', 'de'], ['Cosa aspettarsi dai mercati? Le previsioni di un analista su azioni e oro', 'it'],
  ];
  for (const [t, l] of weak) assert.ok(weakness(it(t, 'Investing.com', l)).length, t);
});

test('hard headlines are not taken for weak ones', () => {
  for (const [t, l] of [
    ['U.S. and China Extend Trade Truce to July', 'en'], ['Trump says U.S. launched a ‘precision strike’ against Cuba', 'en'], ['Japan Unveils Record ¥151.7 Trillion Budget for Next Year', 'en'],
    ['S&P cuts Nvidia’s credit rating, warns of another downgrade over China risks', 'en'], ['Bank of Canada raises the policy rate by 25 basis points to 2¾%', 'en'],
    ['La banque centrale de Thaïlande maintient son taux à 1% malgré une reprise inégale', 'fr'], ['Petróleo cae pese a ataques a petroleros en golfo Pérsico', 'es'], ['PIB dos EUA cresce à taxa anualizada de 4,3% no 3º tri, mostra estimativa final', 'pt'],
    ['Stellantis verkauft Anteil an US-Batterie Joint-Venture', 'de'],
  ]) assert.deepEqual(weakness(it(t, 'Reuters', l)), [], t);
});

test('the subject weighs: rates and war above a company, above nothing', () => {
  const w = (t, l) => subject(it(t, 'Reuters', l)).w;
  assert.ok(w('Federal Reserve raises interest rates by 25 basis points') >= 9.5);
  assert.ok(w('La BCE relève ses taux de 25 points de base', 'fr') >= 9);
  assert.ok(w('U.S. and China Extend Trade Truce to July') >= 8);
  assert.ok(w('En Espagne, l\'inflation recule à 3,5% sur un an en décembre', 'fr') >= 6);
  assert.ok(w('Starbucks to test new food items in 2027 as turnaround gains steam') < 6);
  assert.ok(w('Anthony Davis heading to Warriors in blockbuster Wizards trade') < 5);
  // asking for a cut is not a cut
  assert.ok(!subject(it('Trump qualifie la Fed de pire ennemi et réclame une baisse des taux', 'Cointribune', 'fr')).keys.includes('cbdecision'));
  // a share price that sinks « en Bolsa » is not a market crash, even if the machine translation says so
  const k = subject(it('Kering agrava su desplome en Bolsa con unos polémicos comentarios de su CEO', 'Expansión', 'es', 1, { tr: { en: 'Kering aggravates his stock market crash with controversial comments from his CEO' } }));
  assert.ok(!k.keys.includes('shock') && !k.keys.includes('crash'));
});

test('urgent: hard news, three outlets in three hours, fresh', () => {
  const s = it('Trump says U.S. launched a ‘precision strike’ against Cuba', 'CNBC', 'en', 1, { buzz: 6, buzz3h: 6 });
  assert.equal(isUrgent(s, NOW), true);
  assert.equal(isUrgent({ ...s, buzz3h: 2 }, NOW), false);
  assert.equal(isUrgent({ ...s, t: NOW - 5 * 3600 }, NOW), false);
  assert.equal(isUrgent({ ...s, buzz: 18, buzz3h: 4 }, NOW), false); // coverage of an older story
  assert.equal(isUrgent(it('US stocks drop on China bill jitters, Cuba strikes; chipmakers fall', 'The Economic Times', 'en', 1, { buzz: 8, buzz3h: 8 }), NOW), false);
});

test('recency, future dates, milliseconds, missing fields', () => {
  const a = it('Oil prices drop more than 1% as US inventories increase', 'Reuters', 'en', 1), b = { ...a, t: NOW - 24 * 3600 };
  assert.ok(score(a, NOW) > score(b, NOW) * 3);
  assert.equal(score(a, NOW, { halfLife: Infinity }), score(b, NOW, { halfLife: Infinity }));
  assert.ok(score({ ...a, t: NOW + 20 * 3600 }, NOW) < score(a, NOW));
  assert.equal(score(a, NOW * 1000), score(a, NOW));
  assert.ok(Number.isFinite(score({ title: 'x' }, NOW)));
  assert.equal(isUrgent({ title: 'x' }, NOW), false);
  assert.deepEqual(groupStories([]), []);
});

test('same story: across outlets and languages', () => {
  const same = [
    [it('Moderna wins US appeal, avoids $1.3 billion payment in Arbutus patent settlement', 'Investing.com'), it('Moderna gana apelación y evita pago de 1,300 millones dólares en acuerdo patentes con Arbutus', 'El Economista', 'es')],
    [it('Singapore charges Megaspeed over alleged Nvidia chip smuggling'), it('Puces Nvidia : Megaspeed inculpée pour des transferts illégaux', 'BFM Éco', 'fr')],
    [it('Strategists Downplay Intervention Threat Despite Yen Weakness'), it('Strategists downplay yen intervention risk despite weakness', 'The Japan Times')],
    [it('Reckitt Settles Most Baby Formula Claims for Up to $425 Million'), it('Reckitt to pay up to $425 million to settle major US baby formula claims', 'Investing.com')],
  ];
  for (const [a, b] of same) assert.ok(sameStory(a, b), a.title + ' = ' + b.title);
});

test('not the same story: pairs wrongly grouped on the site before', () => {
  for (const [a, b] of [
    ['What’s next for markets? Analyst shares his outlook for stocks, forex, gold', 'What 2027 has in store for prediction markets'],
    ['Kering shares hit as Gucci owner seeks to stem damage after CEO calls clients ’crazies’', 'Quick Heal shares hit 5% lower circuit after 131% rally: What\'s triggering the latest sell-off in cybersecurity stock?'],
    ['Kering shares hit as Gucci owner seeks to stem damage after CEO calls clients ’crazies’', 'Bitcoin, crypto shares tumble after AI giants\' encryption warning'],
    ['Ten NGX companies face shareholding shake-up over free float rules', 'Over 300 Japan companies to report operating profit under new rules'],
    ['Samsung Shares Poised for Worst Quarter in 26 Years on AI Doubts', 'Nissan shares head for worst year since 2008 as woes persist'],
    ['Maersk Sees Delays Worsen at South Africa’s Key Durban Port', 'South Africa recycles only one-fifth of its plastic'],
    ['China warns of crypto mining malware targeting AI developers', 'China’s central bank warns investors over ‘irrational’ bond trading as yields hit new low'],
  ]) assert.ok(!sameStory(it(a), it(b, 'CNBC')), a + ' / ' + b);
  const a = it('Oil prices fall after Iran talks'); assert.ok(!sameStory(a, { ...a, link: 'https://y.test/', t: a.t - 5 * 86400 })); // same words, another week
});

test('groups and front page', () => {
  const L = [
    ANALYST, KERING,
    it('Google says attacker stole code of Gemini AI models in cyber breach', 'CNBC', 'en', 2), it('Gemini AI code stolen by hacker, Google says', 'ABC News', 'en', 2), it('Google diz que hacker roubou código de dois modelos de IA Gemini em violação de dados', 'InfoMoney', 'pt', 1),
    it('Three ways crypto could deepen its ties with Wall Street in 2027', 'Cointelegraph'), it('Micron shares fall 4.5% for seventh straight session: What\'s behind the decline?', 'The Economic Times'),
  ].map(({ buzz, ...i }) => i);
  const g = groupStories(L);
  assert.equal(g[0].buzz, 3); assert.equal(g[0].lead.lang, 'en');
  assert.equal(g.reduce((s, x) => s + x.items.length, 0), L.length); // every article once
  const top = topStories(L, NOW);
  assert.match(top[0].title, /Google|Gemini/); assert.equal(top[0].alt.length, 2); assert.equal(top[0].alt[0].s !== top[0].src, true);
  assert.equal(L[2].buzz, undefined); // the input is left alone
});

test('topics', () => {
  const T = (t, l) => topic(it(t, 'Reuters', l));
  assert.ok(T('Bank of Canada raises the policy rate by 25 basis points to 2¾%').includes('rates'));
  assert.ok(T('Petróleo cae pese a ataques a petroleros en golfo Pérsico', 'es').includes('energy'));
  assert.ok(T('Mt. Gox moves $1.66 billion worth of bitcoin to fresh wallets').includes('crypto'));
  assert.ok(T('Les prix des logements à Hong-Kong baissent pour le deuxième mois', 'fr').includes('housing'));
  assert.ok(T('日銀が利上げを決定、株価は下落', 'ja').includes('rates'));
  assert.ok(T('SK Hynix Plans to Spend $7 Billion on ASML Chipmaking Gear').includes('chips'));
  for (const k of TOPIC_KEYS) { assert.ok(TOPIC_LABELS[k], k); for (const l of ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja']) assert.ok(TOPIC_LABELS[k][l], k + '.' + l); }
  assert.equal(Object.keys(TOPIC_LABELS).length, TOPIC_KEYS.length);
});

test('can be inlined in a page', () => {
  const s = readFileSync(new URL('./rank.mjs', import.meta.url), 'utf8');
  assert.ok(!/^\s*import\b/m.test(s) && !/<\/script/i.test(s) && !/\(\?<[=!]/.test(s));
  const R = new Function(s.replace(/^export /gm, '') + ';return { score, topStories };')();
  assert.equal(R.score(ANALYST, NOW), score(ANALYST, NOW));
});
