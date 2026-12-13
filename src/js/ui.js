/* Page behaviour: entrance, header, progress, copy, parallax and hero story, spring reveals, cards, walkthrough. */
(function () {
  'use strict';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var root = document.documentElement;
  var reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  var reduce = reduceQuery.matches;
  var narrow = matchMedia('(max-width: 900px)').matches;
  var clamp = function (v) { return Math.max(0, Math.min(1, v)); };
  reduceQuery.addEventListener('change', function () { location.reload(); });

  /* ---------- entrance: once per visit in full, and quicker after a menu jump; any input skips it ---------- */
  var running = null; /* the stage on screen, if any */
  var INPUT = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
  var shown = function (el) { return el && el.offsetWidth > 0 && el.getClientRects().length > 0; };

  /* a throwaway full-screen stage with its own cleanup */
  function stageFor(id, attr, markup, life, skipFor, onEnd) {
    if (running) running();
    var stage = document.createElement('div');
    stage.id = id;
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = markup;
    var timers = [], over = false, skipping = false;
    var later = function (fn, ms) { timers.push(setTimeout(fn, ms)); };
    function done() {
      if (over) return;
      over = true;
      if (running === done) running = null;
      if (onEnd) onEnd();
      root.removeAttribute(attr);
      stage.remove();
      timers.forEach(clearTimeout);
      INPUT.forEach(function (n) { removeEventListener(n, skip, true); });
    }
    function skip() {
      if (skipping) return;
      skipping = true;
      root.setAttribute(attr, 'skip');
      later(done, skipFor);
    }
    root.setAttribute(attr, 'play');
    root.appendChild(stage);
    INPUT.forEach(function (n) { addEventListener(n, skip, { capture: true, passive: true }); });
    later(done, life);
    running = done;
    return { el: stage, later: later };
  }

  /* tempo: 1 in full; to: 'hero' or 'header'; here: the section a menu jumped to */
  function play(tempo, to, here) {
    var img = function (cls, d) { return '<img class="' + cls + '"' + (d ? ' style="--d:' + d + '"' : '') + ' src="brand/polyxium-mark.png" alt="">'; };
    var back = '', sparks = '', i;
    var hues = ['--color-amber', '--color-gold', '--color-ink-warm', '--color-ink'];
    for (i = 4; i > 0; i--) back += img('in-back', i);
    for (i = 0; i < 16; i++) {
      var a = i / 16 * 6.2832 + (i % 3) * 0.3, r = 46 + (i * 29) % 44;
      sparks += '<i style="--x:' + Math.round(Math.cos(a) * r * 1.35) + 'em;--y:' + Math.round(Math.sin(a) * r - 26) + 'em;--z:' + (2 + i % 3) + 'px;--w:' + (i * 47) % 170 + 'ms;--c:var(' + hues[i % 4] + ')"></i>';
    }
    var word = 'Polyxium'.split('').map(function (c, n) { return '<span style="--i:' + n + '">' + c + '</span>'; }).join('');
    root.style.setProperty('--in-k', tempo);
    if (here) here.setAttribute('data-intro-here', '');
    var stage = stageFor('intro', 'data-intro',
      '<i class="in-ground"></i><i class="in-seam"></i><i class="in-flare"></i>' +
      '<div class="in-fly"><i class="in-bloom"></i><div class="in-lock"><div class="in-swing"><div class="in-spin">' + back + img('in-face') + '</div></div></div></div>' +
      '<div class="in-sparks">' + sparks + '</div><div class="in-word"><div class="in-name">' + word + '</div></div>',
      2500 * tempo + 400, 280, function () { if (here) here.removeAttribute('data-intro-here'); });
    root.setAttribute('data-intro-to', to);

    /* where the mark and the name come to rest, measured in the page */
    function measure() {
      var el = stage.el, face = $('.in-face', el), name = $('.in-name', el);
      var W = el.clientWidth, H = el.clientHeight, h = face && face.offsetHeight;
      if (!h || !W || !name) return;
      var gap = h * 0.12, nw = name.offsetWidth, lk = Math.min(1, (W * (W < 700 ? 0.9 : 0.7)) / (h * 0.78 + gap + nw));
      var lx = -(nw + gap) / 2 * lk, nx = (h * 0.78 + gap) / 2 * lk;
      var set = function (k, v) { el.style.setProperty(k, v); };
      set('--in-lk', lk.toFixed(4)); set('--in-lx', lx.toFixed(1) + 'px'); set('--in-nx', nx.toFixed(1) + 'px');
      var logo = $('.brand img'), label = $('.brand span'), art = to === 'hero' ? $('.hero-art') : null;
      var box = null, fill = 1;
      if (shown(art)) { box = art.getBoundingClientRect(); fill = 0.84; } else if (shown(logo)) box = logo.getBoundingClientRect();
      if (box) {
        var fk = box.width * fill / (h * lk);
        set('--in-fk', fk.toFixed(4));
        set('--in-fx', (box.left + box.width / 2 - W / 2 - fk * lx).toFixed(1) + 'px');
        set('--in-fy', (box.top + box.height / 2 - H / 2).toFixed(1) + 'px');
      }
      var target = shown(label) ? label : logo;
      if (shown(target)) {
        var c = target.getBoundingClientRect();
        set('--in-tx', (c.left + c.width / 2 - (W / 2 + nx)).toFixed(1) + 'px');
        set('--in-ty', (c.top + c.height / 2 - H / 2).toFixed(1) + 'px');
        set('--in-tk', (c.width / (nw * lk)).toFixed(4));
      }
    }
    measure();
    stage.later(measure, 420);
    stage.later(measure, 1500 * tempo);
  }

  function entrance() {
    var seen = false;
    try { seen = sessionStorage.getItem('px:intro') === '1'; sessionStorage.setItem('px:intro', '1'); } catch (e) { seen = false; }
    if (reduce || seen || location.hash || navigator.webdriver || document.visibilityState !== 'visible') return;
    play(1, 'hero', null);
  }

  /* ---------- the descent: a curtain drops, the mark tumbles down and lands, the section name falls in ---------- */
  function descend(label, land) {
    var sparks = '', word = '', i;
    var hues = ['--color-amber', '--color-gold', '--color-ink-warm', '--color-ink'];
    for (i = 0; i < 14; i++) {
      var ang = (-90 + (i - 6.5) * 10.5) * Math.PI / 180, r = 90 + (i * 37) % 80;
      sparks += '<i style="--x:' + Math.round(Math.cos(ang) * r * 1.5) + 'px;--y:' + Math.round(Math.sin(ang) * r) + 'px;--z:' + (2 + i % 3) + 'px;--w:' + (i * 29) % 90 + 'ms;--c:var(' + hues[i % 4] + ')"></i>';
    }
    for (i = 0; i < label.length; i++) word += '<span style="--i:' + i + '">' + (label.charAt(i) === ' ' ? '&nbsp;' : label.charAt(i)) + '</span>';
    var landed = false, section = null;
    var arrive = function () { if (!landed) { landed = true; section = land(); if (section) section.setAttribute('data-intro-here', ''); } };
    var stage = stageFor('descend', 'data-descend',
      '<i class="dn-ground"></i><i class="dn-beam"></i><i class="dn-shadow"></i><i class="dn-wave"></i><i class="dn-wave dn-w2"></i>' +
      '<div class="dn-drop"><div class="dn-tumble"><img class="dn-mark" src="brand/polyxium-mark.png" alt=""></div></div>' +
      '<div class="dn-sparks">' + sparks + '</div><div class="dn-label">' + word + '</div>',
      2050, 250, function () { arrive(); if (section) section.removeAttribute('data-intro-here'); });
    stage.later(arrive, 360); /* the curtain has closed by now */
  }

  /* ---------- menu jumps go dark and reopen with the entrance; the Scroll button gets the descent ---------- */
  function jumps() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || reduce) return;
      var menu = a.closest('header'), cue = a.classList.contains('scroll-cue');
      var to = document.getElementById(a.getAttribute('href').slice(1));
      if (!to || (!menu && !cue)) return;
      e.preventDefault();
      var move = function () {
        root.style.scrollBehavior = 'auto';
        to.scrollIntoView();
        root.style.scrollBehavior = '';
        history.pushState(null, '', a.getAttribute('href'));
        $$('[data-reveal]', to).forEach(spring);
        return to;
      };
      if (cue) { var eyebrow = $('.eyebrow', to); descend((eyebrow ? eyebrow.textContent : a.textContent).trim().slice(0, 28), move); return; }
      var veil = document.createElement('div');
      veil.id = 'gate';
      veil.setAttribute('aria-hidden', 'true');
      document.body.appendChild(veil);
      setTimeout(function () { move(); play(0.72, 'header', to); veil.remove(); }, 300);
    });
  }

  /* ---------- spring entrances: a damped solver turned into keyframes ---------- */
  function solveSpring(stiffness, damping) {
    var x = 0, v = 0, dt = 1 / 120, frames = [];
    for (var i = 0; i < 360; i++) {
      v += (-stiffness * (x - 1) - damping * v) * dt;
      x += v * dt;
      if (i % 2 === 0) frames.push(x);
      if (i > 40 && Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
    }
    frames.push(1);
    return frames;
  }
  var curve = solveSpring(120, 15);
  function spring(el, delay) {
    if (el.dataset.in) return;
    el.dataset.in = '1';
    el.style.opacity = '';
    if (reduce || !el.animate) return;
    el.animate(curve.map(function (x) { return { opacity: clamp(x), transform: 'translateY(' + ((1 - x) * 28).toFixed(2) + 'px)' }; }),
      { duration: curve.length * (1000 / 60), delay: typeof delay === 'number' ? delay : 0, easing: 'linear', fill: 'backwards' });
  }
  function reveals() {
    var items = $$('[data-reveal]');
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        spring(en.target, n++ * 80);
        io.unobserve(en.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    items.forEach(function (el) { if (!reduce) el.style.opacity = '0'; io.observe(el); });
    var heads = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); heads.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -10% 0px' });
    $$('.sec-head, #final-mark').forEach(function (el) { heads.observe(el); });
    $$('.wordmark span').forEach(function (s, i) { s.style.setProperty('--i', i); });
  }

  /* ---------- header, progress, hero story and parallax ---------- */
  function scrolling() {
    var top = $('#top'), bar = $('#progress'), hero = $('#hero'), pin = $('.hero-pin');
    var copy = $('[data-story=copy]'), art = $('[data-story=art]'), sky = $('[data-story=sky]');
    var shards = $('#shards'), pieces = [], layers = $$('[data-depth]');
    var px = 0, py = 0, tx = 0, ty = 0, ticking = false;

    var cue = $('.scroll-cue');
    /* a stage taller than the window scrolls until its foot shows, then pins */
    function lead() { return Math.max(0, pin.offsetHeight - innerHeight); }
    function measure() {
      root.style.setProperty('--head', top.offsetHeight + 'px');
      root.style.setProperty('--hp-top', -lead() + 'px');
      root.style.setProperty('--hp-b', (lead() + hero.offsetHeight - pin.offsetHeight) + 'px');
    }

    /* the mark is cut into eight wedges so it can come apart as the runway is scrolled */
    function cut() {
      var img = $('img', shards);
      for (var i = 0; i < 8; i++) {
        var a = (i * 45 - 22.5) * Math.PI / 180, b = (i * 45 + 22.5) * Math.PI / 180, mid = i * 45 * Math.PI / 180;
        var pt = function (t) { return (50 + Math.sin(t) * 75).toFixed(2) + '% ' + (50 - Math.cos(t) * 75).toFixed(2) + '%'; };
        var p = i ? img.cloneNode() : img;
        if (i) p.alt = '';
        p.dataset.clip = 'polygon(50% 50%, ' + pt(a) + ', ' + pt(b) + ')';
        p.dataset.dx = Math.sin(mid); p.dataset.dy = -Math.cos(mid);
        pieces.push(p);
        if (i) shards.appendChild(p);
      }
    }
    if (!reduce) cut();

    function paint() {
      ticking = false;
      var y = scrollY, max = root.scrollHeight - innerHeight;
      top.classList.toggle('solid', y > 40);
      bar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max) : 0) + ')';
      if (reduce) return;
      px += (tx - px) * 0.08; py += (ty - py) * 0.08;

      var run = hero.offsetHeight - pin.offsetHeight;
      var p = run > 0 ? clamp((y - lead()) / run) : 0;
      cue.style.opacity = 1 - clamp(y / 160);
      cue.style.pointerEvents = y >= 160 ? 'none' : '';
      var leave = clamp((p - 0.02) / (narrow ? 0.08 : 0.18));
      var glide = clamp(p / 0.34); glide = glide * glide * (3 - 2 * glide);
      var brk = clamp((p - 0.5) / 0.4), fade = clamp((p - 0.86) / 0.12);

      copy.style.opacity = 1 - leave;
      copy.style.transform = 'translate3d(0,' + (-leave * (narrow ? 32 : 48)) + 'px,0)';
      copy.style.visibility = leave >= 1 ? 'hidden' : '';

      layers.forEach(function (el) {
        var d = Number(el.dataset.depth);
        var x = px * d, yy = py * d + Math.min(y, innerHeight) * d / 260, s = 1;
        if (el === sky) { s = 1 + p * (narrow ? 0.3 : 0.12); el.style.opacity = 1 - p * 0.7 - fade * 0.3; }
        if (el === art) {
          var box = art.parentNode.getBoundingClientRect();
          var cx = box.left + art.offsetLeft + art.offsetWidth / 2, cy = box.top + art.offsetTop + art.offsetHeight / 2;
          x += (innerWidth / 2 - cx) * glide; yy += (innerHeight / 2 - cy) * glide;
          s = 1 + glide * (narrow ? 0.18 : 0.3);
          el.style.opacity = 1 - fade;
        }
        el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + yy.toFixed(2) + 'px,0) scale(' + s.toFixed(3) + ')';
      });
      var spread = clamp((p - 0.36) / 0.12) * 6 + brk * brk * (narrow ? 260 : 620);
      pieces.forEach(function (el, i) {
        el.style.clipPath = spread > 0.05 ? el.dataset.clip : (i ? 'inset(100%)' : 'none');
        el.style.transform = spread > 0.05 ? 'translate(' + (el.dataset.dx * spread).toFixed(1) + 'px,' + (el.dataset.dy * spread).toFixed(1) + 'px) rotate(' + (brk * (i % 2 ? 70 : -70)).toFixed(1) + 'deg)' : '';
      });
      if (Math.abs(tx - px) > 0.002 || Math.abs(ty - py) > 0.002) queue();
    }
    function queue() { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', function () { narrow = matchMedia('(max-width: 900px)').matches; measure(); queue(); }, { passive: true });
    if (matchMedia('(hover: hover)').matches && !reduce) {
      addEventListener('pointermove', function (e) { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5; if (scrollY < hero.offsetHeight) queue(); }, { passive: true });
    }
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(function () { measure(); queue(); }); ro.observe(top); ro.observe(pin); }
    measure(); queue();
  }

  /* ---------- spotlight follows the pointer ---------- */
  function spotlight() {
    document.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('[data-spot]');
      if (!el) return;
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
  }

  /* ---------- copy buttons ---------- */
  function copying() {
    function write(text) {
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text).catch(function () { return fallback(text); });
      return fallback(text);
    }
    function fallback(text) {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy');
      t.remove();
      return ok ? Promise.resolve() : Promise.reject(new Error('copy'));
    }
    $$('[data-copy]').forEach(function (btn) {
      var hint = btn.parentNode.querySelector('.ca-hint'), timer;
      var target = hint || btn, idle = target.textContent;
      btn.addEventListener('click', function () {
        write(btn.dataset.copy).then(function () { target.textContent = btn.dataset.done; target.classList.add('done'); },
          function () { target.textContent = 'Press Ctrl+C'; var r = document.createRange(); r.selectNodeContents(btn); getSelection().removeAllRanges(); getSelection().addRange(r); })
          .then(function () { clearTimeout(timer); timer = setTimeout(function () { target.textContent = idle; target.classList.remove('done'); }, 1800); });
      });
    });
  }

  /* ---------- runs fn every ms while el is on screen and the tab is visible ---------- */
  function whileSeen(el, fn, ms) {
    var id = 0, seen = false;
    var go = function () { clearInterval(id); if (seen && !document.hidden) id = setInterval(fn, ms); };
    new IntersectionObserver(function (e) { seen = e[0].isIntersecting; go(); }, { rootMargin: '60px 0px' }).observe(el);
    document.addEventListener('visibilitychange', go);
  }

  function drawBins(el, list) {
    if (el.children.length !== list.length) el.innerHTML = list.map(function () { return '<i></i>'; }).join('');
    list.forEach(function (b, i) {
      var c = el.children[i];
      c.className = b.k;
      c.style.setProperty('--h', b.h.toFixed(1));
      if (b.k === 'a') c.style.setProperty('--xs', Math.round(b.xs));
    });
  }
  var bell = function (d, s) { return Math.exp(-(d * d) / (2 * s * s)); };
  var side = function (i, at) { return i < at ? '' : i > at ? 'x' : 'a'; };

  function cards() {
    var bins = $('#pool-bins'), note = $('#pool-note');
    var N = narrow ? 19 : 25, mid = (N - 1) / 2, act = mid, fill = 62, dir = 1, moves = 0;
    function pool(hit) {
      drawBins(bins, Array.from({ length: N }, function (_, i) { return { h: 26 + 74 * bell(i - mid, N / 5.2), k: side(i, act), xs: fill }; }));
      if (hit != null && !reduce) { var el = bins.children[hit]; el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
    }
    function say(t) { note.classList.add('fade'); setTimeout(function () { note.textContent = t; note.classList.remove('fade'); }, 220); }
    pool();
    if (!reduce) whileSeen($('#pool-card'), function () {
      fill += dir > 0 ? -(22 + Math.random() * 12) : 22 + Math.random() * 12;
      if (fill <= 0 || fill >= 100) {
        act += dir; fill = dir > 0 ? 100 : 0; moves++;
        pool(act); say(dir > 0 ? 'Bucket drained, stepping higher' : 'Bucket refilled, stepping lower');
        if (moves >= 3) { dir = -dir; moves = 0; }
        return;
      }
      pool(act); say(dir > 0 ? 'Purchases draw down the lit level' : 'Sales top up the lit level');
    }, 1500);

    var card = $('#shape-card'), sb = $('#shape-bins'), tabs = $$('[data-s]', card);
    var M = narrow ? 17 : 21, c = (M - 1) / 2, auto = !reduce, current = 'spot';
    var shape = {
      spot: [function () { return 62; }, 'Flat coverage, the same weight at every level.'],
      curve: [function (d) { return 10 + 90 * bell(d, M / 6); }, 'Heavy in the middle, suited to sideways action.'],
      bidask: [function (d) { return 12 + 88 * (1 - bell(d, M / 4.2)); }, 'Loaded on both rims, ready for wide swings.']
    };
    function set(s) {
      current = s;
      tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.s === s)); });
      drawBins(sb, Array.from({ length: M }, function (_, i) { return { h: shape[s][0](i - c), k: side(i, c), xs: 50 }; }));
      $('#shape-note').textContent = shape[s][1];
      $('#shape-min').textContent = -c + ' levels';
      $('#shape-max').textContent = '+' + c + ' levels';
    }
    set('spot');
    tabs.forEach(function (t) { t.addEventListener('click', function () { auto = false; set(t.dataset.s); }); });
    var order = ['spot', 'curve', 'bidask'];
    whileSeen(card, function () { if (auto) set(order[(order.indexOf(current) + 1) % 3]); }, 3200);

    var series = [], vol = 0, tick = 0, LEN = 64;
    function step() {
      tick++;
      if (Math.random() < 0.07 || tick % 37 === 0) vol += 0.12 + Math.random() * 0.26;
      vol *= 0.9;
      series.push(Math.min(0.52, vol));
      if (series.length > LEN) series.shift();
    }
    for (var k = 0; k < LEN; k++) step();
    function fee() {
      var pts = series.map(function (v, i) { return (i * 320 / (LEN - 1)).toFixed(1) + ' ' + (100 - v * 170).toFixed(1); });
      $('#fee-line').setAttribute('d', 'M' + pts.join('L'));
      $('#fee-area').setAttribute('d', 'M0 120L' + pts.join('L') + 'L320 120Z');
      var hot = series[series.length - 1] >= 0.05;
      $('#fee-word').textContent = hot ? 'High' : 'Low';
      $('#fee-state').textContent = hot ? 'Choppy conditions' : 'Quiet conditions';
    }
    fee();
    if (!reduce) whileSeen($('#fee-card'), function () { step(); fee(); }, 260);
  }

  function walkthrough() {
    var stage = $('#stage'), steps = $$('.step'), bins = $('#how-bins');
    var N = narrow ? 17 : 21, mid = (N - 1) / 2;
    function draw(on) { drawBins(bins, Array.from({ length: N }, function (_, i) { return { h: on ? 10 + 90 * bell(i - mid, N / 6) : 2, k: side(i, mid), xs: 50 }; })); }
    draw(reduce);
    function set(n) {
      if (stage.dataset.step === n) return;
      stage.dataset.step = n;
      steps.forEach(function (s) { s.classList.toggle('on', s.dataset.step === n); });
      if (n === '1') { draw(false); setTimeout(function () { draw(true); }, 60); }
    }
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) set(e.target.dataset.step); }); }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach(function (s) { io.observe(s); });
    var chips = $$('#widths span'), seq = [2, 3, 1, 2], k = 0, level = 0;
    var bar = $('#earn-bar'), word = $('#earn-state');
    if (reduce) { bar.style.width = '64%'; word.textContent = 'In range'; return; }
    whileSeen(stage, function () {
      if (stage.dataset.step === '0') { k = (k + 1) % seq.length; chips.forEach(function (c, i) { c.classList.toggle('on', i === seq[k]); }); }
      if (stage.dataset.step === '2') { level = level >= 100 ? 0 : level + 8; bar.style.width = level + '%'; word.textContent = 'In range'; }
    }, 700);
  }

  function phones() {
    var all = $$('.phone'), dots = $$('.dots button'), auto = !reduce, now = 0;
    function show(n) {
      now = n;
      all.forEach(function (p, i) { p.classList.toggle('is-on', i === n); });
      dots.forEach(function (d, i) { d.setAttribute('aria-pressed', String(i === n)); });
    }
    dots.forEach(function (d) { d.addEventListener('click', function () { auto = false; show(Number(d.dataset.to)); }); });
    whileSeen($('.phones'), function () { if (auto) show(1 - now); }, 4200);
  }

  /* ---------- loops run only while their part is on screen ---------- */
  function zones() {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.toggleAttribute('data-live', e.isIntersecting); });
    }, { rootMargin: '80px 0px' });
    ['#why', '#stage', '#markets', '#numbers', '#final'].forEach(function (s) { var z = $(s); z.setAttribute('data-zone', ''); io.observe(z); });
  }

  /* ---------- drag the hero mark to turn it; it keeps the momentum, then settles ---------- */
  function drag() {
    var art = $('#hero-art'), mark = $('#shards');
    if (reduce) return;
    var angle = 0, speed = 0, lastX = null, id = 0, moved = 0;
    function paint() { mark.style.rotate = angle.toFixed(2) + 'deg'; }
    function coast() {
      speed *= 0.95; angle += speed;
      if (Math.abs(speed) < 0.4) angle += (Math.round(angle / 45) * 45 - angle) * 0.08;
      paint();
      id = Math.abs(speed) > 0.02 || Math.abs(Math.round(angle / 45) * 45 - angle) > 0.05 ? requestAnimationFrame(coast) : 0;
    }
    art.addEventListener('pointerdown', function (e) { cancelAnimationFrame(id); lastX = e.clientX; speed = 0; moved = 0; art.setPointerCapture(e.pointerId); e.preventDefault(); });
    art.addEventListener('pointermove', function (e) { if (lastX === null) return; speed = (e.clientX - lastX) * 0.6; lastX = e.clientX; angle += speed; moved += Math.abs(speed); paint(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { art.addEventListener(n, function () { if (lastX === null) return; lastX = null; id = requestAnimationFrame(coast);
      /* a tap, not a drag, lights the mark */
      if (n === 'pointerup' && moved < 3 && mark.animate) mark.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)', offset: 0.3 }, { filter: 'brightness(1)' }], { duration: 700, easing: 'ease-out' });
    }); });
  }

  /* ---------- stars, sparks, stat count-up ---------- */
  function sky() {
    var c = $('#stars'), ctx = c.getContext('2d'), pts = [], w, h, last = 0, running = false;
    var dpr = Math.min(devicePixelRatio || 1, 1.5);
    var css = getComputedStyle(root), token = function (n) { return css.getPropertyValue(n).trim(); };
    var tone = token('--color-ink-warm'), warm = token('--color-amber');
    function size() {
      w = c.width = innerWidth * dpr; h = c.height = innerHeight * dpr;
      var n = Math.round(innerWidth * innerHeight / (narrow ? 9000 : 6500));
      pts = Array.from({ length: n }, function () { return { x: Math.random() * w, y: Math.random() * h, r: (Math.random() * 1.1 + 0.25) * dpr, p: Math.random() * 6.28, s: 0.4 + Math.random() * 1.4, c: Math.random() < 0.3 ? warm : tone }; });
    }
    function draw(t) {
      if (running && (document.hidden || reduce)) running = false;
      if (t - last > 66 || reduce) {
        last = t;
        ctx.clearRect(0, 0, w, h);
        var off = scrollY * 0.05 * dpr;
        pts.forEach(function (s) {
          ctx.fillStyle = s.c;
          ctx.globalAlpha = reduce ? 0.55 : Math.max(0, 0.35 + 0.45 * Math.sin(t / 1000 * s.s + s.p));
          ctx.beginPath(); ctx.arc(s.x, (((s.y - off) % h) + h) % h, s.r, 0, 6.283); ctx.fill();
        });
      }
      if (running) requestAnimationFrame(draw);
    }
    function start() { if (!running && !reduce && !document.hidden) { running = true; requestAnimationFrame(draw); } }
    size(); draw(0); start();
    addEventListener('resize', function () { size(); if (reduce) draw(0); }, { passive: true });
    document.addEventListener('visibilitychange', start);
    if (reduce) return;
    var hues = ['--color-amber', '--color-accent-3', '--color-ink-warm', '--color-ink', '--color-accent'];
    function sparks(host, n, tMin, tSpan, size) {
      var box = document.createElement('div');
      box.className = 'sparks';
      box.setAttribute('aria-hidden', 'true');
      for (var i = 0; i < n; i++) {
        var t = tMin + ((i * 53) % 10) / 10 * tSpan, dot = document.createElement('i');
        dot.style.cssText = '--l:' + ((i * 37 + 11) % 100) + '%;--t:' + t.toFixed(1) + 's;--w:' + (-((i * 71) % 100) / 100 * t).toFixed(1) + 's;--s:' + (1.5 + ((i * 17) % 10) / 10 * size).toFixed(1) + 'px;--dx:' + (((i * 29) % 60) - 30) + 'px;--c:var(' + hues[i % hues.length] + ')';
        box.appendChild(dot);
      }
      host.appendChild(box);
      return box;
    }
    sparks(document.body, narrow ? 8 : 18, 9, 9, 3);
    var fin = $('#final');
    sparks(fin, narrow ? 11 : 24, 6, 6, 3.5);
  }
  function counts() {
    if (reduce) return;
    $$('[data-count]').forEach(function (el) {
      var to = Number(el.dataset.count), t0 = null;
      (function frame(t) {
        if (t0 === null && t) t0 = t;
        var k = t0 === null ? 0 : clamp((t - t0) / 1400);
        el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(frame);
      })();
    });
  }

  [entrance, jumps, reveals, scrolling, spotlight, copying, cards, walkthrough, phones, zones, drag, sky, counts].forEach(function (f) {
    try { f(); } catch (e) { console.error('[POLYXIUM]', f.name, e); }
  });
})();
