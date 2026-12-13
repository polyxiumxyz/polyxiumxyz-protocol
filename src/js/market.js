/*
  Live market. Follows the market-source record only. The contract record affects row 1 and nothing else.
  All text from the source is written with textContent: token names are untrusted input.
*/
(function () {
  'use strict';
  var cfg = window.PX || {};
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var POLL = 60000, DASH = '–', KEY = 'px:network';
  var rowsBox = $('#rows'), own = $('#own-row'), status = $('#status'), errorLine = $('#market-error');
  var last = null, failures = 0, timer = 0, busy = false, rowEls = new Map();

  if (!cfg.market) { setStatus('error', 'Market pending'); return; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function setStatus(kind, text) { status.dataset.status = kind; $('span', status).textContent = text; }

  var num = function (v) { var n = v === null || v === undefined || v === '' ? NaN : Number(v); return Number.isFinite(n) ? n : null; };
  function money(v) {
    if (v === null) return DASH;
    var a = Math.abs(v);
    if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (v / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return '$' + (v / 1e3).toFixed(1) + 'K';
    return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 });
  }
  function price(v) {
    if (v === null) return DASH;
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (v >= 1) return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (v === 0) return '$0';
    return '$' + v.toFixed(Math.min(12, 3 - Math.floor(Math.log10(v))));
  }
  var pct = function (v) { return v === null ? DASH : (v > 0 ? '▲ +' : v < 0 ? '▼ ' : '') + v.toFixed(2) + '%'; };
  var tone = function (v) { return v === null || v === 0 ? '' : v > 0 ? 'up' : 'down'; };

  /* logo with a letter tile when the image is missing or fails */
  function logo(url, symbol) {
    var box = el('span', 'logo');
    var letter = (symbol || '?').trim().charAt(0).toUpperCase() || '?';
    if (url && /^https:\/\//.test(url) && !/missing/.test(url)) {
      var img = el('img');
      img.alt = ''; img.width = 32; img.height = 32; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', function () { box.textContent = letter; });
      img.src = url;
      box.appendChild(img);
    } else box.textContent = letter;
    return box;
  }

  function getJson(path) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(cfg.market.api + path, { headers: { accept: 'application/json' }, signal: ctl.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  /* find the network id at runtime by walking the source's network list */
  var slug = null, nextPage = 1; /* a retry resumes at the page that failed, sparing the source's rate limit */
  async function network() {
    if (slug) return slug;
    try { slug = localStorage.getItem(KEY); } catch (e) { slug = null; }
    if (slug) return slug;
    for (; nextPage <= 6; nextPage++) {
      var list = (await getJson('/networks?page=' + nextPage)).data || [];
      var hit = list.find(function (n) { return n.id === cfg.market.network; });
      if (hit) {
        slug = hit.id;
        try { localStorage.setItem(KEY, slug); } catch (e) { /* private mode */ }
        return slug;
      }
      if (!list.length) break;
    }
    nextPage = 1;
    throw new Error('network not listed');
  }

  function tokensOf(json) {
    var map = new Map();
    (json.included || []).forEach(function (t) { if (t.type === 'token') map.set(t.id, t.attributes); });
    return map;
  }
  function related(pool, side) {
    var d = pool.relationships && pool.relationships[side] && pool.relationships[side].data;
    return d ? d.id : '';
  }
  var addressOf = function (id) { return id.slice(id.lastIndexOf('_') + 1).toLowerCase(); };

  function shape(pool, tokens) {
    var a = pool.attributes, t = tokens.get(related(pool, 'base_token')) || {};
    return {
      id: pool.id, base: addressOf(related(pool, 'base_token')),
      symbol: t.symbol || String(a.name || '?').split(' / ')[0], name: t.name || a.name || '', image: t.image_url,
      price: num(a.base_token_price_usd), change: num(a.price_change_percentage && a.price_change_percentage.h24),
      volume: num(a.volume_usd && a.volume_usd.h24), liquidity: num(a.reserve_in_usd)
    };
  }

  async function trending(net) {
    var json = await getJson('/networks/' + net + '/trending_pools?include=base_token,quote_token&page=1');
    var tokens = tokensOf(json);
    var rows = (json.data || []).map(function (p) { return shape(p, tokens); });
    if (!rows.length) throw new Error('empty list');
    return rows; /* the board backfills past the pinned token, so keep the whole page */
  }

  /* row 1 when a contract is stated: the pool with the highest 24h volume */
  async function ownToken(net) {
    var ca = cfg.ca;
    var json = await getJson('/networks/' + net + '/tokens/' + ca + '/pools?include=base_token,quote_token&page=1');
    console.log('[POLYXIUM] own token raw response', json);
    var pools = (json.data || []).slice().sort(function (x, y) { return (num(y.attributes.volume_usd.h24) || 0) - (num(x.attributes.volume_usd.h24) || 0); });
    console.log('[POLYXIUM] own pool candidates', pools.map(function (p) { return { name: p.attributes.name, volume24h: p.attributes.volume_usd.h24 }; }));
    if (!pools.length) return null;
    var pool = pools[0], tokens = tokensOf(json);
    var isBase = addressOf(related(pool, 'base_token')) === ca;
    var t = tokens.get(related(pool, isBase ? 'base_token' : 'quote_token')) || {};
    var row = shape(pool, tokens);
    row.symbol = t.symbol || 'Polyxium';
    row.name = t.name || 'Polyxium';
    if (!isBase) { row.price = num(pool.attributes.quote_token_price_usd); row.change = null; } /* the source quotes 24h change for the base side only */
    return row;
  }

  /* writes a value; flashes and counts up when it changes */
  function put(node, value, format) {
    var text = format(value);
    var old = node.dataset.v === undefined ? null : Number(node.dataset.v);
    if (node.textContent === text && node.dataset.v !== undefined) return;
    cancelAnimationFrame(node._raf);
    if (value === null) delete node.dataset.v; else node.dataset.v = value;
    if (old === null || value === null || reduce) { node.textContent = text; return; }
    node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash');
    var t0 = performance.now();
    (function frame(t) {
      var k = Math.min(1, Math.max(0, ((t || t0) - t0) / 1100));
      node.textContent = k === 1 ? text : format(old + (value - old) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) node._raf = requestAnimationFrame(frame);
    })();
  }
  function fillRow(node, r) {
    var f = function (k) { return $('[data-f=' + k + ']', node); };
    f('symbol').textContent = r.symbol;
    f('name').textContent = r.name;
    put(f('price'), r.price, price);
    put(f('change'), r.change, pct);
    f('change').classList.remove('up', 'down');
    if (tone(r.change)) f('change').classList.add(tone(r.change));
    put(f('volume'), r.volume, money);
    put(f('liquidity'), r.liquidity, money);
  }

  function cell(label, key) {
    var c = el('span', 'num');
    c.appendChild(el('small', null, label));
    var v = el('span'); v.dataset.f = key;
    c.appendChild(v);
    return c;
  }
  function makeRow(r) {
    var row = el('div', 'row');
    row.dataset.spot = '';
    var who = el('span', 'who'), text = el('span');
    var sym = el('b'); sym.dataset.f = 'symbol';
    var name = el('small'); name.dataset.f = 'name';
    text.append(sym, name);
    who.append(logo(r.image, r.symbol), text);
    row.append(who, cell('Price', 'price'), cell('24h move', 'change'), cell('24h volume', 'volume'), cell('Liquidity', 'liquidity'));
    return row;
  }

  function renderRows(list) {
    var first = rowEls.size === 0;
    var rows = list.filter(function (r) { return !cfg.ca || r.base !== cfg.ca; }).slice(0, 9);
    var keep = new Map();
    if (first) rowsBox.textContent = '';
    rows.forEach(function (r, i) {
      var node = rowEls.get(r.id), fresh = !node;
      if (fresh) { node = makeRow(r); node.style.setProperty('--i', i); if (!reduce) node.classList.add('enter'); }
      fillRow(node, r);
      keep.set(r.id, node);
      if (rowsBox.children[i] !== node) rowsBox.insertBefore(node, rowsBox.children[i] || null);
    });
    while (rowsBox.children.length > rows.length) rowsBox.lastElementChild.remove();
    rowEls = keep;
  }

  var tracks = $$('.mq-track'), tickerKey = '';
  function renderTicker(list) {
    var metrics = [
      function (r) { return [price(r.price) + '  ' + pct(r.change), tone(r.change)]; },
      function (r) { return ['vol ' + money(r.volume), '']; },
      function (r) { return ['liq ' + money(r.liquidity), '']; }
    ];
    /* rebuild only when the set changes, so a refresh does not restart the slide */
    var key = list.map(function (r) { return r.id; }).join();
    tracks.forEach(function (track, n) {
      var order = list.slice(n * 3).concat(list.slice(0, n * 3));
      if (key !== tickerKey) {
        track.textContent = '';
        for (var copy = 0; copy < 2; copy++) order.forEach(function (r) {
          var chip = el('span', 'chip');
          chip.dataset.id = r.id;
          chip.append(logo(r.image, r.symbol), el('b', null, r.symbol), el('span', 'v'));
          track.appendChild(chip);
        });
      }
      var byId = new Map(list.map(function (r) { return [r.id, r]; }));
      $$('.chip', track).forEach(function (chip) {
        var r = byId.get(chip.dataset.id);
        if (!r) return;
        var out = metrics[n](r), v = $('.v', chip);
        v.textContent = out[0];
        v.className = 'v ' + out[1];
      });
    });
    tickerKey = key;
  }

  function renderSums(list) {
    var add = function (k) { return list.reduce(function (s, r) { return s + (r[k] || 0); }, 0); };
    var values = { count: list.length, volume: add('volume'), liquidity: add('liquidity'), up: list.filter(function (r) { return r.change > 0; }).length };
    var whole = function (v) { return v === null ? DASH : String(Math.round(v)); };
    Object.keys(values).forEach(function (k) { put($('[data-sum=' + k + ']'), values[k], k === 'count' || k === 'up' ? whole : money); });
  }

  function skeleton() {
    for (var i = 0; i < 9; i++) {
      var row = el('div', 'row');
      var who = el('span', 'who'), bar = el('span', 'sk');
      bar.style.width = (90 + (i * 23) % 60) + 'px';
      var text = el('span'); text.appendChild(bar);
      who.append(el('span', 'sk round'), text);
      row.appendChild(who);
      for (var j = 0; j < 4; j++) { var c = el('span', 'num'); c.appendChild(el('span', 'sk')); row.appendChild(c); }
      rowsBox.appendChild(row);
    }
  }
  function dashes() {
    rowsBox.textContent = '';
    var row = el('div', 'row');
    var who = el('span', 'who', 'No data');
    row.appendChild(who);
    ['Price', '24h move', '24h volume', 'Liquidity'].forEach(function (l, i) {
      var c = cell(l, 'x' + i); c.lastChild.textContent = DASH; row.appendChild(c);
    });
    rowsBox.appendChild(row);
    $$('[data-sum]').forEach(function (n) { n.textContent = DASH; });
  }

  async function refresh() {
    if (busy || document.hidden) return;
    busy = true;
    clearTimeout(timer);
    try {
      var net = await network();
      var results = await Promise.allSettled([trending(net), cfg.ca ? ownToken(net) : Promise.resolve(null)]);
      if (cfg.ca) {
        if (results[1].status === 'fulfilled' && results[1].value) fillRow(own, results[1].value);
        else if (!own.dataset.live) ['price', 'change', 'volume', 'liquidity'].forEach(function (k) { $('[data-f=' + k + ']', own).textContent = DASH; });
        if (results[1].status === 'fulfilled' && results[1].value) own.dataset.live = '1';
      }
      if (results[0].status === 'rejected') throw results[0].reason;
      renderRows(results[0].value);
      last = results[0].value.slice(0, 10);
      renderTicker(last);
      renderSums(last);
      errorLine.hidden = true;
      setStatus('live', 'Live feed');
      if (cfg.ca && results[1].status === 'rejected') throw results[1].reason;
      failures = 0;
    } catch (e) {
      failures++;
      console.warn('[POLYXIUM] market refresh failed', e);
      if (!last) dashes();
      setStatus('error', last ? 'Retrying' : 'Feed offline');
      errorLine.textContent = last ? 'No reply from GeckoTerminal. Earlier figures remain while we retry.' : 'No reply from GeckoTerminal. Retrying shortly.';
      errorLine.hidden = false;
    } finally {
      busy = false;
      schedule();
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (document.hidden) return;
    var wait = failures ? Math.min(300000, 5000 * Math.pow(2, failures - 1)) : POLL;
    timer = setTimeout(refresh, wait);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearTimeout(timer); else refresh();
  });

  skeleton();
  refresh();
  /* a tab opened in the background has no data yet: the visibility listener fetches when it is shown */
})();
