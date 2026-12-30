// Économie : carte du monde par indicateur, tableau des pays, banques centrales, courbes de taux, États-Unis et zone euro. Et la fiche de chaque pays.
{
const {esc, tx, fmtC, fmtV, cls, nf, nc, pct, dt, flag, regionName} = MS, K = MS.kit;
const SUB = () => [['', tx('sub.map')], ['countries', tx('sub.countries')], ['central-banks', tx('sub.cb')], ['yields', tx('sub.yields')], ['indicators', tx('sub.ind')]];
MS.ptitle.economy = ([s = '']) => s ? (SUB().find(x => x[0] === s) || [, ''])[1] : tx('nav.economy');
const val = (c, k) => c && c[k] && c[k].v != null ? c[k].v : null;
// indicateurs : clé, format, bornes de couleur, sens (1 : plus haut = vert ; -1 : plus haut = rouge ; 0 : neutre)
const IND = {growth:[-2, 6, 1], infl:[0, 10, -1], unemp:[2, 15, -1], debt:[20, 130, -1], rate:[0, 12, 0], ca:[-8, 8, 1], gdppc:[1000, 70000, 0], gdp:[1e10, 5e12, 0], pop:[1e6, 3e8, 0]};
const fI = (k, v) => v == null ? '—' : k === 'gdp' ? fmtV(v) : k === 'gdppc' ? fmtV(v) : k === 'pop' ? nc(v) : pct(v, k === 'rate' ? 2 : 1);
let ind = 'growth', zone = 'all', q = '';
const color = (k, v) => { if (v == null) return ''; const [a, b, s] = IND[k], lg = k === 'gdp' || k === 'gdppc' || k === 'pop', t = Math.max(0, Math.min(1, lg ? (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a)) : (v - a) / (b - a)));
  if (!s) return `color-mix(in oklab,var(--c1) ${Math.round(12 + t * 80)}%,var(--land))`; const u = (s > 0 ? t : 1 - t) * 2 - 1; return `color-mix(in oklab,${u >= 0 ? 'var(--h-up)' : 'var(--h-dn)'} ${Math.round(Math.abs(u) * 85)}%,var(--land))`; };
