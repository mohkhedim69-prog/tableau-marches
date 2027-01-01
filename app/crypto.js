// Crypto : vue d'ensemble, cours, plateformes d'échange, DeFi, stablecoins, dérivés.
{
const {esc, tx, fmtC, fmtV, cls, nf, nc, pct, px, dt, byId} = MS, K = MS.kit;
const SUB = () => [['', tx('sub.overview')], ['heatmap', tx('sub.heat')], ['coins', tx('sub.coins')], ['platforms', tx('sub.venues')], ['defi', 'DeFi'], ['stablecoins', 'Stablecoins'], ['derivatives', tx('sub.deriv')]];
MS.ptitle.crypto = ([s = '']) => s ? (SUB().find(x => x[0] === s) || [, ''])[1] + ', ' + tx('nav.crypto') : tx('nav.crypto');
let coin = 'BTC', q = '';
const live = c => { const a = byId(c.id); return a ? {...c, p:a.price ?? c.p, c24:a.c24 ?? c.c24, c7:a.c7 ?? c.c7, c30:a.c30 ?? c.c30} : c; };
const coinCols = big => [{k:'rank', l:'#', v:c => -c.rank, h:c => `<div class="as"><span class="rkn">${c.rank ?? ''}</span><div><button type="button" class="nm" data-id="${esc(c.id)}">${esc(c.name)}</button><div class="cd">${esc((c.sym || '').toUpperCase())}</div></div></div>`},
  {k:'p', l:tx('col.last'), v:c => c.p, h:c => esc(px(c.p))}, ...(big ? [K.chg('c1', tx('p.1h'), 1)] : []), K.chg('c24', tx('p.24h')), K.chg('c7', tx('p.7d')), ...(big ? [K.chg('c30', tx('p.30d'), 1), K.chg('c1y', tx('p.1y'), 1)] : []),
  {k:'mcap', l:tx('col.mcap'), v:c => c.mcap, hide:!big, h:c => esc(fmtV(c.mcap))}, ...(big ? [{k:'vol', l:tx('col.vol'), hide:1, v:c => c.vol, h:c => esc(fmtV(c.vol))}, {k:'athp', l:tx('m.athp'), hide:1, v:c => c.athp, h:c => esc(fmtC(c.athp))}] : [])];
let LAB = {};
const one = (g, c) => { const a = (LAB[g] || {})[c]; return a ? a[(LAB.lang || []).indexOf(MS.L)] || a[0] : null; };
const cat = c => { const a = ((LAB.defi || {})[c]); return a ? a[(LAB.lang || []).indexOf(MS.L)] || a[0] : c; };
const pgs = {
  ''(box, C){
    const g = C.global || {}, ch = C.chain || {}, F = (C.fng || []).slice().sort((a, b) => a[0] - b[0]), fv = F.length ? F[F.length - 1][1] : null, coins = (C.coins || []).map(live);
    const mv = coins.filter(c => c.c24 != null && c.rank <= 100).sort((a, b) => b.c24 - a.c24), row = c => `<li><button type="button" class="row-btn" data-id="${esc(c.id)}"><span class="n">${esc(c.name)} <span class="cd">${esc((c.sym || '').toUpperCase())}</span></span><span class="p" style="font-weight:400">${esc(px(c.p))}</span><span class="c ${cls(c.c24)}">${esc(fmtC(c.c24))}</span></button></li>`;
    box.innerHTML += K.kpis([g.mcap && K.kpi(tx('ind.mcap'), fmtV(g.mcap), g.mcap24 != null ? `<span class="${cls(g.mcap24)}">${esc(fmtC(g.mcap24))}</span>` : ''), g.vol && K.kpi(tx('col.vol') + ', ' + tx('p.24h'), fmtV(g.vol)), g.btcd != null && K.kpi(tx('ind.btcd'), pct(g.btcd)), g.ethd != null && K.kpi(tx('cx.ethd'), pct(g.ethd)), g.stable && K.kpi('Stablecoins', fmtV(g.stable)), C.defi && C.defi.tvl && K.kpi(tx('df.tvl'), fmtV(C.defi.tvl), C.defi.tvl24 != null ? `<span class="${cls(C.defi.tvl24)}">${esc(fmtC(C.defi.tvl24))}</span>` : '')])
      + `<div class="duo">${K.sec(tx('cx.top'), '<div class="card t1"></div>', {r:`<a class="link" href="#/crypto/coins">${esc(tx('cx.all'))}</a>`})}
        <div class="side">${F.length ? K.sec(tx('ind.fng'), `<div style="display:flex;align-items:baseline;gap:12px"><b style="font:600 44px/1 var(--fig)">${nf(fv, 0)}</b><span>${esc(tx('fng.' + Math.min(4, Math.floor(fv / 20.01))))}</span></div><span class="gauge" style="display:block" aria-hidden="true"><i style="left:${fv}%"></i></span><div class="fg" style="margin-top:14px"></div><p class="note" style="margin-top:8px">Alternative.me</p>`, {note:tx('p.90d')}) : ''}
        ${K.sec(tx('movers.up'), `<ul class="mv">${mv.slice(0, 5).map(row).join('')}</ul>`)}${K.sec(tx('movers.down'), `<ul class="mv">${mv.slice(-5).reverse().map(row).join('')}</ul>`)}</div></div>`
      + (C.cats && C.cats.length ? K.sec(tx('cx.cats'), '<div class="card t2"></div>') : '')
      + (ch.height || ch.hash ? K.sec(tx('cx.chain'), K.kpis([ch.height && K.kpi(tx('ch.height'), nf(ch.height, 0)), ch.hash && K.kpi(tx('ch.hash'), nf(ch.hash, 0) + ' EH/s'), ch.fees && ch.fees.fast != null && K.kpi(tx('ind.frais'), nf(ch.fees.fast, 0) + ' sat/vB'), ch.adj && ch.adj.pct != null && K.kpi(tx('ch.adj'), fmtC(ch.adj.pct), ch.adj.date ? esc(dt(ch.adj.date)) : ''), ch.mem && ch.mem.n != null && K.kpi(tx('ch.pool'), nf(ch.mem.n, 0)), ch.halving && ch.halving.date && K.kpi(tx('ch.halv'), dt(ch.halving.date, {month:'long', year:'numeric'}), ch.halving.left ? esc(tx('ch.left', {n:nf(ch.halving.left, 0)})) : '')])) : '')
      + K.sec(tx('asset.news'), K.news(MS.allItems().filter(i => i.cat === 'crypto' && (MS.okLang(i) || MS.srcLang(i) === MS.L)).sort((a, b) => (b.t || 0) - (a.t || 0)), 8));
    K.table('cx-top', box.querySelector('.t1'), coinCols(false), coins.slice(0, 20), {sort:'rank', row:c => `data-id="${esc(c.id)}"`});
    const fg = box.querySelector('.fg'); if (fg) K.lines(fg, [{pts:F, color:'var(--c2)'}], {height:130, area:1, label:tx('ind.fng'), y:v => nf(v, 0)});
    const t2 = box.querySelector('.t2'); if (t2) K.table('cx-cats', t2, [{k:'name', l:tx('cx.cat'), v:c => c.name, h:c => `<b>${esc(c.name)}</b><div class="cd">${esc((c.top || []).map(i => (coins.find(x => x.id === i) || {}).name).filter(Boolean).join(', '))}</div>`}, {k:'mcap', l:tx('col.mcap'), v:c => c.mcap, h:c => esc(fmtV(c.mcap))}, K.chg('c24', tx('p.24h')), {k:'vol', l:tx('col.vol'), hide:1, v:c => c.vol, h:c => esc(fmtV(c.vol))}], C.cats.map(c => ({...c, name:one('cats', c.id) || c.name || c.id})), {sort:'mcap', max:12});
  },
  coins(box, C){
    box.innerHTML += `<section class="card"><div class="mk-tools" style="padding-top:18px"><div class="ix-field"><label class="ix-sr" for="cq">${esc(tx('all.search'))}</label><div class="ix-search"><input class="ix-input" type="search" id="cq" autocomplete="off" placeholder="${esc(tx('all.search'))}" value="${esc(q)}"></div></div></div><div class="t1"></div></section>`;
    const d = () => { const w = MS.norm(q); K.table('cx-coins', box.querySelector('.t1'), coinCols(true), (C.coins || []).map(live).filter(c => !w || MS.norm(c.name + ' ' + c.sym).includes(w)), {sort:'rank', row:c => `data-id="${esc(c.id)}"`, empty:tx('all.noResult', {q})}); };
    box.querySelector('#cq').oninput = e => { q = e.target.value.trim(); d(); }; d();
  },
  platforms(box, C){
    const X = C.cross || {}, ks = Object.keys(X).filter(k => X[k].length > 2); if (!X[coin]) coin = ks[0];
    const xs = (X[coin] || []).filter(x => x.p), gap = C.spread && C.spread[coin] ? C.spread[coin].pct : null; // écart entre plateformes en dollars seulement : ailleurs, le change fausse la comparaison
    box.innerHTML += (ks.length ? K.sec(tx('cx.title'), `<div style="padding-bottom:14px">${K.seg('coin', coin, ks.map(k => [k, k]))}</div><div class="card t1"></div>`, {note:gap != null ? tx('cx.spread', {v:pct(gap, 2)}) : ''}) : '') + K.sec(tx('cx.venues'), '<div class="card t2"></div>', {note:tx('cx.venues.p')});
    if (xs.length) load('asset').then(() => MS.crossTable(box.querySelector('.t1'), xs));
    K.table('cx-ven', box.querySelector('.t2'), [{k:'name', l:tx('cx.venue'), v:v => v.name, h:v => `<b>${esc(v.name)}</b>`}, {k:'vol24', l:tx('col.vol') + ', ' + tx('p.24h'), v:v => v.vol24, h:v => esc(fmtV(v.vol24))}, {k:'trust', l:tx('cx.trust'), v:v => v.trust, h:v => v.trust != null ? esc(v.trust + '/10') : '—'}, {k:'year', l:tx('cx.year'), hide:1, v:v => v.year, h:v => esc(v.year || '—')}, {k:'country', l:tx('ec.country'), hide:1, v:v => v.country, h:v => esc(v.country ? (/^[A-Z]{2}$/.test(v.country) ? MS.regionName(v.country) : v.country) : '—')}], C.venues || [], {sort:'vol24'});
    K.on(box, (n, v) => { if (n === 'coin') { coin = v; MS.openPage(true); } });
  },
  defi(box, C){
    const D = C.defi || {}, H = (D.hist || []).slice().sort((a, b) => a[0] - b[0]);
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('df.p'))}</p>` + K.kpis([D.tvl && K.kpi(tx('df.tvl'), fmtV(D.tvl), D.tvl24 != null ? `<span class="${cls(D.tvl24)}">${esc(fmtC(D.tvl24))}</span>` : ''), C.dex && C.dex.total24 && K.kpi(tx('df.dexv'), fmtV(C.dex.total24), C.dex.c1 != null ? `<span class="${cls(C.dex.c1)}">${esc(fmtC(C.dex.c1))}</span>` : ''), C.fees && C.fees.total24 && K.kpi(tx('df.fees') + ', ' + tx('p.24h'), fmtV(C.fees.total24))])
      + (H.length ? K.sec(tx('df.hist'), '<div class="ch"></div>') : '') + `<div class="cols2">${K.sec(tx('df.chains'), '<div class="card t1"></div>')}${K.sec(tx('df.protos'), '<div class="card t2"></div>')}${K.sec(tx('df.dex'), '<div class="card t3"></div>')}${K.sec(tx('df.fees'), '<div class="card t4"></div>')}</div>`;
    if (H.length) K.lines(box.querySelector('.ch'), [{pts:H}], {height:280, area:1, y:fmtV, label:tx('df.hist')});
    const nm = {k:'name', l:tx('col.name'), v:x => x.name, h:x => `<b>${esc(x.name)}</b>${x.cat ? `<div class="cd">${esc(cat(x.cat))}</div>` : ''}`}, tv = {k:'tvl', l:tx('df.tvls'), v:x => x.tvl, h:x => esc(fmtV(x.tvl))}, ls = x => Array.isArray(x) ? x : (x && (x.list || x.top || x.protocols)) || [];
    K.table('df-c', box.querySelector('.t1'), [nm, tv, K.chg('c1', tx('p.24h')), K.chg('c7', tx('p.7d'))], D.chains || [], {sort:'tvl', max:12});
    K.table('df-p', box.querySelector('.t2'), [nm, tv, K.chg('c1', tx('p.24h')), K.chg('c7', tx('p.7d'))], D.protocols || [], {sort:'tvl', max:12});
    K.table('df-x', box.querySelector('.t3'), [nm, {k:'v24', l:tx('col.vol') + ', ' + tx('p.24h'), v:x => x.v24, h:x => esc(fmtV(x.v24))}, {k:'v7', l:tx('p.7d'), v:x => x.v7, h:x => esc(fmtV(x.v7))}], ls(C.dex), {sort:'v24', max:12});
    K.table('df-f', box.querySelector('.t4'), [nm, {k:'v24', l:tx('p.24h'), v:x => x.v24, h:x => esc(fmtV(x.v24))}, {k:'v7', l:tx('p.7d'), v:x => x.v7, h:x => esc(fmtV(x.v7))}], ls(C.fees), {sort:'v24', max:12});
  },
  stablecoins(box, C){
    const S = C.stables || [], T = (C.stablesTotal || []).slice().sort((a, b) => a[0] - b[0]), tot = S.reduce((s, x) => s + (x.mcap || 0), 0);
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('st.p'))}</p>` + (T.length ? K.sec(tx('st.hist'), '<div class="ch"></div>', {note:fmtV(T[T.length - 1][1])}) : '') + `<div class="card t1"></div>`;
    if (T.length) K.lines(box.querySelector('.ch'), [{pts:T}], {height:260, area:1, y:fmtV, label:tx('st.hist')});
    K.table('st', box.querySelector('.t1'), [{k:'name', l:tx('col.name'), v:x => x.name, h:x => `<b>${esc(x.name)}</b> <span class="cd">${esc(x.sym)}</span>`}, {k:'mcap', l:tx('col.mcap'), v:x => x.mcap, h:x => esc(fmtV(x.mcap))}, {k:'sh', l:tx('st.share'), hide:1, v:x => x.mcap, h:x => esc(pct(x.mcap / tot * 100))}, {k:'p', l:tx('st.price'), v:x => x.p, h:x => x.p == null ? '—' : esc(nf(x.p, 4) + ' $')}, {k:'peg', l:tx('st.peg'), hide:1, v:x => x.peg, h:x => esc(String(x.peg || '—').replace(/^pegged/, ''))}, K.chg('c7', tx('p.7d')), K.chg('c30', tx('p.30d'), 1)], S, {sort:'mcap'});
  },
  derivatives(box, C){
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('dv.p'))}</p><div class="card t1"></div>`;
    K.table('dv', box.querySelector('.t1'), [{k:'sym', l:tx('col.asset'), v:x => x.sym, h:x => `<b>${esc(x.sym)}</b>`}, {k:'fund8h', l:tx('dv.fund'), v:x => x.fund8h, cls:x => cls(x.fund8h), h:x => x.fund8h == null ? '—' : esc(MS.iso((x.fund8h > 0 ? '+' : x.fund8h < 0 ? '−' : '') + nf(Math.abs(x.fund8h), 4) + ' %'))}, {k:'oi', l:tx('dv.oi'), v:x => x.oi, h:x => esc(fmtV(x.oi))}, {k:'basis', l:tx('dv.basis'), hide:1, v:x => x.basis, h:x => x.basis == null ? '—' : esc(pct(x.basis, 3))}], (C.deriv && (C.deriv.list || C.deriv)) || [], {sort:'oi'});
  }};
MS.page('crypto', async (box, [sub = ''], soft) => {
  if (sub === 'heatmap') { await MS.load('markets'); return MS.heat(box, SUB()); }
  const C = await MS.xdata('crypto.json'), k = pgs[sub] ? sub : ''; if (!soft) q = '';
  if (soft && k === 'coins' && document.activeElement && document.activeElement.id === 'cq') return;
  box.innerHTML = K.head(tx('nav.crypto')) + K.sub('crypto', k, SUB()); if (!C) { box.innerHTML += `<p class="empty">${esc(tx('error'))}</p>`; return; }
  const A = C.at || {}, at = A[{'':'global', coins:'coins', platforms:'cross', defi:'defi', stablecoins:'stables', derivatives:'deriv'}[k]];
  LAB = C.labels || {}; pgs[k](box, C);
  box.insertAdjacentHTML('beforeend', '<p class="note">' + (at ? esc(tx('updated', {time:MS.when(at)})) + '. ' : '') + '<a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer" style="color:inherit">Powered by CoinGecko</a></p>'); // demandé par sa licence
});
const load = MS.load;
}
