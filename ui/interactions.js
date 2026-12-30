/* ==========================================================================
   Kit IX : micro-interactions du tableau des marchés (window.IX)
   Vanilla JS, aucune dépendance. Peut être chargé et initialisé plusieurs fois.
   ========================================================================== */
(function () {
  'use strict';
  if (window.IX && window.IX.version) return;

  var d = document, root = d.documentElement, uid = 0, bound = false;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var THEME_KEY = 'ix-theme';
  // libellés lus par les lecteurs d'écran : la page les remplace dans la langue du visiteur (IX.strings)
  var S = { menuOpen: 'Ouvrir le menu', menuClose: 'Fermer le menu', done: 'Réussi', clear: 'Effacer la recherche', choose: 'Choisir', notifs: 'Notifications', themeDark: 'Thème sombre', themeLight: 'Thème clair', copied: 'Lien copié', copyFail: 'Copie impossible', closeToast: 'Fermer la notification' };

  function reduced() { return mq.matches; }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function nid(p) { return (p || 'ix') + '-' + (++uid); }
  function mk(tag, cls, html) { var e = d.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function later(fn, ms) { return setTimeout(fn, ms); }
  function restart(e) { var c = [].slice.call(arguments, 1); e.classList.remove.apply(e.classList, c); void e.offsetWidth; e.classList.add.apply(e.classList, c); }
  function closest(t, s) { return t && t.closest ? t.closest(s) : null; }
  function emit(e, name, detail) { e.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: detail })); }

  var SVG = {
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    chev: '<svg class="ix-dd-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>',
    check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" pathLength="1"/></svg>'
  };

  /* ---------- annonces lecteur d'écran ---------- */
  var announcer;
  function announce(text) {
    if (!announcer || !announcer.isConnected) {
      announcer = mk('div', 'ix-sr'); announcer.setAttribute('role', 'status'); announcer.setAttribute('aria-live', 'polite');
      d.body.appendChild(announcer);
    }
    announcer.textContent = '';
    later(function () { announcer.textContent = text; }, 60);
  }

  /* ---------- 1. inclinaison 3D (souris uniquement) ---------- */
  var tiltEl = null, tiltRect = null, tiltEv = null, tiltRaf = 0;
  function tiltReset() {
    if (!tiltEl) return;
    tiltEl.classList.remove('ix-tilting');
    tiltEl.style.removeProperty('--ix-rx'); tiltEl.style.removeProperty('--ix-ry');
    tiltEl = tiltRect = null;
  }
  function tiltMove(ev) {
    if (ev.pointerType !== 'mouse' || reduced()) return;
    var t = closest(ev.target, '.ix-tilt');
    if (t !== tiltEl) { tiltReset(); if (t) { tiltEl = t; tiltRect = t.getBoundingClientRect(); t.classList.add('ix-tilting'); } }
    if (!t) return;
    tiltEv = ev;
    if (!tiltRaf) tiltRaf = requestAnimationFrame(tiltFrame);
  }
  function tiltFrame() {
    tiltRaf = 0;
    if (!tiltEl || !tiltEv) return;
    var r = tiltRect, max = parseFloat(tiltEl.getAttribute('data-ix-tilt')) || 8;
    var x = Math.min(1, Math.max(0, (tiltEv.clientX - r.left) / r.width));
    var y = Math.min(1, Math.max(0, (tiltEv.clientY - r.top) / r.height));
    var s = tiltEl.style;
    s.setProperty('--ix-ry', ((x - 0.5) * 2 * max).toFixed(2) + 'deg');
    s.setProperty('--ix-rx', ((0.5 - y) * 2 * max).toFixed(2) + 'deg');
    s.setProperty('--ix-gx', (x * 100).toFixed(1) + '%');
    s.setProperty('--ix-gy', (y * 100).toFixed(1) + '%');
  }

  /* ---------- 2. chiffres animés ---------- */
  var nf = {};
  function fmt(v, o) {
    var k = o.locale + '|' + o.decimals;
    var f = nf[k] || (nf[k] = new Intl.NumberFormat(o.locale, { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals }));
    return o.prefix + f.format(v) + o.suffix;
  }
  function setNumber(e, value, opts) {
    if (!e) return;
    var o = Object.assign({ decimals: 2, prefix: '', suffix: '', locale: 'fr-FR', duration: 450, flash: true }, e._ixNumOpts, opts);
    e._ixNumOpts = o;
    e.classList.add('ix-num');
    value = Number(value);
    var from = typeof e._ixNum === 'number' ? e._ixNum : parseFloat(e.getAttribute('data-ix-value'));
    e._ixNum = value; e.setAttribute('data-ix-value', value);
    cancelAnimationFrame(e._ixRaf);
    if (isNaN(from) || from === value) { e.textContent = fmt(value, o); return; }
    var cls = ['ix-pop'];
    if (o.flash) { e.classList.remove('ix-flash-up', 'ix-flash-down'); cls.push(value > from ? 'ix-flash-up' : 'ix-flash-down'); }
    restart.apply(null, [e].concat(cls));
    if (reduced()) { e.textContent = fmt(value, o); return; }
    var t0 = performance.now();
    (function step(t) {
      var p = Math.min(1, (t - t0) / o.duration), k = 1 - Math.pow(1 - p, 3);
      e.textContent = fmt(p < 1 ? from + (value - from) * k : value, o);
      if (p < 1) e._ixRaf = requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- 3. libellé qui glisse ---------- */
  function swapText(e, text) {
    if (!e) return;
    var box = e.classList.contains('ix-swap') ? e : e.querySelector('.ix-swap');
    if (!box) {
      box = mk('span', 'ix-swap'); var s0 = mk('span'); s0.textContent = e.textContent.trim();
      box.appendChild(s0); e.textContent = ''; e.appendChild(box);
    }
    $$('.ix-swap-out', box).forEach(function (n) { n.remove(); });
    var cur = box.lastElementChild;
    if (cur && cur.textContent === text) return;
    var n = mk('span'); n.textContent = text;
    if (cur) {
      if (reduced()) cur.remove();
      else { cur.className = 'ix-swap-out'; cur.setAttribute('aria-hidden', 'true'); later(function () { cur.remove(); }, 300); n.className = 'ix-swap-in'; }
    }
    box.appendChild(n);
  }

  /* ---------- 4. confettis (DOM + CSS) ---------- */
  var COLORS = ['#1f8fd6', '#8fd3f7', '#06835c', '#3ad69f', '#e39b0b', '#d4145a', '#6b5bd6'];
  function confetti(src, opts) {
    if (!src || reduced()) return;
    var r = src.getBoundingClientRect(), n = (opts && opts.count) || 28, box = mk('div', 'ix-confetti');
    box.setAttribute('aria-hidden', 'true');
    box.style.left = (r.left + r.width / 2) + 'px'; box.style.top = (r.top + r.height / 2) + 'px';
    for (var i = 0; i < n; i++) {
      var a = (-90 + (Math.random() * 150 - 75)) * Math.PI / 180, dist = 50 + Math.random() * 95, p = mk('i');
      p.style.cssText = '--ix-x:' + (Math.cos(a) * dist).toFixed(1) + 'px;--ix-y:' + (Math.sin(a) * dist).toFixed(1) + 'px;--ix-r:' +
        Math.round(Math.random() * 720 - 360) + 'deg;--ix-c:' + COLORS[i % COLORS.length] + ';--ix-d:' + Math.round(750 + Math.random() * 450) + 'ms';
      box.appendChild(p);
    }
    d.body.appendChild(box);
    later(function () { box.remove(); }, 1400);
  }

  /* ---------- 5 & 17. bouton qui ouvre / ferme (plus, hamburger) ---------- */
  var openBurger = null;
  function toggle(btn, force) {
    if (!btn) return false;
    var target = d.getElementById(btn.getAttribute('aria-controls'));
    var open = force != null ? !!force : btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (target) target.classList.toggle('ix-open', open);
    if (btn.classList.contains('ix-burger')) {
      btn.setAttribute('aria-label', open ? S.menuClose : S.menuOpen);
      if (open && openBurger && openBurger !== btn) toggle(openBurger, false);
      openBurger = open ? btn : (openBurger === btn ? null : openBurger);
      if (open && target && lastPointer !== 'mouse') {
        var first = target.querySelector('a,button'); if (first) later(function () { first.focus(); }, 60);
      }
    }
    emit(btn, 'ix:toggle', { open: open });
    return open;
  }

  /* ---------- 6. icône qui se transforme ---------- */
  function iconSwap(btn, opts) {
    if (!btn) return;
    var revert = opts && opts.revert != null ? opts.revert : 1600;
    clearTimeout(btn._ixIcon);
    if (!revert) return btn.classList.toggle('ix-on');
    btn.classList.add('ix-on');
    btn._ixIcon = later(function () { btn.classList.remove('ix-on'); }, revert);
    return true;
  }
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, ko) {
      var ta = mk('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;opacity:0';
      d.body.appendChild(ta); ta.select();
      try { d.execCommand('copy') ? ok() : ko(); } catch (err) { ko(err); }
      ta.remove();
    });
  }

  /* ---------- 7. coche de réussite ---------- */
  function success(container, label) {
    if (!container) return null;
    $$('.ix-success', container).forEach(function (n) { n.remove(); });
    var w = mk('span', 'ix-success', '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" pathLength="1"/><path d="M17 29.5l7.5 7.5L40 21" pathLength="1"/></svg>');
    w.setAttribute('role', 'img'); w.setAttribute('aria-label', label || S.done);
    container.appendChild(w);
    announce(label || S.done);
    return w;
  }

  /* ---------- 10. champ en erreur ---------- */
  function fieldParts(target) {
    var f = closest(target, '.ix-field') || target;
    var inp = f.matches('input,textarea,select') ? f : f.querySelector('input,textarea,select');
    return { f: f, inp: inp };
  }
  function shake(target, message) {
    if (!target) return;
    var p = fieldParts(target), f = p.f, inp = p.inp;
    f.classList.add('ix-invalid');
    if (inp) inp.setAttribute('aria-invalid', 'true');
    if (message != null && f.classList.contains('ix-field')) {
      var m = f.querySelector('.ix-field-msg');
      if (!m) { m = mk('p', 'ix-field-msg'); f.appendChild(m); }
      if (!m.id) m.id = nid('ix-msg');
      m.setAttribute('aria-live', 'polite');
      m.textContent = message;
      if (inp) {
        var db = inp.getAttribute('aria-describedby') || '';
        if ((' ' + db + ' ').indexOf(' ' + m.id + ' ') < 0) inp.setAttribute('aria-describedby', (db + ' ' + m.id).trim());
      }
    }
    if (!reduced()) { restart(f, 'ix-shaking'); clearTimeout(f._ixSh); f._ixSh = later(function () { f.classList.remove('ix-shaking'); }, 450); }
    if (inp && d.activeElement !== inp) inp.focus({ preventScroll: true });
  }
  function clearError(target) {
    if (!target) return;
    var p = fieldParts(target);
    p.f.classList.remove('ix-invalid');
    if (p.inp) p.inp.removeAttribute('aria-invalid');
    var m = p.f.querySelector && p.f.querySelector('.ix-field-msg'); if (m) m.textContent = '';
  }

  /* ---------- 11. recherche effacée en fondu ---------- */
  function setupSearch(w) {
    if (w._ixSearch) return; w._ixSearch = 1;
    var inp = w.querySelector('input'); if (!inp) return;
    if (!w.querySelector('.ix-clear')) {
      var b = mk('button', 'ix-clear', SVG.x); b.type = 'button'; b.setAttribute('aria-label', S.clear); w.appendChild(b);
    }
    w.classList.toggle('ix-has', !!inp.value);
  }
  function clearSearch(w) {
    w = closest(w, '.ix-search'); if (!w) return;
    var inp = w.querySelector('input'); if (!inp || !inp.value || w.classList.contains('ix-dissolving')) return;
    var ov = null;
    function done() {
      inp.value = ''; if (ov) ov.remove();
      w.classList.remove('ix-has', 'ix-dissolving');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
    }
    if (reduced()) return done();
    var cs = getComputedStyle(inp), pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    ov = mk('span', 'ix-dissolve'); ov.setAttribute('aria-hidden', 'true');
    ov.style.cssText = 'left:' + (inp.offsetLeft + pl) + 'px;top:' + inp.offsetTop + 'px;height:' + inp.offsetHeight + 'px;width:' +
      (inp.clientWidth - pl - parseFloat(cs.paddingRight) + parseFloat(cs.borderLeftWidth)) + 'px;font-family:' + cs.fontFamily +
      ';font-size:' + cs.fontSize + ';font-weight:' + cs.fontWeight + ';letter-spacing:' + cs.letterSpacing + ';color:' + cs.color;
    var line = mk('span'), chars = Array.from(inp.value), step = Math.min(16, 220 / chars.length);
    line.style.transform = 'translateX(' + (-inp.scrollLeft) + 'px)';
    chars.forEach(function (ch, i) { var s = mk('span'); s.textContent = ch; s.style.animationDelay = Math.round(i * step) + 'ms'; line.appendChild(s); });
    ov.appendChild(line); w.appendChild(ov); w.classList.add('ix-dissolving');
    later(done, 300 + chars.length * step);
  }

  /* ---------- 12. squelettes + apparition ---------- */
  function b(w, h, extra) { return '<span class="ix-skel-b' + (extra || '') + '" style="--ix-w:' + w + (h ? ';--ix-h:' + h : '') + '"></span>'; }
  var SKEL = {
    tile: b('45%', '10px') + b('72%', '20px') + b('32%', '10px') + b('100%', '26px'),
    news: '<span class="ix-skel-b ix-skel-media"></span>' + b('92%', '14px') + b('66%', '14px') + b('38%', '10px'),
    row: b('28px', '28px;border-radius:50%') + b('30%') + b('14%', 0, ' ix-skel-push') + b('10%') + b('16%')
  };
  function skeleton(c, kind, count) {
    if (!c) return;
    kind = SKEL[kind] ? kind : 'tile';
    count = count || (kind === 'row' ? 5 : 3);
    var tb = /^(TBODY|THEAD|TABLE)$/.test(c.tagName), list = /^(UL|OL)$/.test(c.tagName), html = '';
    for (var i = 0; i < count; i++) {
      var inner = '<div class="ix-skel ix-skel-' + kind + '" style="--ix-i:' + i + '" aria-hidden="true">' + SKEL[kind] + '</div>';
      html += tb ? '<tr class="ix-skel-tr"><td colspan="99">' + inner + '</td></tr>' : list ? '<li aria-hidden="true">' + inner + '</li>' : inner;
    }
    c.setAttribute('aria-busy', 'true');
    c.innerHTML = html;
  }
  function reveal(c) {
    if (!c) return;
    c.removeAttribute('aria-busy');
    if (reduced()) return;
    var kids = [].slice.call(c.children);
    kids.forEach(function (k, i) { k.style.setProperty('--ix-i', Math.min(i, 14)); restart(k, 'ix-rise'); });
    later(function () { kids.forEach(function (k) { k.classList.remove('ix-rise'); k.style.removeProperty('--ix-i'); }); }, 450 + 15 * 45);
  }

  /* ---------- 13. titres révélés mot à mot ---------- */
  var io = null;
  function words(h) {
    if (!h || h._ixWords) return; h._ixWords = 1;
    var text = h.textContent.replace(/\s+/g, ' ').trim(); if (!text) return;
    var vis = mk('span'); vis.setAttribute('aria-hidden', 'true');
    text.split(' ').forEach(function (w, i) {
      if (i) vis.appendChild(d.createTextNode(' '));
      var o = mk('span', 'ix-w'), inner = mk('span'); inner.textContent = w; inner.style.setProperty('--ix-i', i);
      o.appendChild(inner); vis.appendChild(o);
    });
    var sr = mk('span', 'ix-sr'); sr.textContent = text;
    h.textContent = ''; h.appendChild(sr); h.appendChild(vis); h.classList.add('ix-words');
    if (reduced() || !('IntersectionObserver' in window)) { h.classList.add('ix-in'); return; }
    io = io || new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('ix-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.2 });
    io.observe(h);
  }
  function replayWords(h) { if (h && h._ixWords) restart(h, 'ix-in'); }

  /* ---------- 16. liste déroulante accessible ---------- */
  function dropdown(host, cfg) {
    if (!host) return null;
    if (host._ix) return host._ix;
    cfg = cfg || {};
    var raw = cfg.options || (host.getAttribute('data-ix-options') || '').split('|').filter(Boolean);
    var opts = raw.map(function (o) { return typeof o === 'object' ? { value: String(o.value), label: o.label != null ? String(o.label) : String(o.value) } : { value: String(o), label: String(o) }; });
    var label = cfg.label || host.getAttribute('data-ix-label') || S.choose;
    var value = cfg.value != null ? String(cfg.value) : (host.getAttribute('data-ix-value') || (opts[0] && opts[0].value));
    var id = nid('ix-dd'), active = 0, typed = '', typedT = 0;
    host.classList.add('ix-dd');
    host.innerHTML = '<span class="ix-sr" id="' + id + '-l"></span><button type="button" class="ix-dd-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + id +
      '" aria-labelledby="' + id + '-l ' + id + '-v"><span class="ix-dd-val" id="' + id + '-v"></span>' + SVG.chev + '</button><ul class="ix-dd-list" role="listbox" tabindex="-1" id="' +
      id + '" aria-labelledby="' + id + '-l"></ul>';
    host.firstChild.textContent = label;
    var btn = host.querySelector('.ix-dd-btn'), list = host.querySelector('.ix-dd-list'), val = host.querySelector('.ix-dd-val');
    opts.forEach(function (o, i) {
      var li = mk('li', 'ix-dd-opt'); li.id = id + '-' + i; li.setAttribute('role', 'option'); li.textContent = o.label; li._ixI = i; list.appendChild(li);
    });
    var items = [].slice.call(list.children);
    function idx(v) { for (var i = 0; i < opts.length; i++) if (opts[i].value === v) return i; return -1; }
    function setActive(i) {
      active = Math.max(0, Math.min(items.length - 1, i));
      items.forEach(function (li, j) { li.classList.toggle('ix-active', j === active); });
      if (items[active]) { list.setAttribute('aria-activedescendant', items[active].id); items[active].scrollIntoView({ block: 'nearest' }); }
    }
    function render() {
      var i = idx(value);
      items.forEach(function (li, j) { li.setAttribute('aria-selected', String(j === i)); });
      val.textContent = i >= 0 ? opts[i].label : '';
    }
    function isOpen() { return host.classList.contains('ix-open'); }
    function outside(e) { if (!host.contains(e.target)) close(false); }
    function open() {
      if (isOpen()) return;
      d.addEventListener('pointerdown', outside); // retiré à la fermeture : rien ne s'accumule
      host.classList.add('ix-open'); btn.setAttribute('aria-expanded', 'true');
      setActive(Math.max(0, idx(value))); list.focus({ preventScroll: true });
    }
    function close(focusBtn) {
      d.removeEventListener('pointerdown', outside);
      if (!isOpen()) return;
      host.classList.remove('ix-open'); btn.setAttribute('aria-expanded', 'false');
      if (focusBtn) btn.focus();
    }
    function set(v, silent) {
      v = String(v); if (idx(v) < 0) return;
      var changed = v !== value; value = v; render();
      if (changed && !silent) {
        var o = opts[idx(v)];
        if (typeof cfg.onChange === 'function') cfg.onChange(o.value, o);
        emit(host, 'ix:change', { value: o.value, label: o.label });
      }
    }
    btn.addEventListener('click', function () { isOpen() ? close(true) : open(); });
    btn.addEventListener('keydown', function (e) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].indexOf(e.key) > -1) { e.preventDefault(); open(); if (e.key === 'ArrowUp') setActive(items.length - 1); }
    });
    list.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') setActive(active + 1);
      else if (k === 'ArrowUp') setActive(active - 1);
      else if (k === 'Home') setActive(0);
      else if (k === 'End') setActive(items.length - 1);
      else if (k === 'Enter' || k === ' ') { set(opts[active].value); close(true); }
      else if (k === 'Escape') close(true);
      else if (k === 'Tab') { close(false); return; }
      else if (k.length === 1) {
        clearTimeout(typedT); typed += k.toLowerCase(); typedT = later(function () { typed = ''; }, 600);
        for (var i = 0; i < opts.length; i++) if (opts[i].label.toLowerCase().indexOf(typed) === 0) { setActive(i); break; }
      } else return;
      e.preventDefault();
    });
    list.addEventListener('click', function (e) {
      var li = closest(e.target, '.ix-dd-opt'); if (!li) return;
      set(opts[li._ixI].value); close(true);
    });
    list.addEventListener('mousemove', function (e) { var li = closest(e.target, '.ix-dd-opt'); if (li && li._ixI !== active) setActive(li._ixI); });
    host.addEventListener('focusout', function (e) { if (e.relatedTarget && !host.contains(e.relatedTarget)) close(false); });
    render();
    host._ix = { el: host, open: open, close: close, set: set, get value() { return value; } };
    return host._ix;
  }

  /* ---------- 18. notifications ---------- */
  var toastBox = null;
  var TOAST_IC = { info: '<path d="M12 11v6M12 7.5v.01"/>', success: '<path d="M6.5 12.5l3.5 3.5 7.5-8"/>', error: '<path d="M12 6.5v7M12 17.5v.01"/>' };
  function toast(text, o) {
    o = o || {};
    var type = TOAST_IC[o.type] ? o.type : 'info', timeout = o.timeout == null ? 4500 : +o.timeout;
    if (!toastBox || !toastBox.isConnected) {
      toastBox = mk('div', 'ix-toasts'); toastBox.setAttribute('aria-live', 'polite'); toastBox.setAttribute('aria-label', S.notifs);
      d.body.appendChild(toastBox);
    }
    var t = mk('div', 'ix-toast ix-toast--' + type,
      '<span class="ix-toast-ic" aria-hidden="true"><svg viewBox="0 0 24 24">' + TOAST_IC[type] + '</svg></span><div class="ix-toast-tx"></div>' +
      '<button type="button" class="ix-toast-x" aria-label="' + S.closeToast + '">' + SVG.x + '</button>' +
      (timeout > 0 ? '<span class="ix-toast-bar" aria-hidden="true" style="animation-duration:' + timeout + 'ms"></span>' : ''));
    t.querySelector('.ix-toast-tx').textContent = text;
    var remaining = timeout, start = 0, timer = 0, holds = 0;
    function run() { start = Date.now(); timer = later(close, remaining); }
    function hold() { if (!holds++ && timeout > 0) { clearTimeout(timer); remaining -= Date.now() - start; } }
    function release() { if (holds && !--holds && timeout > 0 && !t._ixClosing) run(); }
    function close() {
      if (t._ixClosing) return; t._ixClosing = 1; clearTimeout(timer);
      t.style.setProperty('--ix-h', (t.offsetHeight + 8) + 'px');
      t.classList.add('ix-out');
      later(function () { t.remove(); }, reduced() ? 0 : 270);
    }
    t.querySelector('.ix-toast-x').addEventListener('click', close);
    t.addEventListener('pointerenter', hold); t.addEventListener('pointerleave', release);
    t.addEventListener('focusin', hold); t.addEventListener('focusout', release);
    toastBox.appendChild(t);
    var live = [].filter.call(toastBox.children, function (n) { return !n._ixClosing; });
    if (live.length > 4) live[0]._ixClose();
    t._ixClose = close;
    if (timeout > 0) run();
    return { el: t, close: close };
  }

  /* ---------- 19. favori ---------- */
  function like(btn, force) {
    if (!btn) return false;
    var on = force != null ? !!force : btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    var n = btn.querySelector('.ix-like-n');
    if (n) {
      if (typeof n._ixNum !== 'number') n._ixNum = parseInt(n.textContent.replace(/\D/g, ''), 10) || 0;
      setNumber(n, Math.max(0, n._ixNum + (on ? 1 : -1)), { decimals: 0, flash: false });
    }
    if (on && !reduced()) {
      restart(btn, 'ix-liked');
      var host = btn.querySelector('.ix-like-ic') || btn, burst = mk('span', 'ix-burst');
      burst.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < 8; i++) { var p = mk('i'); p.style.setProperty('--ix-a', (i * 45 + 22) + 'deg'); burst.appendChild(p); }
      host.appendChild(burst); later(function () { burst.remove(); }, 650);
    }
    emit(btn, 'ix:like', { pressed: on });
    return on;
  }

  /* ---------- 20. thème clair / sombre ---------- */
  function themeSvg() {
    var m = nid('ix-moon');
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><mask id="' + m + '"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/>' +
      '<circle class="ix-moon-cut" cx="29" cy="4" r="7" fill="#000"/></mask><circle class="ix-sun-core" cx="12" cy="12" r="5" fill="currentColor" mask="url(#' + m + ')"/>' +
      '<g class="ix-sun-rays" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 1.5v2.2M12 20.3v2.2M1.5 12h2.2M20.3 12h2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></g></svg>';
  }
  function getTheme() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function syncTheme() {
    var dark = getTheme() === 'dark';
    $$('.ix-theme').forEach(function (btn) {
      if (!btn.querySelector('svg')) btn.insertAdjacentHTML('afterbegin', themeSvg());
      if (!btn.hasAttribute('aria-label')) btn.setAttribute('aria-label', S.themeDark);
      btn.title = dark ? S.themeLight : S.themeDark;
      btn.setAttribute('aria-pressed', String(dark));
    });
  }
  function setTheme(t) {
    t = t === 'dark' ? 'dark' : 'light';
    root.setAttribute('data-theme', t);
    try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* stockage indisponible */ }
    syncTheme();
    emit(d, 'ix:theme', { theme: t });
    return t;
  }
  try { var saved = localStorage.getItem(THEME_KEY); if (saved === 'dark' || saved === 'light') root.setAttribute('data-theme', saved); } catch (e) { /* ignoré */ }

  /* ---------- 21. cases à cocher ---------- */
  function setupCheck(label) {
    var inp = label.querySelector('input[type=checkbox]');
    if (!inp || label.querySelector('.ix-check-box')) return;
    var box = mk('span', 'ix-check-box', SVG.check); box.setAttribute('aria-hidden', 'true');
    inp.insertAdjacentElement('afterend', box);
  }

  /* ---------- délégation d'événements (une seule fois) ---------- */
  var lastPointer = 'mouse';
  function bind() {
    d.addEventListener('pointermove', tiltMove, { passive: true });
    d.addEventListener('mouseout', function (e) { if (!e.relatedTarget) tiltReset(); });
    window.addEventListener('scroll', function () { if (tiltEl) tiltRect = tiltEl.getBoundingClientRect(); }, { passive: true });
    d.addEventListener('pointerdown', function (e) {
      lastPointer = e.pointerType || 'mouse';
      if (openBurger) {
        var dr = d.getElementById(openBurger.getAttribute('aria-controls'));
        if (!openBurger.contains(e.target) && !(dr && dr.contains(e.target))) toggle(openBurger, false);
      }
      $$('.ix-stack.ix-fan').forEach(function (s) { if (!s.contains(e.target)) s.classList.remove('ix-fan'); });
    }, true);
    d.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') lastPointer = 'keyboard'; }, true);
    d.addEventListener('click', function (e) {
      var t = e.target, x;
      if ((x = closest(t, '.ix-plus[aria-controls], .ix-burger[aria-controls], [data-ix-toggle][aria-controls]'))) return void toggle(x);
      if ((x = closest(t, '.ix-like'))) return void like(x);
      if ((x = closest(t, '.ix-theme'))) return void setTheme(getTheme() === 'dark' ? 'light' : 'dark');
      if ((x = closest(t, '.ix-clear'))) return void clearSearch(x);
      if ((x = closest(t, '[data-ix-copy]'))) {
        var btn = x;
        copy(btn.getAttribute('data-ix-copy') || location.href).then(function () {
          iconSwap(btn); announce(btn.getAttribute('data-ix-copied') || S.copied);
        }, function () { announce(S.copyFail); });
        return;
      }
      if ((x = closest(t, '.ix-drawer a')) && openBurger) { toggle(openBurger, false); return; }
      if ((x = closest(t, '.ix-stack')) && lastPointer === 'touch' && !x.classList.contains('ix-fan')) { e.preventDefault(); x.classList.add('ix-fan'); }
    });
    d.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var w = closest(e.target, '.ix-search');
      if (w && e.target.value) { e.preventDefault(); clearSearch(w); return; }
      if (openBurger) { var b0 = openBurger; toggle(b0, false); b0.focus(); }
    });
    d.addEventListener('input', function (e) {
      var w = closest(e.target, '.ix-search'); if (w) w.classList.toggle('ix-has', !!e.target.value);
      var inv = closest(e.target, '.ix-invalid'); if (inv) clearError(e.target);
    });
    if (mq.addEventListener) mq.addEventListener('change', function () { if (reduced()) tiltReset(); });
  }

  /* ---------- initialisation ---------- */
  function init(scope) {
    scope = scope || d;
    if (!bound) { bound = true; bind(); }
    $$('[data-ix-words]', scope).forEach(words);
    $$('.ix-dd[data-ix-options]', scope).forEach(function (e) { dropdown(e); });
    $$('.ix-check', scope).forEach(setupCheck);
    $$('.ix-search', scope).forEach(setupSearch);
    $$('.ix-blobs', scope).forEach(function (bl) { if (!bl.children.length) bl.innerHTML = '<i></i><i></i><i></i><i></i>'; bl.setAttribute('aria-hidden', 'true'); });
    $$('.ix-collapse', scope).forEach(function (c) { var o = d.querySelector('[aria-controls="' + c.id + '"][aria-expanded="true"]'); c.classList.toggle('ix-open', !!o); });
    syncTheme();
    return window.IX;
  }

  window.IX = {
    version: '1.0.0', init: init, reduced: reduced, announce: announce,
    setNumber: setNumber, swapText: swapText, confetti: confetti, toggle: toggle, iconSwap: iconSwap, copy: copy,
    success: success, shake: shake, clearError: clearError, clearSearch: clearSearch, skeleton: skeleton, reveal: reveal,
    words: words, replayWords: replayWords, dropdown: dropdown, toast: toast, like: like,
    setTheme: setTheme, getTheme: getTheme, strings: S, syncTheme: syncTheme
  };

  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
})();
