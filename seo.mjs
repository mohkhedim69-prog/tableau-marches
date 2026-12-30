// Référencement : vrais titres dans la page (lisibles par Google sans programme), plan du site.
export const SITE = 'https://mohkhedim69-prog.github.io/tableau-marches/';
export const LANGS9 = ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja'];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = u => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u);

// Les 30 derniers titres (anglais d'abord), au format du fil ; la page les remplace dès qu'elle charge.
export function prerender(page, data) {
  const items = (data.news || []).flatMap(g => g.items || []).filter(i => ok(i.link) && i.title);
  items.sort((a, b) => ((b.buzz || 1) > 1) - ((a.buzz || 1) > 1) || ((a.lang || 'fr') !== 'en') - ((b.lang || 'fr') !== 'en') || (b.t || 0) - (a.t || 0));
  const seen = new Set(), list = items.filter(i => !seen.has(i.title) && seen.add(i.title)).slice(0, 30);
  const html = list.map(i => `<li class="wi"><span class="tm"></span><div><h3><a href="${esc(i.link)}" target="_blank" rel="noopener noreferrer">${esc(i.title)}</a></h3><div class="meta"><b>${esc(i.src)}</b></div></div></li>`).join('');
  return page.replace('<!--__SEO__-->', () => html);
}

export function sitemap(date = new Date()) {
  const d = date.toISOString().slice(0, 10);
  const alt = LANGS9.map(l => `<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}?lang=${l}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`;
  const urls = [SITE, ...LANGS9.map(l => SITE + '?lang=' + l)].map(u => `<url><loc>${esc(u)}</loc><lastmod>${d}</lastmod><changefreq>hourly</changefreq>${alt.replace(/&/g, '&amp;')}</url>`);
  urls.push(`<url><loc>${SITE}legal.html</loc><lastmod>${d}</lastmod><changefreq>yearly</changefreq></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}