const yr = x => x && x.y ? ` <span class="cd">${esc(x.y)}${x.f ? ' ' + esc(tx('ec.f')) : ''}</span>` : '';
const nameOf = (i, c) => c && c.iso2 ? regionName(c.iso2) : i;
const list = E => Object.entries(E.countries || {}).map(([i, c]) => ({i, n:nameOf(i, c), c}));
const NAF = 'DZA MAR TUN LBY EGY SDN MRT DJI SOM', zoneOf = x => NAF.includes(x.i) ? 'africa' : {na:'americas', latam:'americas', eu:'europe', mena:'mideast', ssa:'africa', asia:'asia', oce:'oceania'}[x.c.reg] || '';
// la Fed fixe une fourchette : on montre les deux bornes
const cbRate = b => b.lo != null && b.hi != null && b.lo !== b.hi ? pct(b.lo, 2) + ' – ' + pct(b.hi, 2) : pct(b.rate, 2);
const pgs = {
  async ''(box, E){
    const L = list(E), [a, b, s] = IND[ind], big = L.filter(x => val(x.c, ind) != null).sort((x, y) => val(y.c, ind) - val(x.c, ind)), top = big.filter(x => (x.c.gdp || {}).v > 2e11), row = x => `<li><button type="button" class="row-btn" data-go="#/country/${x.i}"><span class="n">${flag(x.c.iso2)} ${esc(x.n)}</span><span></span><span class="c">${esc(fI(ind, val(x.c, ind)))}</span></button></li>`;
    if (!box.querySelector('.eco1')) box.innerHTML += `<div class="eco1"><div class="sg" style="padding-bottom:16px"></div><div class="wmap"><div><div class="mp"></div><div class="leg lg"></div></div><div class="ml"></div></div></div><div class="big5"></div>`;
    box.querySelector('.sg').innerHTML = K.seg('ind', ind, Object.keys(IND).map(k => [k, tx('ec.' + k)]));
    box.querySelector('.lg').innerHTML = `<span class="ramp" dir="ltr">${esc(fI(ind, a))}<i style="background:linear-gradient(90deg,${color(ind, a)},${color(ind, (a + b) / 2)},${color(ind, b)})"></i>${esc(fI(ind, b))}</span><span>${esc(tx('ec.d.' + ind))}</span>`;
    box.querySelector('.ml').innerHTML = `<div class="ph" style="padding:0 0 4px"><h3>${esc(tx('ec.high'))}</h3></div><ul class="mv">${top.slice(0, 6).map(row).join('')}</ul><div class="ph" style="padding:18px 0 4px"><h3>${esc(tx('ec.low'))}</h3></div><ul class="mv">${top.slice(-6).reverse().map(row).join('')}</ul><p class="note" style="padding-top:8px">${esc(tx('ec.bigonly'))}</p>`;
    const C = E.countries || {};
    await MS.drawMap(box.querySelector('.mp'), i => { const c = C[i], v = val(c, ind), n = c ? nameOf(i, c) : MS.cname(i); return {color:v == null ? '' : color(ind, v), text:n + ', ' + fI(ind, v), html:`<b>${esc(n)}</b>${esc(tx('ec.' + ind))} ${esc(fI(ind, v))}${c && c[ind] && c[ind].y ? ` (${esc(c[ind].y)})` : ''}`}; }, {label:tx('ec.' + ind), go:i => C[i] ? '#/country/' + i : ''});
    const g = L.filter(x => (x.c.gdp || {}).v).sort((x, y) => y.c.gdp.v - x.c.gdp.v).slice(0, 12);
    box.querySelector('.big5').innerHTML = K.sec(tx('ec.biggest'), '<div class="card tt"></div>', {r:`<a class="link" href="#/economy/countries">${esc(tx('ec.all'))}</a>`});
    table(box.querySelector('.tt'), g, 'ec-top');
    K.on(box, (n, v) => { if (n === 'ind') { ind = v; MS.openPage(true); } });
  },
  countries(box, E){
    const L = list(E), zs = ['all', 'europe', 'americas', 'asia', 'mideast', 'africa', 'oceania'];
    box.innerHTML += `<section class="card"><div class="mk-tools" style="padding-top:18px"><div class="ix-field"><label class="ix-sr" for="eq">${esc(tx('ec.search'))}</label><div class="ix-search"><input class="ix-input" type="search" id="eq" autocomplete="off" placeholder="${esc(tx('ec.search'))}" value="${esc(q)}"></div></div><div class="chips zz"></div></div><div class="tt"></div></section>`;
    const d = () => { const w = MS.norm(q); box.querySelector('.zz').innerHTML = zs.map(z => `<button type="button" class="chip" data-k="z:${z}" aria-pressed="${zone === z}">${esc(z === 'all' ? tx('mk.world') : tx('zone.' + z))}</button>`).join('');
      table(box.querySelector('.tt'), L.filter(x => (zone === 'all' || zoneOf(x) === zone) && (!w || MS.norm(x.n + ' ' + x.i).includes(w))), 'ec-all'); };
    box.querySelector('#eq').oninput = e => { q = e.target.value.trim(); d(); }; K.on(box, (n, v) => { if (n === 'z') { zone = v; d(); const b = box.querySelector(`[data-k="z:${v}"]`); if (b) b.focus(); } }); d();
  },
  'central-banks'(box, E){
    const B = (E.cb && (E.cb.list || E.cb)) || [];
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('cb.p'))}</p><div class="card tt"></div>` + K.sec(tx('cb.news'), K.news(MS.allItems().filter(i => i.cat === 'banques').sort((a, b) => (b.t || 0) - (a.t || 0)), 8));
    const nm = b => b.iso2 === 'EU' ? tx('ec.ea') : regionName(b.iso2);
    K.table('cb', box.querySelector('.tt'), [{k:'n', l:tx('ec.country'), v:nm, h:b => `<b>${flag(b.iso2)} ${esc(nm(b))}</b><div class="cd">${esc(b.bank)}</div>`}, {k:'rate', l:tx('ec.rate'), v:b => b.rate, h:b => `<b>${esc(cbRate(b))}</b>`}, {k:'chg', l:tx('cb.last'), v:b => b.prev == null || !b.date ? null : b.rate - b.prev , h:b => b.prev == null || !b.date ? '—' : esc(tx('cb.pts', {v:MS.iso((b.rate > b.prev ? '+' : b.rate < b.prev ? '−' : '') + nf(Math.abs(b.rate - b.prev), 2))}))}, {k:'date', l:tx('cb.since'), hide:1, v:b => b.date, h:b => b.date ? esc(dt(b.date)) : '—'}, {k:'next', l:tx('cb.next'), hide:1, v:b => b.next, h:b => b.next ? esc(dt(b.next)) : '—'}], B, {sort:'n', dir:1});
  },
  yields(box, E){
    const C = E.curves || {}, ks = Object.keys(C).filter(k => C[k] && C[k].pts), tick = [1, 24, 60, 120, 240, 360], m = v => v < 12 ? tx('yl.m', {n:v}) : tx('yl.y', {n:v / 12}), X = v => Math.sqrt(v), nm = k => k === 'EU' || k === 'EA' ? tx('ec.ea') : regionName(k === 'UK' ? 'GB' : k);
    const y10 = E.y10 ? (Array.isArray(E.y10) ? E.y10 : Object.entries(E.y10).filter(([k]) => k !== 'at').map(([k, v]) => ({iso2:MS.iso2(k), ...(typeof v === 'object' ? v : {v})}))) : [];
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('yl.p'))}</p><div class="cols2">${ks.map(k => K.sec(nm(k), `<div class="ch" data-c="${k}"></div><div style="padding-top:10px">${K.legend(lines(C[k]))}</div>`, {note:C[k].date ? dt(C[k].date) : ''})).join('')}</div>${y10.length ? K.sec(tx('yl.10'), '<div class="card tt"></div>') : ''}`;
    function lines(c){ return [{name:c.date ? dt(c.date) : tx('cal.today'), pts:c.pts}, c.prev && {name:tx('yl.1m'), pts:c.prev.pts || c.prev, color:'var(--c2)'}, c.y1 && {name:tx('yl.1y'), pts:c.y1.pts || c.y1, color:'var(--c6)', dash:1}].filter(Boolean); }
    box.querySelectorAll('.ch').forEach(el => K.lines(el, lines(C[el.dataset.c]).map(l => ({...l, pts:l.pts.map(p => [X(p[0]), p[1]])})), {height:260, x:v => m(Math.round(v * v)), xt:v => m(Math.round(v * v)), ticks:tick.map(X).filter(v => v * v <= Math.max(...C[el.dataset.c].pts.map(p => p[0])) + 1 && v * v >= Math.min(...C[el.dataset.c].pts.map(p => p[0])) - 1), y:v => nf(v, 1) + ' %', yt:v => pct(v, 2)}));
    if (y10.length) K.table('y10', box.querySelector('.tt'), [{k:'n', l:tx('ec.country'), v:x => nm(x.iso2), h:x => `<b>${flag(x.iso2)} ${esc(nm(x.iso2))}</b>`}, {k:'v', l:tx('yl.10s'), v:x => x.v, h:x => esc(pct(x.v, 2))}, {k:'d', l:tx('ag.date'), hide:1, v:x => x.d, h:x => esc(x.d ? String(x.d).length === 7 ? dt(x.d + '-01', {month:'long', year:'numeric'}) : dt(x.d) : '—')}], y10, {sort:'v'});
  },
  indicators(box, E){
    const blk = (t, xs) => !xs || !xs.length ? '' : K.sec(t, `<div class="cols3">${xs.map((x, i) => `<div><div class="kpi" style="border:0;padding:0 0 8px"><span class="l">${esc(MS.has('us.' + x.id) ? tx('us.' + x.id) : typeof x.label === 'object' ? x.label[MS.L] || x.label.en : x.label)}</span><span class="v">${esc(fU(x, x.v))}</span><span class="n">${esc(x.d ? per(x.d) : '')}${x.p != null ? ', ' + esc(tx('cal.p')) + ' ' + esc(fU(x, x.p)) : ''}</span></div><div class="ch" data-s="${t}|${i}"></div></div>`).join('')}</div>`);
    const tm = d => Date.parse(/Q/.test(d) ? d.slice(0, 5) + String(d.slice(-1) * 3 - 1).padStart(2, '0') + '-15' : d.length === 7 ? d + '-15' : d) / 1000, U1 = x => x.unit === 'k' ? 1000 : 1;
    const per = d => /Q/.test(d) ? 'Q' + d.slice(-1) + ' ' + d.slice(0, 4) : /^\d{4}-\d\d$/.test(d) ? dt(d + '-15', {month:'long', year:'numeric'}) : dt(d), fU = (x, v) => v == null ? '—' : /%/.test(x.unit || '') ? pct(v, 2) : nc(v * U1(x), 1);
    const U = (E.usa && (E.usa.list || E.usa)) || [], A = (E.ea && (E.ea.list || E.ea)) || [], S = {[regionName('US')]:U, [tx('ec.ea')]:A};
    box.innerHTML += Object.entries(S).map(([t, x]) => blk(t, x)).join('') || `<p class="empty">${esc(tx('nodata'))}</p>`;
    box.querySelectorAll('.ch').forEach(el => { const [t, i] = el.dataset.s.split('|'), x = S[t][i]; K.lines(el, [{pts:(x.s || []).map(p => [tm(p[0]), p[1]])}], {height:150, y:v => nc(v * U1(x), 1), yt:v => fU(x, v)}); });
  }};
