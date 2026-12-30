// Fiche d'un actif : cours, graphique, chiffres clés, performances, actualités liées, actifs proches.
{
const {esc, tx, aname, byId, fmtP, fmtC, fmtV, cls, nf, nc, pct, px, dt, secName} = MS, K = MS.kit;
let per = 365, cur = '';
const PERS = [[7, 'c7'], [30, 'c30'], [90, null], [365, 'c1y'], [1825, 'c5y'], ['max', 'cmax']];
const plab = p => p === 'max' ? tx('p.max') : p === 365 ? tx('p.1y') : p === 1825 ? tx('p.5y') : p === 90 ? tx('p.90d') : p === 30 ? tx('p.30d') : tx('p.7d');
const coinOf = id => ((MS.xnow('crypto.json') || {}).coins || []).find(c => c.id === id);
// une crypto au-delà des 100 suivies : fiche à partir de la liste des 250
const find = id => byId(id) || (c => c && {id:c.id, cat:'crypto', name:c.name, code:(c.sym || '').toUpperCase(), cur:'USD', price:c.p, c24:c.c24, c7:c.c7, c30:c.c30, c1y:c.c1y, vol:c.vol, spark:[]})(coinOf(id));
MS.ptitle.asset = ([id]) => { const a = find(id); return a ? aname(a) : tx('nav.markets'); };
const CATS = {action:'stocks', indice:'indices', etf:'etf', matiere:'commodities', devise:'fx', taux:'rates'};
const range = (lo, hi, v, l, f) => lo == null || hi == null || !(hi > lo) || v == null ? '' : `<div class="range"><span class="mute">${esc(l)}</span><div class="bar"><i style="left:${Math.max(0, Math.min(100, (v - lo) / (hi - lo) * 100)).toFixed(1)}%"></i></div><div><span>${esc(f(lo))}</span><span>${esc(f(hi))}</span></div></div>`;
function newsOf(a, m){
  const w = [a.name, aname(a)].map(s => s.replace(/\s*\(.*?\)/g, '').replace(/\b(inc|corp|corporation|company|group|holdings?|plc|sa|se|ag|nv|ltd|co)\b\.?/gi, '').trim()).filter(s => s.length > 2);
  const keys = [...new Set(w)].map(s => new RegExp('(^|[^\\p{L}])' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'iu'));
  return MS.allItems().filter(i => (MS.okLang(i) || MS.srcLang(i) === MS.L) && keys.some(r => r.test(i.title))).sort((x, y) => (y.t || 0) - (x.t || 0));
}
MS.page('asset', async (box, [id], soft) => {
  if (id !== cur) { cur = id; }
  await Promise.all([MS.xdata('stocks.json'), byId(id) && byId(id).cat !== 'crypto' ? 0 : MS.xdata('crypto.json')]);
  const a = find(id); if (!a) { box.innerHTML = K.head(tx('asset.none')) + `<p><a class="link" href="#/markets">${esc(tx('markets.all'))}</a></p>`; return; }
  const m = ((MS.xnow('stocks.json') || {}).meta || {})[id] || {}, S = MS.xnow('stocks.json') || {}, c = a.cat === 'crypto' ? coinOf(id) || {} : {}, f = v => fmtP(a, v);
  const parent = a.cat === 'crypto' ? ['#/crypto/coins', tx('acat.crypto')] : ['#/markets/' + CATS[a.cat], tx('acat.' + a.cat)];
  const now = Date.now() / 1000, nx = (S.earn || []).filter(e => e.id === id && Date.parse(e.d) / 1000 > now - 86400).sort((x, y) => x.d < y.d ? -1 : 1)[0], dv = (S.divs || []).filter(e => e.id === id && Date.parse(e.d) / 1000 > now - 86400)[0];
  const rows = [
    m.mcap || c.mcap ? [tx('col.mcap'), fmtV(m.mcap || c.mcap)] : 0, c.rank ? [tx('m.rank'), '#' + c.rank] : 0, a.vol ? [tx('col.vol') + ', ' + tx('p.24h'), fmtV(a.vol)] : 0,
    m.prev != null ? [tx('m.prev'), f(m.prev)] : 0, m.open != null ? [tx('m.open'), f(m.open)] : 0,
    m.pe != null ? [tx('m.pe'), nf(m.pe, 1)] : 0, m.eps != null ? [tx('m.eps'), nf(m.eps, 2)] : 0, m.dy ? [tx('m.dy'), pct(m.dy, 2)] : 0,
    m.shares ? [tx('m.shares'), nc(m.shares)] : 0, c.sup ? [tx('m.sup'), nc(c.sup)] : 0, c.max ? [tx('m.max'), nc(c.max)] : 0, c.ath ? [tx('m.ath'), px(c.ath) + (c.athd ? ', ' + dt(c.athd) : '')] : 0, c.athp != null ? [tx('m.athp'), fmtC(c.athp)] : 0,
    nx ? [tx('m.earn'), dt(nx.d)] : 0, dv ? [tx('m.div'), dt(dv.d)] : 0, m.emp ? [tx('m.emp'), nf(m.emp, 0)] : 0, a.sd ? [tx('m.sd'), pct(a.sd, 2)] : 0, a.since ? [tx('m.since'), String(new Date(a.since * 1000).getFullYear())] : 0, a.t ? [tx('col.last'), MS.when(a.t)] : 0].filter(Boolean);
  const peers = (m.sec ? MS.A.filter(x => x.cat === a.cat && x.id !== id && (S.meta[x.id] || {}).sec === m.sec).sort((x, y) => (S.meta[y.id].mcap || 0) - (S.meta[x.id].mcap || 0)) : MS.A.filter(x => x.cat === a.cat && x.id !== id && (a.cat === 'crypto' || x.reg === a.reg))).slice(0, 7);
  const cross = c.sym && ((MS.xnow('crypto.json') || {}).cross || {})[c.sym.toUpperCase()];
  const news = newsOf(a, m), dvb = a.cat === 'devise' || a.cat === 'taux';
  const html = `<div><nav class="crumb"><a href="#/${a.cat === 'crypto' ? 'crypto' : 'markets'}">${esc(tx(a.cat === 'crypto' ? 'nav.crypto' : 'nav.markets'))}</a><span aria-hidden="true">/</span><a href="${parent[0]}">${esc(parent[1])}</a>${m.sec ? `<span aria-hidden="true">/</span><span>${esc(MS.indName(m.sec === 'etf' ? 'etf-' + m.ind : m.ind) || secName(m.sec))}</span>` : ''}</nav>
    <div class="ahead" style="margin-top:12px"><div><h2>${esc(aname(a))}</h2><p class="note" style="margin-top:6px">${esc([a.code, a.ex, m.cty && MS.regionName(m.cty)].filter(Boolean).join(', '))}</p></div>
    <div><div class="px">${esc(f(a.price))}</div></div><div class="pc ${cls(a.c24)}">${esc(fmtC(a.c24))} <span class="mute" style="font-size:15px;font-weight:400">${esc(tx('p.24h'))}</span></div><div class="r">${byId(id) ? MS.starBtn(a) : ''}</div></div></div>
    <div class="duo"><div><div class="perf" role="group" aria-label="${esc(tx('period'))}">${PERS.map(([p, k]) => `<button type="button" data-k="per:${p}" aria-pressed="${String(per) === String(p)}">${esc(plab(p))}<b class="${k ? cls(a[k]) : ''}">${esc(k && a[k] != null ? fmtC(a[k]) : '—')}</b></button>`).join('')}</div><div class="ch" style="margin-top:18px"></div></div>
      <section class="card" style="padding:18px 20px"><h3 style="font-size:20px">${esc(tx('asset.key'))}</h3>${range(m.lo ?? null, m.hi ?? null, a.price, tx('m.day'), f)}${range(m.lo52 ?? null, m.hi52 ?? null, a.price, tx('m.52'), f)}<dl class="stats">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></section></div>
    ${cross && cross.length ? K.sec(tx('cx.title'), '<div class="card xt"></div>', {note:tx('cx.note')}) : ''}
    <div class="duo">${K.sec(tx('asset.news'), K.news(news, 8))}${peers.length ? K.sec(tx('asset.peers'), peers.map(MS.mkRow).join('')) : ''}</div>`;
  box.innerHTML = html;
  if (cross && cross.length) crossTable(box.querySelector('.xt'), cross);
  const el = box.querySelector('.ch');
  const draw = () => {
    const s = MS.series(a, per);
    if (!s) { el.classList.add('cht'); el.style.height = '400px'; el.innerHTML = `<div class="cht-msg">${esc(tx('chart.loading'))}</div>`; const p = per; MS.longHist(a).then(h => { if (cur !== id || !el.isConnected || p !== per) return; if (h == null) el.innerHTML = `<div class="cht-msg">${esc(tx('error'))}</div>`; else { fill(); draw(); } }); return; }
    const up = s.length > 1 && s[s.length - 1][1] >= s[0][1], taux = a.cat === 'taux';
    K.lines(el, [{pts:s, color:up ? 'var(--up)' : 'var(--down)'}], {height:innerWidth < 640 ? 260 : 400, area:1, label:aname(a), y:v => { const w = MS.cv(a, v); return nf(w, taux ? 2 : w >= 100 ? 0 : w >= 10 ? 1 : MS.parts(a.cat === 'devise' ? a : {cat:'indice'}, w).d); }, yt:v => fmtP(a, v)});
  };
  // la variation sur 90 jours vient de l'historique
  const fill = () => { const b = box.querySelector('[data-k="per:90"] b'), s = MS.series(a, 90); if (b && s && s.length > 1 && s[0][1] > 0) { const v = (s[s.length - 1][1] / s[0][1] - 1) * 100; b.textContent = fmtC(v); b.className = cls(v); } };
  draw(); if (MS.series(a, 90)) fill();
  K.on(box, (n, v, b) => { if (n !== 'per') return; per = v === 'max' ? v : +v; box.querySelectorAll('.perf button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); });
});
const crossTable = MS.crossTable = (el, xs) => { const t = xs.filter(x => x.p), md = t.filter(x => !x.x).map(x => x.p).sort((a, b) => a - b).filter((_, i, l) => i === Math.floor(l.length / 2))[0] || t[0].p; // prix peu fiables (x) : hors médiane, grisés, sans écart
  K.table('cross', el, [{k:'v', l:tx('cx.venue'), v:x => x.v, h:x => `<b>${esc(x.v)}</b> <span class="cd">${esc(x.pair || '')}</span>`}, {k:'p', l:tx('col.last'), v:x => x.p, h:x => esc(px(x.p))}, {k:'g', l:tx('cx.gap'), v:x => x.x ? null : x.p / md - 1, h:x => x.x ? '—' : esc(fmtC((x.p / md - 1) * 100))}, {k:'b', l:tx('cx.bid'), hide:1, v:x => x.bid, h:x => esc(px(x.bid))}, {k:'a', l:tx('cx.ask'), hide:1, v:x => x.ask, h:x => esc(px(x.ask))}, {k:'vol', l:tx('col.vol') + ', ' + tx('p.24h'), v:x => x.vol, h:x => esc(fmtV(x.vol))}], t, {sort:'vol', row:x => x.x ? 'class="dim"' : ''}); };
}
