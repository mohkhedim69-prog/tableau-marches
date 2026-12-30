// Agenda : chiffres économiques, résultats d'entreprises, dividendes, introductions en Bourse, horaires des Bourses.
{
const {esc, tx, nf, fmtV, dt, flag, ttl, hm} = MS, K = MS.kit;
const SUB = () => [['', tx('cal')], ['earnings', tx('ag.earn')], ['dividends', tx('ag.divs')], ['ipo', tx('ag.ipo')], ['hours', tx('sessions')]];
MS.ptitle.agenda = ([s = '']) => s ? (SUB().find(x => x[0] === s) || [, ''])[1] : tx('cal');
let past = false, imp = 'all', cc = '', big = true;
const CF = {EUR:'EU', USD:'US', GBP:'GB', JPY:'JP', CNY:'CN', CAD:'CA', AUD:'AU', NZD:'NZ', CHF:'CH'};
const dname = t => { const d = new Date(t * 1000), k = d.toDateString(); return k === new Date().toDateString() ? tx('cal.today') : k === new Date(Date.now() + 864e5).toDateString() ? tx('cal.tomorrow') : d.toLocaleDateString(MS.LOC[MS.L], {weekday:'long', day:'numeric', month:'long'}); };
const day = d => Date.parse(d + 'T12:00:00Z') / 1000;
const byDay = (xs, key, html) => { let l = ''; return xs.map(x => { const k = key(x); let h = ''; if (k !== l) { l = k; h = `<li class="day">${esc(dname(k))}</li>`; } return h + html(x); }).join(''); };
const asset = (x, n) => x.id && MS.byId(x.id) ? `<a href="${MS.assetHref(x.id)}">${esc(MS.aname(MS.byId(x.id)))}</a>` : esc(n);
const pgs = {
  ''(box){
    const now = Date.now() / 1000, all = MS.calEv().slice().sort((a, b) => a.t - b.t), cs = [...new Set(all.map(e => e.c))].sort();
    let xs = all.filter(e => (past || e.t > now - 3 * 3600) && (imp === 'all' || e.imp === 'H') && (!cc || e.c === cc));
    const v = (l, x, b) => `<span class="v">${x ? `<small>${esc(l)}</small>${b ? `<b>${esc(x)}</b>` : esc(x)}` : ''}</span>`, sod = t => { const d = new Date(t * 1000); d.setHours(12, 0, 0, 0); return d / 1000; };
    box.innerHTML += `<div class="ag-grid"><div><div class="ph" style="padding:0 0 18px">${K.seg('imp', imp, [['all', tx('mk.all')], ['H', tx('cal.high')]])}${K.seg('past', past ? 1 : 0, [[0, tx('ag.next')], [1, tx('cal.week')]])}<span id="agcc"></span></div><ul class="cal">${byDay(xs, e => sod(e.t), e => `<li class="ev ${e.imp}${e.t < now ? ' past' : ''}"><span class="h">${esc(hm(e.t))}</span><span class="cc">${esc(e.c)}</span><span><span class="imp" role="img" aria-label="${esc(tx(e.imp === 'H' ? 'cal.high' : 'cal.med'))}"><i></i><i></i><i></i></span>${esc(ttl(e))}</span>${v(tx('cal.a'), e.a, 1)}${v(tx('cal.f'), e.f)}${v(tx('cal.p'), e.p)}</li>`) || `<li class="empty" style="padding-inline:0">${esc(tx('cal.empty'))}</li>`}</ul></div><section class="card"><div class="ph"><h3>${esc(tx('sessions'))}</h3></div>${hours()}</section></div>`;
    MS.dd(box.querySelector('#agcc'), {label:tx('currency'), value:cc, options:[{value:'', label:tx('ag.allcur')}, ...cs.map(c => ({value:c, label:c}))], onChange:x => { cc = x; MS.openPage(true); }});
    K.on(box, (n, x) => { if (n === 'imp') imp = x; if (n === 'past') past = x === '1'; MS.openPage(true); });
  },
  earnings(box, S){
    const t0 = new Date(Date.now() - (past ? 8 : 1) * 864e5).toISOString().slice(0, 10), xs = (S.earn || []).filter(e => e.d >= t0 && (!big || (e.mcap || 0) >= 2e10)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (b.mcap || 0) - (a.mcap || 0));
    box.innerHTML += `<div class="ph" style="padding:0">${K.seg('big', big ? 1 : 0, [[1, tx('ag.big')], [0, tx('mk.all')]])}${K.seg('past', past ? 1 : 0, [[0, tx('ag.next')], [1, tx('ag.week1')]])}</div><div class="card tt"></div>`;
    K.table('ern' + (past ? 'p' : ''), box.querySelector('.tt'), [{k:'d', l:tx('ag.date'), v:e => e.d, h:e => esc(dt(e.d))}, {k:'n', l:tx('ag.co'), tx:1, v:e => e.name, h:e => `${asset(e, e.name)} <span class="cd">${esc(e.sym)}${e.cty ? ' ' + flag(e.cty) : ''}</span>`}, {k:'w', l:tx('ag.when'), tx:1, hide:1, v:e => e.when, h:e => esc(e.when === 'bmo' ? tx('ag.bmo') : e.when === 'amc' ? tx('ag.amc') : '—')}, {k:'f', l:tx('ag.epsf'), v:e => e.epsF, h:e => e.epsF == null ? '—' : esc(nf(e.epsF, 2))}, {k:'a', l:tx('ag.eps'), v:e => e.eps, cls:e => e.eps != null && e.epsF != null ? (e.eps >= e.epsF ? 'up' : 'down') : '', h:e => e.eps == null ? '—' : `<b>${esc(nf(e.eps, 2))}</b>`}, {k:'m', l:tx('col.mcap'), hide:1, v:e => e.mcap, h:e => esc(fmtV(e.mcap))}], xs, {sort:'d', dir:1});
    K.on(box, (n, x) => { if (n === 'big') big = x === '1'; if (n === 'past') past = x === '1'; MS.openPage(true); });
  },
  dividends(box, S){
    const t = new Date().toISOString().slice(0, 10), xs = (S.divs || []).filter(e => e.d >= t);
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('ag.divp'))}</p><div class="card tt"></div>`;
    K.table('dvs', box.querySelector('.tt'), [{k:'d', l:tx('ag.ex'), v:e => e.d, h:e => esc(dt(e.d))}, {k:'n', l:tx('ag.co'), tx:1, v:e => e.name || e.sym, h:e => `<span class="txt">${asset(e, e.name || e.sym)}</span>`}, {k:'amt', l:tx('ag.amt'), v:e => e.amt, h:e => e.amt == null ? '—' : esc(nf(e.amt, 2) + ' ' + (MS.SYM[e.cur] || e.cur || '$'))}, {k:'pay', l:tx('ag.pay'), hide:1, v:e => e.pay, h:e => e.pay ? esc(dt(e.pay)) : '—'}], xs, {sort:'d', dir:1});
  },
  ipo(box, S){
    box.innerHTML += `<p class="note" style="max-width:75ch;font-size:15.5px">${esc(tx('ag.ipop'))}</p><div class="card tt"></div>`;
    K.table('ipo', box.querySelector('.tt'), [{k:'d', l:tx('ag.date'), v:e => e.d, h:e => e.d ? esc(dt(e.d)) : '—'}, {k:'n', l:tx('ag.co'), tx:1, v:e => e.name, h:e => `<span class="txt"><b>${esc(e.name)}</b> <span class="cd">${esc(e.sym || '')}</span></span>`}, {k:'p', l:tx('ag.price'), v:e => e.priceN ?? e.price, h:e => e.price ? esc(/^[\d.]+$/.test(e.price) ? nf(+e.price, 2) + ' $' : String(e.price).replace(/\s*-\s*/, '–') + ' $') : '—'}, {k:'v', l:tx('ag.val'), v:e => e.value, h:e => esc(fmtV(e.value))}, {k:'ex', l:tx('ag.exch'), hide:1, v:e => e.ex, h:e => esc(e.ex || '—')}], S.ipo && (S.ipo.list || S.ipo) || [], {sort:'d', dir:-1});
  },
  hours(box){ box.innerHTML += `<div class="cols2"><section class="card"><div style="height:8px"></div>${hours()}</section><p class="note" style="font-size:15.5px;max-width:60ch">${esc(tx('ag.hp'))}</p></div>`; }};
function hours(){ const now = new Date(); return `<ul class="ses">${MS.EXCH.map(([n], k) => { const s = MS.exState(k, now); return `<li class="${s.on ? 'on' : s.soon ? 'soon' : ''}"><span class="dot" aria-hidden="true"></span><span>${esc(n)}<small>${esc(s.local)}</small></span><span class="st">${esc(s.on ? tx('session.open') : s.lunch ? tx('session.lunch') : s.weekend ? tx('session.weekend') : tx('session.closed'))}<small>${esc(s.txt)}</small></span></li>`; }).join('')}<li class="on"><span class="dot" aria-hidden="true"></span><span>Crypto<small>24/7</small></span><span class="st">${esc(tx('session.open'))}</span></li></ul>`; }
MS.page('agenda', async (box, [sub = ''], soft) => {
  const k = pgs[sub] ? sub : '', S = k && k !== 'hours' ? await MS.xdata('stocks.json') || {} : {}; if (!soft) { past = false; cc = ''; }
  box.innerHTML = K.head(tx('nav.agenda'), k ? '' : tx('cal.note')) + K.sub('agenda', k, SUB());
  pgs[k](box, S);
});
}
