// Traduction des titres et posts dans les 9 langues du site. Ne lève jamais d'exception.
// 1. Cache persistant (tr-cache.json) : chaque titre n'est traduit qu'une fois par langue.
// 2. Point d'accès gratuit de Google (sans clé), s'il répond (il répond depuis un PC à la maison,
//    il refuse souvent depuis les serveurs de GitHub) : textes regroupés par langue source/cible.
// 3. Ce qui manque encore est traduit sur place par un modèle ouvert (NLLB-200, ONNX, CPU) via
//    @huggingface/transformers, dans une limite de temps ; les plus récents d'abord, le reste au passage suivant.
// Variables : MODEL_DIR (modèles, défaut .cache/models), TR_CACHE (défaut .cache/tr-cache.json),
// TR_MODEL, TR_DEC_FAST / TR_DEC_SAFE (q4 / q8), TR_MODEL_SRC (langues sources confiées au modèle), TR_BUDGET_MS (temps total, défaut 150 s), TR_LOCAL=0 / TR_GOOGLE=0 pour couper l'un ou l'autre.

import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LANGS = ['en', 'fr', 'es', 'pt', 'de', 'it', 'ar', 'zh', 'ja'];

const here = dirname(fileURLToPath(import.meta.url));
const ENV = process.env;
const CACHE_FILE = ENV.TR_CACHE || join(here, '.cache', 'tr-cache.json');
const MODEL_DIR = ENV.MODEL_DIR || join(here, '.cache', 'models');
const MODEL = ENV.TR_MODEL || 'Xenova/nllb-200-distilled-600M';
// Encodeur en 8 bits (passé une fois par phrase). Décodeur (passé à chaque mot) : en 4 bits pour les langues
// en alphabet latin (~2,5 fois plus rapide), en 8 bits pour l'arabe, le chinois et le japonais
// (en 4 bits, il s'arrête souvent au milieu de la phrase dans ces langues).
const DEC = { fast: ENV.TR_DEC_FAST || 'q4', safe: ENV.TR_DEC_SAFE || 'q8' };
const SAFE_TL = new Set(['ar', 'zh', 'ja']);
// Langues sources confiées au modèle. Le chinois et le japonais en sont exclus par défaut : sur les titres
// de presse, le modèle invente trop (noms propres remplacés, sens perdu) ; ils restent à Google ou à la page.
const MODEL_SRC = new Set((ENV.TR_MODEL_SRC || 'en,fr,es,pt,de,it,ru').split(',').map((x) => x.trim()));
const CACHE_MAX = 20000;
// Codes NLLB-200 des langues sources et cibles connues du modèle
const NLLB = { en: 'eng_Latn', fr: 'fra_Latn', es: 'spa_Latn', pt: 'por_Latn', de: 'deu_Latn', it: 'ita_Latn',
  ar: 'arb_Arab', zh: 'zho_Hans', ja: 'jpn_Jpan', ru: 'rus_Cyrl' };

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

// ---------- Cache persistant ----------
const ckey = (text, tl) => createHash('sha1').update(clean(text)).digest('base64url').slice(0, 20) + ':' + tl;
async function loadCache() {
  try {
    const j = JSON.parse(await readFile(CACHE_FILE, 'utf8'));
    if (j && j.v === 1 && j.e && typeof j.e === 'object') return new Map(Object.entries(j.e));
  } catch { /* absent ou abîmé : on repart de zéro */ }
  return new Map();
}
async function saveCache(cache) {
  try {
    let ents = [...cache.entries()];
    if (ents.length > CACHE_MAX) ents = ents.sort((a, b) => b[1][1] - a[1][1]).slice(0, CACHE_MAX);
    await mkdir(dirname(CACHE_FILE), { recursive: true });
    const tmp = CACHE_FILE + '.tmp';
    await writeFile(tmp, JSON.stringify({ v: 1, e: Object.fromEntries(ents) }));
    await rename(tmp, CACHE_FILE);
  } catch { /* le cache n'est qu'une économie */ }
}

