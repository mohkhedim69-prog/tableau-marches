// Composants communs aux pages : graphique en lignes, tableau triable, sous-pages, blocs de chiffres.
{
const {esc, tx, nf, iso, fmtC, cls} = MS;
const K = MS.kit = {};
K.COL = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];

// lignes : [{name, pts:[[x, y]…], color, dash}] ; x croissant
K.lines = (box, lines, o = {}) => {
  lines = lines.map(l => l && l.pts ? {...l, pts:l.pts.filter(p => Number.isFinite(p[0]) && p[0] > -3e10)} : l).filter(l => l && l.pts && l.pts.length > 1); // point sans date : ignoré
  box.classList.add('cht'); if (o.height) box.style.height = o.height + 'px';
  if (box._ro) { box._ro.disconnect(); box._ro = null; }
  if (!lines.length) { box.innerHTML = `<div class="cht-msg">${esc(o.empty || tx('chart.nohist'))}</div>`; return; }
  const all = lines.flatMap(l => l.pts), xs = all.map(p => p[0]), ys = all.map(p => p[1]).filter(v => v != null);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys), pad = (hi - lo) * .08 || Math.abs(hi) * .02 || 1;
  let y0 = o.zero ? Math.min(0, lo) : lo - pad, y1 = hi + pad; if (lo >= 0 && y0 < 0) y0 = 0;
  // graduations rondes
  const raw = (y1 - y0) / 4, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw) || raw, T = []; for (let v = Math.ceil(y0 / st) * st; v <= y1 + st * 1e-6; v += st) T.push(+v.toFixed(10));
  const yf = o.y || (v => nf(v, st < 1 ? Math.min(6, Math.ceil(-Math.log10(st) + (String(st).includes('25') ? 1 : 0))) : 0)), xf = o.x || (t => MS.dt(t, x1 - x0 > 400 * 86400 ? {month:'short', year:'numeric'} : {day:'numeric', month:'short'}));
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
    const lab = T.map(v => iso(yf(v))), R = Math.max(34, ...lab.map(s => s.length * 6.6 + 14)), B = 26, TP = 10;
    const X = v => (v - x0) / (x1 - x0 || 1) * (W - R), Y = v => TP + (1 - (v - y0) / (y1 - y0)) * (H - TP - B);
    let s = T.map((v, i) => `<line class="gl" x1="0" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axis" x="${W - R + 8}" y="${Y(v) + 4}">${esc(lab[i])}</text>`).join('');
    const n = o.ticks ? o.ticks.length : W < 520 ? 3 : 6;
    for (let i = 0; i < n; i++) { const v = o.ticks ? o.ticks[i] : x0 + (x1 - x0) * i / (n - 1); s += `<text class="axis" x="${X(v)}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}">${esc(xf(v))}</text>`; }
    lines.forEach((l, k) => { const c = l.color || K.COL[k % 6]; let d = '', up = true; for (const p of l.pts) { if (p[1] == null) { up = true; continue; } const y = Y(p[1]).toFixed(1); d += (up ? 'M' : (l.step ? 'H' + X(p[0]).toFixed(1) + 'V' + y : 'L')) + (up || !l.step ? X(p[0]).toFixed(1) + ',' + y : ''); up = false; }
      if (o.area && lines.length === 1) s += `<path d="${d}V${Y(Math.max(y0, Math.min(0, y1)))}H${X(l.pts[0][0]).toFixed(1)}Z" fill="${c}" opacity=".1"/>`;
      s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${l.dash ? 'stroke-dasharray="5 5"' : ''}/>`;
      if (o.dots) s += l.pts.map(p => `<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="3" fill="${c}"/>`).join(''); });
    s += `<g class="hv" style="display:none"><line y1="${TP}" y2="${H - B}" stroke="var(--mute)" stroke-dasharray="3 3"/>${lines.map((l, k) => `<circle r="4.5" fill="${l.color || K.COL[k % 6]}" stroke="var(--bg)" stroke-width="2"/>`).join('')}</g>`;
    box.innerHTML = `<svg role="img" aria-label="${esc(o.label || '')}" dir="ltr">${s}</svg><div class="cht-tip" hidden></div>`;
    const svg = box.firstChild, tip = box.lastChild, hv = svg.querySelector('.hv');
    svg.onpointermove = e => { const mx = e.clientX - svg.getBoundingClientRect().left, near = lines.map(l => { let b = null; for (const p of l.pts) if (p[1] != null && (!b || Math.abs(X(p[0]) - mx) < Math.abs(X(b[0]) - mx))) b = p; return b; });
      const main = near.reduce((a, b) => !a || (b && Math.abs(X(b[0]) - mx) < Math.abs(X(a[0]) - mx)) ? b : a, null); if (!main) return; const cx = X(main[0]);
      hv.style.display = ''; hv.firstChild.setAttribute('x1', cx); hv.firstChild.setAttribute('x2', cx);
      near.forEach((p, k) => { const c = hv.children[k + 1]; c.setAttribute('cx', X(p[0])); c.setAttribute('cy', Y(p[1])); });
      tip.hidden = false; tip.innerHTML = esc((o.xt || (t => MS.dt(t)))(main[0])) + near.map((p, k) => `<br><b>${esc(iso((o.yt || yf)(p[1])))}</b>${lines.length > 1 ? ' ' + esc(lines[k].name || '') : ''}`).join('');
      const w = tip.offsetWidth; tip.style.left = Math.max(0, Math.min(W - w, cx + (cx > W / 2 ? -w - 12 : 12))) + 'px'; };
    svg.onpointerleave = () => { hv.style.display = 'none'; tip.hidden = true; };
  };
  draw(); let w = box.clientWidth; box._ro = new ResizeObserver(() => { if (box.clientWidth !== w) { w = box.clientWidth; draw(); } }); box._ro.observe(box);
};
K.legend = lines => `<div class="keyl">${lines.map((l, k) => `<span><i style="background:${l.color || K.COL[k % 6]}"></i>${esc(l.name)}</span>`).join('')}</div>`;

// tableau : cols [{k, l, v:row=>valeur de tri, h:row=>html, cls, hide}] ; l'ordre choisi est gardé d'un rafraîchissement à l'autre
const ST = {};
K.table = (id, box, cols, rows, o = {}) => {
  const s = ST[id] || (ST[id] = {k:o.sort || cols[0].k, d:o.dir || -1, n:o.max || 60});
  const draw = () => {
    const c = cols.find(x => x.k === s.k) || cols[0], list = rows.slice().sort((a, b) => { const x = c.v(a), y = c.v(b); if (x == null || x === '') return y == null || y === '' ? 0 : 1; if (y == null || y === '') return -1; return (typeof x === 'string' ? x.localeCompare(y, MS.LOC[MS.L]) : x - y) * s.d; });
    box.innerHTML = rows.length ? `<div class="tbl-box"><table class="tbl${rows.length > 40 ? ' big' : ''}"><thead><tr>${cols.map(x => `<th data-k="${x.k}" tabindex="0" class="${x.hide ? 'hide-s' : ''}${x.tx ? ' txt' : ''}" ${x.k === s.k ? `aria-sort="${s.d > 0 ? 'ascending' : 'descending'}"` : ''}>${esc(x.l)}</th>`).join('')}</tr></thead><tbody>${list.slice(0, s.n).map(r => `<tr ${o.row ? o.row(r) : ''}>${cols.map(x => `<td class="${x.tx ? 'txt ' : ''}${x.hide ? 'hide-s ' : ''}${x.cls ? x.cls(r) : ''}">${x.h(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${list.length > s.n ? `<div class="more"><button class="btn2" type="button" data-more>${esc(tx('tbl.more'))}</button></div>` : ''}` : `<p class="empty">${esc(o.empty || tx('nodata'))}</p>`;
    box.querySelectorAll('th').forEach(th => { const f = () => { const k = th.dataset.k; if (s.k === k) s.d = -s.d; else { s.k = k; const x = cols.find(q => q.k === k), v = rows.map(x.v).find(v => v != null); s.d = typeof v === 'string' ? 1 : -1; } draw(); const t = box.querySelector(`th[data-k="${k}"]`); if (t) t.focus({preventScroll:true}); }; th.onclick = f; th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } }; });
    const m = box.querySelector('[data-more]'); if (m) m.onclick = () => { s.n += 100; draw(); };
    IX.init(box);
  };
  draw();
};
K.resetTable = id => { if (ST[id]) ST[id].n = 60; };
K.chg = (k, l, hide) => ({k, l, hide, v:r => r[k], h:r => esc(fmtC(r[k])), cls:r => cls(r[k])});

// sous-pages : [['', 'Vue d'ensemble'], ['heatmap', '…']]
K.sub = (base, cur, items) => `<nav class="sub" aria-label="${esc(tx('sections'))}">${items.map(([k, l]) => `<a href="#/${base}${k ? '/' + k : ''}" ${k === cur ? 'aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</nav>`;
K.head = (t, p, r = '') => `<div class="vh"><h2>${esc(t)}</h2>${p ? `<p>${esc(p)}</p>` : ''}${r ? `<span class="vh-r">${r}</span>` : ''}</div>`;
K.sec = (t, body, o = {}) => `<section class="${o.card ? 'card' : 'open'}"><div class="ph"><h3 class="${o.card ? '' : 'sh'}">${esc(t)}</h3>${o.note ? `<span class="note">${esc(o.note)}</span>` : ''}${o.r ? `<span class="ph-r">${o.r}</span>` : ''}</div>${body}</section>`;
K.kpi = (l, v, n = '', c = '') => `<div class="kpi"><span class="l">${esc(l)}</span><span class="v ${c}">${esc(v)}</span>${n ? `<span class="n">${n}</span>` : ''}</div>`;
K.kpis = xs => `<div class="kpis">${xs.filter(Boolean).join('')}</div>`;
K.seg = (name, cur, items) => `<span class="seg" role="group">${items.map(([k, l]) => `<button type="button" data-k="${name}:${k}" aria-pressed="${String(k) === String(cur)}">${esc(l)}</button>`).join('')}</span>`;
// boutons data-k="nom:valeur" d'une page
K.on = (box, f) => { box.onclick = e => { const b = e.target.closest('[data-k]'); if (!b || !b.dataset.k.includes(':') || !box.contains(b)) return; const i = b.dataset.k.indexOf(':'); f(b.dataset.k.slice(0, i), b.dataset.k.slice(i + 1), b); }; };
// échelle de couleur des variations : vert / rouge, d'autant plus vif que le mouvement est fort
K.heat = (v, max) => { if (v == null) return 'var(--land)'; const p = Math.round(18 + 72 * Math.min(1, Math.abs(v) / max)); return `color-mix(in oklab,${v >= 0 ? 'var(--h-up)' : 'var(--h-dn)'} ${Math.abs(v) < max * .02 ? 0 : p}%,var(--land))`; };
K.news = (items, n = 6) => items.length ? `<ol class="latest mnews">${items.slice(0, n).map(i => `<li><span class="tm">${i.t ? esc(MS.hm(i.t)) : ''}</span><div><h3><a href="${MS.href(i.link)}" ${MS.EXT}>${esc(MS.ttl(i))}</a></h3><div class="meta"><b>${esc(i.src)}</b>${i.t ? `<span>${esc(MS.ago(i.t))}</span>` : ''}${MS.trBtn(i)}</div></div></li>`).join('')}</ol>` : `<p class="empty" style="padding-inline:0">${esc(tx('news.none'))}</p>`;
}
