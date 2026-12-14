// Traduction des titres et posts via le point d'accès gratuit de Google (sans clé).
// Les textes sont regroupés par langue source et par langue cible, joints par "\n"
// dans un seul POST, puis redécoupés ligne par ligne. Ne lève jamais d'exception.

export const LANGS = ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja'];

const URL_BASE = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t';
const MAX_BATCH = 4500; // caractères par requête
const MAX_OUT = 400;
const gcode = (c) => (c === 'zh' ? 'zh-CN' : c);
// 'en-US' → 'en' ; undefined → '' (détection automatique)
const norm = (l) => String(l || '').toLowerCase().split(/[-_]/)[0];
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Nettoie une traduction : espaces, longueur max, rejet si vide ou identique à l'original
function tidy(t, orig) {
  t = clean(t);
  if (t.length > MAX_OUT) t = t.slice(0, MAX_OUT - 1).trimEnd() + '…';
  return t && t !== clean(orig) ? t : null;
}

export async function translateAll(entries, opts = {}) {
  const { concurrency = 3, budgetMs = 90000, maxRequests = 90, log = console.log } = opts;
  const t0 = Date.now();
  const out = new Map();
  const st = { requests: 0, cached: 0, wanted: 0, done: 0, failed: 0 };
  // Google bloque (page « sorry ») quand on lui en demande trop : au premier refus on arrête tout,
  // les textes manquants seront demandés au passage suivant (ou traduits par la page elle-même).
  let blocked = false;
  const late = () => blocked || st.requests >= maxRequests || Date.now() - t0 > budgetMs;

  // Une requête HTTP, 1 nouvel essai avec attente sur 429/5xx/erreur réseau
  async function call(sl, tl, q) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (late()) return null;
      st.requests++;
      try {
        const r = await fetch(`${URL_BASE}&sl=${sl ? gcode(sl) : 'auto'}&tl=${gcode(tl)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: new URLSearchParams({ q }),
          signal: AbortSignal.timeout(15000),
        });
        if (r.redirected || r.status === 429 || r.status === 403) { blocked = true; return null; }
        if (r.ok) {
          const data = await r.json();
          if (!Array.isArray(data?.[0])) return null;
          return { text: data[0].map((s) => (s && s[0]) || '').join(''), src: norm(data[2]) };
        }
        if (r.status !== 429 && r.status < 500) return null;
      } catch { /* délai dépassé ou réseau : on réessaie une fois */ }
      if (attempt === 0) await sleep(1500 + Math.random() * 1000);
    }
    return null;
  }

  // File d'attente parallèle limitée, sans exception
  async function pool(jobs, fn) {
    let next = 0;
    const worker = async () => {
      while (next < jobs.length && !late()) {
        try { await fn(jobs[next++]); } catch { /* jamais d'exception */ }
      }
    };
    try { await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker)); } catch {}
  }

  const put = (key, tl, t, orig) => {
    const v = tidy(t, orig);
    if (v) { out.get(key)[tl] = v; st.done++; return true; }
    return false;
  };

  // Un lot : un seul POST, sinon repli texte par texte si le découpage ne colle pas
  async function runBatch({ sl, tl, items }) {
    let lines = null, res0Failed = false;
    if (items.length > 1) {
      const res = await call(sl, tl, items.map((i) => i.text).join('\n'));
      res0Failed = res == null;
      lines = res == null ? null : res.text.split('\n');
      if (lines && lines.length !== items.length) lines = null;
      if (res == null && late()) return;
    }
    for (let k = 0; k < items.length; k++) {
      const { key, text } = items[k];
      let ok = lines ? put(key, tl, lines[k], text) : false;
      // Repli individuel : lot échoué/mal découpé, ou ligne non traduite d'un lot « auto »
      // (en détection auto, Google applique une seule langue source à tout le lot)
      if (!ok && !late() && (lines ? !sl : items.length === 1 || res0Failed === false)) ok = put(key, tl, (await call(sl, tl, text))?.text, text);
      if (!ok) st.failed++;
    }
  }

  // Langue source inconnue : détection texte par texte (une requête vers l'anglais,
  // dont la traduction est gardée), car un lot « auto » suppose une seule langue
  const list = (entries || []).filter((e) => e && e.key != null);
  const srcOf = new Map(list.map((e) => [e.key, norm(e.lang)]));
  // Cache complet (toutes les langues sauf une, la source) : rien à détecter
  const full = (e) => LANGS.filter((l) => typeof e.cached?.[l] === 'string' && tidy(e.cached[l], e.text)).length >= LANGS.length - 1;
  const unknown = list.filter((e) => !srcOf.get(e.key) && clean(e.text) && !full(e));
  const pre = new Map();
  await pool(unknown, async (e) => {
    const r = await call('', 'en', clean(e.text));
    if (r?.src) { srcOf.set(e.key, r.src); if (r.src !== 'en') pre.set(e.key, r.text); }
  });

  // Prépare les lots : réutilise le cache, ne demande que les langues manquantes
  const groups = new Map();
  for (const e of list) {
    const src = srcOf.get(e.key);
    const text = clean(e.text);
    const res = {};
    out.set(e.key, res);
    if (!text) continue;
    if (pre.has(e.key) && put(e.key, 'en', pre.get(e.key), text)) st.wanted++;
    for (const tl of LANGS) {
      if (tl === src || res[tl]) continue;
      const c = e.cached && e.cached[tl];
      const v = typeof c === 'string' ? tidy(c, text) : null;
      if (v) { res[tl] = v; st.cached++; continue; }
      if (!src && full(e)) continue;
      st.wanted++;
      const g = `${src}|${tl}`;
      if (!groups.has(g)) groups.set(g, { sl: src, tl, list: [] });
      groups.get(g).list.push({ key: e.key, text });
    }
  }
  const batches = [];
  for (const { sl, tl, list } of groups.values()) {
    let cur = null, size = 0;
    for (const it of list) {
      if (!cur || size + it.text.length + 1 > MAX_BATCH) { cur = { sl, tl, items: [] }; batches.push(cur); size = 0; }
      cur.items.push(it);
      size += it.text.length + 1;
    }
  }

  // Exécution parallèle limitée ; arrêt des nouveaux lots une fois le budget épuisé
  await pool(batches, runBatch);

  const missing = st.wanted - st.done;
  try {
    log(`[traduction] ${st.wanted} demandées, ${st.done} traduites, ${st.cached} du cache, ` +
      `${missing} manquantes (${st.failed} échecs), ${st.requests} requêtes, ${((Date.now() - t0) / 1000).toFixed(1)} s` +
      (blocked ? ' — refusé par Google, arrêt' : late() ? ' — limite atteinte' : ''));
  } catch {}
  return out;
}