// ---------- Langue d'un texte sans Google (repli grossier, pour les rares textes sans langue) ----------
const STOP = {
  en: ['the', 'and', 'of', 'to', 'in', 'for', 'is', 'on', 'with', 'as', 'after', 'its'],
  fr: ['le', 'la', 'les', 'des', 'du', 'et', 'en', 'un', 'une', 'pour', 'sur', 'est', 'au', 'aux'],
  es: ['el', 'los', 'las', 'del', 'y', 'en', 'un', 'una', 'para', 'por', 'con', 'que', 'se'],
  pt: ['o', 'os', 'as', 'do', 'da', 'dos', 'e', 'em', 'um', 'uma', 'para', 'com', 'não', 'que'],
  de: ['der', 'die', 'das', 'und', 'den', 'im', 'mit', 'für', 'auf', 'ist', 'von', 'zu', 'nach'],
  it: ['il', 'lo', 'gli', 'della', 'di', 'e', 'per', 'con', 'che', 'un', 'una', 'sul', 'nel'],
};
function guessLang(text) {
  const s = String(text || '');
  if (/[\u3040-\u30ff]/.test(s)) return 'ja';
  if (/[\u4e00-\u9fff]/.test(s)) return 'zh';
  if (/[\u0600-\u06ff]/.test(s)) return 'ar';
  if (/[\u0400-\u04ff]/.test(s)) return 'ru';
  const words = s.toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean);
  let best = '', score = 0;
  for (const [l, list] of Object.entries(STOP)) {
    const n = words.filter((w) => list.includes(w)).length;
    if (n > score) { best = l; score = n; }
  }
  return score >= 2 ? best : '';
}

// Contrôle d'une traduction du modèle : écriture attendue, pas de répétitions ni de dérive
const SCRIPT = { ar: /[\u0600-\u06ff]/, zh: /[\u4e00-\u9fff]/, ja: /[\u3040-\u30ff\u4e00-\u9fff]/ };
const FOREIGN = /[\u0370-\u03ff\u0400-\u04ff]/; // grec ou cyrillique en sortie (aucune langue cible n'en utilise) : dérive
function sane(out, src, tl) {
  if (!out) return false;
  if (SCRIPT[tl] && !SCRIPT[tl].test(out)) return false;
  if (FOREIGN.test(out)) return false;
  if (/[,，、:：;；]$/.test(out)) return false; // phrase coupée net
  if (tl === 'ja' && !/[\u3040-\u30ff]/.test(out) && out.length > 12) return false; // du chinois, pas du japonais
  if (out.length > src.length * 2.5 + 30) return false;
  if (/(.{4,}?)(?:\s*\1){3,}/u.test(out)) return false; // même morceau 4 fois de suite
  return true;
}

// ---------- Modèle local (chargé seulement s'il reste quelque chose à traduire) ----------
const models = new Map();
function loadModel(kind, log = console.log) {
  const dec = DEC[kind] || DEC.safe;
  if (!models.has(dec)) models.set(dec, (async () => {
    const t = Date.now();
    const T = await import('@huggingface/transformers');
    T.env.cacheDir = MODEL_DIR;
    T.env.allowLocalModels = false;
    const tr = await T.pipeline('translation', MODEL, { dtype: { encoder_model: 'q8', decoder_model_merged: dec }, device: 'cpu' });
    log(`[traduction] modèle ${MODEL} (décodeur ${dec}) prêt en ${((Date.now() - t) / 1000).toFixed(1)} s`);
    return tr;
  })().catch((e) => { log(`[traduction] modèle local indisponible : ${String(e && e.message || e).slice(0, 200)}`); return null; }));
  return models.get(dec);
}
const kindOf = (tl) => (SAFE_TL.has(tl) ? 'safe' : 'fast');
// Télécharge et charge les modèles (étape à part du workflow, pour mettre le dossier en cache tout de suite)
export async function warmup(log = console.log) {
  const r = await Promise.all([loadModel('fast', log), loadModel('safe', log)]);
  return r.every(Boolean);
}

