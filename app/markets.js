// Marchés : vue d'ensemble, carte thermique, puis un tableau par famille d'actifs.
{
const {esc, tx, aname, byId, fmtP, fmtC, fmtV, cls, nc, nf, pct, secName, spark} = MS, K = MS.kit;
const REG = [['americas', ['^GSPC','^IXIC','^DJI','^RUT','^GSPTSE','^BVSP','^MXX']], ['europe', ['^STOXX50E','^FCHI','^GDAXI','^FTSE','FTSEMIB.MI','^IBEX','^SSMI']], ['asia', ['^N225','^HSI','000001.SS','^KS11','^TWII','^NSEI','^AXJO']],
  ['mea', ['^TASI.SR','DFMGI.AE','TA35.TA','XU100.IS','^J200.JO','^CASE30']], ['commo', ['GC=F','SI=F','HG=F','BZ=F','CL=F','NG=F','ZW=F']], ['fx', ['EURUSD=X','USDJPY=X','GBPUSD=X','USDCNY=X','USDCHF=X','DX-Y.NYB','^TNX']]];
const MREG = {americas:['us','latam','ca'], europe:['eu','uk'], asia:['jp','cn','asia','in'], mea:['mea']};
const zoneOf = a => { for (const z in MREG) if (MREG[z].includes(a.reg)) return z; return 'global'; };
const SUB = () => [['', tx('sub.overview')], ['heatmap', tx('sub.heat')], ['stocks', tx('acat.action')], ['indices', tx('acat.indice')], ['etf', tx('acat.etf')], ['commodities', tx('acat.matiere')], ['fx', tx('acat.devise')], ['rates', tx('acat.taux')]];
const CAT = {stocks:'action', indices:'indice', etf:'etf', commodities:'matiere', fx:'devise', rates:'taux'};
let per = 'c24', dir = 1, hz = 'all', hp = 'c24', q = '', zone = 'all', sec = '';
const PERS = () => [['c24', tx('p.24h')], ['c7', tx('p.7d')], ['c30', tx('p.30d')], ['c1y', tx('p.1y')]];
const meta = () => (MS.xnow('stocks.json') || {}).meta || {};
MS.ptitle.markets = a => (SUB().find(s => s[0] === (a[0] || '')) || [])[1] === tx('sub.overview') ? tx('nav.markets') : (SUB().find(s => s[0] === a[0]) || [, tx('nav.markets')])[1];

const regions = () => `<div class="regions">${REG.map(([r, ids]) => { const xs = ids.map(byId).filter(Boolean); if (!xs.length) return ''; const c = xs.filter(a => a.c24 != null), avg = c.reduce((s, a) => s + a.c24, 0) / (c.length || 1), eq = !!MREG[r];
  return `<div class="region"><h3>${esc(tx('region.' + r))}${eq ? `<span class="${cls(avg)}">${esc(fmtC(avg))}</span>` : ''}</h3>${xs.map(a => { const st = MS.IDX_EX[a.id] != null ? MS.exState(MS.IDX_EX[a.id]) : null; return MS.mkRow(a).replace('<span class="n">', `${st ? `<span class="st ${st.on ? 'on' : ''}" role="img" aria-label="${esc(tx(st.on ? 'session.open' : 'session.closed'))}" title="${esc(tx(st.on ? 'session.open' : 'session.closed'))}"></span>` : '<span></span>'}<span class="n">`); }).join('')}</div>`; }).join('')}</div>`;
function ranks(){
  const xs = MS.A.filter(a => a[per] != null && MS.moveOk(a) && !a.stale && a.cat !== 'taux' && (a.cat !== 'crypto' || a.mcap >= 1e9) && (dir > 0 ? a[per] > 0 : a[per] < 0)).sort((x, y) => (y[per] - x[per]) * dir).slice(0, 12);
  return `<ol class="rk">${xs.map(a => `<li><button type="button" class="row-btn" data-id="${esc(a.id)}"><span class="n">${esc(aname(a))} <span class="cd">${esc(tx('acat.' + a.cat))}</span></span><span class="c ${cls(a[per])}">${esc(fmtC(a[per]))}</span></button></li>`).join('') || `<li class="empty">—</li>`}</ol>`;
}
const secBars = S => { const xs = Object.entries(S.sectors || {}).filter(([, s]) => s && s[per] != null).sort((a, b) => b[1][per] - a[1][per]), mx = Math.max(.5, ...xs.map(([, s]) => Math.abs(s[per])));
  return `<ul class="secbars">${xs.map(([k, s]) => `<li><span>${esc(secName(k))}</span><span class="dv ${cls(s[per])}" aria-hidden="true"><i style="${s[per] >= 0 ? 'left:50%' : 'right:50%'};width:${(Math.abs(s[per]) / mx * 50).toFixed(1)}%"></i></span><span class="c ${cls(s[per])}">${esc(fmtC(s[per]))}</span></li>`).join('')}</ul>`; };
// combien d'actions montent et combien baissent, par zone
function breadth(){
  const g = [['all', MS.A.filter(a => a.cat === 'action')], ...Object.keys(MREG).map(z => [z, MS.A.filter(a => a.cat === 'action' && zoneOf(a) === z)])].filter(x => x[1].length > 4);
  return g.map(([z, xs]) => { const up = xs.filter(a => a.c24 > 0).length, dn = xs.filter(a => a.c24 < 0).length; return `<div style="padding:8px 0"><div class="meta" style="justify-content:space-between"><b>${esc(z === 'all' ? tx('mk.world') : tx('region.' + z))}</b><span><span class="up">${esc(tx('br.up', {n:up}))}</span>, <span class="down">${esc(tx('br.dn', {n:dn}))}</span></span></div><div class="brd" aria-hidden="true"><i style="flex:${up};background:var(--h-up)"></i><i style="flex:${dn};background:var(--h-dn)"></i></div></div>`; }).join('');
}
async function overview(box){
  const S = await MS.xdata('stocks.json') || {};
  box.innerHTML = K.head(tx('nav.markets'), tx('mk.p', {n:MS.A.length})) + K.sub('markets', '', SUB()) + regions()
    + `<div class="cols3">${K.sec(tx('rank'), ranks(), {r:K.seg('dir', dir, [[1, tx('movers.up')], [-1, tx('movers.down')]])})}${S.sectors ? K.sec(tx('sectors'), secBars(S), {}) : ''}${K.sec(tx('breadth'), breadth())}</div>`;
  box.querySelector('.cols3').insertAdjacentHTML('beforebegin', `<div>${K.seg('per', per, PERS())}</div>`);
  K.on(box, (n, v) => { if (n === 'per') per = v; if (n === 'dir') dir = +v; MS.openPage(true); });
}
// pavage : chaque case a une surface proportionnelle à la capitalisation (algorithme « squarified »)
function tiles(xs, x, y, w, h){
  const tot = xs.reduce((s, i) => s + i.v, 0), out = []; let r = xs.map(i => ({...i, a:i.v / tot * w * h})), row = [];
  const worst = (R, s) => { const S = R.reduce((t, i) => t + i.a, 0); return Math.max(...R.map(i => Math.max(s * s * i.a / (S * S), S * S / (s * s * i.a)))); };
  const lay = R => { const S = R.reduce((t, i) => t + i.a, 0); if (w >= h) { const c = S / h; let yy = y; for (const i of R) { const k = i.a / c; out.push({...i, x, y:yy, w:c, h:k}); yy += k; } x += c; w -= c; } else { const c = S / w; let xx = x; for (const i of R) { const k = i.a / c; out.push({...i, x:xx, y, w:k, h:c}); xx += k; } y += c; h -= c; } };
  while (r.length) { const s = Math.min(w, h), n = r[0]; if (!row.length || worst([...row, n], s) <= worst(row, s)) { row.push(n); r.shift(); } else { lay(row); row = []; } } if (row.length) lay(row);
  return out;
}
async function heat(box){
  const S = await MS.xdata('stocks.json') || {}, M = S.meta || {}, crypto = hz === 'crypto', C = crypto ? await MS.xdata('crypto.json') : null;
  const zs = [['all', tx('mk.world')], ...Object.keys(MREG).map(z => [z, tx('region.' + z)]), ['crypto', tx('acat.crypto')]];
  box.innerHTML = K.head(tx('sub.heat'), tx(crypto || hz === 'americas' ? 'heat.p' : 'heat.tv')) + K.sub('markets', 'heatmap', SUB()) + `<div><div class="ph" style="padding:0 0 14px">${K.seg('hz', hz, zs)}${K.seg('hp', hp, PERS())}</div><div class="heat" dir="ltr"></div><div class="leg">${MS.ramp ? '' : ''}<span class="ramp" dir="ltr">−${({c24:3, c7:7, c30:15, c1y:50})[hp]} %<i style="background:linear-gradient(90deg,var(--h-dn),var(--land),var(--h-up))"></i>+${({c24:3, c7:7, c30:15, c1y:50})[hp]} %</span></div></div>`;
  K.on(box, (n, v) => { if (n === 'hz') hz = v; if (n === 'hp') hp = v; MS.openPage(true); });
  const el = box.querySelector('.heat'), W = el.clientWidth, H = Math.round(W < 640 ? W * 1.7 : Math.min(760, W * .54)); el.style.height = H + 'px';
  const max = {c24:3, c7:7, c30:15, c1y:50}[hp], G = new Map(), put = (g, i) => { if (!(i.v > 0)) return; if (!G.has(g)) G.set(g, []); G.get(g).push(i); };
  if (crypto) for (const c of ((C && C.coins) || []).slice(0, 90)) { if (/^(usd|dai|fdusd|tusd|pyusd)|usd$/i.test(c.sym)) continue; put(tx('acat.crypto'), {id:c.id, n:c.sym.toUpperCase(), f:c.name, c:c[hp], v:c.mcap}); }
  else for (const a of MS.A) if (a.cat === 'action' && (hz === 'all' || zoneOf(a) === hz)) { const m = M[a.id] || {}; put(m.sec ? secName(m.sec) : tx('sec.other'), {id:a.id, n:a.code || a.id, f:aname(a), c:a[hp], v:hz === 'americas' ? m.mcap : m.tv /* hors Amériques, la capitalisation manque trop souvent */}); }
  if (!G.size) { el.style.height = ''; el.innerHTML = `<p class="empty">${esc(tx('nodata'))}</p>`; return; }
  const secs = [...G].map(([g, xs]) => ({g, xs:xs.sort((a, b) => b.v - a.v), v:xs.reduce((s, i) => s + i.v, 0)})).sort((a, b) => b.v - a.v);
  el.innerHTML = tiles(secs, 0, 0, W, H).map(s => { const t = s.h > 60 && s.w > 60 && !crypto ? 20 : 0, w = s.w - 4, h = s.h - 4; return `<div class="sec" style="left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px">${t ? `<b>${esc(s.g)}</b>` : ''}${tiles(s.xs, 0, t, w, h - t).filter(i => i.w > 3 && i.h > 3).map(i => { const f = Math.min(34, Math.max(10, Math.min(i.w / Math.max(3, i.n.length) * 1.35, i.h * .34))), ok = i.w > 26 && i.h > 17; return `<button type="button" class="t${Math.abs(i.c || 0) < max * .45 ? ' lo' : ''}" data-id="${esc(i.id)}" tabindex="${ok ? 0 : -1}" title="${esc(i.f + ' ' + fmtC(i.c))}" aria-label="${esc(i.f + ' ' + fmtC(i.c))}" style="left:${i.x.toFixed(1)}px;top:${i.y.toFixed(1)}px;width:${(i.w - 1.5).toFixed(1)}px;height:${(i.h - 1.5).toFixed(1)}px;background:${K.heat(i.c, max)}">${ok ? `<b style="font-size:${f.toFixed(0)}px">${esc(i.n)}</b>${i.h > f * 2.3 ? `<span style="font-size:${Math.max(10, f * .62).toFixed(0)}px">${esc(fmtC(i.c))}</span>` : ''}` : ''}</button>`; }).join('')}</div>`; }).join('');
}
async function list(box, sub, soft){
  const cat = CAT[sub], S = cat === 'action' || cat === 'etf' ? await MS.xdata('stocks.json') || {} : {}, M = S.meta || {}, st = cat === 'action' || cat === 'etf';
  if (!soft || !box.querySelector('.lst')) {
    const zs = ['all', ...Object.keys(MREG)].filter(z => z === 'all' || MS.A.some(a => a.cat === cat && zoneOf(a) === z));
    const secs = cat === 'action' ? [...new Set(Object.values(M).map(m => m.sec).filter(Boolean))].sort((a, b) => secName(a).localeCompare(secName(b))) : [];
    box.innerHTML = K.head(tx('acat.' + cat)) + K.sub('markets', sub, SUB()) + `<section class="card"><div class="mk-tools" style="padding-top:18px"><div class="ix-field"><label class="ix-sr" for="mq">${esc(tx('all.search'))}</label><div class="ix-search"><input class="ix-input" type="search" id="mq" autocomplete="off" placeholder="${esc(tx('all.search'))}" value="${esc(q)}"></div><p class="ix-field-msg"></p></div>${zs.length > 2 ? `<div class="chips zz"></div>` : ''}${secs.length ? '<div id="secDD"></div>' : ''}</div><div class="lst"></div></section>`;
    if (secs.length) MS.dd(box.querySelector('#secDD'), {label:tx('sectors'), value:sec, options:[{value:'', label:tx('sec.all')}, ...secs.map(s => ({value:s, label:secName(s)}))], onChange:v => { sec = v; draw(); }});
    box.querySelector('#mq').oninput = e => { q = e.target.value.trim(); draw(); };
    K.on(box, (n, v) => { if (n === 'z') { zone = v; draw(); const b = box.querySelector(`[data-k="z:${v}"]`); if (b) b.focus(); } });
    box._zs = zs;
  }
  const draw = () => {
    const zz = box.querySelector('.zz'); if (zz) zz.innerHTML = box._zs.map(z => `<button type="button" class="chip" data-k="z:${z}" aria-pressed="${zone === z}">${esc(z === 'all' ? tx('mk.all') : tx('region.' + z))}</button>`).join('');
    const w = MS.norm(q), rows = MS.A.filter(a => a.cat === cat && (!zz || zone === 'all' || zoneOf(a) === zone) && (!sec || cat !== 'action' || (M[a.id] || {}).sec === sec) && (!w || MS.norm(a.name + ' ' + aname(a) + ' ' + a.code).includes(w)));
    const m = a => M[a.id] || {};
    K.table('mk-' + cat, box.querySelector('.lst'), [
      {k:'name', l:tx('col.asset'), v:a => aname(a), h:a => `<div class="as">${MS.starBtn(a)}<div><button type="button" class="nm" data-id="${esc(a.id)}">${esc(aname(a))}</button><div class="cd">${esc(a.code)}${m(a).sec ? ', ' + esc(secName(m(a).sec)) : a.ex ? ', ' + esc(a.ex) : ''}</div></div></div>`},
      {k:'price', l:tx('col.last'), v:a => MS.cv(a), h:a => esc(fmtP(a))}, K.chg('c24', tx('p.24h')), K.chg('c7', tx('p.7d')), K.chg('c30', tx('p.30d'), 1), K.chg('c1y', tx('p.1y'), 1),
      {k:'sp', l:tx('col.trend'), hide:1, v:a => a.c30, h:a => spark(a)},
      ...(cat === 'action' && S.meta ? [{k:'mcap', l:tx('col.mcap'), hide:1, v:a => m(a).mcap, h:a => esc(fmtV(m(a).mcap))}, {k:'pe', l:tx('m.pe'), hide:1, v:a => m(a).pe, h:a => m(a).pe == null ? '—' : esc(nf(m(a).pe, 1))}, {k:'dy', l:tx('m.dy'), hide:1, v:a => m(a).dy, h:a => m(a).dy ? esc(pct(m(a).dy, 1)) : '—'}] : st || cat === 'matiere' ? [{k:'vol', l:tx('col.vol'), hide:1, v:a => a.vol, h:a => esc(fmtV(a.vol))}] : [])],
      rows, {sort: cat === 'action' && S.meta ? 'mcap' : cat === 'indice' ? 'c24' : 'name', dir: cat === 'action' || cat === 'indice' ? -1 : 1, empty:tx('all.noResult', {q}), row:a => `data-id="${esc(a.id)}"`});
  };
  draw();
}
MS.page('markets', (box, [sub = ''], soft) => { if (!soft) { q = ''; zone = 'all'; sec = ''; } return sub === 'heatmap' ? heat(box) : CAT[sub] ? list(box, sub, soft) : overview(box); });
}
