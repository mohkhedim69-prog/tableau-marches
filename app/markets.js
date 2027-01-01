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
// ---------- carte thermique ----------
// Chaque case est une société (ou une crypto). Les surfaces sont adoucies (puissance HP) pour que les géants
// n'écrasent pas tout, et une case trop petite pour être lue rejoint la case « + n autres » de son secteur.
const HMAX = {c24:3, c7:7, c30:15, c1y:50}, HP = .74;
let hs = '', hro = null;
const coLogo = id => 'logos/co/' + id.replace(/[^A-Za-z0-9.-]/g, '_') + '.webp';
const secOf = m => m.ind === 'aero' ? 'aero' : m.sec || 'other';
const hsName = k => k === 'aero' ? MS.indName('aero') : k === 'other' ? tx('sec.other') : secName(k);
const shortName = n => n.replace(/\s*\([^)]*\)/g, '').trim();
function heatItems(M, C){
  if (hz === 'crypto') return ((C && C.coins) || []).filter(c => c.mcap > 0 && !/^(usd|dai|fdusd|tusd|pyusd)|usd$/i.test(c.sym)).filter(c => c[hp] != null && !(Math.abs(c.c24) < .3 && Math.abs(c.c7) < .5 && Math.abs(c.c30) < 1.2)) /* monnaies arrimées et fonds monétaires : rien à voir ici */.slice(0, 90)
    .map(c => ({id:c.id, n:c.sym.toUpperCase(), f:c.name, s:'crypto', raw:c.mcap, v:Math.pow(c.mcap, .5), q:c, img:c.img ? 'https://coin-images.coingecko.com/coins/images/' + c.img.replace('/small/', '/large/') : '', cap:c.mcap, vol:c.vol}));
  return MS.A.filter(a => a.cat === 'action' && (hz === 'all' || zoneOf(a) === hz)).map(a => { const m = M[a.id] || {}, raw = hz === 'americas' ? m.mcap : m.tv; /* hors Amériques, la capitalisation manque trop souvent */
    return {id:a.id, n:a.code || a.id, f:shortName(aname(a)), s:secOf(m), ind:m.ind, raw, v:raw > 0 ? Math.pow(raw, HP) : 0, q:a, img:(MS.VER.noco || []).includes(a.id) ? '' : coLogo(a.id), cap:m.mcap, vol:a.vol}; }).filter(i => i.v > 0);
}
// le plus de cases possible, toutes assez grandes pour être lues ; le reste est regroupé
function fit(xs, w, h, mw, mh){
  const ok = T => T.every(i => i.w >= mw && i.h >= mh);
  for (let k = xs.length; k > 0; k--) {
    const rest = xs.length - k, head = xs.slice(0, k), t = head.reduce((s, i) => s + i.v, 0);
    if (!rest) { const T = tiles(head, 0, 0, w, h); if (ok(T)) return T; continue; }
    const least = t * mw * mh * 1.2 / Math.max(1, w * h);
    for (const m of [1, 2.2, 4.5]) { const T = tiles([...head, {more:rest, v:Math.min(head[k - 1].v, Math.max(least * m, t * .02 * m))}], 0, 0, w, h); if (ok(T)) return T; }
  }
  return tiles([xs[0]], 0, 0, w, h);
}
// 7 couleurs franches, du rouge au vert : 0 = à peu près stable, 3 = fort mouvement
const step = (c, max) => { if (c == null || Math.abs(c) < max * .05) return 0; const k = Math.abs(c) / max; return (k < .34 ? 1 : k < .75 ? 2 : 3) * Math.sign(c); };
function tileHtml(i, max, W, H, ox, oy){
  // bords calés sur le pixel : tous les joints font exactement 1 px
  const X = Math.round(i.x), Y = Math.round(i.y), w = Math.round(i.x + i.w) - X - 1, h = Math.round(i.y + i.h) - Y - 1, pos = `left:${X}px;top:${Y}px;width:${w}px;height:${h}px`;
  if (i.more) return `<button type="button" class="t more" data-k="hs:${esc(i.s)}" aria-label="+${i.more} ${esc(tx('heat.others'))}" style="${pos}"><b>+${i.more}</b></button>`;
  const c = i.q[hp], num = /^\d/.test(i.n), t = num ? i.f : i.n;
  let f = Math.min(38, h * .2, (w - 8) / (Math.max(3, t.length) * .63)); if (f < 11) f = 11; const p = Math.max(11, f * .74), text = f * 1.15 + (h >= f * 1.15 + p * 1.15 + 4 ? p * 1.15 : 0);
  const L = Math.floor(Math.min(h * .4, w * .6, 130, h - text - 10)), logo = i.img && L >= 14;
  const cx = ox + i.x + i.w / 2, cy = oy + i.y + i.h / 2, org = (cx < W * .12 ? '0' : cx > W * .88 ? '100%' : '50%') + ' ' + (cy < H * .12 ? '0' : cy > H * .88 ? '100%' : '50%');
  const z = Math.min(1.5, Math.max(1.04, 1 + 20 / Math.min(w, h))).toFixed(2);
  return `<button type="button" class="t h${step(c, max)}" data-id="${esc(i.id)}" aria-label="${esc(i.f + ' ' + fmtC(c))}" style="${pos};--z:${z};transform-origin:${org}">${logo ? `<img class="${i.s === 'crypto' ? 'coin' : ''}" src="${esc(i.img)}" alt="" width="${L}" height="${L}" style="margin-bottom:${Math.min(9, h * .03).toFixed(1)}px" decoding="async" referrerpolicy="no-referrer">` : ''}<b style="font-size:${f.toFixed(1)}px">${esc(t)}</b>${text > f * 1.15 ? `<span style="font-size:${p.toFixed(1)}px">${esc(fmtC(c))}</span>` : ''}</button>`;
}
// solo : la carte des cryptos, ouverte depuis la page Crypto
let wasSolo = false;
async function heat(box, solo){
  if (solo) { hz = 'crypto'; hs = ''; } else if (wasSolo && hz === 'crypto') hz = 'all'; wasSolo = !!solo;
  await MS.xdata(hz === 'crypto' ? 'crypto.json' : 'stocks.json');
  if (!box.querySelector('.hm')) {
    box.innerHTML = K.head(tx('sub.heat'), ' ') + (solo ? K.sub('crypto', 'heatmap', solo) : K.sub('markets', 'heatmap', SUB())) + `<section class="hm" aria-label="${esc(tx('sub.heat'))}"><div class="hm-bar"></div><div class="chips hm-sec"></div><div class="heat" dir="ltr"></div><div class="leg"></div><div class="hm-tip" hidden></div></section>`;
    const hm = box.querySelector('.hm'), el = hm.querySelector('.heat'), tip = hm.querySelector('.hm-tip');
    el.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true); // logo absent : le nom suffit
    const hide = () => { tip.hidden = true; };
    const show = (b, x, y) => { const i = hm._by && hm._by.get(b.dataset.id); if (!i) return hide();
      if (tip.dataset.for !== i.id || tip.hidden) { tip.dataset.for = i.id; const ex = i.q.price != null ? fmtP(i.q) : i.q.p != null ? MS.px(i.q.p) : '';
        tip.innerHTML = `<div class="hd">${i.img ? `<img class="${i.s === 'crypto' ? 'coin' : ''}" src="${esc(i.img)}" alt="" referrerpolicy="no-referrer">` : ''}<div><b>${esc(i.f)}</b><span>${esc(i.n + (i.s === 'crypto' ? '' : ', ' + (MS.indName(i.ind) || hsName(i.s))))}</span></div></div><div class="pr"><b>${esc(ex)}</b></div><dl>${PERS().map(([k, l]) => `<div><dt>${esc(l)}</dt><dd class="${cls(i.q[k])}">${esc(fmtC(i.q[k]))}</dd></div>`).join('')}${i.cap ? `<div><dt>${esc(tx('col.mcap'))}</dt><dd>${esc(fmtV(i.cap))}</dd></div>` : ''}</dl>`;
        const ti = tip.querySelector('img'); if (ti) ti.onerror = () => ti.remove(); tip.hidden = false; }
      const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, x + 18 + w > innerWidth - 8 ? x - w - 18 : x + 18) + 'px'; tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, y + 18)) + 'px'; };
    el.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const b = e.target.closest('.t[data-id]'); b ? show(b, e.clientX, e.clientY) : hide(); });
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focusin', e => { const b = e.target.closest('.t[data-id]'); if (b && b.matches(':focus-visible')) { const r = b.getBoundingClientRect(); show(b, r.left + r.width / 2, r.top + r.height / 2); } });
    el.addEventListener('focusout', hide); addEventListener('scroll', hide, {passive:true});
    const full = on => { hide(); hm.classList.toggle('big', on); document.documentElement.classList.toggle('noscroll', on); if (on && hm.requestFullscreen) hm.requestFullscreen().catch(() => {}); if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); draw(); const b = hm.querySelector('.hm-full'); if (b) b.focus({preventScroll:true}); };
    const off = () => { document.removeEventListener('fullscreenchange', fsc); removeEventListener('keydown', key, true); removeEventListener('hashchange', leave); };
    const fsc = () => { if (!hm.isConnected) return off(); if (!document.fullscreenElement && hm.classList.contains('big')) full(false); };
    const key = e => { if (!hm.isConnected) return off(); if (e.key === 'Escape' && hm.classList.contains('big')) { e.preventDefault(); full(false); } };
    const leave = () => { document.documentElement.classList.remove('noscroll'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); off(); };
    document.addEventListener('fullscreenchange', fsc); addEventListener('keydown', key, true); addEventListener('hashchange', leave);
    K.on(box, async (n, v) => { hide();
      if (n === 'hfull') return full(!hm.classList.contains('big'));
      if (n === 'hz') { hz = v; hs = ''; await MS.xdata(v === 'crypto' ? 'crypto.json' : 'stocks.json'); if (!hm.isConnected) return; }
      if (n === 'hp') hp = v; if (n === 'hs') hs = hs === v ? '' : v;
      draw(true); const f = hm.querySelector(`[data-k="${n}:${CSS.escape(v)}"]`) || hm.querySelector('[data-k="hs:"]'); if (f) f.focus({preventScroll:true}); });
    let w0 = 0, rt = 0; if (hro) hro.disconnect(); hro = new ResizeObserver(() => { const w = el.clientWidth + (hm.classList.contains('big') ? innerHeight * 1e4 : 0); if (!w0) { w0 = w; return; } if (w === w0 || !el.clientWidth) return; w0 = w; clearTimeout(rt); rt = setTimeout(() => hm.isConnected && draw(), 120); }); hro.observe(hm);
    box._draw = null;
  }
  const hm = box.querySelector('.hm'), el = hm.querySelector('.heat');
  const draw = move => {
    const S = MS.xnow('stocks.json') || {}, M = S.meta || {}, crypto = hz === 'crypto', max = HMAX[hp], big = hm.classList.contains('big');
    const all = heatItems(M, MS.xnow('crypto.json')), G = new Map(); for (const i of all) { if (!G.has(i.s)) G.set(i.s, []); G.get(i.s).push(i); }
    for (const xs of G.values()) xs.sort((a, b) => b.v - a.v);
    if (hs && !G.has(hs)) hs = '';
    const tot = all.reduce((s, i) => s + i.v, 0);
    // moyenne du secteur, pondérée par la taille réelle
    const avg = xs => { const y = xs.filter(i => i.q[hp] != null), t = y.reduce((s, i) => s + i.raw, 0); return t ? y.reduce((s, i) => s + i.q[hp] * i.raw, 0) / t : null; };
    const zs = [['all', tx('mk.world')], ...Object.keys(MREG).map(z => [z, tx('region.' + z)]), ['crypto', tx('acat.crypto')]];
    box.querySelector('.vh p').textContent = tx(crypto ? 'heat.c' : hz === 'americas' ? 'heat.p' : 'heat.tv');
    hm.querySelector('.hm-bar').innerHTML = (solo ? '' : K.seg('hz', hz, zs)) + K.seg('hp', hp, PERS()) + `<button type="button" class="chip hm-full" data-k="hfull:1" aria-pressed="${big}"><svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${big ? 'M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4' : 'M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4'}"/></svg>${esc(tx(big ? 'heat.exit' : 'heat.full'))}</button>`;
    const order = [...G].map(([k, xs]) => ({k, xs, v:Math.max(tot * .03, xs.reduce((s, i) => s + i.v, 0)) /* un petit secteur reste lisible */})).sort((a, b) => b.v - a.v), sb = hm.querySelector('.hm-sec'); sb.hidden = crypto || order.length < 2;
    sb.innerHTML = `<button type="button" class="chip" data-k="hs:" aria-pressed="${!hs}">${esc(tx('sec.all'))}</button>` + order.map(s => { const a = avg(s.xs); return `<button type="button" class="chip" data-k="hs:${esc(s.k)}" aria-pressed="${hs === s.k}">${esc(hsName(s.k))}<small class="${hs === s.k ? '' : cls(a)}">${esc(fmtC(a))}</small></button>`; }).join('');
    hm.querySelector('.leg').innerHTML = `<span class="steps" dir="ltr">${[-3, -2, -1, 0, 1, 2, 3].map(k => `<i class="h${k}">${k ? (k > 0 ? '+' : '−') + String(Math.round(max * Math.abs(k) / 3)) + ' %' : '0 %'}</i>`).join('')}</span>${crypto ? '' : `<span>${esc(tx('heat.hint'))}</span>`}<span class="upd">${esc(tx('updated', {time:new Date(MS.fresh(crypto) * 1000).toLocaleTimeString(MS.L === 'ar' ? 'ar-u-nu-latn' : MS.L || undefined, {hour:'2-digit', minute:'2-digit'})}))}</span>${crypto ? '<a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer">Powered by CoinGecko</a>' : ''}`;
    if (!all.length) { el.style.height = ''; el.innerHTML = `<p class="empty">${esc(tx('nodata'))}</p>`; return; }
    const W = el.clientWidth, phone = W < 640, top = phone ? 0 : hm.querySelector('.hm-bar').offsetHeight + sb.offsetHeight;
    const H = big ? Math.max(phone ? Math.round(W * (hs || crypto ? 2.2 : 3.4)) : 320, hm.clientHeight - el.offsetTop - hm.querySelector('.leg').offsetHeight - 14) : phone ? Math.round(W * (hs || crypto ? 2.2 : 3.4)) : Math.round(Math.max(560, Math.min(innerHeight - 90, W * .56, 1100)));
    el.style.height = H + 'px'; const mw = phone ? 46 : 48, mh = phone ? 34 : 34;
    const was = hm._v && hm._v.k === hz + hp ? hm._v : null; hm._v = {k:hz + hp, m:new Map(all.map(i => [i.id, fmtC(i.q[hp])])), c:new Map(all.map(i => [i.id, i.q[hp]]))};
    hm._by = new Map(all.map(i => [i.id, i]));
    const one = crypto || hs, secs = one ? [{k:hs || 'crypto', xs:hs ? G.get(hs) : all.slice().sort((a, b) => b.v - a.v), v:1}] : order;
    const old = new Map(); if (move === true && !matchMedia('(prefers-reduced-motion:reduce)').matches) { const o = el.getBoundingClientRect(); for (const b of el.querySelectorAll('.t[data-id]')) { const r = b.getBoundingClientRect(); old.set(b.dataset.id, [r.left - o.left, r.top - o.top, r.width, r.height]); } }
    el.innerHTML = tiles(secs, 0, 0, W, H).map(s => { const t = one ? 0 : 20, w = s.w - (one ? 0 : 3), h = s.h - (one ? 0 : 3), a = one ? null : avg(s.xs);
      return `<div class="sec" style="left:${s.x.toFixed(1)}px;top:${s.y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px">${t ? `<button type="button" class="sh2" data-k="hs:${esc(s.k)}"><b>${esc(hsName(s.k))}</b><span class="${cls(a)}">${esc(fmtC(a))}</span></button>` : ''}<div class="in" style="top:${t}px">${fit(s.xs, w, h - t, mw, mh).map(i => tileHtml(i.more ? {...i, s:s.k} : i, max, W, H, s.x, s.y + t)).join('')}</div></div>`; }).join('');
    // un cours vient de changer : la case s'éclaire un instant
    if (was) for (const b of el.querySelectorAll('.t[data-id]')) { const id = b.dataset.id; if (was.m.has(id) && was.m.get(id) !== hm._v.m.get(id)) b.classList.add(hm._v.c.get(id) > was.c.get(id) ? 'tk-up' : 'tk-dn'); }
    if (old.size) { const o = el.getBoundingClientRect(); for (const b of el.querySelectorAll('.t[data-id]')) { const a = old.get(b.dataset.id), r = b.getBoundingClientRect();
      b.animate(a ? [{transformOrigin:'0 0', transform:`translate(${a[0] - r.left + o.left}px,${a[1] - r.top + o.top}px) scale(${a[2] / r.width},${a[3] / r.height})`}, {transformOrigin:'0 0', transform:'none'}] : [{opacity:0}, {opacity:1}], {duration:420, easing:'cubic-bezier(.2,.8,.2,1)'}); } }
  };
  draw();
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
MS.heat = heat;
MS.page('markets', (box, [sub = ''], soft) => { if (!soft) { q = ''; zone = 'all'; sec = ''; } return sub === 'heatmap' ? heat(box) : CAT[sub] ? list(box, sub, soft) : overview(box); });
}
