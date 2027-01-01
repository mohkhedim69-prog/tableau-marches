// Recherche générale (Ctrl K) : actifs, cryptos, pays, pages et titres du jour.
{
const {esc, tx, aname, fmtP, fmtC, cls, norm} = MS;
let d = null;
const pages = () => [['#/markets', tx('nav.markets')], ['#/markets/heatmap', tx('sub.heat')], ['#/markets/stocks', tx('acat.action')], ['#/markets/etf', tx('acat.etf')], ['#/markets/fx', tx('acat.devise')], ['#/crypto', tx('nav.crypto')], ['#/crypto/heatmap', tx('sub.heat') + ', ' + tx('nav.crypto')], ['#/crypto/platforms', tx('sub.venues')], ['#/crypto/defi', 'DeFi'], ['#/crypto/stablecoins', 'Stablecoins'], ['#/economy', tx('nav.economy')], ['#/economy/central-banks', tx('sub.cb')], ['#/economy/yields', tx('sub.yields')], ['#/agenda', tx('cal')], ['#/agenda/earnings', tx('ag.earn')], ['#/agenda/ipo', tx('ag.ipo')], ['#/journal', tx('nav.journal')], ['#/news', tx('nav.news')]];
function find(q){
  const w = norm(q), out = [], sc = (n, code) => { const a = norm(n), c = norm(code || ''); return c === w ? 0 : a === w ? 0 : a.startsWith(w) ? 1 : c.startsWith(w) ? 2 : a.split(/[^\p{L}\p{N}]+/u).some(x => x.startsWith(w)) ? 3 : a.includes(w) ? 4 : 9; };
  const A = !w ? ['^GSPC','^FCHI','bitcoin','NVDA','GC=F','EURUSD=X'].map(MS.byId).filter(Boolean) : MS.A.map(a => [a, Math.min(sc(aname(a), a.code), sc(a.name, a.code))]).filter(x => x[1] < 9).sort((x, y) => x[1] - y[1]).slice(0, 8).map(x => x[0]);
  if (A.length) out.push([w ? tx('nav.markets') : tx('sr.pop'), A.map(a => ({h:MS.assetHref(a.id), n:aname(a), d:a.code + ', ' + tx('acat.' + a.cat), r:`<span>${esc(fmtP(a))}</span> <span class="${cls(a.c24)}">${esc(fmtC(a.c24))}</span>`}))]);
  if (w) {
    const C = ((MS.xnow('crypto.json') || {}).coins || []).filter(c => !MS.byId(c.id) && sc(c.name, c.sym) < 4).slice(0, 4); if (C.length) out.push([tx('nav.crypto'), C.map(c => ({h:MS.assetHref(c.id), n:c.name, d:(c.sym || '').toUpperCase(), r:`${esc(MS.px(c.p))}`}))]);
    const E = Object.entries((MS.xnow('eco.json') || {}).countries || {}).map(([i, c]) => [i, c, c.iso2 ? MS.regionName(c.iso2) : i]).filter(x => sc(x[2], x[0]) < 4).slice(0, 5); if (E.length) out.push([tx('sub.countries'), E.map(([i, c, n]) => ({h:'#/country/' + i, n:MS.flag(c.iso2) + ' ' + n, d:''}))]);
  }
  const Pg = pages().filter(p => !w || norm(p[1]).includes(w)).slice(0, w ? 5 : 8); if (Pg.length) out.push([tx('sr.pages'), Pg.map(p => ({h:p[0], n:p[1], d:''}))]);
  if (w.length > 2) { const N = MS.allItems().filter(i => norm(i.title + ' ' + MS.ttl(i)).includes(w)).sort((a, b) => (b.t || 0) - (a.t || 0)).slice(0, 6); if (N.length) out.push([tx('nav.news'), N.map(i => ({x:i.link, n:MS.ttl(i), d:i.src}))]); }
  return out;
}
MS.page('search', () => {
  if (d) return; MS.xdata('crypto.json'); MS.xdata('eco.json', 1800);
  const back = document.activeElement; let k = 0, F = [];
  d = document.createElement('div'); d.className = 'pal'; d.innerHTML = `<div class="pal-b" role="dialog" aria-modal="true" aria-label="${esc(tx('search'))}"><div class="pal-i"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><input type="text" role="combobox" aria-expanded="true" aria-controls="pal-l" aria-label="${esc(tx('search'))}" placeholder="${esc(tx('sr.ph'))}" autocomplete="off" spellcheck="false"><button type="button">${esc(tx('sr.close'))}</button></div><ul class="pal-l" id="pal-l" role="listbox"></ul></div>`;
  document.body.append(d); document.documentElement.style.overflow = 'hidden';
  const inp = d.querySelector('input'), ul = d.querySelector('ul'), close = () => { d.remove(); d = null; document.documentElement.style.overflow = ''; if (back && back.isConnected) back.focus({preventScroll:true}); };
  const mark = () => { ul.querySelectorAll('[role=option]').forEach((o, i) => { o.setAttribute('aria-selected', i === k); if (i === k) { inp.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({block:'nearest'}); } }); };
  const draw = () => { const G = find(inp.value.trim()); F = G.flatMap(g => g[1]); let n = 0; ul.innerHTML = G.map(([t, xs]) => `<li class="g" role="presentation">${esc(t)}</li>` + xs.map(x => `<li role="option" id="po${n}" data-n="${n++}"><span class="n">${esc(x.n)}</span><span class="d">${esc(x.d)}</span>${x.r ? `<span class="r">${x.r}</span>` : ''}</li>`).join('')).join('') || `<li class="empty">${esc(tx('sr.none'))}</li>`; k = 0; mark(); };
  const open = x => { if (!x) return; close(); if (x.x) window.open(x.x, '_blank', 'noopener,noreferrer'); else MS.go(x.h); };
  inp.oninput = draw; ul.onclick = e => { const o = e.target.closest('[data-n]'); if (o) open(F[+o.dataset.n]); }; ul.onpointermove = e => { const o = e.target.closest('[data-n]'); if (o && +o.dataset.n !== k) { k = +o.dataset.n; ul.querySelectorAll('[role=option]').forEach((q, i) => q.setAttribute('aria-selected', i === k)); } };
  d.onclick = e => { if (e.target === d || e.target.closest('.pal-i button')) close(); };
  d.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); k = (k + (e.key === 'ArrowDown' ? 1 : -1) + F.length) % (F.length || 1); mark(); } else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); open(F[k]); } else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === inp ? d.querySelector('.pal-i button') : inp).focus(); } };
  draw(); inp.focus(); setTimeout(() => d && inp.value === '' && draw(), 1500);
});
}