function table(el, xs, id){
  const c = (k, hide) => ({k, l:tx('ec.' + k), hide, v:x => val(x.c, k), h:x => esc(fI(k, val(x.c, k)))});
  K.table(id, el, [{k:'n', l:tx('ec.country'), v:x => x.n, h:x => `<a href="#/country/${x.i}">${flag(x.c.iso2)} ${esc(x.n)}</a>`}, c('gdp'), c('growth'), c('infl'), c('unemp', 1), c('rate', 1), c('debt', 1), c('ca', 1), c('gdppc', 1), c('pop', 1)], xs, {sort:'gdp', row:x => `data-go="#/country/${x.i}"`});
}
MS.page('economy', async (box, [sub = ''], soft) => {
  const E = await MS.xdata('eco.json', 1800), k = pgs[sub] ? sub : ''; if (soft && (k !== '' || !box.querySelector('.eco1'))) { if ((k === 'countries' || k === 'central-banks') && box._l === MS.L + MS.CUR && E) return; } if (!soft) { q = ''; zone = 'all'; }
  if (!(soft && k === '' && box.querySelector('.eco1'))) box.innerHTML = K.head(tx('nav.economy'), k ? '' : tx('ec.p')) + K.sub('economy', k, SUB());
  if (!E) { box.innerHTML += `<p class="empty">${esc(tx('error'))}</p>`; return; }
  box._l = MS.L + MS.CUR; await pgs[k](box, E);
});

