// Sécurité de la page : politique de contenu (CSP) qui n'autorise que nos propres scripts
// (repérés par leur empreinte) et les seuls services dont la page a besoin.
import { createHash } from 'node:crypto';

export function withCsp(page) {
  const hashes = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => "'sha256-" + createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
  const csp = [
    "default-src 'self'",
    "script-src " + hashes.join(' '),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' https: data:",
    "connect-src 'self' https://raw.githubusercontent.com https://api.coingecko.com https://api.mymemory.translated.net",
    "object-src 'none'", "base-uri 'none'", "form-action 'none'", "upgrade-insecure-requests",
  ].join('; ');
  return page.replace('<meta charset="utf-8">', () =>
    '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n<meta name="referrer" content="strict-origin-when-cross-origin">');
}