// Le modèle a tendance à oublier la 2e phrase d'un titre : chaque phrase (ou morceau séparé par « // » ou « | »)
// est traduite à part, puis recollée.
const ABBR = /(?:^|[\s(])(?:inc|corp|co|ltd|mr|mrs|ms|dr|st|vs|jr|sr|no|nr|cie|mme|m|av|bros|gov|sen|rep|u\.s|u\.k|e\.u)\.$/i;
function pieces(text) {
  const out = [];
  let cur = '';
  for (const tok of text.split(/(\s+\/\/\s+|\s+\|\s+|(?<=[。！？])|(?<=[.!?])\s+(?=[A-ZÀ-Ý¿¡"“‘«]))/u)) {
    if (tok === undefined) continue;
    if (/^\s+(?:\/\/|\|)\s+$/.test(tok) || (/^\s*$/.test(tok) && tok !== '' && !ABBR.test(cur))) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    else if (tok === '' && /[。！？]$/.test(cur)) { if (cur.trim()) out.push(cur.trim()); cur = ''; }
    else cur += tok || ' ';
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
async function modelTranslate(tr, text, sl, tl) {
  const src = text.replace(/｢/g, '「').replace(/｣/g, '」').replace(/､/g, '、').replace(/｡/g, '。');
  const parts = pieces(src).map(clean).filter(Boolean).slice(0, 4);
  const done = [];
  for (const part of parts) {
    let n = 64;
    try { n = tr.tokenizer(part).input_ids.dims.at(-1); } catch {}
    const r = await tr(part, { src_lang: NLLB[sl], tgt_lang: NLLB[tl], max_new_tokens: Math.min(256, 2 * n + 16),
      no_repeat_ngram_size: 4 });
    const v = clean(r?.[0]?.translation_text);
    if (!v) return '';
    done.push(v);
  }
  return done.join(tl === 'zh' || tl === 'ja' ? '' : ' ');
}

export const _test = { pieces, sane, guessLang };

export async function translateAll(entries, opts = {}) {
  const { concurrency = 3, budgetMs = 90000, maxRequests = 90, log = console.log } = opts;
  const localBudgetMs = opts.localBudgetMs ?? +(ENV.TR_BUDGET_MS || 150000);
  const t0 = Date.now();
  const now = Math.floor(t0 / 1000);
  const out = new Map();
  const st = { requests: 0, cached: 0, wanted: 0, done: 0, failed: 0, google: 0, local: 0, localFail: 0, trc: 0 };
  const cache = await loadCache();
  const remember = (text, tl, v, via) => { try { cache.set(ckey(text, tl), [v, now, via]); } catch {} };
  // Google bloque (page « sorry ») quand on lui en demande trop : au premier refus on arrête tout,
  // le modèle local prend le relais.
  let blocked = ENV.TR_GOOGLE === '0';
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

  const put = (key, tl, t, orig, via) => {
    const v = tidy(t, orig);
    if (v) {
      out.get(key)[tl] = v; st.done++;
      if (via) { st[via === 'g' ? 'google' : 'local']++; remember(orig, tl, v, via); }
      return true;
    }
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
      let ok = lines ? put(key, tl, lines[k], text, 'g') : false;
      // Repli individuel : lot échoué/mal découpé, ou ligne non traduite d'un lot « auto »
      // (en détection auto, Google applique une seule langue source à tout le lot)
      if (!ok && !late() && (lines ? !sl : items.length === 1 || res0Failed === false)) ok = put(key, tl, (await call(sl, tl, text))?.text, text, 'g');
      if (!ok) st.failed++;
    }
  }

  // Les plus récents d'abord (champ ts/t facultatif, en secondes), sinon l'ordre reçu
  const list = (entries || []).filter((e) => e && e.key != null)
    .map((e, i) => ({ e, i, ts: +(e.ts ?? e.t) || 0 }))
    .sort((a, b) => b.ts - a.ts || a.i - b.i).map((x) => x.e);
  const srcOf = new Map(list.map((e) => [e.key, norm(e.lang)]));
  // Cache complet (toutes les langues sauf une, la source) : rien à détecter
  const full = (e) => LANGS.filter((l) => typeof e.cached?.[l] === 'string' && tidy(e.cached[l], e.text)).length >= LANGS.length - 1;
  // Langue source inconnue : détection par Google (une requête vers l'anglais, gardée), sinon devinée
  const unknown = list.filter((e) => !srcOf.get(e.key) && clean(e.text) && !full(e));
  const pre = new Map();
  await pool(unknown, async (e) => {
    const r = await call('', 'en', clean(e.text));
    if (r?.src) { srcOf.set(e.key, r.src); if (r.src !== 'en') pre.set(e.key, r.text); }
  });
  for (const e of unknown) if (!srcOf.get(e.key)) { const g = guessLang(e.text); if (g) srcOf.set(e.key, g); }

  // Prépare les lots : reprend ce qui est déjà traduit (relevé précédent, puis cache), ne demande que le reste
  const groups = new Map();
  const todo = []; // paires restantes, dans l'ordre de priorité
  for (const e of list) {
    const src = srcOf.get(e.key);
    const text = clean(e.text);
    const res = {};
    out.set(e.key, res);
    if (!text) continue;
    if (pre.has(e.key) && put(e.key, 'en', pre.get(e.key), text, 'g')) st.wanted++;
    for (const tl of LANGS) {
      if (tl === src || res[tl]) continue;
      const c = e.cached && e.cached[tl];
      let v = typeof c === 'string' ? tidy(c, text) : null;
      if (v) { res[tl] = v; st.cached++; if (!cache.has(ckey(text, tl))) remember(text, tl, v, 'p'); else cache.get(ckey(text, tl))[1] = now; continue; }
      const hit = cache.get(ckey(text, tl));
      v = hit ? tidy(hit[0], text) : null;
      if (v) { res[tl] = v; st.cached++; st.trc++; hit[1] = now; continue; }
      if (!src && full(e)) continue;
      st.wanted++;
      todo.push({ key: e.key, text, sl: src, tl });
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

  // Google d'abord : exécution parallèle limitée ; arrêt au premier refus ou une fois le budget épuisé
  if (batches.length && !blocked) await pool(batches, runBatch);

  // Puis le modèle local pour ce qui manque (paires connues du modèle), une phrase à la fois :
  // les lots de plusieurs phrases donnent des sorties abîmées avec ce modèle.
  const deadline = t0 + localBudgetMs;
  const left = todo.filter((p) => !out.get(p.key)[p.tl] && MODEL_SRC.has(p.sl) && NLLB[p.sl] && NLLB[p.tl]);
  let localStop = '';
  if (left.length && ENV.TR_LOCAL !== '0' && Date.now() < deadline - 5000) {
    for (const p of left) {
      if (Date.now() > deadline) { localStop = 'limite de temps'; break; }
      const tr = await loadModel(kindOf(p.tl), log);
      if (!tr) { localStop = 'modèle absent'; break; }
      if (out.get(p.key)[p.tl]) continue;
      const hit = cache.get(ckey(p.text, p.tl)); // même titre déjà traduit plus haut dans ce passage
      if (hit && put(p.key, p.tl, hit[0], p.text)) continue;
      if (hit && hit[2] === 'x' && now - hit[1] < 6 * 3600) continue; // déjà raté il y a peu : on n'insiste pas
      let v = null;
      try { v = await modelTranslate(tr, p.text, p.sl, p.tl); } catch { v = null; }
      if (v && sane(v, p.text, p.tl) && put(p.key, p.tl, v, p.text, 'm')) continue;
      st.localFail++;
      remember(p.text, p.tl, null, 'x');
    }
  }

  await saveCache(cache);
  const missing = st.wanted - st.done;
  try {
    log(`[traduction] ${st.wanted} demandées, ${st.done} traduites (Google ${st.google}, modèle ${st.local}), ` +
      `${st.cached} déjà faites (dont ${st.trc} du cache), ${missing} manquantes, ${st.requests} requêtes Google, ` +
      `${((Date.now() - t0) / 1000).toFixed(1)} s` +
      (blocked && ENV.TR_GOOGLE !== '0' ? ' — refusé par Google' : '') +
      (st.localFail ? ` — ${st.localFail} rejetées par le contrôle` : '') +
      (localStop ? ` — modèle : ${localStop}` : ''));
  } catch {}
  return out;
}