// ---------- fiche d'un pays ----------
MS.ptitle.country = ([i]) => { const E = MS.xnow('eco.json'), c = E && E.countries && E.countries[i]; return c ? nameOf(i, c) : tx('nav.economy'); };
MS.page('country', async (box, [i], soft) => {
  if (soft && box._i === i && box._l === MS.L + MS.CUR) return;
  const E = await MS.xdata('eco.json', 1800); if (!E) { box.innerHTML = `<p class="empty">${esc(tx('error'))}</p>`; return; } box._i = i; box._l = MS.L + MS.CUR;
  const c = E && E.countries && E.countries[i]; if (!c) { box.innerHTML = K.head(tx('asset.none')) + `<p><a class="link" href="#/economy">${esc(tx('nav.economy'))}</a></p>`; return; }
  await MS.load('map');
  const n = nameOf(i, c), idx = MS.idxOf(i), L = list(E).filter(x => (x.c.gdp || {}).v).sort((a, b) => b.c.gdp.v - a.c.gdp.v), rk = L.findIndex(x => x.i === i) + 1;
  const nb = L.filter(x => x.i !== i && zoneOf(x) === zoneOf({i, c})).slice(0, 8), B = ((E.cb && (E.cb.list || E.cb)) || []).find(b => b.iso2 === c.iso2) , cur = c.cur, fxA = cur && (MS.byId('USD' + cur + '=X') || MS.byId(cur + 'USD=X'));
  let curN = cur; try { curN = new Intl.DisplayNames([MS.LOC[MS.L]], {type:'currency'}).of(cur); } catch {}
  const k = id => val(c, id) == null ? '' : K.kpi(tx('ec.' + id), fI(id, val(c, id)), `${c[id].y ? esc(c[id].y) + (c[id].f ? ' ' + esc(tx('ec.f')) : '') : c[id].d ? esc(dt(c[id].d)) : ''}${c[id].n != null ? `<br>${c[id].y + 1}: ${esc(fI(id, c[id].n))}` : ''}`);
  const nw = MS.allItems().filter(x => [n, c.iso2 && new Intl.DisplayNames(['en'], {type:'region'}).of(c.iso2)].filter(Boolean).some(w => new RegExp('(^|[^\\p{L}])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'iu').test(x.title)) && (MS.okLang(x) || MS.srcLang(x) === MS.L)).sort((a, b) => (b.t || 0) - (a.t || 0));
  box.innerHTML = `<div><nav class="crumb"><a href="#/economy">${esc(tx('nav.economy'))}</a><span aria-hidden="true">/</span><a href="#/economy/countries">${esc(tx('sub.countries'))}</a></nav><div class="ahead" style="margin-top:12px"><span class="flag" aria-hidden="true">${flag(c.iso2)}</span><div><h2>${esc(n)}</h2><p class="note" style="margin-top:6px">${esc(rk ? tx('ec.nth', {n:rk}) : '')}${cur ? (rk ? ', ' : '') + esc(curN) : ''}</p></div></div></div>
    ${K.kpis(['gdp', 'growth', 'infl', 'unemp', 'rate', 'debt', 'ca', 'gdppc', 'pop'].map(x => k(x)))}
    <div class="duo"><div><div class="cols2 cc"></div></div><div class="side">${idx || fxA ? K.sec(tx('nav.markets'), [idx, fxA].filter(Boolean).map(MS.mkRow).join('')) : ''}${B ? K.sec(tx('sub.cb'), `<dl class="stats"><div><dt>${esc(B.bank)}</dt><dd>${esc(cbRate(B))}</dd></div>${B.next ? `<div><dt>${esc(tx('cb.next'))}</dt><dd>${esc(dt(B.next))}</dd></div>` : ''}</dl>`) : ''}${nb.length ? K.sec(tx('ec.near'), `<ul class="mv">${nb.map(x => `<li><button type="button" class="row-btn" data-go="#/country/${x.i}"><span class="n">${flag(x.c.iso2)} ${esc(x.n)}</span><span></span><span class="c">${esc(fmtV(x.c.gdp.v))}</span></button></li>`).join('')}</ul>`) : ''}</div></div>
    ${nw.length ? K.sec(tx('asset.news'), K.news(nw, 6)) : ''}`;
  const s = await MS.xdata('eco/' + i + '.json', 7200), cc = box.querySelector('.cc'); if (!cc || !cc.isConnected || box._i !== i) return;
  const t = d => typeof d === 'number' ? Date.UTC(d, 6, 1) / 1000 : Date.parse(String(d).length === 7 ? d + '-15' : d) / 1000, G = s ? [['infl_m', 'infl', 0], ['growth', 'growth', 1], s.infl_m && s.infl_m.length > 5 ? null : ['infl', 'infl', 0], ['rate', 'rate', 0, 1], ['unemp', 'unemp', 0], ['debt', 'debt', 0], ['gdp', 'gdp', 0]].filter(g => g && s[g[0]] && s[g[0]].length > 2) : [];
  cc.innerHTML = G.map(([a, b]) => `<section class="open"><div class="ph"><h3>${esc(tx('ec.' + b))}</h3></div><div class="ch" data-s="${a}"></div></section>`).join('') || `<p class="note">${esc(tx('nodata'))}</p>`;
  G.forEach(([a, b, z, st]) => { const pts = s[a].map(p => [t(p[0]), p[1]]); if (st && pts.length) pts.push([Date.now() / 1000, pts[pts.length - 1][1]]); K.lines(cc.querySelector(`[data-s="${a}"]`), [{pts, step:st}], {height:200, zero:z || a === 'unemp', y:b === 'gdp' ? fmtV : v => nf(v, Math.abs(v) < 10 ? 1 : 0) + ' %', yt:v => fI(b, v), xt:v => dt(v, a === 'infl_m' ? {month:'long', year:'numeric'} : st ? undefined : {year:'numeric'}), x:v => dt(v, {year:'numeric'}), label:tx('ec.' + b)}); });
});
}
