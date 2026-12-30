// Carte du monde : chaque pays prend la couleur de sa Bourse (ou d'un indicateur), la nuit avance en temps réel,
// et un point s'allume dans chaque ville dont la Bourse est ouverte.
{
const {esc, tx, aname, byId, fmtP, fmtC, cls} = MS, K = MS.kit;
// indice de référence de chaque pays (code ISO à 3 lettres)
const BY = {USA:'^GSPC',CAN:'^GSPTSE',MEX:'^MXX',BRA:'^BVSP',ARG:'^MERV',CHL:'^IPSA',GBR:'^FTSE',FRA:'^FCHI',DEU:'^GDAXI',ITA:'FTSEMIB.MI',ESP:'^IBEX',PRT:'PSI20.LS',NLD:'^AEX',BEL:'^BFX',CHE:'^SSMI',AUT:'^ATX',SWE:'^OMX',DNK:'^OMXC25',NOR:'OBX.OL',FIN:'^OMXH25',POL:'WIG20.WA',HUN:'^BUX.BD',GRC:'GD.AT',IRL:'^ISEQ',TUR:'XU100.IS',ISR:'TA35.TA',SAU:'^TASI.SR',ARE:'DFMGI.AE',QAT:'^GNRI.QA',EGY:'^CASE30',ZAF:'^J200.JO',IND:'^NSEI',PAK:'^KSE',LKA:'^CSE',CHN:'000001.SS',HKG:'^HSI',TWN:'^TWII',JPN:'^N225',KOR:'^KS11',THA:'^SET.BK',MYS:'^KLSE',SGP:'^STI',IDN:'^JKSE',PHL:'PSEI.PS',VNM:'^VNINDEX.VN',AUS:'^AXJO',NZL:'^NZ50'};
const POS = [[-74,40.7],[-46.6,-23.5],[-.1,51.5],[8.7,50.1],[72.9,19],[121.5,31.2],[114.2,22.3],[139.7,35.7],[127,37.6],[121.6,25],[151.2,-33.9],[-79.4,43.7],[28,-26.2],[29,41]];
MS.idxOf = iso3 => byId(BY[iso3]);
const ISO = {}; 'BMUBM CANCA GRLGL USAUS ABWAW ARGAR ATGAG BHSBS BLZBZ BOLBO BRABR BRBBB CHLCL COLCO CRICR CUBCU CUWCW CYMKY DMADM DOMDO ECUEC GRDGD GTMGT GUYGY HNDHN HTIHT JAMJM KNAKN LCALC MAFMF MEXMX NICNI PANPA PERPE PRIPR PRYPY SLVSV SURSR SXMSX TCATC TTOTT URYUY VCTVC VENVE VIRVI ALBAL ANDAD ARMAM AUTAT AZEAZ BELBE BGRBG BIHBA BLRBY CHECH CYPCY CZECZ DEUDE DNKDK ESPES ESTEE FINFI FRAFR FROFO GBRGB GEOGE GRCGR HRVHR HUNHU IMNIM IRLIE ISLIS ITAIT LIELI LTULT LUXLU LVALV MCOMC MDAMD MKDMK MLTMT MNEME NLDNL NORNO POLPL PRTPT ROURO RUSRU SMRSM SRBRS SVKSK SVNSI SWESE TURTR UKRUA XKXXK AREAE BHRBH DZADZ EGYEG IRNIR IRQIQ ISRIL JORJO KWTKW LBNLB LBYLY MARMA OMNOM PSEPS QATQA SAUSA SYRSY TUNTN YEMYE AGOAO BDIBI BENBJ BFABF BWABW CAFCF CIVCI CMRCM CODCD COGCG COMKM CPVCV DJIDJ ERIER ETHET GABGA GHAGH GINGN GMBGM GNBGW GNQGQ KENKE LBRLR LSOLS MDGMG MLIML MOZMZ MRTMR MUSMU MWIMW NAMNA NERNE NGANG RWARW SDNSD SENSN SLESL SOMSO SSDSS STPST SWZSZ SYCSC TCDTD TGOTG TZATZ UGAUG ZAFZA ZMBZM ZWEZW AFGAF BGDBD BRNBN BTNBT CHNCN HKGHK IDNID INDIN JPNJP KAZKZ KGZKG KHMKH KORKR LAOLA LKALK MACMO MDVMV MMRMM MNGMN MYSMY NPLNP PAKPK PHLPH PRKKP SGPSG THATH TJKTJ TKMTM TLSTL TWNTW UZBUZ VNMVN ASMAS AUSAU FJIFJ FSMFM GUMGU KIRKI MHLMH MNPMP NCLNC NRUNR NZLNZ PLWPW PNGPG PYFPF SLBSB TONTO TUVTV VUTVU WSMWS TWNTW ATFTF FLKFK NCLNC GRLGL ESHEH PRKKP'.split(' ').forEach(s => { ISO[s.slice(0, 3)] = s.slice(3); });
let W = null;
// projection Equal Earth, réglée sur la carte au chargement
const A1 = 1.340264, A2 = -.081106, A3 = .000893, A4 = .003796, M = Math.sqrt(3) / 2;
const ee = (lon, lat) => { const p = Math.asin(M * Math.sin(lat * Math.PI / 180)), p2 = p * p, p6 = p2 ** 3; return [lon * Math.PI / 180 * Math.cos(p) / (M * (A1 + 3 * A2 * p2 + p6 * (7 * A3 + 9 * A4 * p2))), p * (A1 + A2 * p2 + p6 * (A3 + A4 * p2))]; };
MS.ee = ee;
const proj = (lon, lat) => { const c = W.pj, [x, y] = ee(lon, lat); return [c.x0 + x * c.k, c.y0 - y * c.k]; };
// limite jour / nuit : point subsolaire de l'instant
function night(){
  const d = new Date(), n = (Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, h = d.getUTCHours() + d.getUTCMinutes() / 60;
  const g = 2 * Math.PI / 365 * (n - 1 + (h - 12) / 24), dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g), eq = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
  const sun = -15 * (h - 12 + eq / 60), pts = [];
  for (let k = -180; k <= 180; k += 3) { const lat = Math.atan(-Math.cos((k - sun) * Math.PI / 180) / Math.tan(dec || 1e-6)) * 180 / Math.PI, [x, y] = ee(k, Math.max(-90, Math.min(90, lat))); pts.push([W.pj.x0 + x * W.pj.k, W.pj.y0 - y * W.pj.k]); }
  // le pôle dans la nuit est au sud quand le soleil est au nord : on referme par ce bord
  const pole = dec > 0 ? -90 : 90, edge = [];
  const step = pole > 0 ? 6 : -6;
  const side = (k, from) => { const out = []; for (let a = from; pole > 0 ? a <= 90 : a >= -90; a += step) { const [x, y] = ee(k, a); out.push([W.pj.x0 + x * W.pj.k, W.pj.y0 - y * W.pj.k]); } return out; };
  const latE = Math.atan(-Math.cos((180 - sun) * Math.PI / 180) / Math.tan(dec || 1e-6)) * 180 / Math.PI;
  edge.push(...side(180, latE), ...side(-180, latE).reverse());
  return 'M' + pts.concat(edge).map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L') + 'Z';
}
MS.drawMap = async (box, val, o = {}) => {
  // val(iso3) → {v, color, html} ; o.go(iso3) → adresse
  W = W || await MS.fileOnce('world.json'); if (W && !W.pj) { const k = W.w / 2 / ee(180, 0)[0]; W.pj = {k, x0:W.w / 2, y0:ee(0, 84)[1] * k}; } if (!W) { box.innerHTML = `<p class="empty">${esc(tx('error'))}</p>`; return; }
  const y0 = W.crop ? W.crop[0] : 0, hh = W.crop ? W.crop[1] - W.crop[0] : W.h;
  let mb = box.querySelector('.map-box');
  if (!mb) { box.innerHTML = `<div class="map-box" dir="ltr"><svg viewBox="0 ${y0} ${W.w} ${hh}" role="group" aria-label="${esc(o.label || '')}">${Object.keys(W.paths).map(c => `<path class="ct" data-c="${c}" d="${W.paths[c]}"/>`).join('')}<path class="night"/><g class="exs"></g></svg><div class="map-tip" hidden></div></div>`; mb = box.firstChild; }
  const svg = mb.querySelector('svg'), tip = mb.querySelector('.map-tip'), V = {};
  svg.querySelectorAll('.ct').forEach(p => { const x = V[p.dataset.c] = val(p.dataset.c); p.style.fill = x && x.color ? x.color : ''; if (x && x.color) { p.setAttribute('tabindex', '0'); p.setAttribute('role', 'link'); p.setAttribute('aria-label', x.text || ''); } else { p.removeAttribute('tabindex'); p.removeAttribute('role'); } });
  svg.querySelector('.night').setAttribute('d', o.night ? night() : '');
  svg.querySelector('.exs').innerHTML = o.night ? POS.map(([lo, la], k) => { const [x, y] = proj(lo, la), on = MS.exState(k).on; return on ? `<circle class="ex-ring" cx="${x}" cy="${y}" r="5"/><circle class="ex-on" cx="${x}" cy="${y}" r="3.6"/>` : `<circle class="ex-off" cx="${x}" cy="${y}" r="3.2"/>`; }).join('') : '';
  const show = (p, cx, cy) => { const x = V[p.dataset.c]; if (!x || !x.html) { tip.hidden = true; return; } tip.innerHTML = x.html; tip.hidden = false; const r = mb.getBoundingClientRect(), w = tip.offsetWidth / 2 + 6; tip.style.left = Math.max(w, Math.min(r.width - w, cx - r.left)) + 'px'; const top = cy - r.top; tip.style.top = top + 'px'; tip.style.transform = top < tip.offsetHeight + 24 ? 'translate(-50%,18px)' : ''; };
  svg.onpointermove = e => { const p = e.target.closest('.ct'); if (p) show(p, e.clientX, e.clientY); else tip.hidden = true; };
  svg.onpointerleave = () => { tip.hidden = true; };
  svg.onfocusin = e => { const p = e.target.closest('.ct'); if (p) { const b = p.getBoundingClientRect(); show(p, b.left + b.width / 2, b.top + b.height / 2); } };
  svg.onfocusout = () => { tip.hidden = true; };
  const open = p => { const h = o.go && o.go(p.dataset.c); if (h) MS.go(h); };
  svg.onclick = e => { const p = e.target.closest('.ct'); if (p) open(p); };
  svg.onkeydown = e => { const p = e.target.closest('.ct'); if (p && e.key === 'Enter') open(p); };
};
MS.cname = c => ISO[c] ? MS.regionName(ISO[c]) : c;
MS.iso2 = c => ISO[c] || c;
MS.ramp = (max, u = ' %') => `<span class="ramp" dir="ltr">−${max}${u}<i style="background:linear-gradient(90deg,var(--h-dn),var(--land),var(--h-up))"></i>+${max}${u}</span>`;
MS.page('map', async box => {
  if (!box.querySelector('.wmap')) box.innerHTML = `<div class="wmap"><div><div class="mp"></div><div class="leg">${MS.ramp(2)}<span class="k"><i></i>${esc(tx('map.open'))}</span><span class="k"><i class="o"></i>${esc(tx('map.closed'))}</span></div></div><div class="ml"></div></div>`;
  const lg = box.querySelectorAll('.leg .k'); lg[0].lastChild.textContent = tx('map.open'); lg[1].lastChild.textContent = tx('map.closed');
  const seen = Object.entries(BY).map(([c, id]) => [c, byId(id)]).filter(x => x[1] && x[1].c24 != null && !x[1].stale);
  const li = seen.slice().sort((a, b) => b[1].c24 - a[1].c24), row = ([c, a]) => `<li><button type="button" class="row-btn" data-id="${esc(a.id)}"><span class="n">${esc(aname(a))}</span><span></span><span class="c ${cls(a.c24)}">${esc(fmtC(a.c24))}</span></button></li>`;
  box.querySelector('.ml').innerHTML = `<div class="ph" style="padding:0 0 4px"><h3>${esc(tx('map.best'))}</h3></div><ul class="mv">${li.slice(0, 5).map(row).join('')}</ul><div class="ph" style="padding:18px 0 4px"><h3>${esc(tx('map.worst'))}</h3></div><ul class="mv">${li.slice(-5).reverse().map(row).join('')}</ul>`;
  await MS.drawMap(box.querySelector('.mp'), c => { const a = byId(BY[c]); if (!a || a.c24 == null || a.stale) return {html:`<b>${esc(MS.cname(c))}</b>${esc(tx('map.none'))}`}; return {color:K.heat(a.c24, 2), text:`${MS.cname(c)}, ${aname(a)} ${fmtC(a.c24)}`, html:`<b>${esc(MS.cname(c))}</b>${esc(aname(a))} ${esc(fmtP(a))}<br><span class="up">${esc(fmtC(a.c24))}</span>`}; },
    {night:true, label:tx('map.h'), go:c => byId(BY[c]) ? MS.assetHref(BY[c]) : '#/country/' + c});
});
}
